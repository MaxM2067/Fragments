import type { Habit, HabitTimerEntry, IntervalTimer } from '../types';

export function getIntervalDuration(timer?: IntervalTimer): number {
  if (!timer || !Array.isArray(timer.intervals) || !timer.intervals.length ||
      !Number.isSafeInteger(timer.rounds) || timer.rounds < 1) return 0;
  if (timer.intervals.some(interval => !interval || typeof interval.phrase !== 'string' ||
      !Number.isSafeInteger(interval.seconds) || interval.seconds < 1)) return 0;
  const total = timer.intervals.reduce((sum, interval) => sum + interval.seconds, 0) * timer.rounds;
  return Number.isSafeInteger(total) ? total : 0;
}

export function getHabitIntervalDuration(habit?: Habit): number {
  return habit?.habitType === 'interval_timer' ? getIntervalDuration(habit.intervalTimer) : 0;
}

export function timerGoalSeconds(habit: Habit): number {
  return getHabitIntervalDuration(habit) || (habit.goalFormat === 'min' ? (habit.goal || 0) * 60 : 0);
}

export function nextIntervalEnd(elapsed: number, duration: number): number {
  return (Math.floor(elapsed / duration) + 1) * duration;
}

export function intervalSessionElapsed(elapsed: number, duration: number, running: boolean): number {
  const remainder = elapsed % duration;
  return !running && elapsed > 0 && remainder === 0 ? duration : remainder;
}

export function getIntervalPhase(timer: IntervalTimer, entry: HabitTimerEntry, now: number) {
  if (entry.endElapsed === undefined) return undefined;
  const duration = getIntervalDuration(timer);
  if (!duration) return undefined;
  const elapsed = entry.accumulatedTime + Math.max(0, now - entry.startedAt) / 1000;
  if (elapsed >= entry.endElapsed) return undefined;

  const roundDuration = duration / timer.rounds;
  const round = Math.floor(elapsed / roundDuration);
  const withinRound = elapsed - round * roundDuration;
  let end = 0;
  for (const [index, interval] of timer.intervals.entries()) {
    end += interval.seconds;
    if (withinRound < end) {
      return {
        key: round * timer.intervals.length + index,
        phrase: interval.phrase,
        remainingMs: (end - withinRound) * 1000,
      };
    }
  }
  return undefined;
}

export function formatTimerDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds % 60).toString().padStart(2, '0')}`;
}
