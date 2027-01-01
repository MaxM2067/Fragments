import React, { useState } from 'react';
import type { Category, Task, TaskSchedule } from '../types';
import HabitForm from './HabitForm';
import TaskTimeFields from './TaskTimeFields';
import { weekdayOf } from '../utils/taskUtils';

interface Props {
  task?: Task; categories: Category[]; today: string; weekStart: 'monday' | 'sunday';
  onDuplicate: (task: Task) => void;
  onSave: (task: Task) => void; onCancel: () => void; onDelete: (id: string) => void;
}
const TaskForm: React.FC<Props> = ({ task, categories, today, weekStart, onDuplicate, onSave, onCancel, onDelete }) => {
  const [schedule, setSchedule] = useState<TaskSchedule>(task?.schedule || { startDate: today, repeat: 'none', weekdays: [weekdayOf(today)] });
  const [lastRepeat, setLastRepeat] = useState<TaskSchedule['repeat']>(task?.schedule.repeat !== 'none' ? task?.schedule.repeat || 'daily' : 'daily');
  const repeating = schedule.repeat !== 'none';
  const days = weekStart === 'monday' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fields = <section className="surface-panel space-y-4" aria-label="Task schedule">
    <label className="block space-y-2 text-sm font-semibold">Date
      <input aria-label="Task date" type="date" required value={schedule.startDate}
        onChange={e => setSchedule({ ...schedule, startDate: e.target.value })}
        className="block min-h-11 w-full min-w-0 rounded-block border border-[var(--color-border)] bg-card px-3 py-2" />
    </label>
    <TaskTimeFields schedule={schedule} onChange={setSchedule} />
    <div className="segmented-control flex" aria-label="Task repetition">
      <button type="button" aria-pressed={!repeating} onClick={() => { if (repeating) setLastRepeat(schedule.repeat); setSchedule({ ...schedule, repeat: 'none' }); }} className="flex-1 min-h-11 px-3 active:scale-95">One-time</button>
      <button type="button" aria-pressed={repeating} onClick={() => setSchedule({ ...schedule, repeat: lastRepeat })} className="flex-1 min-h-11 px-3 active:scale-95">Repeating</button>
    </div>
    {repeating && <>
      <label className="block space-y-2 text-sm font-semibold">Repeat
        <select aria-label="Repeat frequency" value={schedule.repeat} onChange={e => { const repeat = e.target.value as TaskSchedule['repeat']; setSchedule({ ...schedule, repeat }); setLastRepeat(repeat); }} className="block min-h-11 w-full rounded-block border border-[var(--color-border)] bg-card px-3 py-2">
          <option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="custom">Custom weekdays</option>
        </select>
      </label>
      {schedule.repeat === 'weekly' && <p className="text-xs text-slate-500">Every {names[weekdayOf(schedule.startDate)]}, starting on the selected date.</p>}
      {schedule.repeat === 'monthly' && <p className="text-xs text-slate-500">On day {Number(schedule.startDate.slice(-2))} of each month, or its last day for shorter months.</p>}
      {schedule.repeat === 'custom' && <fieldset>
        <legend className="mb-2 text-xs font-semibold text-slate-500">Repeat on</legend>
        <div className="grid grid-cols-7 gap-1">{days.map(day => <button key={day} type="button" aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day]} aria-pressed={schedule.weekdays.includes(day)}
          onClick={() => setSchedule({ ...schedule, weekdays: schedule.weekdays.includes(day) ? (schedule.weekdays.length > 1 ? schedule.weekdays.filter(d => d !== day) : schedule.weekdays) : [...schedule.weekdays, day] })}
          className={`min-h-11 rounded-block border text-[10px] font-semibold active:scale-95 ${schedule.weekdays.includes(day) ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-card border-[var(--color-border)] text-slate-500'}`}>{names[day]}</button>)}</div>
      </fieldset>}
    </>}
  </section>;
  return <HabitForm taskMode scheduleFields={fields} habits={[]} categories={categories} initialHabit={task}
    onDuplicate={habit => onDuplicate({ ...habit, id: `task-${habit.id}`, habitType: 'standard', isMain: false, schedule })}
    onCancel={onCancel} onDelete={onDelete} onSave={habit => onSave({ ...habit, id: task?.id || `task-${crypto.randomUUID()}`, habitType: 'standard', isMain: false, schedule })} />;
}

export default TaskForm;
