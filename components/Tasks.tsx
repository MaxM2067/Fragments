import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Gem, LayoutGrid, ListTodo } from 'lucide-react';
import type { Category, Task, TaskRecords, TaskOccurrence } from '../types';
import HabitCard from './HabitCard';
import { getTaskOccurrence, nextTaskDate, compareTaskTimes, getTaskTimeLabel } from '../utils/taskUtils';
import { formatDateStringForDisplay } from '../utils/dateUtils';
import { getStorageValue, setStorageValue, STORAGE_KEYS } from '../utils/storage';

type Preferences = { sortBy: 'time' | 'category'; filter: string; collapsed: string[] };
export default function Tasks({ tasks, records, categories, today, onIncrement, onDecrement, onToggleTimer, onViewDetail }: {
  tasks: Task[]; records: TaskRecords; categories: Category[]; today: string;
  onIncrement: (id: string) => void; onDecrement: (id: string) => void;
  onToggleTimer: (id: string) => void; onViewDetail: (id: string) => void;
}) {
  const [prefs, setPrefs] = useState<Preferences>({ sortBy: 'time', filter: 'all', collapsed: ['done'] });
  const [loaded, setLoaded] = useState(false);
  const [recent, setRecent] = useState<Set<string>>(new Set());
  const deadlines = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const initial = useRef(true);
  const previous = useRef(new Set<string>());
  const occurrences: Record<string, TaskOccurrence> = {};
  for (const task of tasks) {
    const p = getTaskOccurrence(task, records, today);
    if (p) occurrences[task.id] = p;
  }
  useEffect(() => {
    let cancelled = false;
    void getStorageValue<Preferences>(STORAGE_KEYS.taskListPreferences).then(saved => {
      if (cancelled) return;
      if (saved && (saved.sortBy === 'time' || saved.sortBy === 'category') && typeof saved.filter === 'string' && Array.isArray(saved.collapsed)) setPrefs(saved);
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => { if (loaded) void setStorageValue(STORAGE_KEYS.taskListPreferences, prefs); }, [prefs, loaded]);
  useEffect(() => {
    const done = new Set(tasks.filter(t => occurrences[t.id]?.completed).map(t => t.id));
    if (!initial.current) for (const id of done) {
      if (previous.current.has(id)) continue;
      setRecent(prev => new Set(prev).add(id));
      const existingTimer = deadlines.current.get(id);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        setRecent(prev => { const next = new Set(prev); next.delete(id); return next; });
        deadlines.current.delete(id);
      }, 3000);
      deadlines.current.set(id, timer);
    }
    initial.current = false;
    previous.current = done;
  }, [tasks, records, today]);
  useEffect(() => () => { for (const timer of deadlines.current.values()) clearTimeout(timer); }, []);
  const filter = prefs.filter === 'all' || prefs.filter === 'minimum' || categories.some(c => c.id === prefs.filter) ? prefs.filter : 'all';
  const visible = tasks.filter(t => occurrences[t.id] && (filter === 'all' || (filter === 'minimum' ? t.dailyMinimum : t.categoryId === filter)));
  const active = visible.filter(t => !occurrences[t.id].completed || t.keepInListWhenDone || recent.has(t.id) || !previous.current.has(t.id));
  const done = visible.filter(t => !active.includes(t));
  const groups: { id: string; title: string; tasks: Task[] }[] = prefs.sortBy === 'time'
    ? [{ id: 'morning', title: 'Morning', tasks: active.filter(t => t.timeOfDay === 'morning') },
      { id: 'daytime', title: 'Daytime', tasks: active.filter(t => t.timeOfDay === 'afternoon' || t.timeOfDay === 'anytime') },
      { id: 'evening', title: 'Evening', tasks: active.filter(t => t.timeOfDay === 'evening') }]
    : [...categories.map(c => ({ id: `cat:${c.id}`, title: c.name, tasks: active.filter(t => t.categoryId === c.id) })),
      { id: 'uncategorized', title: 'Uncategorized', tasks: active.filter(t => !categories.some(c => c.id === t.categoryId)) }];
  if (done.length) groups.push({ id: 'done', title: 'Done Today', tasks: done });
  if (prefs.sortBy === 'time') groups.forEach(group => group.tasks.sort(compareTaskTimes));
  const dueTasks = tasks.filter(t => occurrences[t.id]);
  const scheduled = tasks.flatMap(task => {
    if (occurrences[task.id]) return [];
    const futureDate = nextTaskDate(task, today);
    if (!futureDate || futureDate <= today || (filter !== 'all' && (filter === 'minimum' ? !task.dailyMinimum : task.categoryId !== filter))) return [];
    return [{ task, dueDate: futureDate }];
  });
  if (prefs.sortBy === 'time') scheduled.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || compareTaskTimes(a.task, b.task));
  const minimum = dueTasks.filter(t => t.dailyMinimum);
  const toggle = (id: string) => setPrefs(p => ({ ...p, collapsed: p.collapsed.includes(id) ? p.collapsed.filter(v => v !== id) : [...p.collapsed, id] }));
  const scheduledSection = <>
    {scheduled.length > 0 && <div className="habit-group-container">
      <button type="button" aria-expanded={!prefs.collapsed.includes('scheduled')} onClick={() => toggle('scheduled')} className="habit-group-header w-full text-left active:scale-95"><span className="habit-group-title">Scheduled</span><span className="habit-group-line" /><span className="text-xs text-slate-500">{scheduled.length}</span>{prefs.collapsed.includes('scheduled') ? <ChevronDown size={16} /> : <ChevronUp size={16} />}</button>
      {!prefs.collapsed.includes('scheduled') && <div className="grid gap-2">{scheduled.map(({ task, dueDate }) => <button type="button" key={task.id} onClick={() => onViewDetail(task.id)} className="surface-panel w-full text-left active:scale-95"><span className="block text-sm font-semibold">{task.name}</span>{getTaskTimeLabel(task.schedule) && <span className="block text-[11px] tabular-nums text-slate-500">{getTaskTimeLabel(task.schedule)}</span>}<span className="text-xs text-slate-500">{formatDateStringForDisplay(dueDate, 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span></button>)}</div>}
    </div>}
  </>;
  return <section className="compact-workspace space-y-2 pb-4" aria-label="Tasks">
    <div className="compact-dashboard flex min-h-11 items-center justify-between gap-2 py-2">
      <h1 className="text-lg font-semibold">Tasks <span className="text-xs font-normal text-slate-500">{dueTasks.filter(t => occurrences[t.id].completed).length}/{dueTasks.length} done</span></h1>
      {minimum.length > 0 && <span className="flex items-center gap-1 text-xs text-amber-800"><Gem size={14} />Daily Min {minimum.filter(t => occurrences[t.id].completed).length}/{minimum.length}</span>}
    </div>
    <div className="habit-filters flex items-center gap-0.5 overflow-x-auto scrollbar-hide py-1">
      <button onClick={() => setPrefs(p => ({ ...p, sortBy: p.sortBy === 'time' ? 'category' : 'time' }))} aria-label={`Group by ${prefs.sortBy === 'time' ? 'category' : 'time'}`} title={`Grouped by ${prefs.sortBy === 'time' ? 'time' : 'category'}. Switch grouping`} className="habit-filter-button habit-grouping-button flex items-center justify-center active:scale-95">
        {prefs.sortBy === 'time' ? <Clock size={14} /> : <LayoutGrid size={14} />}
      </button>
      {[{ id: 'all', name: 'All' }, { id: 'minimum', name: 'Daily Min' }, ...categories].map(c => <button key={c.id} aria-pressed={filter === c.id} onClick={() => setPrefs(p => ({ ...p, filter: c.id }))} className="habit-filter-button active:scale-95">{c.name}</button>)}
    </div>
    {groups.filter(g => g.tasks.length).map(group => {
      const collapsed = prefs.collapsed.includes(group.id);
      return <React.Fragment key={group.id}>{group.id === 'done' && scheduledSection}<div className="habit-group-container">
        <button type="button" aria-label={`Toggle ${group.title}`} aria-expanded={!collapsed} onClick={() => toggle(group.id)} className="habit-group-header w-full text-left active:scale-95">
          <span className="habit-group-title">{group.title}</span><span className="habit-group-line" /><span className="text-xs text-slate-500">{group.tasks.length}</span>{collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
        {collapsed ? <button type="button" onClick={() => toggle(group.id)} aria-label={`Expand ${group.title}`} className="surface-panel w-full text-left text-xs text-slate-500 active:scale-95">{group.tasks[0].name}{group.tasks.length > 1 ? `, +${group.tasks.length - 1} more` : ''}</button>
          : <div className="grid gap-2">{group.tasks.map(task => {
            const p = occurrences[task.id];
            return <div key={task.id}>
              <HabitCard allowSkip={false} subtitle={getTaskTimeLabel(task.schedule)} habit={task} category={categories.find(c => c.id === task.categoryId)} progress={p} isRunning={!!p.timerStartedAt}
                onUpdate={() => {}} onToggleTimer={onToggleTimer} onIncrementCompletion={onIncrement} onDecrementCompletion={onDecrement} onSkip={() => {}} isSwiped={false} onSwipe={() => {}} onViewDetail={onViewDetail} />
              <div className="flex items-center justify-between px-2 pt-1 text-[10px] text-slate-500">
                <span>{p.completed ? 'Completed today' : p.dueDate < today ? 'Overdue · ' : 'Due · '}{!p.completed && formatDateStringForDisplay(p.dueDate, 'en-US', { month: 'short', day: 'numeric' })}{task.schedule.repeat !== 'none' && ' · Repeating'}</span>
                {p.completed && <button type="button" onClick={() => onDecrement(task.id)} aria-label={`Undo completion of ${task.name}`} className="min-h-11 px-2 text-xs active:scale-95">Undo</button>}
              </div>
            </div>;
          })}</div>}
      </div></React.Fragment>;
    })}
    {!done.length && scheduledSection}
    {!visible.length && !scheduled.length && <div className="surface-panel py-10 text-center"><ListTodo size={24} className="mx-auto mb-3 text-slate-400" /><h2 className="text-sm font-semibold">{tasks.length ? 'No tasks due here' : 'No tasks yet'}</h2><p className="mt-1 text-xs text-slate-500">{tasks.length ? 'Try another category, or add a task with the + button.' : 'Use the + button below to create a task.'}</p></div>}
  </section>;
}
