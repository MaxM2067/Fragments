import test from 'node:test';
import assert from 'node:assert/strict';
import type { Task, TaskRecords } from '../types';
import { nextTaskDate, getTaskOccurrence, emptyOccurrence, changeTaskProgress, taskProgressAtTime, taskRecordsToLogs } from './taskUtils.ts';

const task = (repeat: Task['schedule']['repeat'] = 'none', startDate = '2026-12-16'): Task => ({
  id: 'task-one', name: 'Test task', categoryId: '', icon: 'check', repetition: 'daily',
  timeOfDay: 'morning', createdAt: 0, goalFormat: 'times', rewardValue: 1,
  schedule: { startDate, repeat, weekdays: [1, 3, 5] },
});
const complete = (t: Task, dueDate: string, completedOn: string): TaskRecords => ({
  [t.id]: { [dueDate]: { ...emptyOccurrence(t, dueDate), completed: true, completions: 1, completedOn } },
});

test('one-time task is hidden before its date and remains overdue', () => {
  const t = task();
  assert.equal(getTaskOccurrence(t, {}, '2026-12-15'), null);
  assert.equal(getTaskOccurrence(t, {}, '2027-01-02')?.dueDate, '2026-12-16');
});
test('one-time completion stays today, disappears tomorrow, supports undo', () => {
  const t = task(); const r = complete(t, '2026-12-16', '2026-12-20');
  assert.equal(getTaskOccurrence(t, r, '2026-12-20')?.completed, true);
  assert.equal(getTaskOccurrence(t, r, '2026-12-21'), null);
  r[t.id]['2026-12-16'] = { ...r[t.id]['2026-12-16'], completed: false, completedOn: undefined };
  assert.equal(getTaskOccurrence(t, r, '2026-12-20')?.completed, false);
});
test('daily recurrence skips the missed backlog after late completion', () => {
  const t = task('daily'); const r = complete(t, '2026-12-16', '2026-12-20');
  assert.equal(getTaskOccurrence(t, r, '2026-12-20')?.dueDate, '2026-12-16');
  assert.equal(getTaskOccurrence(t, r, '2026-12-21')?.dueDate, '2026-12-21');
  assert.equal(getTaskOccurrence(t, r, '2027-02-01')?.dueDate, '2026-12-21');
});
test('weekly recurrence anchors to selected weekday, not completion day', () => {
  const t = task('weekly'); const r = complete(t, '2026-12-16', '2026-12-24');
  assert.equal(getTaskOccurrence(t, r, '2026-12-25'), null);
  assert.equal(getTaskOccurrence(t, r, '2026-12-30')?.dueDate, '2026-12-30');
});
test('monthly recurrence clamps and restores the original day after February', () => {
  const t = task('monthly', '2027-01-31');
  assert.equal(nextTaskDate(t, '2027-02-01'), '2027-02-28');
  assert.equal(nextTaskDate(t, '2027-03-01'), '2027-03-31');
  assert.equal(nextTaskDate(t, '2027-04-01'), '2027-04-30');
  assert.equal(nextTaskDate(t, '2028-02-01'), '2028-02-29');
  assert.equal(nextTaskDate(t, '2027-12-31'), '2027-12-31');
  assert.equal(nextTaskDate(t, '2028-01-01'), '2028-01-31');
});
test('custom weekdays honor the start date and any selected day', () => {
  const t = task('custom', '2026-12-17'); // Thursday
  assert.equal(nextTaskDate(t, '2026-12-01'), '2026-12-18');
  assert.equal(nextTaskDate(t, '2026-12-19'), '2026-12-21');
  assert.equal(nextTaskDate(t, '2026-12-23'), '2026-12-23');
  t.schedule.weekdays = [];
  assert.equal(nextTaskDate(t, '2026-12-19'), null);
});
test('partial progress stays attached to its overdue occurrence', () => {
  const t = task('daily'); const p = { ...emptyOccurrence(t, '2026-12-16'), stepsCompleted: 2 };
  const r = { [t.id]: { [p.dueDate]: p } };
  assert.equal(getTaskOccurrence(t, r, '2026-12-20'), p);
});
test('multiple steps use complete floor cycles and support undo', () => {
  const t = { ...task(), goal: 25, stepValue: 4, stepType: 'multiple' as const, rewardValue: 2 };
  let p = emptyOccurrence(t, t.schedule.startDate);
  for (let i = 0; i < 5; i++) p = changeTaskProgress(t, p, 1);
  assert.equal(p.completed, false); assert.equal(p.completions, 0);
  p = changeTaskProgress(t, p, 1);
  assert.equal(p.completed, true); assert.equal(p.completions, 2);
  p = changeTaskProgress(t, p, -1);
  assert.equal(p.completed, false); assert.equal(p.completions, 0);
});
test('minutes support timer, manual progress, fallback and undo', () => {
  const t = { ...task(), goalFormat: 'min' as const, goal: 10 };
  const p = emptyOccurrence(t, t.schedule.startDate);
  assert.equal(taskProgressAtTime(t, p, 599).completed, false);
  assert.equal(taskProgressAtTime(t, p, 600).completed, true);
  assert.equal(changeTaskProgress(t, p, 1).elapsedTime, 600);
  assert.equal(changeTaskProgress(t, changeTaskProgress(t, p, 1), -1).completed, false);
  assert.equal(changeTaskProgress({ ...t, goal: undefined }, p, 1).completed, true);
});
test('money goals retain decimal precision and multi-step completion rules', () => {
  const t = { ...task(), goalFormat: '$' as const, stepValue: 0.1 };
  let p = emptyOccurrence(t, t.schedule.startDate);
  for (let i = 0; i < 3; i++) p = changeTaskProgress(t, p, 1);
  assert.equal(p.moneyEarned, 0.3);
  for (let i = 0; i < 3; i++) p = changeTaskProgress(t, p, -1);
  assert.equal(p.moneyEarned, 0); assert.equal(p.completed, false);
});
test('task detail history uses actual completion date', () => {
  const t = task(); const logs = taskRecordsToLogs(complete(t, '2026-12-16', '2026-12-20'));
  assert.equal(logs['2026-12-16'], undefined);
  assert.equal(logs['2026-12-20'].progress[t.id].completed, true);
});
