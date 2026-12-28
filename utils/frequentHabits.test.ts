import test from 'node:test';
import assert from 'node:assert/strict';
import type { DailyLog, DailyProgress, Habit } from '../types';
import { getRecentHabitUsage, rankHabitsByUsage } from './frequentHabits.ts';

const habit = (id: string): Habit => ({
  id, name: id, categoryId: 'health', icon: 'check', repetition: 'daily',
  timeOfDay: 'morning', createdAt: 0, stepType: 'multiple', goal: 3, stepValue: 1,
});
const progress = (id: string, update: Partial<DailyProgress> = {}): DailyProgress => ({
  habitId: id, completed: false, completions: 0, elapsedTime: 0, stepsCompleted: 0, moneyEarned: 0, ...update,
});
const log = (date: string, ...entries: DailyProgress[]): DailyLog => ({
  date, mood: 0, progress: Object.fromEntries(entries.map(p => [p.habitId, p])),
});
const ids = (habits: Habit[]) => habits.map(h => h.id);
const today = '2026-12-28';

test('partial progress, completion, timers and undo never change today’s ranking', () => {
  const a = habit('a'), b = habit('b'), c = habit('c');
  const habits = [c, b, a];
  const logs = {
    '2026-12-27': log('2026-12-27', progress('a', { stepsCompleted: 1 }), progress('b', { stepsCompleted: 1 })),
    '2026-12-26': log('2026-12-26', progress('a', { stepsCompleted: 1 })),
  };
  assert.deepEqual(ids(rankHabitsByUsage(habits, logs, today)), ['a', 'b', 'c']);
  for (const update of [
    { stepsCompleted: 1 }, { stepsCompleted: 3, completed: true, completions: 1 },
    { elapsedTime: 120 }, { stepsCompleted: 0, completed: false, completions: 0 },
  ]) {
    const updated = { ...logs, [today]: log(today, progress('c', update), progress('b', update)) };
    assert.deepEqual(ids(rankHabitsByUsage(habits, updated, today)), ['a', 'b', 'c']);
  }
});

test('ranking picks up activity on the following day, with stable ties and a seven-day window', () => {
  const habits = [habit('b'), habit('a'), habit('c')];
  const logs = {
    '2026-12-20': log('2026-12-20', progress('a', { stepsCompleted: 1 })),
    '2026-12-21': log('2026-12-21', progress('b', { stepsCompleted: 1 })),
    [today]: log(today, progress('c', { completed: true })),
  };
  assert.deepEqual(ids(rankHabitsByUsage(habits, logs, today)), ['b', 'a', 'c']);
  assert.deepEqual(ids(rankHabitsByUsage(habits, logs, '2026-12-29')), ['c', 'b', 'a']);
});

test('F membership still includes today, counts active dates once and excludes skipped and passive habits', () => {
  const logs = {
    '2026-12-21': log('2026-12-21', progress('old', { completed: true })),
    '2026-12-27': log('2026-12-27', progress('a', { completions: 3 })),
    [today]: log(today, progress('a', { stepsCompleted: 5, completions: 2 }), progress('b', { elapsedTime: 10 }),
      progress('skipped', { completed: true, skipped: true }), progress('passive', { completed: true })),
  };
  const usage = getRecentHabitUsage(logs, today);
  assert.deepEqual(usage(habit('a')), { days: 2, latest: today });
  assert.deepEqual(usage(habit('b')), { days: 1, latest: today });
  assert.equal(usage(habit('old')).days, 0);
  assert.equal(usage(habit('skipped')).days, 0);
  assert.equal(usage({ ...habit('passive'), habitType: 'day_counter' }).days, 0);
});
