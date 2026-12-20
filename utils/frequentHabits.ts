import type { DailyLog, DailyProgress, Habit } from '../types';
import { addCalendarDays } from './taskUtils';

export function hasHabitActivity(progress?: DailyProgress): boolean {
  return !!progress && !progress.skipped && (progress.completed || progress.completions > 0 ||
    progress.stepsCompleted > 0 || progress.elapsedTime > 0 || progress.moneyEarned > 0);
}

export function getRecentHabitUsage(logs: Record<string, DailyLog>, today: string) {
  const usage = new Map<string, { days: number; latest: string }>();
  for (let offset = 1; offset < 7; offset++) {
    const date = addCalendarDays(today, -offset);
    for (const [id, progress] of Object.entries(logs[date]?.progress ?? {})) {
      if (!hasHabitActivity(progress)) continue;
      const existing = usage.get(id);
      if (existing) existing.days++;
      else usage.set(id, { days: 1, latest: date });
    }
  }

  // Today's activity can be held at its previous value during the completion undo delay.
  return (habit: Habit, activeToday = hasHabitActivity(logs[today]?.progress[habit.id])) => {
    if (habit.habitType === 'day_counter') return { days: 0, latest: '' };
    const previous = usage.get(habit.id);
    return {
      days: (previous?.days ?? 0) + Number(activeToday),
      latest: activeToday ? today : previous?.latest ?? '',
    };
  };
}
