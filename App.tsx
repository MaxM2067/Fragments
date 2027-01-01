
import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { ViewState, Habit, Category, DailyLog, DailyProgress, Task, HabitTimerEntry } from './types';
import { DEFAULT_CATEGORIES, TIMER_MAX_DURATION_SECONDS } from './constants';
import { creditedTenths, revalueHabitHistory, updateHabitLog } from './utils/habitRewards';
import HabitActions from './components/HabitActions';
import HabitList from './components/HabitList';
import Settings, { type Theme } from './components/Settings';
import HabitForm from './components/HabitForm';
import BottomNav from './components/BottomNav';
import TimerPlayer from './components/TimerPlayer';
import Tasks from './components/Tasks';
import TaskForm from './components/TaskForm';
import { useTasks } from './hooks/useTasks';
import { useIntervalSpeech } from './hooks/useIntervalSpeech';
import { getHabitIntervalDuration, nextIntervalEnd, timerGoalSeconds } from './utils/intervalTimer';
import { DEFAULT_INTERVAL_SPEECH, normalizeIntervalSpeech } from './utils/intervalVoices';
import type { IntervalSpeechSettings } from './utils/intervalVoices';
import { taskRecordsToLogs } from './utils/taskUtils';
import { getTodayInTimezone } from './utils/dateUtils';
import { cleanHistoricalNotes, getStorageValue, migrateLocalStorageToIndexedDb, setStorageValue, setStorageValues, STORAGE_KEYS } from './utils/storage';

const Statistics = lazy(() => import('./components/Statistics'));
const HabitDetail = lazy(() => import('./components/HabitDetail'));

type SelectedTimer = { kind: 'habit'; id: string } | { kind: 'task'; id: string; dueDate: string };

const App: React.FC = () => {
  const [theme, setTheme] = useState<Theme>(() => {
    const current = document.documentElement.dataset.theme;
    return current === 'dark' || current === 'graphite' ? current : 'light';
  });
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    const chromeColor = getComputedStyle(root).getPropertyValue('--color-workspace').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', chromeColor);
  }, [theme]);

  const changeTheme = (nextTheme: Theme) => {
    setTheme(nextTheme);
    try { localStorage.setItem('fragments_theme', nextTheme); }
    catch { /* The selection still applies for this session. */ }
  };

  const [view, setView] = useState<ViewState>('habits');
  const [habits, setHabits] = useState<Habit[]>([]);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [viewingHabitId, setViewingHabitId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [userTimezone, setUserTimezone] = useState<string>(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [showFrequentHabits, setShowFrequentHabits] = useState(true);
  const [userWeekStart, setUserWeekStart] = useState<'monday' | 'sunday'>('monday');
  const [intervalSpeech, setIntervalSpeech] = useState<IntervalSpeechSettings>(DEFAULT_INTERVAL_SPEECH);
  const [logs, setLogs] = useState<Record<string, DailyLog>>({});
  const [today, setToday] = useState(() => getTodayInTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone));
  const [isHydrated, setIsHydrated] = useState(false);
  const [taskCategories, setTaskCategories] = useState<Category[]>([]);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [viewingTask, setViewingTask] = useState<{ id: string; dueDate: string; readOnly: boolean } | null>(null);
  const [selectedTimer, setSelectedTimer] = useState<SelectedTimer | null>(null);
  const taskState = useTasks(today);
  const taskLogs = useMemo(() => taskRecordsToLogs(taskState.records), [taskState.records]);


  // Timestamp-based active timers: { habitId: { startedAt: ms, accumulatedTime: seconds } }
  type TimerEntry = HabitTimerEntry;
  const [activeTimers, setActiveTimers] = useState<Record<string, TimerEntry>>({});
  const activeTimersRef = useRef<Record<string, TimerEntry>>(activeTimers);
  const { announce, stopSpeech, pauseSpeech, stopAllSpeech, releasePausedMedia, audioStatuses, playMedia, getMediaElapsed, getResumeElapsed, retryAudio } = useIntervalSpeech(habits, activeTimers, intervalSpeech);
  const mediaTimerActions = useRef({ play: (_id: string) => {}, pause: (_id: string) => {} });

  const taskMediaAction = useRef((_id: string, _date: string, _running: boolean) => {});
  const taskMediaTarget = useRef<{ id: string; dueDate: string } | null>(null);

  // Derive activeHabitIds set for child components
  const activeHabitIds = useMemo(() => new Set(Object.keys(activeTimers)), [activeTimers]);

  // Compute real elapsed time for a timer from timestamps
  const computeElapsedTime = useCallback((id: string, timer: TimerEntry, now = Date.now()): number => {
    const mediaElapsed = getMediaElapsed(id);
    if (mediaElapsed !== undefined) return mediaElapsed;
    const sessionSeconds = (now - timer.startedAt) / 1000;
    return Math.min(
      Math.floor(timer.accumulatedTime + Math.max(0, sessionSeconds)),
      timer.endElapsed ?? TIMER_MAX_DURATION_SECONDS
    );
  }, [getMediaElapsed]);

  const replaceActiveTimers = useCallback((timers: Record<string, TimerEntry>) => {
    activeTimersRef.current = timers;
    setActiveTimers(timers);
  }, []);

  // Helper to calculate progress updates for timer-based habits
  const getProgressUpdateForTimer = useCallback((habitId: string, elapsed: number) => {
    const habit = habits.find(h => h.id === habitId);
    const intervalDuration = getHabitIntervalDuration(habit);
    if (intervalDuration) {
      const completions = Math.floor(elapsed / intervalDuration) * (habit.rewardValue || 1);
      return { elapsedTime: elapsed, completions, completed: completions > 0 };
    }
    if (!habit || habit.goalFormat !== 'min') return { elapsedTime: elapsed };

    const isMultiStep = habit.stepType === 'multiple';
    if (isMultiStep) {
      const stepSecs = (habit.stepValue || 1) * 60;
      const stepsCount = habit.goal && habit.stepValue ? Math.floor(habit.goal / habit.stepValue) : 0;
      const newSteps = Math.floor(elapsed / stepSecs);
      const cyclesCompleted = stepsCount > 0 ? Math.floor(newSteps / stepsCount) : 0;
      const reward = habit.rewardValue || 1;
      return {
        elapsedTime: elapsed,
        stepsCompleted: newSteps,
        completions: cyclesCompleted * reward,
        completed: stepsCount > 0 && newSteps >= stepsCount
      };
    } else {
      const goalMins = habit.goal || habit.oneTimeValue || 0;
      const reward = habit.rewardValue || 1;
      if (goalMins > 0) {
        const comps = Math.floor(elapsed / (goalMins * 60)) * reward;
        return {
          elapsedTime: elapsed,
          completions: comps,
          completed: comps > 0
        };
      }
    }
    return { elapsedTime: elapsed };
  }, [habits]);

  // Sync elapsed time from active timers into logs
  const syncTimersToLogs = useCallback((timers: Record<string, TimerEntry>, now = Date.now(),
    elapsedById = Object.fromEntries(Object.entries(timers).map(([id, timer]) => [id, computeElapsedTime(id, timer, now)]))) => {
    if (Object.keys(timers).length === 0) return;
    setLogs(prev => {
      const currentDate = getTodayInTimezone(userTimezone);
      let next = prev;
      for (const [id, timer] of Object.entries(timers)) {
        const date = timer.date || currentDate;
        const habit = habits.find(item => item.id === id);
        next = updateHabitLog(next, date, id, getProgressUpdateForTimer(id, elapsedById[id]), habit?.rewardValue || 1);
      }
      return next;
    });
  }, [computeElapsedTime, getProgressUpdateForTimer, habits, userTimezone]);

  const stopTimer = useCallback((habitId: string, retainMedia = false) => {
    const timer = activeTimersRef.current[habitId];
    if (timer) syncTimersToLogs({ [habitId]: timer });
    if (retainMedia) pauseSpeech(habitId);
    else stopSpeech(habitId);
    if (!timer) return;
    const { [habitId]: _, ...rest } = activeTimersRef.current;
    replaceActiveTimers(rest);
  }, [replaceActiveTimers, pauseSpeech, stopSpeech, syncTimersToLogs]);

  // Hydrate persisted app state and migrate legacy localStorage data on first load.
  useEffect(() => {
    let isCancelled = false;
    const hydrateState = async () => {
      await migrateLocalStorageToIndexedDb();
      await cleanHistoricalNotes();
      const [savedHabits, savedCategories, savedLogs, savedTimezone, savedWeekStart, savedTimers, savedTaskCategories, savedIntervalSpeech, savedShowFrequentHabits] = await Promise.all([
        getStorageValue<Habit[]>(STORAGE_KEYS.habits),
        getStorageValue<Category[]>(STORAGE_KEYS.categories),
        getStorageValue<Record<string, DailyLog>>(STORAGE_KEYS.logs),
        getStorageValue<string>(STORAGE_KEYS.timezone),
        getStorageValue<'monday' | 'sunday'>(STORAGE_KEYS.weekStart),
        getStorageValue<Record<string, TimerEntry>>(STORAGE_KEYS.activeTimers),
        getStorageValue<Category[]>(STORAGE_KEYS.taskCategories),
        getStorageValue<IntervalSpeechSettings>(STORAGE_KEYS.intervalSpeech),
        getStorageValue<boolean>(STORAGE_KEYS.showFrequentHabits),
      ]);

      if (isCancelled) return;

      const resolvedTimezone = typeof savedTimezone === 'string'
        ? savedTimezone
        : Intl.DateTimeFormat().resolvedOptions().timeZone;
      const resolvedWeekStart = savedWeekStart === 'sunday' ? 'sunday' : 'monday';

      setHabits(Array.isArray(savedHabits) ? savedHabits : []);
      setCategories(Array.isArray(savedCategories) ? savedCategories : DEFAULT_CATEGORIES);
      setTaskCategories(Array.isArray(savedTaskCategories) ? savedTaskCategories : []);
      setLogs(savedLogs && typeof savedLogs === 'object' ? savedLogs : {});
      setUserTimezone(resolvedTimezone);
      setShowFrequentHabits(savedShowFrequentHabits !== false);
      setUserWeekStart(resolvedWeekStart);
      setIntervalSpeech(normalizeIntervalSpeech(savedIntervalSpeech));
      setToday(getTodayInTimezone(resolvedTimezone));

      const activeCandidates = savedTimers && typeof savedTimers === 'object' ? savedTimers : {};
      const stillActive: Record<string, TimerEntry> = {};
      for (const [id, timer] of Object.entries(activeCandidates)) {
        if (!timer || typeof timer.startedAt !== 'number' || typeof timer.accumulatedTime !== 'number') continue;
        const elapsed = Math.floor(timer.accumulatedTime + (Date.now() - timer.startedAt) / 1000);
        const habit = Array.isArray(savedHabits) ? savedHabits.find(h => h.id === id) : undefined;
        if (getHabitIntervalDuration(habit) && Number.isFinite(timer.endElapsed)) {
          // Keep finished sessions until their final progress has been recorded.
          stillActive[id] = timer;
        } else if (elapsed < TIMER_MAX_DURATION_SECONDS) stillActive[id] = timer;
      }

      activeTimersRef.current = stillActive;
      setActiveTimers(stillActive);
      setIsHydrated(true);
    };

    void hydrateState();
    return () => {
      isCancelled = true;
    };
  }, []);

  // Day rollover check
  useEffect(() => {
    const timer = setInterval(() => {
      const current = getTodayInTimezone(userTimezone);
      if (current !== today) {
        // Sync final times before resetting
        syncTimersToLogs(activeTimersRef.current);
        setToday(current);
        stopAllSpeech();
        replaceActiveTimers({});
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [today, replaceActiveTimers, stopAllSpeech, syncTimersToLogs, userTimezone]);

  // Recompute "today" immediately when user changes timezone.
  useEffect(() => {
    const current = getTodayInTimezone(userTimezone);
    if (current === today) return;
    syncTimersToLogs(activeTimersRef.current);
    setToday(current);
  }, [today, syncTimersToLogs, userTimezone]);

  // Update from timestamps on each display tick and whenever the tab returns.
  useEffect(() => {
    if (!isHydrated || Object.keys(activeTimers).length === 0) return;
    const sync = () => {
      const timers: Record<string, TimerEntry> = activeTimersRef.current;
      const now = Date.now();
      const elapsedById = Object.fromEntries(Object.entries(timers).map(([id, timer]) => [id, computeElapsedTime(id, timer, now)]));
      syncTimersToLogs(timers, now, elapsedById);
      const remaining = { ...timers };
      for (const [id, timer] of Object.entries(timers)) {
        if (elapsedById[id] >= (timer.endElapsed ?? TIMER_MAX_DURATION_SECONDS)) {
          delete remaining[id];
          pauseSpeech(id);
        }
      }
      if (Object.keys(remaining).length !== Object.keys(timers).length) replaceActiveTimers(remaining);
    };
    sync();
    const interval = setInterval(sync, 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeTimers, computeElapsedTime, isHydrated, replaceActiveTimers, pauseSpeech, syncTimersToLogs]);

  // Save app data after initial hydration.
  useEffect(() => {
    if (!isHydrated) return;
    void Promise.all([
      setStorageValue(STORAGE_KEYS.categories, categories),
      setStorageValue(STORAGE_KEYS.taskCategories, taskCategories),
      setStorageValues({
        [STORAGE_KEYS.habits]: habits,
        [STORAGE_KEYS.logs]: logs,
        [STORAGE_KEYS.activeTimers]: activeTimers,
      }),
      setStorageValue(STORAGE_KEYS.timezone, userTimezone),
      setStorageValue(STORAGE_KEYS.weekStart, userWeekStart),
      setStorageValue(STORAGE_KEYS.showFrequentHabits, showFrequentHabits),
      setStorageValue(STORAGE_KEYS.intervalSpeech, intervalSpeech),
    ]);
  }, [categories, taskCategories, habits, isHydrated, logs, userTimezone, userWeekStart, activeTimers, intervalSpeech, showFrequentHabits]);

  const syncDayCounters = React.useCallback(() => {
    setLogs(prev => {
      let newLogs: Record<string, DailyLog> = prev;

      habits.forEach(habit => {
        if (habit.habitType !== 'day_counter' || !habit.dayCounterFragValue || !habit.dayCounterFragEveryDays) return;

        const startMs = habit.dayCounterStartedAt ?? habit.createdAt;
        const daysElapsed = Math.floor((Date.now() - startMs) / 86400000);
        if (daysElapsed <= 0) return;

        const expectedRewards = Math.floor(daysElapsed / habit.dayCounterFragEveryDays);
        const rateTenths = Math.round((habit.dayCounterFragValue ?? 0) * 10);
        const recordedCycles = (entry?: DailyProgress) => entry?.rewardCycles ??
          (rateTenths ? Math.round(creditedTenths(entry) / rateTenths) : 0);

        const startDayStr = new Intl.DateTimeFormat('en-CA', {
          timeZone: userTimezone,
          year: 'numeric', month: '2-digit', day: '2-digit'
        }).format(new Date(startMs));

        let givenCycles = 0;
        Object.entries(newLogs).forEach(([dateStr, log]) => {
          if (dateStr >= startDayStr && log.progress[habit.id]) {
            givenCycles += recordedCycles(log.progress[habit.id]);
          }
        });

        const missingCycles = expectedRewards - givenCycles;
        if (missingCycles > 0) {
          const todayCycles = recordedCycles(newLogs[today]?.progress[habit.id]) + missingCycles;
          newLogs = updateHabitLog(newLogs, today, habit.id, {
            rewardCycles: todayCycles,
            completions: todayCycles * rateTenths / 10,
            completed: true,
          });
        }
      });

      return newLogs;
    });
  }, [habits, today, userTimezone]);

  useEffect(() => {
    if (isHydrated) {
      syncDayCounters();
    }
  }, [isHydrated, today, syncDayCounters]);

  const currentLog = useMemo(() => {
    return logs[today] || { date: today, mood: 0, progress: {} };
  }, [logs, today]);

  const startTimer = (habitId: string) => {
    if (activeTimersRef.current[habitId]) return;
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;
    const date = getTodayInTimezone(userTimezone);
    const currentElapsed = getResumeElapsed(habitId, date) ?? logs[date]?.progress[habitId]?.elapsedTime ?? 0;
    const duration = getHabitIntervalDuration(habit);
    const timer: TimerEntry = { startedAt: Date.now(), accumulatedTime: currentElapsed };
    if (duration) {
      timer.endElapsed = nextIntervalEnd(currentElapsed, duration);
      timer.date = date;
      if (audioStatuses[habitId] === 'preparing') return;
    }
    if (!playMedia(habit, timer,
      () => mediaTimerActions.current.play(habitId),
      () => mediaTimerActions.current.pause(habitId)) && duration) {
      stopSpeech(habitId);
      announce(habit, timer);
    }
    replaceActiveTimers({ ...activeTimersRef.current, [habitId]: timer });
    setSelectedTimer({ kind: 'habit', id: habitId });
  };

  const toggleTimer = (habitId: string) => {
    if (activeTimersRef.current[habitId]) stopTimer(habitId, true);
    else startTimer(habitId);
  };

  useLayoutEffect(() => {
    mediaTimerActions.current = { play: startTimer, pause: id => stopTimer(id, true) };
  });

  const updateHabitProgress = (habitId: string, update: Partial<DailyProgress>) => {
    if (!activeTimersRef.current[habitId]) stopSpeech(habitId);
    const rate = habits.find(habit => habit.id === habitId)?.rewardValue || 1;
    setLogs(prev => updateHabitLog(prev, today, habitId, update, rate));
  };

  const handleIncrementCompletion = (habitId: string) => {
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;

    const isMoneyGoal = habit.goalFormat === '$';
    const isMultiStep = habit.stepType === 'multiple';
    const existingProgress = currentLog.progress[habitId] || { habitId, completed: false, completions: 0, elapsedTime: 0, stepsCompleted: 0, moneyEarned: 0 };

    const duration = getHabitIntervalDuration(habit);
    if (duration) {
      const timer = activeTimersRef.current[habitId];
      const elapsed = timer ? computeElapsedTime(habitId, timer) : existingProgress.elapsedTime;
      stopTimer(habitId);
      updateHabitProgress(habitId, getProgressUpdateForTimer(habitId, nextIntervalEnd(elapsed, duration)));
      return;
    }

    if (habit.goalFormat === 'min' && (isMultiStep || habit.goal || habit.oneTimeValue)) {
      const stepSecs = isMultiStep
        ? (habit.stepValue || 1) * 60
        : (habit.goal || habit.oneTimeValue || 0) * 60;
      const newElapsed = (existingProgress.elapsedTime || 0) + stepSecs;
      updateHabitProgress(habitId, getProgressUpdateForTimer(habitId, newElapsed));
      return;
    }

    if (isMultiStep) {
      const stepsCount = habit.goal && habit.stepValue ? Math.floor(habit.goal / habit.stepValue) : 0;
      const newSteps = (existingProgress.stepsCompleted || 0) + 1;
      const cyclesCompleted = stepsCount > 0 ? Math.floor(newSteps / stepsCount) : 0;
      const hasCompletedFirstCycle = stepsCount > 0 && newSteps >= stepsCount;

      if (isMoneyGoal) {
        const moneyStep = habit.stepValue || 1;
        updateHabitProgress(habitId, {
          stepsCompleted: newSteps,
          moneyEarned: (existingProgress.moneyEarned || 0) + moneyStep,
          completed: hasCompletedFirstCycle,
        });
      } else {
        const reward = habit.rewardValue || 1;
        updateHabitProgress(habitId, {
          stepsCompleted: newSteps,
          completions: cyclesCompleted * reward,
          completed: hasCompletedFirstCycle,
        });
      }
    } else {
      // Single step
      if (isMoneyGoal) {
        const moneyStep = habit.stepValue || 1;
        updateHabitProgress(habitId, {
          moneyEarned: (existingProgress.moneyEarned || 0) + moneyStep,
          completed: true,
        });
      } else {
        const incrementMins = habit.goal || habit.oneTimeValue || 0;
        const reward = habit.rewardValue || 1;
        updateHabitProgress(habitId, {
          completions: (creditedTenths(existingProgress) + Math.round(reward * 10)) / 10,
          completed: true,
          elapsedTime: existingProgress.elapsedTime + (incrementMins * 60)
        });
      }
    }
  };

  const handleDecrementCompletion = (habitId: string) => {
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;

    const isMoneyGoal = habit.goalFormat === '$';
    const isMultiStep = habit.stepType === 'multiple';
    const existingProgress = currentLog.progress[habitId];
    if (!existingProgress) return;

    const duration = getHabitIntervalDuration(habit);
    if (duration) {
      const timer = activeTimersRef.current[habitId];
      const elapsed = timer ? computeElapsedTime(habitId, timer) : existingProgress.elapsedTime;
      stopTimer(habitId);
      updateHabitProgress(habitId, getProgressUpdateForTimer(habitId, Math.max(0, elapsed - duration)));
      return;
    }

    if (habit.goalFormat === 'min' && (isMultiStep || habit.goal || habit.oneTimeValue)) {
      const stepSecs = isMultiStep
        ? (habit.stepValue || 1) * 60
        : (habit.goal || habit.oneTimeValue || 0) * 60;
      const newElapsed = Math.max(0, (existingProgress.elapsedTime || 0) - stepSecs);
      updateHabitProgress(habitId, getProgressUpdateForTimer(habitId, newElapsed));
      return;
    }

    if (isMultiStep) {
      if ((existingProgress.stepsCompleted || 0) <= 0) return;
      const stepsCount = habit.goal && habit.stepValue ? Math.floor(habit.goal / habit.stepValue) : 0;
      const newSteps = Math.max(0, (existingProgress.stepsCompleted || 0) - 1);
      const cyclesCompleted = stepsCount > 0 ? Math.floor(newSteps / stepsCount) : 0;

      if (isMoneyGoal) {
        const moneyStep = habit.stepValue || 1;
        updateHabitProgress(habitId, {
          stepsCompleted: newSteps,
          moneyEarned: Math.max(0, (existingProgress.moneyEarned || 0) - moneyStep),
          completed: stepsCount > 0 && newSteps >= stepsCount,
        });
      } else {
        const reward = habit.rewardValue || 1;
        updateHabitProgress(habitId, {
          stepsCompleted: newSteps,
          completions: cyclesCompleted * reward,
          completed: stepsCount > 0 && newSteps >= stepsCount,
        });
      }
    } else {
      // Single step
      if (isMoneyGoal) {
        const moneyStep = habit.stepValue || 1;
        const nextMoney = Math.max(0, (existingProgress.moneyEarned || 0) - moneyStep);
        updateHabitProgress(habitId, {
          moneyEarned: nextMoney,
          completed: nextMoney > 0,
        });
      } else {
        if (creditedTenths(existingProgress) <= 0) return;
        const reward = habit.rewardValue || 1;
        const incrementMins = habit.goal || habit.oneTimeValue || 0;
        const newCompletions = Math.max(0, (creditedTenths(existingProgress) - Math.round(reward * 10)) / 10);
        updateHabitProgress(habitId, {
          completions: newCompletions,
          completed: newCompletions > 0,
          elapsedTime: Math.max(0, existingProgress.elapsedTime - (incrementMins * 60))
        });
      }
    }
  };

  const handleSkipHabit = (habitId: string) => {
    const existingProgress = currentLog.progress[habitId];
    if (!existingProgress?.skipped) stopTimer(habitId);
    updateHabitProgress(habitId, { skipped: !existingProgress?.skipped });
  };

  const saveHabit = (habit: Habit) => {
    const previous = habits.find(h => h.id === habit.id);
    if (previous) {
      stopTimer(habit.id);
    }
    if (previous) setLogs(prev => revalueHabitHistory(prev, previous, habit));
    setHabits(prev => {
      const exists = prev.some(h => h.id === habit.id);
      if (exists) {
        return prev.map(h => h.id === habit.id ? habit : h);
      }
      return [...prev, habit];
    });
    setEditingHabitId(null);
    setView('habits');
  };

  const handleViewDetail = (id: string) => {
    setViewingHabitId(id);
    setView('habit-detail');
  };

  const deleteHabit = (id: string) => {
    const habit = habits.find(item => item.id === id);
    if (!habit || !window.confirm(`Delete “${habit.name}”? This cannot be undone.`)) return;
    setHabits(prev => prev.filter(h => h.id !== id));
    stopSpeech(id);
    if (activeTimersRef.current[id]) {
      const { [id]: _, ...rest } = activeTimersRef.current;
      replaceActiveTimers(rest);
    }
    setEditingHabitId(null);
    setViewingHabitId(null);
    setView('habits');
  };

  const handleResetDayCounter = (id: string) => {
    if (window.confirm("Are you sure you want to reset this day counter?")) {
      setHabits(prev => prev.map(h =>
        h.id === id ? { ...h, dayCounterStartedAt: Date.now() } : h
      ));
      setView('habits');
    }
  };

  const setTaskTimerRunning = (id: string, dueDate: string, running: boolean) => {
    const task = taskState.tasks.find(item => item.id === id);
    if (!task) return;
    const occurrence = taskState.records[id]?.[dueDate];
    if (running === !!occurrence?.timerStartedAt) return;
    if (running) {
      const target = { id, dueDate };
      taskMediaTarget.current = target;
      const entry = { startedAt: Date.now(), accumulatedTime: occurrence?.elapsedTime ?? 0 };
      playMedia(task, entry,
        () => taskMediaAction.current(id, dueDate, true),
        () => taskMediaAction.current(id, dueDate, false));
      setSelectedTimer({ kind: 'task', ...target });
    } else {
      pauseSpeech(id);
    }
    taskState.setTimerRunning(id, dueDate, running);
  };

  const toggleTaskTimer = (id: string, dueDate: string) =>
    setTaskTimerRunning(id, dueDate, !taskState.records[id]?.[dueDate]?.timerStartedAt);

  useLayoutEffect(() => {
    taskMediaAction.current = setTaskTimerRunning;
    const target = taskMediaTarget.current;
    if (target && !taskState.records[target.id]?.[target.dueDate]?.timerStartedAt) {
      pauseSpeech(target.id);
    }
  });

  const changeTaskCompletion = (id: string, dueDate: string, increment: boolean) => {
    if (taskMediaTarget.current?.id === id && taskMediaTarget.current.dueDate === dueDate) stopSpeech(id);
    if (increment) taskState.increment(id, dueDate);
    else taskState.decrement(id, dueDate);
  };

  const renderTimerPlayer = () => {
    if (!selectedTimer) return null;
    const { id } = selectedTimer;
    const item = (selectedTimer.kind === 'task' ? taskState.tasks : habits).find(item => item.id === id);
    if (!item || item.habitType === 'day_counter' || item.stepType === 'multiple' ||
        !(timerGoalSeconds(item) || item.oneTimeValue)) return null;
    const occurrence = selectedTimer.kind === 'task' ? taskState.records[id]?.[selectedTimer.dueDate] : undefined;
    const progress = selectedTimer.kind === 'task' ? occurrence : currentLog.progress[id];
    const running = selectedTimer.kind === 'task' ? !!occurrence?.timerStartedAt : activeHabitIds.has(id);
    return <TimerPlayer item={item} running={running} elapsed={progress?.elapsedTime ?? 0}
      disabled={!running && selectedTimer.kind === 'habit' && audioStatuses[id] === 'preparing'}
      onToggle={() => selectedTimer.kind === 'task' ? toggleTaskTimer(id, selectedTimer.dueDate) : toggleTimer(id)}
      onDismiss={() => setSelectedTimer(null)} />;
  };

  const renderContent = () => {
    switch (view) {
      case 'habits':
        return (
          <HabitList
            today={today}
            showFrequentHabits={showFrequentHabits}
            habits={habits}
            logs={logs}
            categories={categories}
            todayProgress={currentLog.progress}
            activeHabitIds={activeHabitIds}
            intervalAudioStatuses={audioStatuses}
            onRetryIntervalAudio={retryAudio}
            userTimezone={userTimezone}
            userWeekStart={userWeekStart}
            onUpdateProgress={updateHabitProgress}
            onToggleTimer={toggleTimer}
            onIncrementCompletion={handleIncrementCompletion}
            onDecrementCompletion={handleDecrementCompletion}
            onSkipHabit={handleSkipHabit}
            onAddClick={() => { setEditingHabitId(null); setView('add-habit'); }}
            onViewDetail={handleViewDetail}
          />
        );
      case 'tasks':
        return !taskState.loaded ? <div role="status">Loading tasks…</div> : <Tasks
          tasks={taskState.tasks} records={taskState.records} categories={taskCategories} today={today} weekStart={userWeekStart}
          onIncrement={(id, date) => changeTaskCompletion(id, date, true)} onDecrement={(id, date) => changeTaskCompletion(id, date, false)} onToggleTimer={toggleTaskTimer}
          onViewDetail={(id, dueDate, readOnly) => { setViewingTask({ id, dueDate, readOnly }); setView('task-detail'); }} />;
      case 'add-task':
        return !taskState.loaded ? <div role="status">Loading tasks…</div> : <TaskForm
          key={editingTaskId || 'new-task'} task={taskState.tasks.find(t => t.id === editingTaskId)}
          categories={taskCategories} today={today} weekStart={userWeekStart}
          onDuplicate={copy => {
            taskState.saveTask(copy);
            setEditingTaskId(copy.id);
          }}
          onSave={(task: Task) => { stopSpeech(task.id); taskState.saveTask(task); setEditingTaskId(null); setView('tasks'); }}
          onCancel={() => { setEditingTaskId(null); setView('tasks'); }}
          onDelete={id => {
            const task = taskState.tasks.find(t => t.id === id);
            if (!task || !window.confirm(`Delete “${task.name}”? This cannot be undone.`)) return;
            stopSpeech(id); taskState.deleteTask(id); setEditingTaskId(null); setViewingTask(null); setView('tasks');
          }} />;
      case 'task-detail': {
        if (!viewingTask) return null;
        const { id, dueDate, readOnly } = viewingTask;
        const task = taskState.tasks.find(t => t.id === id);
        const occurrence = taskState.records[id]?.[dueDate];
        if (!task) return null;
        return <HabitDetail today={today} taskMode key={task.id} habit={task} category={taskCategories.find(c => c.id === task.categoryId)}
          headerActions={!readOnly && task.habitType !== 'day_counter' && (
            <HabitActions header habit={task} progress={occurrence} isRunning={!!occurrence?.timerStartedAt}
              onToggleTimer={() => toggleTaskTimer(id, dueDate)} onIncrementCompletion={() => changeTaskCompletion(id, dueDate, true)}
              onDecrementCompletion={() => changeTaskCompletion(id, dueDate, false)} />
          )}
          logs={taskLogs} userTimezone={userTimezone} userWeekStart={userWeekStart}
          onBack={() => setView('tasks')} onEdit={id => { setEditingTaskId(id); setView('add-task'); }} />;
      }
      case 'statistics':
        return <Statistics habits={habits} logs={logs} categories={categories} userTimezone={userTimezone} userWeekStart={userWeekStart} />;
      case 'settings':
        return (
          <Settings
            theme={theme} setTheme={changeTheme}
            showFrequentHabits={showFrequentHabits}
            setShowFrequentHabits={setShowFrequentHabits}
            taskCategories={taskCategories}
            setTaskCategories={setTaskCategories}
            categories={categories}
            setCategories={setCategories}
            userTimezone={userTimezone}
            setUserTimezone={setUserTimezone}
            userWeekStart={userWeekStart}
            setUserWeekStart={setUserWeekStart}
            intervalSpeech={intervalSpeech}
            setIntervalSpeech={setIntervalSpeech}
            onIntervalVoicePreview={releasePausedMedia}
            intervalTimerRunning={habits.some(habit => activeHabitIds.has(habit.id) && getHabitIntervalDuration(habit) > 0)}
          />
        );
      case 'add-habit':
        return (
          <HabitForm
            key={editingHabitId || 'new-habit'}
            habits={habits}
            categories={categories}
            onDuplicate={copy => {
              setHabits(prev => [...prev, copy]);
              setEditingHabitId(copy.id);
            }}
            onSave={saveHabit}
            onCancel={() => { setEditingHabitId(null); setView('habits'); }}
            initialHabit={habits.find(h => h.id === editingHabitId)}
            isSkipped={editingHabitId ? !!currentLog.progress[editingHabitId]?.skipped : false}
            onToggleSkip={handleSkipHabit}
            onDelete={deleteHabit}
          />
        );
      case 'habit-detail':
        const habit = habits.find(h => h.id === viewingHabitId);
        if (!habit) return null;
        return (
          <HabitDetail
            today={today}
            key={habit.id}
            headerActions={habit.habitType !== 'day_counter' && (
              <HabitActions header habit={habit} progress={currentLog.progress[habit.id]} isRunning={activeHabitIds.has(habit.id)}
                intervalAudioStatus={audioStatuses[habit.id]} onToggleTimer={toggleTimer}
                onIncrementCompletion={handleIncrementCompletion} onDecrementCompletion={handleDecrementCompletion} />
            )}
            habit={habit}
            category={categories.find(c => c.id === habit.categoryId)}
            logs={logs}
            userTimezone={userTimezone}
            userWeekStart={userWeekStart}
            onBack={() => setView('habits')}
            onEdit={(id) => {
              setEditingHabitId(id);
              setView('add-habit');
            }}
            onResetDayCounter={handleResetDayCounter}
          />
        );
      default:
        return null;
    }
  };

  const player = renderTimerPlayer();
  return (
    <div className={`app-shell flex flex-col min-h-screen text-cozy-text select-none${player ? ' has-timer-player' : ''}`}>
      <main className="flex-1">
        <div className="px-3 py-2">
          <Suspense fallback={<div role="status" className="py-8 text-center">Loading…</div>}>
            {renderContent()}
          </Suspense>
        </div>
      </main>

      <div className="app-footer fixed bottom-0 left-0 right-0 z-50 pointer-events-none">
        <div className="max-w-md mx-auto pointer-events-auto">
          {player}
          <BottomNav currentView={view} setView={setView} resetEditing={() => { setEditingHabitId(null); setEditingTaskId(null); }} />
        </div>
      </div>
    </div>
  );
};

export default App;
