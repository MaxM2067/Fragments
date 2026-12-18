import { useCallback, useEffect, useRef } from 'react';
import type { Habit, HabitTimerEntry } from '../types';
import { getIntervalPhase } from '../utils/intervalTimer';

export function useIntervalSpeech(habits: Habit[], timers: Record<string, HabitTimerEntry>) {
  const spokenPhases = useRef(new Map<string, number>());
  const speakingHabit = useRef<string | undefined>(undefined);

  const stopSpeech = useCallback((id: string) => {
    spokenPhases.current.delete(id);
    if (speakingHabit.current === id) {
      window.speechSynthesis?.cancel();
      speakingHabit.current = undefined;
    }
  }, []);

  const announce = useCallback((habit: Habit, entry: HabitTimerEntry) => {
    if (habit.habitType !== 'interval_timer' || !habit.intervalTimer) return;
    const phase = getIntervalPhase(habit.intervalTimer, entry, Date.now());
    if (!phase) {
      stopSpeech(habit.id);
      return;
    }
    if (spokenPhases.current.get(habit.id) !== phase.key) {
      spokenPhases.current.set(habit.id, phase.key);
      if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
        // Avoid queuing outdated instructions when an interval is shorter than its phrase.
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(phase.phrase));
        speakingHabit.current = habit.id;
      }
    }
    return phase.remainingMs;
  }, [stopSpeech]);

  useEffect(() => {
    for (const id of spokenPhases.current.keys()) {
      if (!timers[id]) stopSpeech(id);
    }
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
    if (speakingHabit.current !== undefined) window.speechSynthesis?.cancel();
    speakingHabit.current = undefined;
    spokenPhases.current.clear();
  }, []);

  return { announce, stopSpeech };
}
