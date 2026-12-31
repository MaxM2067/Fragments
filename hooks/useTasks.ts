import { useEffect, useState } from 'react';
import type { Task, TaskOccurrence, TaskRecords } from '../types';
import { getTaskOccurrence, emptyOccurrence, changeTaskProgress, taskProgressAtTime, syncTaskTimer } from '../utils/taskUtils';
import { getStorageValue, setStorageValue, STORAGE_KEYS } from '../utils/storage';
import { TIMER_MAX_DURATION_SECONDS } from '../constants';

export const useTasks = (today: string) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [records, setRecords] = useState<TaskRecords>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([getStorageValue<Task[]>(STORAGE_KEYS.tasks), getStorageValue<TaskRecords>(STORAGE_KEYS.taskRecords)])
      .then(([savedTasks, savedRecords]) => {
        if (cancelled) return;
        setTasks(Array.isArray(savedTasks) ? savedTasks : []);
        setRecords(savedRecords && typeof savedRecords === 'object' ? savedRecords : {});
        setLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    void Promise.all([setStorageValue(STORAGE_KEYS.tasks, tasks), setStorageValue(STORAGE_KEYS.taskRecords, records)]);
  }, [loaded, tasks, records]);

  const hasRunningTimer = Object.values(records).some(entries => Object.values(entries).some(p => p.timerStartedAt));

  // Running timers carry their start timestamp inside the occurrence, including across reloads.
  useEffect(() => {
    if (!loaded || !hasRunningTimer) return;
    const sync = () => setRecords((prev: TaskRecords) => {
      const now = Date.now();
      let next = prev;
      for (const task of tasks) for (const p of (Object.values(prev[task.id] || {}) as TaskOccurrence[])) {
        const updated = syncTaskTimer(task, p, today, now, TIMER_MAX_DURATION_SECONDS);
        if (updated === p) continue;
        if (next === prev) next = { ...prev };
        next[task.id] = { ...next[task.id], [p.dueDate]: updated };
      }
      return next;
    });
    sync();
    const interval = setInterval(sync, 1000);
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') sync(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', sync);
    window.addEventListener('pageshow', sync);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, [loaded, tasks, today, hasRunningTimer]);

  const mutate = (id: string, dueDate: string | undefined, change: (task: Task, p: TaskOccurrence) => TaskOccurrence) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    setRecords((prev: TaskRecords) => {
      const p = dueDate ? prev[id]?.[dueDate] || emptyOccurrence(task, dueDate) : getTaskOccurrence(task, prev, today);
      if (!p) return prev;
      const updated = change(task, p);
      if (updated === p) return prev;
      updated.updatedOn = today;
      updated.completedOn = updated.completed ? p.completedOn || today : undefined;
      const entries = { ...prev[id], [p.dueDate]: updated };
      if (updated.timerStartedAt) {
        for (const [date, other] of Object.entries(entries)) {
          if (date !== p.dueDate && other.timerStartedAt) entries[date] = { ...other, timerStartedAt: undefined };
        }
      }
      return { ...prev, [id]: entries };
    });
  };
  return {
    tasks, records, loaded,
    saveTask: (task: Task) => {
      setTasks((prev: Task[]) => prev.some(t => t.id === task.id) ? prev.map(t => t.id === task.id ? task : t) : [...prev, task]);
      setRecords((prev: TaskRecords) => {
        const entries = prev[task.id];
        if (!entries || !Object.values(entries).some(p => p.timerStartedAt)) return prev;
        return { ...prev, [task.id]: Object.fromEntries(Object.entries(entries).map(([date, p]) => [date, { ...p, timerStartedAt: undefined }])) };
      });
    },
    deleteTask: (id: string) => {
      setTasks((prev: Task[]) => prev.filter(t => t.id !== id));
      setRecords((prev: TaskRecords) => { const next = { ...prev }; delete next[id]; return next; });
    },
    increment: (id: string, dueDate?: string) => mutate(id, dueDate, (task, p) => ({ ...changeTaskProgress(task, p, 1), timerStartedAt: undefined })),
    decrement: (id: string, dueDate?: string) => mutate(id, dueDate, (task, p) => ({ ...changeTaskProgress(task, p, -1), timerStartedAt: undefined })),
    setTimerRunning: (id: string, dueDate: string, running: boolean) => mutate(id, dueDate, (task, p) => {
      if (running === !!p.timerStartedAt) return p;
      if (!p.timerStartedAt) return { ...p, timerStartedAt: Date.now() - p.elapsedTime * 1000 };
      const elapsed = Math.min(Math.floor((Date.now() - p.timerStartedAt) / 1000), TIMER_MAX_DURATION_SECONDS);
      return { ...taskProgressAtTime(task, p, elapsed), timerStartedAt: undefined };
    }),
  };
};
