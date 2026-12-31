import { useCallback, useEffect, useRef, useState } from 'react';
import type { Habit, HabitTimerEntry, IntervalTimer } from '../types';
import { getHabitIntervalDuration, getIntervalPhase, intervalSessionElapsed, timerGoalSeconds } from '../utils/intervalTimer';
import { buildIntervalAudio, cueLanguage, createIntervalClip, pcmToWav, INTERVAL_SAMPLE_RATE } from '../utils/intervalAudio';
import type { IntervalSpeechSettings } from '../utils/intervalVoices';
import { getStorageValue, removeStorageValue, setStorageValue } from '../utils/storage';
import { TIMER_MAX_DURATION_SECONDS } from '../constants';
import { THREE_D_ICON_ASSETS } from '../iconAssets';
import { FLAG_ICON_ASSETS } from '../flagAssets';

export type IntervalAudioStatus = 'preparing' | 'ready' | 'unavailable';

type PreparedAudio = { signature: string; status: IntervalAudioStatus; track?: Blob };
type CachedAudio = { signature: string; clips: Blob[] };
type MediaPlayback = {
  habit: Habit;
  audio: HTMLAudioElement;
  url: string;
  track: Blob;
  entry: HabitTimerEntry;
  duration: number;
  initialPosition: number;
  running: boolean;
  onPlay: () => void;
  onStop: () => void;
};

// Pause at the workout boundary before the file ends, so Android can keep the
// paused media controls available for replay. The tail never counts as progress.
const REPLAY_PADDING_SECONDS = 10;

// Loop a short local silent track to acquire native media controls. Ordinary
// timers keep their timestamp clock, including when another timer takes focus.
let silentTrack: Blob | undefined;

const cacheKey = (id: string) => `habitly_interval_audio_${id}`;

async function prepareTrack(id: string, timer: IntervalTimer, signature: string, locale: string, settings: IntervalSpeechSettings) {
  const cached = await getStorageValue<CachedAudio>(cacheKey(id));
  if (cached?.signature === signature && Array.isArray(cached.clips) && cached.clips.length === timer.intervals.length &&
      cached.clips.every(clip => clip instanceof Blob && clip.size > 0 && clip.size % 2 === 0)) {
    return { track: buildIntervalAudio(timer, cached.clips, REPLAY_PADDING_SECONDS) };
  }

  const clips: Blob[] = [];
  const requested = new Map<string, Blob>();
  for (const interval of timer.intervals) {
    const phrase = interval.phrase;
    const language = cueLanguage(phrase, locale, settings.pronunciation);
    const key = JSON.stringify([phrase, interval.seconds, language]);
    let clip = requested.get(key);
    if (!clip) {
      clip = await createIntervalClip(phrase, interval.seconds, language, settings.voice);
      requested.set(key, clip);
    }
    clips.push(clip);
  }
  return { track: buildIntervalAudio(timer, clips, REPLAY_PADDING_SECONDS), clips };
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

function mediaPosition(playback: MediaPlayback): number {
  const { audio, duration, initialPosition } = playback;
  if (audio.loop) {
    const seconds = playback.running ? Math.max(0, Date.now() - playback.entry.startedAt) / 1000 : 0;
    return Math.min(duration, initialPosition + seconds);
  }
  const position = audio.readyState === 0 ? initialPosition : audio.currentTime;
  return Math.min(duration, Math.max(0, Number.isFinite(position) ? position : 0));
}

function syncMediaPosition(playback: MediaPlayback) {
  if (!('mediaSession' in navigator)) return;
  const position = mediaPosition(playback);
  const goal = timerGoalSeconds(playback.habit);
  navigator.mediaSession.playbackState = playback.running ? 'playing' : 'paused';
  navigator.mediaSession.setPositionState?.({
    duration: playback.audio.loop && goal > position ? Math.min(goal, playback.duration) : playback.duration,
    playbackRate: 1,
    position,
  });
}

function configureMediaSession(playback?: MediaPlayback) {
  if (!('mediaSession' in navigator)) return;
  const mediaSession = navigator.mediaSession;
  if (playback) {
    const icon = THREE_D_ICON_ASSETS.find(asset => asset.id === playback.habit.icon) ||
      FLAG_ICON_ASSETS.find(asset => asset.id === playback.habit.icon);
    if (typeof MediaMetadata !== 'undefined') mediaSession.metadata = new MediaMetadata({
      title: playback.habit.name,
      artist: 'Fragments',
      album: playback.audio.loop ? 'Timer' : 'Interval timer',
      artwork: [{ src: icon?.src || '/icon-512.png' }],
    });
    syncMediaPosition(playback);
  } else {
    mediaSession.metadata = null;
    mediaSession.playbackState = 'none';
    mediaSession.setPositionState?.();
  }
  const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
    ['play', playback ? () => { if (!playback.running) playback.onPlay(); } : null],
    ['pause', playback ? () => { if (playback.running) playback.onStop(); } : null],
    ['stop', playback ? () => { if (playback.running) playback.onStop(); } : null],
    // Scrubbing would let a user skip an interval and earn uncompleted fragments.
    ['seekto', playback ? () => syncMediaPosition(playback) : null],
  ];
  for (const [action, handler] of handlers) {
    try { mediaSession.setActionHandler(action, handler); } catch { /* Optional platform action. */ }
  }
}

export function useIntervalSpeech(habits: Habit[], timers: Record<string, HabitTimerEntry>, settings: IntervalSpeechSettings) {
  const prepared = useRef(new Map<string, PreparedAudio>());
  const sessions = useRef(new Map<string, MediaPlayback>());
  const mediaOwner = useRef<MediaPlayback | undefined>(undefined);
  const [audioStatuses, setAudioStatuses] = useState<Record<string, IntervalAudioStatus>>({});
  const spokenPhases = useRef(new Map<string, number>());
  const speakingHabit = useRef<string | undefined>(undefined);

  const stopSpeech = useCallback((id: string) => {
    const session = sessions.current.get(id);
    if (session) {
      sessions.current.delete(id);
      session.audio.onpause = null;
      session.audio.onplay = null;
      session.audio.onended = null;
      session.audio.onerror = null;
      session.audio.ontimeupdate = null;
      session.audio.pause();
      session.audio.removeAttribute('src');
      session.audio.load();
      URL.revokeObjectURL(session.url);
      if (mediaOwner.current === session) {
        mediaOwner.current = [...sessions.current.values()].reverse().find(playback => playback.running);
        configureMediaSession(mediaOwner.current);
      }
      if (sessions.current.size === 0) setPlaybackSession(false);
    }
    spokenPhases.current.delete(id);
    if (speakingHabit.current === id) {
      window.speechSynthesis?.cancel();
      speakingHabit.current = undefined;
    }
  }, []);

  const pauseSpeech = useCallback((id: string) => {
    const playback = sessions.current.get(id);
    if (!playback || mediaOwner.current !== playback || !('mediaSession' in navigator)) {
      stopSpeech(id);
      return;
    }
    if (!playback.running) return;
    if (playback.audio.loop) playback.initialPosition = mediaPosition(playback);
    playback.running = false;
    playback.audio.pause();
    syncMediaPosition(playback);
  }, [stopSpeech]);

  const stopAllSpeech = useCallback(() => {
    for (const id of sessions.current.keys()) stopSpeech(id);
    for (const id of spokenPhases.current.keys()) stopSpeech(id);
  }, [stopSpeech]);

  const releasePausedMedia = useCallback(() => {
    const playback = mediaOwner.current;
    if (playback && !playback.running) stopSpeech(playback.habit.id);
  }, [stopSpeech]);

  const prepare = useCallback((habit: Habit, retry = false) => {
    if (!getHabitIntervalDuration(habit) || !habit.intervalTimer) return;
    const locale = navigator.language || 'en-US';
    const signature = JSON.stringify([3, locale, settings, habit.intervalTimer]);
    const existing = prepared.current.get(habit.id);
    if (existing?.signature === signature && (!retry || existing.status !== 'unavailable')) return;
    const item: PreparedAudio = { signature, status: 'preparing' };
    prepared.current.set(habit.id, item);
    setAudioStatuses(previous => ({ ...previous, [habit.id]: 'preparing' }));
    void prepareTrack(habit.id, habit.intervalTimer, signature, locale, settings).then(({ track, clips }) => {
      if (prepared.current.get(habit.id) !== item) return;
      item.status = 'ready';
      item.track = track;
      // Only the current voice/configuration may replace the cached clips.
      if (clips) void setStorageValue(cacheKey(habit.id), { signature, clips }).catch(() => {});
      setAudioStatuses(previous => ({ ...previous, [habit.id]: 'ready' }));
    }).catch(() => {
      if (prepared.current.get(habit.id) !== item) return;
      item.status = 'unavailable';
      setAudioStatuses(previous => ({ ...previous, [habit.id]: 'unavailable' }));
    });
  }, [settings]);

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
    if (!playback || playback.audio.loop) return undefined;
    return playback.entry.endElapsed! - playback.duration + Math.floor(mediaPosition(playback));
  }, []);

  const getResumeElapsed = useCallback((id: string, date: string) => {
    const playback = sessions.current.get(id);
    if (playback && !playback.running && playback.entry.date === date) return getMediaElapsed(id);
  }, [getMediaElapsed]);

  // Start the entire prepared workout as one media file in the original Play gesture.
  // The platform media player can continue advancing it even when page JS is suspended.
  const playMedia = useCallback((habit: Habit, entry: HabitTimerEntry, onPlay: () => void, onStop: () => void): boolean => {
    const item = prepared.current.get(habit.id);
    const interval = getHabitIntervalDuration(habit);
    const duration = interval || TIMER_MAX_DURATION_SECONDS;
    if (!interval && !('mediaSession' in navigator)) return false;
    const track = interval ? item?.track : (silentTrack ??= pcmToWav(new Blob([new Uint8Array(8 * INTERVAL_SAMPLE_RATE * 2)])));
    if (!track || (interval && entry.endElapsed === undefined)) return false;
    const previousOwner = mediaOwner.current;
    if (previousOwner && previousOwner.habit.id !== habit.id && (!previousOwner.running || previousOwner.audio.loop)) stopSpeech(previousOwner.habit.id);
    let session = sessions.current.get(habit.id);
    if (session?.track !== track) {
      stopSpeech(habit.id);
      session = undefined;
    }
    const position = interval ? intervalSessionElapsed(entry.accumulatedTime, duration, true) : Math.min(duration, entry.accumulatedTime);
    if (!session) {
      const url = URL.createObjectURL(track);
      session = { habit, audio: new Audio(url), url, track, entry, duration, initialPosition: position, running: true, onPlay, onStop };
    }
    Object.assign(session, { habit, entry, duration, initialPosition: position, running: true, onPlay, onStop });
    const playback = session;
    const { audio } = playback;
    sessions.current.set(habit.id, session);
    audio.loop = !interval;
    if (interval) {
      try {
        audio.currentTime = position;
      } catch {
        audio.addEventListener('loadedmetadata', () => {
          if (sessions.current.get(habit.id) === playback && playback.entry === entry) audio.currentTime = position;
        }, { once: true });
      }
    }
    const stopped = () => {
      if (sessions.current.get(habit.id) === playback && playback.entry === entry && playback.running) playback.onStop();
    };
    const failed = () => {
      if (sessions.current.get(habit.id) !== playback || playback.entry !== entry || !playback.running) return;
      if (item && interval && prepared.current.get(habit.id) === item) {
        item.status = 'unavailable';
        item.track = undefined;
        setAudioStatuses(previous => ({ ...previous, [habit.id]: 'unavailable' }));
      }
      if (interval) stopped();
      stopSpeech(habit.id);
    };
    audio.onplay = () => {
      // Some platform controls resume the media element directly.
      if (!playback.running && !audio.paused) {
        playback.onPlay();
        if (!playback.running) audio.pause();
      }
    };
    audio.onpause = () => { if (audio.paused) stopped(); };
    audio.onended = () => { if (audio.ended) stopped(); };
    audio.onerror = failed;
    const goal = timerGoalSeconds(habit);
    let reachedGoal = position >= goal;
    audio.ontimeupdate = () => {
      if (!playback.running) return;
      const elapsed = mediaPosition(playback);
      if (elapsed >= duration) stopped();
      else if (!interval && !reachedGoal && elapsed >= goal) {
        reachedGoal = true;
        syncMediaPosition(playback);
      }
    };
    setPlaybackSession(true);
    mediaOwner.current = playback;
    configureMediaSession(playback);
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
        const utterance = new SpeechSynthesisUtterance(phase.phrase);
        utterance.lang = cueLanguage(phase.phrase, navigator.language || 'en-US', settings.pronunciation);
        utterance.rate = 0.85;
        window.speechSynthesis.speak(utterance);
        speakingHabit.current = habit.id;
      }
    }
    return phase.remainingMs;
  }, [stopSpeech, settings.pronunciation]);

  useEffect(() => {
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
  return { announce, stopSpeech, pauseSpeech, stopAllSpeech, releasePausedMedia, audioStatuses: displayedStatuses, playMedia, getMediaElapsed, getResumeElapsed, retryAudio };
}
