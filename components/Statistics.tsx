import { categoryName } from './CategoryLabel';

import React, { useMemo, useState } from 'react';
import { Habit, DailyLog, Category } from '../types';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, LabelList } from 'recharts';
import { Award, Calendar, Gem, ChevronLeft, ChevronRight } from 'lucide-react';
import { getMonthCalendarInTimezone, getWeekDaysInTimezone, formatDateInTimezone, formatDateStringForDisplay, parseDateString } from '../utils/dateUtils';

interface Props {
  habits: Habit[];
  logs: Record<string, DailyLog>;
  categories: Category[];
  userTimezone: string;
  userWeekStart: 'monday' | 'sunday';
}


function duration(seconds: number) {
  if (seconds > 0 && seconds < 60) return '<1m';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + 'm';
  const rest = minutes % 60;
  return Math.floor(minutes / 60) + 'h' + (rest ? ' ' + rest + 'm' : '');
}

const Statistics: React.FC<Props> = ({ habits, logs, categories, userTimezone, userWeekStart }: Props) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [monthly, setMonthly] = useState(false);
  const [minutes, setMinutes] = useState(false);
  const today = formatDateInTimezone(new Date(), userTimezone);
  const { year, month } = parseDateString(today);
  const selected = new Date(year, month - 1 + monthOffset, 1);
  const calendar = getMonthCalendarInTimezone(selected.getFullYear(), selected.getMonth() + 1, userWeekStart);
  const weekDays = getWeekDaysInTimezone(weekOffset, userTimezone, userWeekStart);
  const changePeriod = monthly ? setMonthOffset : setWeekOffset;
  const period = monthly ? 'month' : 'week';

  const daily = useMemo(() => {
    const byId = new Map(habits.map(h => [h.id, h]));
    const categoryIds = new Set(categories.map(c => c.id));
    const minimum = habits.filter(h => h.dailyMinimum);
    return Object.values(logs).map(log => {
      const fragments: Record<string, number> = {};
      const seconds: Record<string, number> = {};
      let count = 0;
      let time = 0;
      for (const [id, progress] of Object.entries(log.progress)) {
        const habit = byId.get(id);
        const category = habit && categoryIds.has(habit.categoryId) ? 'cat:' + habit.categoryId : 'Uncategorized';
        const value = habit?.goalFormat === '$' ? 0 : progress.completions || 0;
        const elapsed = progress.elapsedTime || 0;
        fragments[category] = (fragments[category] || 0) + value;
        seconds[category] = (seconds[category] || 0) + elapsed;
        count += value;
        time += elapsed;
      }
      const dailyMinMet = minimum.length > 0 && minimum.every(habit => {
        const progress = log.progress[habit.id];
        if (!progress) return false;
        if (habit.stepType !== 'multiple') return progress.completed || progress.completions > 0;
        const steps = habit.goal && habit.stepValue ? Math.floor(habit.goal / habit.stepValue) : 0;
        return steps > 0 && progress.stepsCompleted >= steps;
      });
      return { date: log.date, fragments, seconds, count, time, dailyMinMet };
    });
  }, [logs, habits, categories]);

  const byDate = new Map<string, (typeof daily)[number]>(daily.map(day => [day.date, day] as const));
  const currentWeek = getWeekDaysInTimezone(0, userTimezone, userWeekStart);
  const stats = {
    totalFragments: daily.reduce((sum, day) => sum + day.count, 0),
    monthFragments: daily.reduce((sum, day) => day.date.startsWith(today.slice(0, 7)) ? sum + day.count : sum, 0),
    weekFragments: currentWeek.reduce((sum, date) => sum + (byDate.get(date)?.count ?? 0), 0),
  };
  const chartData = weekDays.map(date => {
    const day = byDate.get(date);
    return { date, time: day?.time, dailyMinMet: day?.dailyMinMet, ...(minutes ? day?.seconds : day?.fragments) };
  });
  const dates = monthly ? calendar.filter(day => day.isCurrentMonth).map(day => day.date) : weekDays;
  const valueFor = (date: string) => byDate.get(date)?.[minutes ? 'time' : 'count'] ?? 0;
  const total = dates.reduce((sum, date) => sum + valueFor(date), 0);
  const firstWeekDay = weekDays[0];
  const lastWeekDay = weekDays[6];
  const firstParts = parseDateString(firstWeekDay);
  const lastParts = parseDateString(lastWeekDay);
  const firstMonthShort = formatDateStringForDisplay(firstWeekDay, 'en-US', { month: 'short' });
  const lastMonthShort = formatDateStringForDisplay(lastWeekDay, 'en-US', { month: 'short' });
  const weekRange = firstParts.month === lastParts.month && firstParts.year === lastParts.year
      ? `${firstMonthShort} ${firstParts.day}-${lastParts.day}`
      : `${firstMonthShort} ${firstParts.day} - ${lastMonthShort} ${lastParts.day}`;
  const range = monthly ? formatDateStringForDisplay(dates[0], 'en-US', { month: 'long', year: 'numeric' }) : weekRange;

  return (
    <div className="space-y-4 pb-6">
      <h2 className="text-xl font-semibold text-cozy-text tracking-tight">Performance</h2>

      {/* Hero Stats */}
      <div className="bg-card p-4 rounded-block text-cozy-text border border-[var(--color-border)] flex flex-col justify-between">
        <div className="flex items-center gap-2 mb-1">
          <Award size={16} className="text-blue-500" />
          <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">Total Frags</span>
        </div>
        <p className="text-4xl font-semibold tabular-nums">{stats.totalFragments}</p>
      </div>
      {/* Weekly/Monthly Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="surface-panel">
          <Calendar size={20} className="text-blue-400 mb-2" />
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Weekly</p>
          <p className="text-xl font-semibold text-cozy-text tabular-nums">{stats.weekFragments} <span className="text-xs font-semibold text-blue-500">frags</span></p>
        </div>
        <div className="surface-panel">
          <Calendar size={20} className="text-blue-400 mb-2" />
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Monthly</p>
          <p className="text-xl font-semibold text-cozy-text tabular-nums">{stats.monthFragments} <span className="text-xs font-semibold text-blue-500">frags</span></p>
        </div>
      </div>

      <div className="surface-panel space-y-4">
        <div className="flex flex-wrap gap-2">
          <div className="segmented-control grow" role="group" aria-label="Period">
            <button className="flex-1" aria-pressed={!monthly} onClick={() => setMonthly(false)}>Week</button>
            <button className="flex-1" aria-pressed={monthly} onClick={() => setMonthly(true)}>Month</button>
          </div>
          <div className="segmented-control grow" role="group" aria-label="Metric">
            <button className="flex-1" aria-pressed={!minutes} onClick={() => setMinutes(false)}>Fragments</button>
            <button className="flex-1" aria-pressed={minutes} onClick={() => setMinutes(true)}>Minutes</button>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <button aria-label={'Previous ' + period} onClick={() => changePeriod(n => n - 1)} className="p-3"><ChevronLeft size={18} /></button>
          <div className="text-center font-semibold text-sm" aria-live="polite">
            {range}
            <div className="text-xs text-blue-500">{minutes ? duration(total) : total + ' frags'} total</div>
          </div>
          <button aria-label={'Next ' + period} onClick={() => changePeriod(n => n + 1)} className="p-3"><ChevronRight size={18} /></button>
        </div>
        {monthly ? (
          <div className="grid grid-cols-7 gap-1 text-center tabular-nums">
            {calendar.slice(0, 7).map(day => (
              <div key={day.date} className="text-[10px] font-semibold text-slate-500">
                {formatDateStringForDisplay(day.date, 'en-US', { weekday: 'short' })}
              </div>
            ))}
            {calendar.map(day => {
              const value = valueFor(day.date);
              return (
                <div key={day.date} className={`rounded-lg border py-1 min-h-12 flex flex-col items-center justify-center
                  ${day.isCurrentMonth ? 'bg-slate-50/50 border-slate-100' : 'calendar-adjacent border-transparent'}
                  ${day.date === today ? 'ring-1 ring-blue-500' : ''}`}>
                  <span className="text-[10px] text-slate-500">{day.dayOfMonth}</span>
                  <span className="text-[10px] sm:text-xs leading-tight font-semibold text-blue-500">
                    {value ? (minutes ? duration(value) : value) : '–'}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-56 w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 32, right: 10, left: 0, bottom: 30 }}>
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  tick={(props: any) => {
                    const { x, y, payload } = props;
                    const dateValue = String(payload?.payload?.date || payload?.value || '');
                    const dayInitial = formatDateStringForDisplay(dateValue, 'en-US', { weekday: 'short' }).charAt(0);
                    const dateStr = formatDateStringForDisplay(dateValue, 'en-US', { day: 'numeric', month: 'short' });
                    return (
                      <g transform={`translate(${x},${y})`}>
                        <text x={0} y={15} textAnchor="middle" fill="var(--color-text)" fontSize={16} fontWeight={900}>{dayInitial}</text>
                        <text x={0} y={30} textAnchor="middle" fill="var(--color-text-muted)" fontSize={9} fontWeight={500}>{dateStr}</text>
                      </g>
                    );
                  }}
                />
                <Tooltip
                  formatter={value => minutes ? (Number(value) < 60 ? '<1 min' : Math.floor(Number(value) / 60) + ' min') : String(value)}
                  cursor={{ fill: 'rgba(59, 130, 246, 0.1)', radius: 16 }}
                  itemStyle={{ color: 'var(--color-text)' }}
                  contentStyle={{ borderRadius: 'var(--radius-block)', border: '1px solid var(--color-border)', boxShadow: 'none', backgroundColor: 'var(--color-card)', fontWeight: 600 }}
                />
                {categories.map((cat, idx) => (
                  <Bar
                    key={cat.id}
                    dataKey={`cat:${cat.id}`}
                    name={categoryName(cat)}
                    stackId="a"
                    fill={cat.color}
                    barSize={24}
                    isAnimationActive={false}
                    shape={(props: any) => {
                      const { x, y, width, height, fill, payload, dataKey } = props;
                      if (height <= 0) return null;
                      const stackKeys = [...categories.map(c => `cat:${c.id}`), 'Uncategorized'];
                      const currentIndex = stackKeys.indexOf(dataKey);
                      const isTop = stackKeys.slice(currentIndex + 1).every(key => !payload[key] || payload[key] === 0);
                      const r = Math.min(12, height, width / 2);
                      if (isTop) {
                        return (
                          <path
                            d={`M${x},${y + height} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + width - r},${y} Q${x + width},${y} ${x + width},${y + r} L${x + width},${y + height} Z`}
                            fill={fill}
                          />
                        );
                      }
                      return <rect x={x} y={y} width={width} height={height} fill={fill} />;
                    }}
                  />
                ))}
                <Bar
                  dataKey="Uncategorized"
                  stackId="a"
                  fill="var(--color-border)"
                  barSize={24}
                  isAnimationActive={false}
                  shape={(props: any) => {
                    const { x, y, width, height, fill } = props;
                    if (height <= 0) return null;
                    const r = Math.min(12, height, width / 2);
                    return (
                      <path
                        d={`M${x},${y + height} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + width - r},${y} Q${x + width},${y} ${x + width},${y + r} L${x + width},${y + height} Z`}
                        fill={fill}
                      />
                    );
                  }}
                >
                  <LabelList
                    dataKey={minutes ? "time" : "dailyMinMet"}
                    content={(props: any) => {
                      const { x, y, width, value } = props;
                      if (minutes) {
                        const seconds = Number(value);
                        if (!seconds) return null;
                        return <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={11} fill="var(--color-text)">{seconds < 60 ? '<1' : Math.floor(seconds / 60)}</text>;
                      }
                      if (!value) return null;
                      return (
                        <svg x={x + width / 2 - 8} y={y - 28} width={16} height={16} viewBox="0 0 24 24">
                          <Gem size={16} className="text-amber-400" fill="currentColor" />
                        </svg>
                      );
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};

export default Statistics;
