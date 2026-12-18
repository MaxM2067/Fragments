import { useCallback, useEffect, useRef, useState } from 'react';
import type { Habit, HabitTimerEntry, IntervalTimer } from '../types';
import { getHabitIntervalDuration, getIntervalPhase, intervalSessionElapsed } from '../utils/intervalTimer';
import { buildIntervalAudio, cueLanguage } from '../utils/intervalAudio';
import { getStorageValue, removeStorageValue, setStorageValue } from '../utils/storage';

export type IntervalAudioStatus = 'preparing' | 'ready' | 'unavailable';

type PreparedAudio = { signature: string; status: IntervalAudioStatus; track?: Blob };
type CachedAudio = { signature: string; clips: Blob[] };
type MediaPlayback = { audio: HTMLAudioElement; url: string; workoutStart: number; duration: number; initialPosition: number };

const cacheKey = (id: string) => `habitly_interval_audio_${id}`;

async function prepareTrack(id: string, timer: IntervalTimer, signature: string, locale: string) {
  const cached = await getStorageValue<CachedAudio>(cacheKey(id));
  if (cached?.signature === signature && Array.isArray(cached.clips) && cached.clips.length === timer.intervals.length &&
      cached.clips.every(clip => clip instanceof Blob && clip.size > 0 && clip.size % 2 === 0)) {
    return buildIntervalAudio(timer, cached.clips);
  }

  const clips: Blob[] = [];
  const requested = new Map<string, Blob>();
  for (const interval of timer.intervals) {
    const phrase = interval.phrase;
    const language = cueLanguage(phrase, locale);
    const key = JSON.stringify([phrase, interval.seconds, language]);
    let clip = requested.get(key);
    if (!clip) {
      const response = await fetch('/api/interval-speech', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phrase, language, seconds: interval.seconds }),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/octet-stream')) {
        throw new Error('Could not prepare spoken interval');
      }
      clip = await response.blob();
      if (!clip.size || clip.size % 2 !== 0) throw new Error('Invalid interval audio');
      requested.set(key, clip);
    }
    clips.push(clip);
  }
  const track = buildIntervalAudio(timer, clips);
  // Cache only the spoken clips; the long silence and repeat blocks are regenerated locally.
  void setStorageValue(cacheKey(id), { signature, clips }).catch(() => {});
  return track;
}

function setPlaybackSession(active: boolean) {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = active ? 'playback' : 'auto';
    } catch {
      // HTMLMediaElement playback does not depend on this optional API.
    }
  }
}

export function useIntervalSpeech(habits: Habit[], timers: Record<string, HabitTimerEntry>) {
  const prepared = useRef(new Map<string, PreparedAudio>());
  const sessions = useRef(new Map<string, MediaPlayback>());
  const [audioStatuses, setAudioStatuses] = useState<Record<string, IntervalAudioStatus>>({});
  const spokenPhases = useRef(new Map<string, number>());
  const speakingHabit = useRef<string | undefined>(undefined);

  const stopSpeech = useCallback((id: string) => {
    const session = sessions.current.get(id);
    if (session) {
      sessions.current.delete(id);
      session.audio.onpause = null;
      session.audio.onended = null;
      session.audio.onerror = null;
      session.audio.pause();
      session.audio.removeAttribute('src');
      session.audio.load();
      URL.revokeObjectURL(session.url);
      if (sessions.current.size === 0) {
        setPlaybackSession(false);
        if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
      }
    }
    spokenPhases.current.delete(id);
    if (speakingHabit.current === id) {
      window.speechSynthesis?.cancel();
      speakingHabit.current = undefined;
    }
  }, []);

  const prepare = useCallback((habit: Habit, retry = false) => {
    if (!getHabitIntervalDuration(habit) || !habit.intervalTimer) return;
    const locale = navigator.language || 'en-US';
    // Voice version 2 regenerates clips created with the previous male voice.
    const signature = JSON.stringify([2, locale, habit.intervalTimer]);
    const existing = prepared.current.get(habit.id);
    if (existing?.signature === signature && (!retry || existing.status !== 'unavailable')) return;
    const item: PreparedAudio = { signature, status: 'preparing' };
    prepared.current.set(habit.id, item);
    setAudioStatuses(previous => ({ ...previous, [habit.id]: 'preparing' }));
    void prepareTrack(habit.id, habit.intervalTimer, signature, locale).then(track => {
      if (prepared.current.get(habit.id) !== item) return;
      item.status = 'ready';
      item.track = track;
      setAudioStatuses(previous => ({ ...previous, [habit.id]: 'ready' }));
    }).catch(() => {
      if (prepared.current.get(habit.id) !== item) return;
      item.status = 'unavailable';
      setAudioStatuses(previous => ({ ...previous, [habit.id]: 'unavailable' }));
    });
  }, []);

  useEffect(() => {
    const intervalIds = new Set(habits.filter(habit => getHabitIntervalDuration(habit)).map(habit => habit.id));
    for (const id of prepared.current.keys()) {
      if (intervalIds.has(id)) continue;
      stopSpeech(id);
      prepared.current.delete(id);
      void removeStorageValue(cacheKey(id));
      setAudioStatuses(previous => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
    }
    habits.forEach(habit => prepare(habit));
    const retry = () => habits.forEach(habit => prepare(habit, true));
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [habits, prepare, stopSpeech]);

  const getMediaElapsed = useCallback((id: string) => {
    const playback = sessions.current.get(id);
    if (!playback) return undefined;
    const position = playback.audio.readyState === 0 ? playback.initialPosition : playback.audio.currentTime;
    const elapsed = playback.audio.ended ? playback.duration : Number.isFinite(position) ? Math.floor(position) : 0;
    return playback.workoutStart + Math.min(playback.duration, Math.max(0, elapsed));
  }, []);

  // Start the entire prepared workout as one media file in the original Play gesture.
  // The platform media player can continue advancing it even when page JS is suspended.
  const playMedia = useCallback((habit: Habit, entry: HabitTimerEntry, onStop: () => void): boolean => {
    const item = prepared.current.get(habit.id);
    const duration = getHabitIntervalDuration(habit);
    if (!item?.track || !duration || entry.endElapsed === undefined) return false;
    stopSpeech(habit.id);
    const url = URL.createObjectURL(item.track);
    const audio = new Audio(url);
    const workoutStart = entry.endElapsed - duration;
    const position = intervalSessionElapsed(entry.accumulatedTime, duration, true);
    const session: MediaPlayback = { audio, url, workoutStart, duration, initialPosition: position };
    sessions.current.set(habit.id, session);
    try {
      audio.currentTime = position;
    } catch {
      audio.addEventListener('loadedmetadata', () => {
        if (sessions.current.get(habit.id) === session) audio.currentTime = position;
      }, { once: true });
    }
    const stopped = () => {
      if (sessions.current.get(habit.id) === session) onStop();
    };
    const failed = () => {
      if (sessions.current.get(habit.id) !== session) return;
      item.status = 'unavailable';
      item.track = undefined;
      setAudioStatuses(previous => ({ ...previous, [habit.id]: 'unavailable' }));
      stopped();
    };
    audio.onpause = stopped;
    audio.onended = stopped;
    audio.onerror = failed;
    setPlaybackSession(true);
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({ title: habit.name, artist: 'Fragments' });
    }
    void audio.play().catch(failed);
    return true;
  }, [stopSpeech]);

  // Legacy speech remains available when the audio file cannot be prepared or a persisted
  // session resumes after a full page reload (which destroys its original media element).
  const announce = useCallback((habit: Habit, entry: HabitTimerEntry) => {
    if (habit.habitType !== 'interval_timer' || !habit.intervalTimer || sessions.current.has(habit.id)) return;
    const phase = getIntervalPhase(habit.intervalTimer, entry, Date.now());
    if (!phase) {
      stopSpeech(habit.id);
      return;
    }
    if (spokenPhases.current.get(habit.id) !== phase.key) {
      spokenPhases.current.set(habit.id, phase.key);
      if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(phase.phrase));
        speakingHabit.current = habit.id;
      }
    }
    return phase.remainingMs;
  }, [stopSpeech]);

  useEffect(() => {
    for (const id of sessions.current.keys()) if (!timers[id]) stopSpeech(id);
    for (const id of spokenPhases.current.keys()) if (!timers[id]) stopSpeech(id);
    let timeout: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timeout);
      let nextBoundary = Infinity;
      for (const habit of habits) {
        const entry = timers[habit.id];
        if (!entry) continue;
        const remaining = announce(habit, entry);
        if (remaining !== undefined) nextBoundary = Math.min(nextBoundary, remaining);
      }
      if (Number.isFinite(nextBoundary)) {
        timeout = setTimeout(sync, Math.min(2147483647, Math.max(1, Math.ceil(nextBoundary))));
      }
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [habits, timers, announce, stopSpeech]);

  useEffect(() => () => {
    for (const id of sessions.current.keys()) stopSpeech(id);
    if (speakingHabit.current !== undefined) window.speechSynthesis?.cancel();
    speakingHabit.current = undefined;
    spokenPhases.current.clear();
  }, [stopSpeech]);

  const retryAudio = useCallback((id: string) => {
    const habit = habits.find(item => item.id === id);
    if (habit) prepare(habit, true);
  }, [habits, prepare]);

  // A running timer restored from a reload has no live media element.
  const displayedStatuses = { ...audioStatuses };
  for (const id of Object.keys(timers)) {
    if (displayedStatuses[id] && !sessions.current.has(id)) displayedStatuses[id] = 'unavailable';
  }
  return { announce, stopSpeech, audioStatuses: displayedStatuses, playMedia, getMediaElapsed, retryAudio };
}
