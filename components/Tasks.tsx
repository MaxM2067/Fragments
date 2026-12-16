import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Gem, LayoutGrid, ListTodo } from 'lucide-react';
import type { Category, Task, TaskRecords, TaskPeriod, TaskPeriodEntry } from '../types';
import HabitCard from './HabitCard';
import { getTaskPeriodRange, getTaskPeriodEntry, compareTaskTimes, getTaskTimeLabel } from '../utils/taskUtils';
import { formatDateStringForDisplay } from '../utils/dateUtils';
import { getStorageValue, setStorageValue, STORAGE_KEYS } from '../utils/storage';

const PERIODS: { value: TaskPeriod; label: string; doneLabel: string }[] = [
  { value: 'yesterday', label: 'Yesterday', doneLabel: 'Done Yesterday' },
  { value: 'today', label: 'Today', doneLabel: 'Done Today' },
  { value: 'tomorrow', label: 'Tomorrow', doneLabel: 'Done' },
  { value: 'week', label: 'This week', doneLabel: 'Done This Week' },
  { value: 'month', label: 'This month', doneLabel: 'Done This Month' },
];
type Preferences = { sortBy: 'time' | 'category'; filter: string; collapsed: string[]; period: TaskPeriod };
const dateLabel = (date: string) => formatDateStringForDisplay(date, 'en-US', { month: 'short', day: 'numeric' });

export default function Tasks({ tasks, records, categories, today, weekStart, onIncrement, onDecrement, onToggleTimer, onViewDetail }: {
  tasks: Task[]; records: TaskRecords; categories: Category[]; today: string; weekStart: 'monday' | 'sunday';
  onIncrement: (id: string, dueDate?: string) => void; onDecrement: (id: string, dueDate?: string) => void;
  onToggleTimer: (id: string, dueDate?: string) => void; onViewDetail: (id: string) => void;
}) {
  const [prefs, setPrefs] = useState<Preferences>({ sortBy: 'time', filter: 'all', collapsed: ['done'], period: 'today' });
  const [loaded, setLoaded] = useState(false);
  const [recent, setRecent] = useState<Set<string>>(new Set());
  const deadlines = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const previous = useRef(new Set<string>());
  const previousContext = useRef<string | null>(null);
  const context = `${prefs.period}:${today}:${weekStart}`;
  const range = getTaskPeriodRange(prefs.period, today, weekStart);
  const readOnly = prefs.period === 'yesterday';
  const entries: Record<string, TaskPeriodEntry> = {};
  for (const task of tasks) {
    const entry = getTaskPeriodEntry(task, records, range, today);
    if (entry) entries[task.id] = entry;
  }
  useEffect(() => {
    let cancelled = false;
    void getStorageValue<Preferences>(STORAGE_KEYS.taskListPreferences).then(saved => {
      if (cancelled) return;
      if (saved && (saved.sortBy === 'time' || saved.sortBy === 'category') && typeof saved.filter === 'string' && Array.isArray(saved.collapsed)) {
        setPrefs({ ...saved, period: PERIODS.some(p => p.value === saved.period) ? saved.period : 'today' });
      }
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => { if (loaded) void setStorageValue(STORAGE_KEYS.taskListPreferences, prefs); }, [prefs, loaded]);
  useEffect(() => {
    const completed = new Set(tasks.filter(t => entries[t.id]?.progress.completed).map(t => t.id));
    if (previousContext.current !== context) {
      for (const timer of deadlines.current.values()) clearTimeout(timer);
      deadlines.current.clear();
      setRecent(new Set());
    } else {
      for (const id of completed) {
        if (previous.current.has(id)) continue;
        setRecent(prev => new Set(prev).add(id));
        const existingTimer = deadlines.current.get(id);
        if (existingTimer) clearTimeout(existingTimer);
        deadlines.current.set(id, setTimeout(() => {
          setRecent(prev => { const next = new Set(prev); next.delete(id); return next; });
          deadlines.current.delete(id);
        }, 3000));
      }
    }
    previousContext.current = context;
    previous.current = completed;
  }, [tasks, records, context]);
  useEffect(() => () => { for (const timer of deadlines.current.values()) clearTimeout(timer); }, []);

  const filter = prefs.filter === 'all' || prefs.filter === 'minimum' || categories.some(c => c.id === prefs.filter) ? prefs.filter : 'all';
  const inPeriod = tasks.filter(t => entries[t.id]);
  const visible = inPeriod.filter(t => filter === 'all' || (filter === 'minimum' ? t.dailyMinimum : t.categoryId === filter));
  const active = visible.filter(t => !entries[t.id].progress.completed || t.keepInListWhenDone ||
    (previousContext.current === context && (recent.has(t.id) || !previous.current.has(t.id))));
  const done = visible.filter(t => !active.includes(t));
  const groups: { id: string; title: string; tasks: Task[] }[] = prefs.sortBy === 'time'
    ? [{ id: 'morning', title: 'Morning', tasks: active.filter(t => t.timeOfDay === 'morning') },
      { id: 'daytime', title: 'Daytime', tasks: active.filter(t => t.timeOfDay === 'afternoon' || t.timeOfDay === 'anytime') },
      { id: 'evening', title: 'Evening', tasks: active.filter(t => t.timeOfDay === 'evening') }]
    : [...categories.map(c => ({ id: `cat:${c.id}`, title: c.name, tasks: active.filter(t => t.categoryId === c.id) })),
      { id: 'uncategorized', title: 'Uncategorized', tasks: active.filter(t => !categories.some(c => c.id === t.categoryId)) }];
  if (done.length) groups.push({ id: 'done', title: PERIODS.find(p => p.value === prefs.period)!.doneLabel, tasks: done });
  if (prefs.sortBy === 'time') groups.forEach(group => group.tasks.sort(compareTaskTimes));
  const minimum = inPeriod.filter(t => t.dailyMinimum);
  const toggle = (id: string) => setPrefs(p => ({ ...p, collapsed: p.collapsed.includes(id) ? p.collapsed.filter(v => v !== id) : [...p.collapsed, id] }));

  return <section className="compact-workspace space-y-2 pb-4" aria-label="Tasks">
    <div className="compact-dashboard space-y-1 pb-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Tasks <span className="text-xs font-normal text-slate-500">{inPeriod.filter(t => entries[t.id].progress.completed).length}/{inPeriod.length} done</span></h1>
        {minimum.length > 0 && <span className="flex items-center gap-1 text-xs text-amber-800"><Gem size={14} />{prefs.period === 'today' ? 'Daily Min' : 'Minimum'} {minimum.filter(t => entries[t.id].progress.completed).length}/{minimum.length}</span>}
      </div>
      <div className="segmented-control task-period-switcher scrollbar-hide" role="group" aria-label="Task period">
        {PERIODS.map(period => <button type="button" key={period.value} aria-pressed={prefs.period === period.value} onClick={() => setPrefs(p => ({ ...p, period: period.value }))} className="active:scale-95">{period.label}</button>)}
      </div>
      {(prefs.period === 'week' || prefs.period === 'month') && <p className="px-1 text-[11px] text-slate-500">{dateLabel(range.start)} – {dateLabel(range.end)}</p>}
      {readOnly && <p className="px-1 text-[11px] text-slate-500">History · Yesterday’s tasks and completions</p>}
    </div>
    <div className="habit-filters flex items-center gap-0.5 overflow-x-auto scrollbar-hide py-1">
      <button onClick={() => setPrefs(p => ({ ...p, sortBy: p.sortBy === 'time' ? 'category' : 'time' }))} aria-label={`Group by ${prefs.sortBy === 'time' ? 'category' : 'time'}`} title={`Grouped by ${prefs.sortBy === 'time' ? 'time' : 'category'}. Switch grouping`} className="habit-filter-button habit-grouping-button flex items-center justify-center active:scale-95">
        {prefs.sortBy === 'time' ? <Clock size={14} /> : <LayoutGrid size={14} />}
      </button>
      {[{ id: 'all', name: 'All' }, { id: 'minimum', name: 'Daily Min' }, ...categories].map(c => <button key={c.id} aria-pressed={filter === c.id} onClick={() => setPrefs(p => ({ ...p, filter: c.id }))} className="habit-filter-button active:scale-95">{c.name}</button>)}
    </div>
    {groups.filter(g => g.tasks.length).map(group => {
      const collapsed = prefs.collapsed.includes(group.id);
      return <div key={group.id} className="habit-group-container">
        <button type="button" aria-label={`Toggle ${group.title}`} aria-expanded={!collapsed} onClick={() => toggle(group.id)} className="habit-group-header w-full text-left active:scale-95">
          <span className="habit-group-title">{group.title}</span><span className="habit-group-line" /><span className="text-xs text-slate-500">{group.tasks.length}</span>{collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
        {collapsed ? <button type="button" onClick={() => toggle(group.id)} aria-label={`Expand ${group.title}`} className="surface-panel w-full text-left text-xs text-slate-500 active:scale-95">{group.tasks[0].name}{group.tasks.length > 1 ? `, +${group.tasks.length - 1} more` : ''}</button>
          : <div className="grid gap-2">{group.tasks.map(task => {
            const { progress: p, displayDate } = entries[task.id];
            const completionLabel = p.completedOn === today ? 'Completed today' : `Completed ${dateLabel(p.completedOn || displayDate)}`;
            const dueLabel = task.schedule.startDate && p.dueDate
              ? `Due ${formatDateStringForDisplay(p.dueDate, 'en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`
              : undefined;
            const subtitle = dueLabel ? [dueLabel, getTaskTimeLabel(task.schedule)].filter(Boolean).join(' · ') : undefined;
            return <div key={`${task.id}:${p.dueDate}`}>
              <HabitCard allowSkip={false} readOnly={readOnly} subtitle={subtitle} habit={task} category={categories.find(c => c.id === task.categoryId)} progress={p} isRunning={!readOnly && !!p.timerStartedAt}
                onUpdate={() => {}} onToggleTimer={() => onToggleTimer(task.id, p.dueDate)} onIncrementCompletion={() => onIncrement(task.id, p.dueDate)} onDecrementCompletion={() => onDecrement(task.id, p.dueDate)} onSkip={() => {}} isSwiped={false} onSwipe={() => {}} onViewDetail={onViewDetail} />
              {p.completed && <div className="flex items-center justify-between px-2 pt-1 text-[10px] text-slate-500">
                <span>{completionLabel}</span>
                {!readOnly && <button type="button" onClick={() => onDecrement(task.id, p.dueDate)} aria-label={`Undo completion of ${task.name}`} className="min-h-11 px-2 text-xs active:scale-95">Undo</button>}
              </div>}
            </div>;
          })}</div>}
      </div>;
    })}
    {!visible.length && <div className="surface-panel py-10 text-center"><ListTodo size={24} className="mx-auto mb-3 text-slate-400" /><h2 className="text-sm font-semibold">{tasks.length ? 'No tasks in this period' : 'No tasks yet'}</h2><p className="mt-1 text-xs text-slate-500">{tasks.length ? 'Try another period or category.' : 'Use the + button below to create a task.'}</p></div>}
  </section>;
}
