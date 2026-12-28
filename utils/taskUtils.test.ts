import test from 'node:test';
import assert from 'node:assert/strict';
import type { Task, TaskRecords } from '../types';
import { nextTaskDate, getTaskOccurrence, emptyOccurrence, changeTaskProgress, taskProgressAtTime, syncTaskTimer, taskRecordsToLogs, compareTaskTimes, compareTaskDates, getTaskTimeLabel, is24HourTime, formatTaskTimeInput, getTaskPeriodRange, getTaskPeriodEntry, getNextTaskOccurrence } from './taskUtils.ts';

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

test('local 24-hour time accepts midnight and late evening and rejects AM/PM or invalid values', () => {
  for (const time of ['00:00', '09:05', '12:55', '23:59']) assert.equal(is24HourTime(time), true);
  for (const time of [undefined, '', '9:05', '24:00', '12:60', '12:55 PM', '12:55:00']) assert.equal(is24HourTime(time), false);
});
test('task time labels preserve the device clock and both interval endpoints', () => {
  const schedule = task().schedule;
  assert.equal(getTaskTimeLabel(schedule), undefined);
  assert.equal(getTaskTimeLabel({ ...schedule, startTime: '12:55' }), '12:55');
  assert.equal(getTaskTimeLabel({ ...schedule, startTime: '12:55', endTime: '14:10' }), '12:55–14:10');
  assert.equal(getTaskTimeLabel({ ...schedule, startTime: '23:30', endTime: '00:15' }), '23:30–00:15 (+1 day)');
});
test('time sorting uses interval start, places untimed tasks last, and preserves ties', () => {
  const at = (name: string, startTime?: string, endTime?: string): Task => ({ ...task(), name, schedule: { ...task().schedule, startTime, endTime } });
  const list = [at('Untimed A'), at('Afternoon', '12:55'), at('Early range', '08:00', '18:00'), at('Midnight', '00:00'), at('Same time', '08:00'), at('Untimed B')];
  assert.deepEqual([...list].sort(compareTaskTimes).map(t => t.name), ['Midnight', 'Early range', 'Same time', 'Afternoon', 'Untimed A', 'Untimed B']);
  assert.equal(list[0].name, 'Untimed A');
});
test('precise clock time is independent of day group and repeat calendar', () => {
  const original = task('weekly');
  const timed: Task = { ...original, timeOfDay: 'evening', schedule: { ...original.schedule, startTime: '12:55', endTime: '13:10' } };
  assert.equal(nextTaskDate(timed, '2026-12-17'), nextTaskDate(original, '2026-12-17'));
  assert.equal(timed.timeOfDay, 'evening');
  assert.equal(getTaskOccurrence(timed, {}, '2026-12-16')?.dueDate, '2026-12-16');
});

test('clock input inserts a colon while typing and accepts pasted formatted times', () => {
  for (const [raw, expected] of [['', ''], ['1', '1'], ['12', '12'], ['125', '12:5'], ['1255', '12:55'], ['12:55', '12:55'], ['0000', '00:00'], ['2359', '23:59']]) {
    assert.equal(formatTaskTimeInput(raw).value, expected);
  }
});
test('clock editing keeps the caret beside edits and allows deleting the separator', () => {
  assert.deepEqual(formatTaskTimeInput('1255', 2), { value: '12:55', caret: 2 });
  assert.deepEqual(formatTaskTimeInput('12:5', 4), { value: '12:5', caret: 4 });
  assert.deepEqual(formatTaskTimeInput('1:55', 1), { value: '15:5', caret: 1 });
  assert.equal(formatTaskTimeInput('12:').value, '12');
  assert.equal(formatTaskTimeInput('12:551').value, '12:55');
  assert.equal(is24HourTime(formatTaskTimeInput('2460').value), false);
});


test('period ranges handle calendar weeks, week-start preference and year boundaries', () => {
  assert.deepEqual(getTaskPeriodRange('yesterday', '2027-01-01'), { start: '2026-12-31', end: '2026-12-31' });
  assert.deepEqual(getTaskPeriodRange('tomorrow', '2026-12-31'), { start: '2027-01-01', end: '2027-01-01' });
  assert.deepEqual(getTaskPeriodRange('today', '2026-12-16'), { start: '2026-12-16', end: '2026-12-16' });
  assert.deepEqual(getTaskPeriodRange('week', '2026-12-16'), { start: '2026-12-14', end: '2026-12-20' });
  assert.deepEqual(getTaskPeriodRange('week', '2026-12-20', 'sunday'), { start: '2026-12-20', end: '2026-12-26' });
  assert.deepEqual(getTaskPeriodRange('week', '2027-01-01'), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(getTaskPeriodRange('month', '2028-02-16'), { start: '2028-02-01', end: '2028-02-29' });
});

test('date filters include future one-time tasks only in relevant periods', () => {
  const t = task('none', '2026-12-18');
  assert.equal(getTaskPeriodEntry(t, {}, getTaskPeriodRange('today', '2026-12-16'), '2026-12-16'), null);
  assert.equal(getTaskPeriodEntry(t, {}, getTaskPeriodRange('tomorrow', '2026-12-16'), '2026-12-16'), null);
  assert.equal(getTaskPeriodEntry(t, {}, getTaskPeriodRange('week', '2026-12-16'), '2026-12-16')?.displayDate, '2026-12-18');
  assert.equal(getTaskPeriodEntry(task('none', '2027-01-01'), {}, getTaskPeriodRange('month', '2026-12-16'), '2026-12-16'), null);
});

test('one-time task carries indefinitely while retaining its original record and progress', () => {
  const t = task('none', '2026-11-20');
  const p = { ...emptyOccurrence(t, '2026-11-20'), stepsCompleted: 2, updatedOn: '2026-11-20' };
  const r = { [t.id]: { [p.dueDate]: p } };
  for (const period of ['yesterday', 'today', 'tomorrow', 'week', 'month'] as const) {
    const range = getTaskPeriodRange(period, '2026-12-16');
    const entry = getTaskPeriodEntry(t, r, range, '2026-12-16');
    assert.ok(entry);
    assert.ok(entry.displayDate >= range.start && entry.displayDate <= range.end);
    assert.equal(entry.progress, p);
    assert.equal(entry.progress.dueDate, '2026-11-20');
  }
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('today', '2027-06-01'), '2027-06-01')?.displayDate, '2027-06-01');
});

test('completed one-time task stops carrying to tomorrow and retains period history', () => {
  const t = task('none', '2026-12-01'); const r = complete(t, '2026-12-01', '2026-12-15');
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('today', '2026-12-16'), '2026-12-16'), null);
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('tomorrow', '2026-12-16'), '2026-12-16'), null);
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('week', '2026-12-16'), '2026-12-16')?.progress.completedOn, '2026-12-15');
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('yesterday', '2026-12-16'), '2026-12-16')?.progress.completed, true);
});

test('historical view does not leak a completion or progress entered today', () => {
  const t = task('daily', '2026-12-01'); const r = complete(t, '2026-12-01', '2026-12-16');
  const entry = getTaskPeriodEntry(t, r, getTaskPeriodRange('yesterday', '2026-12-16'), '2026-12-16');
  assert.equal(entry?.progress.completed, false);
  assert.equal(entry?.progress.completions, 0);
  r[t.id]['2026-12-01'] = { ...emptyOccurrence(t, '2026-12-01'), stepsCompleted: 3, updatedOn: '2026-12-16' };
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('yesterday', '2026-12-16'), '2026-12-16')?.progress.stepsCompleted, 0);
});

test('recurring task has one representative in month and another upcoming occurrence tomorrow', () => {
  const t = task('daily'); const r = complete(t, '2026-12-16', '2026-12-16');
  const monthEntry = getTaskPeriodEntry(t, r, getTaskPeriodRange('month', '2026-12-16'), '2026-12-16');
  assert.equal(monthEntry?.progress.completed, true);
  const tomorrow = getTaskPeriodEntry(t, r, getTaskPeriodRange('tomorrow', '2026-12-16'), '2026-12-16');
  assert.equal(tomorrow?.progress.dueDate, '2026-12-17');
  assert.equal(tomorrow?.progress.completed, false);
});

test('custom and monthly schedules are projected into the selected period', () => {
  const custom = task('custom', '2026-12-17'); // Friday is next eligible date.
  assert.equal(getTaskPeriodEntry(custom, {}, getTaskPeriodRange('tomorrow', '2026-12-16'), '2026-12-16'), null);
  assert.equal(getTaskPeriodEntry(custom, {}, getTaskPeriodRange('week', '2026-12-16'), '2026-12-16')?.progress.dueDate, '2026-12-18');
  const monthly = task('monthly', '2027-01-31'); const r = complete(monthly, '2027-01-31', '2027-01-31');
  assert.equal(getTaskPeriodEntry(monthly, r, getTaskPeriodRange('month', '2027-02-16'), '2027-02-16')?.progress.dueDate, '2027-02-28');
});

test('early completion consumes the selected future occurrence, not today’s record', () => {
  const t = task('daily'); const r = complete(t, '2026-12-16', '2026-12-16');
  r[t.id]['2026-12-17'] = { ...emptyOccurrence(t, '2026-12-17'), completed: true, completions: 1, completedOn: '2026-12-16' };
  assert.equal(getNextTaskOccurrence(t, r, '2026-12-16')?.dueDate, '2026-12-18');
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('tomorrow', '2026-12-16'), '2026-12-16')?.progress.dueDate, '2026-12-17');
  assert.equal(getTaskPeriodEntry(t, r, getTaskPeriodRange('tomorrow', '2026-12-16'), '2026-12-16')?.progress.completed, true);
  assert.equal(r[t.id]['2026-12-16'].completions, 1);
});


test('All has no date bounds and includes distant future and completed tasks', () => {
  const range = getTaskPeriodRange('all', '2026-12-16');
  assert.equal(range, null);
  const future = task('none', '2030-07-15');
  assert.equal(getTaskPeriodEntry(future, {}, range, '2026-12-16')?.progress.dueDate, '2030-07-15');
  const past = task('none', '2026-01-01'); const records = complete(past, '2026-01-01', '2026-01-02');
  assert.equal(getTaskPeriodEntry(past, records, range, '2026-12-16')?.progress.completed, true);
  assert.equal(getTaskPeriodEntry(past, records, range, '2026-12-16')?.progress.completedOn, '2026-01-02');
});
test('All shows one next occurrence for recurring tasks and retains overdue progress', () => {
  const recurring = task('monthly', '2027-02-28');
  const entry = getTaskPeriodEntry(recurring, {}, null, '2026-12-16');
  assert.equal(entry?.progress.dueDate, '2027-02-28');
  const overdue = task('none', '2026-01-01');
  const progress = { ...emptyOccurrence(overdue, '2026-01-01'), stepsCompleted: 2 };
  const carried = getTaskPeriodEntry(overdue, { [overdue.id]: { [progress.dueDate]: progress } }, null, '2026-12-16');
  assert.equal(carried?.progress, progress);
  assert.equal(carried?.displayDate, '2026-12-16');
});


test('All chronology prioritizes occurrence date over clock time and day-period group', () => {
  const make = (id: string, date: string, time?: string): Task => ({ ...task('none', date), id, schedule: { ...task('none', date).schedule, startTime: time } });
  const list = [make('Next month morning', '2027-01-02', '06:00'), { ...make('Today evening', '2026-12-16', '23:00'), timeOfDay: 'evening' as const }, make('Overdue', '2026-12-01'), make('Today morning', '2026-12-16', '08:00'), make('Today untimed', '2026-12-16'), make('Today same time', '2026-12-16', '08:00')];
  const entries = Object.fromEntries(list.map(t => [t.id, getTaskPeriodEntry(t, {}, null, '2026-12-16')!]));
  assert.deepEqual([...list].sort((a, b) => compareTaskDates(a, b, entries)).map(t => t.id), ['Overdue', 'Today morning', 'Today same time', 'Today evening', 'Today untimed', 'Next month morning']);
});
test('All chronology uses next recurring occurrence rather than the schedule start', () => {
  const repeating = { ...task('monthly', '2026-01-15'), id: 'Monthly' };
  const once = { ...task('none', '2026-12-20'), id: 'One-time' };
  const records = complete(repeating, '2026-12-15', '2026-12-15');
  const entries = Object.fromEntries([repeating, once].map(t => [t.id, getTaskPeriodEntry(t, records, null, '2026-12-16')!]));
  assert.equal(entries[repeating.id].progress.dueDate, '2027-01-15');
  assert.ok(compareTaskDates(once, repeating, entries) < 0);
});


test('task timer continues past its goal regardless of Keep in list setting', () => {
  const today = '2026-12-16';
  const startedAt = 1000000;
  for (const keepInListWhenDone of [false, true]) {
    const t = { ...task(), goalFormat: 'min' as const, goal: 15, keepInListWhenDone };
    const starting = { ...emptyOccurrence(t, today), timerStartedAt: startedAt };
    const before = syncTaskTimer(t, starting, today, startedAt + 899000, 7200);
    assert.equal(before.completed, false);
    const atGoal = syncTaskTimer(t, before, today, startedAt + 900000, 7200);
    assert.equal(atGoal.completed, true);
    assert.equal(atGoal.completedOn, today);
    assert.equal(atGoal.timerStartedAt, startedAt);
    // First callback may arrive late after the screen was locked or page was reloaded.
    const afterSleep = syncTaskTimer(t, starting, today, startedAt + 1140000, 7200);
    assert.equal(afterSleep.elapsedTime, 1140);
    assert.equal(afterSleep.completed, true);
    assert.equal(afterSleep.timerStartedAt, startedAt);
    const later = syncTaskTimer(t, afterSleep, today, startedAt + 3240000, 7200);
    assert.equal(later.elapsedTime, 3240);
    assert.equal(later.completions, 3);
    assert.equal(later.timerStartedAt, startedAt);
    assert.equal(syncTaskTimer(t, later, today, startedAt + 3240000, 7200), later);
    const capped = syncTaskTimer(t, later, today, startedAt + 8000000, 7200);
    assert.equal(capped.elapsedTime, 7200);
    assert.equal(capped.timerStartedAt, undefined);
    assert.equal(syncTaskTimer(t, capped, today, startedAt + 9000000, 7200), capped);
  }
});
