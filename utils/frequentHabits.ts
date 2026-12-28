import type { DailyLog, DailyProgress, Habit } from '../types';
import { addCalendarDays } from './taskUtils.ts';

export function hasHabitActivity(progress?: DailyProgress): boolean {
  return !!progress && !progress.skipped && (progress.completed || progress.completions > 0 ||
    progress.stepsCompleted > 0 || progress.elapsedTime > 0 || progress.moneyEarned > 0);
}

export function getRecentHabitUsage(logs: Record<string, DailyLog>, today: string) {
  const usage = new Map<string, { days: number; latest: string }>();
  for (let offset = 0; offset < 7; offset++) {
    const date = addCalendarDays(today, -offset);
    for (const [id, progress] of Object.entries(logs[date]?.progress ?? {})) {
      if (!hasHabitActivity(progress)) continue;
      const existing = usage.get(id);
      if (existing) existing.days++;
      else usage.set(id, { days: 1, latest: date });
    }
  }

  return (habit: Habit) => {
    if (habit.habitType === 'day_counter') return { days: 0, latest: '' };
    return usage.get(habit.id) ?? { days: 0, latest: '' };
  };
}

/** Rank by the seven finished calendar days; live check-ins never move cards. */
export function rankHabitsByUsage(habits: Habit[], logs: Record<string, DailyLog>, today: string): Habit[] {
  const getUsage = getRecentHabitUsage(logs, addCalendarDays(today, -1));
  return habits
    .map(habit => ({ habit, ...getUsage(habit) }))
    .sort((a, b) => b.days - a.days || b.latest.localeCompare(a.latest))
    .map(entry => entry.habit);
}
