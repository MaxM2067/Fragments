import assert from 'node:assert/strict';
import test from 'node:test';
import type { DailyLog, Habit } from '../types';
import { creditedTenths, revalueHabitHistory, updateHabitLog } from './habitRewards.ts';

test('ten check-ins earn one fragment on the threshold day, independently for each habit', () => {
  let logs: Record<string, DailyLog> = {};
  for (let i = 1; i <= 10; i++) {
    const date = i < 10 ? '2026-12-31' : '2027-01-01';
    const earned = creditedTenths(logs[date]?.progress.a) + 1;
    logs = updateHabitLog(logs, date, 'a', { completions: earned / 10, completed: true });
    assert.equal(logs[date].progress.a.completions, i === 10 ? 1 : 0);
  }
  logs = updateHabitLog(logs, '2026-12-31', 'b', { completions: 0.9 });
  assert.equal(logs['2026-12-31'].progress.b.completions, 0);

  logs = updateHabitLog(JSON.parse(JSON.stringify(logs)), '2026-12-31', 'a', { completions: 0.8 });
  assert.equal(logs['2027-01-01'].progress.a.completions, 0);
  logs = updateHabitLog(logs, '2027-01-01', 'a', { completions: 0.2 });
  assert.equal(logs['2027-01-01'].progress.a.completions, 1);
});

test('repeated timer updates are idempotent and whole rewards in older logs are preserved', () => {
  const date = '2026-12-20';
  let logs = updateHabitLog({}, date, 'a', { completions: 3 });
  delete logs[date].progress.a.rewardTenths;
  assert.equal(creditedTenths(logs[date].progress.a), 30);
  for (const value of [3.2, 3.2, 4.2, 4.2, 3.2]) {
    logs = updateHabitLog(logs, date, 'a', { completions: value });
    assert.equal(logs[date].progress.a.completions, Math.floor(value));
  }
});

const habit: Habit = { id: 'a', name: 'Walk', categoryId: 'outdoors', icon: 'walk',
  repetition: 'daily', timeOfDay: 'anytime', createdAt: 0, rewardValue: 1 };

test('reprices legacy history in calendar order and preserves other habits and progress', () => {
  let logs = updateHabitLog({}, '2027-01-01', 'a', { completions: 3, completed: true });
  logs = updateHabitLog(logs, '2026-12-31', 'a', { completions: 9, completed: true, stepsCompleted: 18 });
  logs = updateHabitLog(logs, '2026-12-31', 'b', { completions: 5 });
  delete logs['2026-12-31'].progress.a.rewardTenths;

  const small = { ...habit, rewardValue: 0.1 };
  const next = revalueHabitHistory(logs, habit, small);
  assert.equal(next['2026-12-31'].progress.a.completions, 0);
  assert.equal(next['2027-01-01'].progress.a.completions, 1);
  assert.equal(next['2026-12-31'].progress.a.stepsCompleted, 18);
  assert.equal(next['2026-12-31'].progress.a.completed, true);
  assert.equal(next['2026-12-31'].progress.b, logs['2026-12-31'].progress.b);
  assert.equal(logs['2026-12-31'].progress.a.completions, 9);

  const more = updateHabitLog(next, '2027-01-01', 'a', { completions: 0.4 }, 0.1);
  const restored = revalueHabitHistory(more, small, habit);
  assert.equal(restored['2026-12-31'].progress.a.completions, 9);
  assert.equal(restored['2027-01-01'].progress.a.completions, 4);
  assert.equal(revalueHabitHistory(next, small, { ...small, name: 'Jog' }), next);
});

test('day counter rewards can be repriced after being set to zero', () => {
  const counter: Habit = { ...habit, habitType: 'day_counter', dayCounterFragValue: 2 };
  const disabled = { ...counter, dayCounterFragValue: 0 };
  const logs = updateHabitLog({}, '2026-12-20', 'a', { completions: 10 });
  const zero = revalueHabitHistory(logs, counter, disabled);
  const next = revalueHabitHistory(zero, disabled, { ...counter, dayCounterFragValue: 0.2 });
  assert.equal(next['2026-12-20'].progress.a.completions, 1);
});
