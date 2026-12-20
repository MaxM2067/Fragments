import type { DailyLog, DailyProgress, Habit } from '../types';

export const creditedTenths = (progress?: DailyProgress) =>
  progress?.rewardTenths ?? Math.round((progress?.completions || 0) * 10);

// Updates supply the day's earned value. Stored completions are always whole fragments.
export function updateHabitLog(logs: Record<string, DailyLog>, date: string, id: string, update: Partial<DailyProgress>, rewardValue?: number) {
  const log = logs[date] ?? { date, mood: 0, progress: {} };
  const previous = log.progress[id];
  const progress = { habitId: id, completed: false, completions: 0, stepsCompleted: 0, elapsedTime: 0,
    moneyEarned: 0, ...previous, ...update };
  const next = { ...logs, [date]: { ...log, progress: { ...log.progress, [id]: progress } } };
  if (update.completions === undefined) return next;

  const tenths = Math.round(update.completions * 10);
  const delta = tenths - creditedTenths(previous);
  progress.rewardTenths = tenths;
  if (rewardValue > 0 && update.rewardCycles === undefined) {
    progress.rewardCycles = Math.round(tenths / Math.round(rewardValue * 10));
  }
  if (delta % 10 === 0) {
    progress.completions = (previous?.completions || 0) + delta / 10;
    return next;
  }

  // An edit on an older timer day can move a threshold crossing to a later date.
  let carry = 0;
  for (const day of Object.keys(next).sort()) {
    const entry = next[day].progress[id];
    if (!entry) continue;
    const total = carry + creditedTenths(entry);
    const whole = Math.floor(total / 10);
    carry = total % 10;
    if (day >= date && entry.completions !== whole) {
      next[day] = { ...next[day], progress: { ...next[day].progress, [id]: { ...entry, completions: whole } } };
    }
  }
  return next;
}

function fragmentRate(habit: Habit) {
  if (habit.habitType === 'day_counter') return habit.dayCounterFragValue ?? 0;
  return habit.goalFormat === '$' ? undefined : habit.rewardValue || 1;
}

export function revalueHabitHistory(logs: Record<string, DailyLog>, previous: Habit, habit: Habit) {
  const oldRate = fragmentRate(previous);
  const newRate = fragmentRate(habit);
  if (oldRate === newRate || oldRate === undefined || newRate === undefined) return logs;

  const id = habit.id;
  const next = { ...logs };
  let carry = 0;
  for (const date of Object.keys(logs).sort()) {
    const log = logs[date];
    const entry = log.progress[id];
    if (!entry) continue;
    // Earlier versions stored earned value but no independent count of executions.
    const cycles = entry.rewardCycles ?? (oldRate > 0
      ? Math.round(creditedTenths(entry) / Math.round(oldRate * 10)) : 0);
    const rewardTenths = cycles * Math.round(newRate * 10);
    const total = rewardTenths + carry;
    const completions = Math.floor(total / 10);
    carry = total % 10;
    next[date] = { ...log, progress: { ...log.progress,
      [id]: { ...entry, rewardCycles: cycles, rewardTenths, completions },
    } };
  }
  return next;
}
