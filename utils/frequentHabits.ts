import type { DailyLog, Habit } from '../types';
import { addCalendarDays } from './taskUtils';

export function rankFrequentHabits(habits: Habit[], logs: Record<string, DailyLog>, today: string): Habit[] {
  const usage = new Map<string, { days: number; latest: string }>();
  for (let offset = 0; offset < 7; offset++) {
    const date = addCalendarDays(today, -offset);
    for (const [id, progress] of Object.entries(logs[date]?.progress ?? {})) {
      if (progress.skipped || !(progress.completed || progress.completions > 0 || progress.stepsCompleted > 0 ||
          progress.elapsedTime > 0 || progress.moneyEarned > 0)) continue;
      const existing = usage.get(id);
      if (existing) existing.days++;
      else usage.set(id, { days: 1, latest: date });
    }
  }

  return habits.filter(habit => habit.habitType !== 'day_counter' && !logs[today]?.progress[habit.id]?.skipped && usage.has(habit.id))
    .sort((a, b) => {
      const first = usage.get(a.id)!;
      const second = usage.get(b.id)!;
      return second.days - first.days || second.latest.localeCompare(first.latest);
    });
}
