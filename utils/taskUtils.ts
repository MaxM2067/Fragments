import type { DailyLog, Task, TaskOccurrence, TaskRecords, TaskSchedule, TaskPeriod, TaskPeriodRange, TaskPeriodEntry } from '../types';

export const is24HourTime = (value: string | undefined): value is string =>
  typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Format a clock draft while keeping the caret beside the digit being edited. */
export const formatTaskTimeInput = (raw: string, cursor = raw.length) => {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  const value = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
  const beforeCursor = Math.min(raw.slice(0, cursor).replace(/\D/g, '').length, digits.length);
  const caret = beforeCursor + (beforeCursor > 2 ? 1 : 0);
  return { value, caret };
};

/** Compare local clock values without applying the app or host timezone. Untimed tasks go last. */
export const compareTaskTimes = (a: Task, b: Task): number => {
  const minutes = (time: string | undefined) => is24HourTime(time)
    ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : 24 * 60;
  return minutes(a.schedule.startTime) - minutes(b.schedule.startTime);
};

/** Use the displayed occurrence date, so recurring tasks sort by their next due date. */
export const compareTaskDates = (a: Task, b: Task, entries: Record<string, TaskPeriodEntry>): number => {
  const dateA = entries[a.id]?.progress.dueDate || a.schedule.startDate;
  const dateB = entries[b.id]?.progress.dueDate || b.schedule.startDate;
  return dateA.localeCompare(dateB) || compareTaskTimes(a, b);
};

export const getTaskTimeLabel = (schedule: TaskSchedule): string | undefined => {
  if (!is24HourTime(schedule.startTime)) return undefined;
  if (!is24HourTime(schedule.endTime)) return schedule.startTime;
  return `${schedule.startTime}–${schedule.endTime}${schedule.endTime < schedule.startTime ? ' (+1 day)' : ''}`;
};

// Calendar arithmetic only: UTC components avoid DST and host-timezone shifts.
const calendarDate = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const dateKey = (value: Date) => `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
export const addCalendarDays = (value: string, days: number) => {
  const date = calendarDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKey(date);
};
export const weekdayOf = (value: string) => calendarDate(value).getUTCDay();

/** First scheduled date on or after `from`, retaining the original monthly anchor. */
export const nextTaskDate = (task: Task, from: string): string | null => {
  const { startDate, repeat, weekdays } = task.schedule;
  const candidate = from < startDate ? startDate : from;
  if (repeat === 'none') return candidate === startDate ? startDate : null;
  if (repeat === 'daily') return candidate;
  if (repeat === 'weekly') return addCalendarDays(candidate, (weekdayOf(startDate) - weekdayOf(candidate) + 7) % 7);
  if (repeat === 'custom') {
    for (let offset = 0; offset < 7; offset++) {
      const date = addCalendarDays(candidate, offset);
      if (weekdays.includes(weekdayOf(date))) return date;
    }
    return null;
  }
  const anchor = calendarDate(startDate).getUTCDate();
  const base = calendarDate(candidate);
  const inMonth = (offset: number) => {
    const first = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + offset, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    first.setUTCDate(Math.min(anchor, last));
    return dateKey(first);
  };
  const current = inMonth(0);
  return current >= candidate ? current : inMonth(1);
};

export const emptyOccurrence = (task: Task, dueDate: string): TaskOccurrence => ({
  habitId: task.id, dueDate, completed: false, completions: 0,
  elapsedTime: 0, stepsCompleted: 0, moneyEarned: 0,
});

const completedTaskOccurrences = (task: Task, records: TaskRecords, asOf: string) =>
  Object.values(records[task.id] || {}).filter(p => p.completed && p.completedOn && p.completedOn <= asOf)
    .sort((a, b) => b.completedOn!.localeCompare(a.completedOn!) || b.dueDate.localeCompare(a.dueDate));

/** Pending occurrence, including future dates. Late/early completion consumes that occurrence once. */
export const getNextTaskOccurrence = (task: Task, records: TaskRecords, asOf: string): TaskOccurrence | null => {
  const latest = completedTaskOccurrences(task, records, asOf)[0];
  if (latest && task.schedule.repeat === 'none') return null;
  const consumedThrough = latest && (latest.dueDate > latest.completedOn! ? latest.dueDate : latest.completedOn!);
  const next = nextTaskDate(task, consumedThrough ? addCalendarDays(consumedThrough, 1) : task.schedule.startDate);
  if (!next) return null;
  const saved = records[task.id]?.[next];
  // Historical views must not show progress or completion recorded after their date.
  if (!saved || (saved.completedOn && saved.completedOn > asOf) || (saved.updatedOn && saved.updatedOn > asOf)) return emptyOccurrence(task, next);
  return saved;
};

/** One visible occurrence per task. A late completion consumes the missed backlog. */
export const getTaskOccurrence = (task: Task, records: TaskRecords, today: string): TaskOccurrence | null => {
  const latest = completedTaskOccurrences(task, records, today)[0];
  if (latest?.completedOn === today) return latest;
  const next = getNextTaskOccurrence(task, records, today);
  return next && next.dueDate <= today ? next : null;
};

export const getTaskPeriodRange = (period: TaskPeriod, today: string, weekStart: 'monday' | 'sunday' = 'monday'): TaskPeriodRange | null => {
  if (period === 'all') return null;
  if (period === 'week') {
    const offset = (weekdayOf(today) - (weekStart === 'monday' ? 1 : 0) + 7) % 7;
    const start = addCalendarDays(today, -offset);
    return { start, end: addCalendarDays(start, 6) };
  }
  if (period === 'month') {
    const date = calendarDate(today);
    return { start: `${today.slice(0, 7)}-01`, end: dateKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))) };
  }
  const date = addCalendarDays(today, period === 'yesterday' ? -1 : period === 'tomorrow' ? 1 : 0);
  return { start: date, end: date };
};

/** A single representative per task: today/current progress, upcoming date, or period history. */
export const getTaskPeriodEntry = (task: Task, records: TaskRecords, range: TaskPeriodRange | null, today: string): TaskPeriodEntry | null => {
  if (!range) {
    const progress = getTaskOccurrence(task, records, today) || getNextTaskOccurrence(task, records, today) ||
      completedTaskOccurrences(task, records, today)[0] || emptyOccurrence(task, task.schedule.startDate);
    return { progress, displayDate: progress.completedOn || (progress.dueDate < today ? today : progress.dueDate) };
  }
  const referenceDate = today < range.start ? range.start : today > range.end ? range.end : today;
  const current = getTaskOccurrence(task, records, referenceDate);
  if (current) return { progress: current, displayDate: current.completedOn || referenceDate };
  const upcoming = getNextTaskOccurrence(task, records, referenceDate);
  if (upcoming && upcoming.dueDate <= range.end) return { progress: upcoming, displayDate: upcoming.dueDate < range.start ? range.start : upcoming.dueDate };
  const completed = completedTaskOccurrences(task, records, today).find(p =>
    (p.completedOn! >= range.start && p.completedOn! <= range.end) ||
    (p.completedOn! < p.dueDate && p.dueDate >= range.start && p.dueDate <= range.end)
  );
  return completed ? { progress: completed, displayDate: completed.dueDate >= range.start && completed.dueDate <= range.end ? completed.dueDate : completed.completedOn! } : null;
};

export const taskProgressAtTime = (task: Task, progress: TaskOccurrence, elapsedTime: number): TaskOccurrence => {
  const multi = task.stepType === 'multiple';
  const stepsCount = task.goal && task.stepValue ? Math.floor(task.goal / task.stepValue) : 0;
  const seconds = (multi ? task.stepValue || 1 : task.goal || task.oneTimeValue || 1) * 60;
  const steps = Math.floor(elapsedTime / seconds);
  const cycles = multi ? (stepsCount > 0 ? Math.floor(steps / stepsCount) : 0) : steps;
  return { ...progress, elapsedTime, stepsCompleted: multi ? steps : 0, completions: cycles * (task.rewardValue || 1), completed: cycles > 0 };
};

/** Reconcile a running timer with wall-clock time, including after the browser sleeps. */
export const syncTaskTimer = (task: Task, progress: TaskOccurrence, today: string, now: number, maxDuration: number): TaskOccurrence => {
  if (!progress.timerStartedAt) return progress;
  const elapsed = Math.min(Math.max(0, Math.floor((now - progress.timerStartedAt) / 1000)), maxDuration);
  const updated = taskProgressAtTime(task, progress, elapsed);
  updated.updatedOn = today;
  updated.completedOn = updated.completed ? progress.completedOn || today : undefined;
  // Reaching the goal changes completion status, not timer playback.
  if (elapsed >= maxDuration || (progress.completedOn && progress.completedOn < today)) updated.timerStartedAt = undefined;
  return updated.elapsedTime === progress.elapsedTime && updated.timerStartedAt === progress.timerStartedAt &&
    updated.completed === progress.completed && updated.completedOn === progress.completedOn &&
    updated.completions === progress.completions && updated.stepsCompleted === progress.stepsCompleted ? progress : updated;
};

export const changeTaskProgress = (task: Task, progress: TaskOccurrence, delta: 1 | -1): TaskOccurrence => {
  if (task.goalFormat === 'min') {
    const seconds = (task.stepType === 'multiple' ? task.stepValue || 1 : task.goal || task.oneTimeValue || 1) * 60;
    return taskProgressAtTime(task, progress, Math.max(0, progress.elapsedTime + delta * seconds));
  }
  const multi = task.stepType === 'multiple';
  const steps = Math.max(0, progress.stepsCompleted + delta);
  const stepCount = task.goal && task.stepValue ? Math.floor(task.goal / task.stepValue) : 0;
  if (task.goalFormat === '$') {
    const money = Math.max(0, Math.round((progress.moneyEarned + delta * (task.stepValue || 1)) * 100) / 100);
    return { ...progress, stepsCompleted: multi ? steps : 0, moneyEarned: money, completed: multi ? stepCount > 0 && steps >= stepCount : money > 0 };
  }
  const cycles = multi ? (stepCount > 0 ? Math.floor(steps / stepCount) : 0) : Math.max(0, progress.completions / (task.rewardValue || 1) + delta);
  return { ...progress, stepsCompleted: multi ? steps : 0, completions: cycles * (task.rewardValue || 1), completed: cycles > 0 };
};

export const taskRecordsToLogs = (records: TaskRecords): Record<string, DailyLog> => {
  const logs: Record<string, DailyLog> = {};
  for (const entries of Object.values(records)) {
    for (const p of Object.values(entries)) {
      const date = p.completedOn || p.updatedOn || p.dueDate;
      const log = logs[date] || (logs[date] = { date, mood: 0, progress: {} });
      log.progress[p.habitId] = p;
    }
  }
  return logs;
};
