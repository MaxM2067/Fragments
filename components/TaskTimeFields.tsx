import React, { useEffect, useState } from 'react';
import type { TaskSchedule } from '../types';
import { formatTaskTimeInput, getTaskTimeLabel, is24HourTime } from '../utils/taskUtils';

type TimeMode = 'none' | 'at' | 'range';
const pad = (value: number) => String(value).padStart(2, '0');
const nextHour = (time: string) => `${pad((Number(time.slice(0, 2)) + 1) % 24)}:${time.slice(3)}`;

const ClockField: React.FC<{ label: string; value: string; onChange: (value: string) => void }> = ({ label, value, onChange }) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  return <label className="block min-w-0 space-y-1">
    <span className="text-xs font-medium text-slate-500">{label}</span>
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      value={draft}
      placeholder="12:55"
      required
      pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
      maxLength={5}
      autoComplete="off"
      spellCheck={false}
      title="Enter a time in 24-hour format, e.g. 12:55"
      onChange={e => {
        const input = e.currentTarget;
        const { value: next, caret } = formatTaskTimeInput(input.value, input.selectionStart ?? input.value.length);
        input.value = next;
        input.setSelectionRange(caret, caret);
        setDraft(next);
        // Keep partial input editable; form validation blocks saving until HH:mm is complete.
        if (is24HourTime(next)) onChange(next);
      }}
      className="min-h-11 w-full min-w-0 rounded-block border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-semibold tabular-nums"
    />
  </label>;
};

const TaskTimeFields: React.FC<{ schedule: TaskSchedule; onChange: (schedule: TaskSchedule) => void }> = ({ schedule, onChange }) => {
  const mode: TimeMode = !schedule.startTime ? 'none' : schedule.endTime ? 'range' : 'at';
  const changeMode = (next: TimeMode) => {
    if (next === 'none') { onChange({ ...schedule, startTime: undefined, endTime: undefined }); return; }
    const now = new Date();
    const startTime = schedule.startTime || `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    onChange({ ...schedule, startTime, endTime: next === 'range' ? schedule.endTime || nextHour(startTime) : undefined });
  };
  return <div className="space-y-2">
    <p className="text-sm font-semibold">Time <span className="text-xs font-normal text-slate-500">24-hour · device local time</span></p>
    <div className="segmented-control" role="group" aria-label="Task time mode">
      {([['none', 'No time'], ['at', 'At time'], ['range', 'Time range']] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={mode === value} onClick={() => changeMode(value)} className="min-h-11 flex-1 active:scale-95">{label}</button>)}
    </div>
    {mode !== 'none' && <div className={mode === 'range' ? 'grid grid-cols-2 gap-3' : 'max-w-44'}>
      <ClockField label={mode === 'range' ? 'Start time' : 'At time'} value={schedule.startTime!} onChange={startTime => onChange({ ...schedule, startTime })} />
      {mode === 'range' && <ClockField label="End time" value={schedule.endTime!} onChange={endTime => onChange({ ...schedule, endTime })} />}
    </div>}
    {mode === 'range' && schedule.endTime! < schedule.startTime! && <p className="text-xs text-slate-500">{getTaskTimeLabel(schedule)} · Ends the next day</p>}
  </div>;
};

export default TaskTimeFields;
