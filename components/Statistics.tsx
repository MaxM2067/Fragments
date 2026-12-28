import { categoryName } from './CategoryLabel';

import React, { useMemo, useState } from 'react';
import { Habit, DailyLog, Category, DailyProgress } from '../types';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, LabelList } from 'recharts';
import { TrendingUp, Award, Calendar, DollarSign, Gem, ChevronLeft, ChevronRight } from 'lucide-react';
import { getWeekDaysInTimezone, formatDateInTimezone, formatDateStringForDisplay, parseDateString } from '../utils/dateUtils';

interface Props {
  habits: Habit[];
  logs: Record<string, DailyLog>;
  categories: Category[];
  userTimezone: string;
  userWeekStart: 'monday' | 'sunday';
}

const Statistics: React.FC<Props> = ({ habits, logs, categories, userTimezone, userWeekStart }) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const moneyHabitIds = useMemo(() => new Set(habits.filter(h => h.goalFormat === '$').map(h => h.id)), [habits]);
  const dailyMinHabitIds = useMemo(() => new Set(habits.filter(h => h.dailyMinimum).map(h => h.id)), [habits]);
  const hasMoneyHabits = moneyHabitIds.size > 0;
  const weekDays = useMemo(() => getWeekDaysInTimezone(weekOffset, userTimezone, userWeekStart), [weekOffset, userTimezone, userWeekStart]);

  const chartData = useMemo(() => {
    return weekDays.map(date => {
      const dayName = formatDateStringForDisplay(date, 'en-US', { weekday: 'short' });
      const dayInitial = dayName.charAt(0);
      const dateLabel = formatDateStringForDisplay(date, 'en-US', { day: 'numeric', month: 'short' });
      const log = logs[date];
      if (!log) return { name: dayName, dayInitial, dateLabel, totalFragments: 0, money: 0, date };

      let totalFragments = 0;
      let money = 0;
      const categoryFragments: Record<string, number> = {};
      const dailyMinHabitsForDate = habits.filter(h => h.dailyMinimum);
      let dailyMinCompletedCount = 0;

      for (const [id, p] of Object.entries(log.progress)) {
        const habit = habits.find(h => h.id === id);
        if (moneyHabitIds.has(id)) {
          money += (p as DailyProgress).moneyEarned || 0;
        } else {
          const habitCompletions = (p as DailyProgress).completions || 0;
          totalFragments += habitCompletions;

          if (habit) {
            const cat = categories.find(c => c.id === habit.categoryId);
            const catName = cat ? `cat:${cat.id}` : 'Uncategorized';
            categoryFragments[catName] = (categoryFragments[catName] || 0) + habitCompletions;
          } else {
            categoryFragments['Uncategorized'] = (categoryFragments['Uncategorized'] || 0) + habitCompletions;
          }
        }

        if (dailyMinHabitIds.has(id)) {
          const habit = habits.find(h => h.id === id);
          if (habit) {
            const progress = p as DailyProgress;
            if (habit.stepType === 'multiple') {
              const stepsCount = habit.goal && habit.stepValue ? Math.floor(habit.goal / habit.stepValue) : 0;
              if (stepsCount > 0 && progress.stepsCompleted >= stepsCount) dailyMinCompletedCount++;
            } else if (progress.completed || progress.completions > 0) {
              dailyMinCompletedCount++;
            }
          }
        }
      }

      const dailyMinMet = dailyMinHabitsForDate.length > 0 && dailyMinCompletedCount === dailyMinHabitsForDate.length;

      return {
        name: dayName,
        dayInitial,
        dateLabel,
        totalFragments,
        money,
        dailyMinMet,
        date,
        ...categoryFragments
      };
    });
  }, [logs, moneyHabitIds, dailyMinHabitIds, habits, categories, weekDays]);

  const stats = useMemo(() => {
    const allLogs = Object.values(logs) as DailyLog[];
    const now = new Date();
    const todayStr = formatDateInTimezone(now, userTimezone);
    const [todayYear, todayMonth] = todayStr.split('-').map(Number);

    // Total Fragments (excluding $ habits)
    const totalFragments = allLogs.reduce((sum, log) => {
      return sum + Object.entries(log.progress).reduce((ps, [id, p]) => {
        if (moneyHabitIds.has(id)) return ps;
        return ps + ((p as DailyProgress).completions || 0);
      }, 0);
    }, 0);

    // Total Money
    const totalMoney = allLogs.reduce((sum, log) => {
      return sum + Object.entries(log.progress).reduce((ps, [id, p]) => {
        if (!moneyHabitIds.has(id)) return ps;
        return ps + ((p as DailyProgress).moneyEarned || 0);
      }, 0);
    }, 0);

    const monthLogs = allLogs.filter(log => {
      const [y, m] = log.date.split('-').map(Number);
      return m === todayMonth && y === todayYear;
    });

    const monthFragments = monthLogs.reduce((sum, log) =>
      sum + Object.entries(log.progress).reduce((ps, [id, p]) =>
        moneyHabitIds.has(id) ? ps : ps + ((p as DailyProgress).completions || 0), 0), 0);

    const monthMoney = monthLogs.reduce((sum, log) =>
      sum + Object.entries(log.progress).reduce((ps, [id, p]) =>
        !moneyHabitIds.has(id) ? ps : ps + ((p as DailyProgress).moneyEarned || 0), 0), 0);

    // Current Week Range calculation for chart title
    const firstWeekDay = weekDays[0];
    const lastWeekDay = weekDays[6];
    const firstParts = parseDateString(firstWeekDay);
    const lastParts = parseDateString(lastWeekDay);
    const firstMonthShort = formatDateStringForDisplay(firstWeekDay, 'en-US', { month: 'short' });
    const lastMonthShort = formatDateStringForDisplay(lastWeekDay, 'en-US', { month: 'short' });
    const weekRange = firstParts.month === lastParts.month && firstParts.year === lastParts.year
      ? `${firstMonthShort} ${firstParts.day}-${lastParts.day}`
      : `${firstMonthShort} ${firstParts.day} - ${lastMonthShort} ${lastParts.day}`;

    const weekFragmentsTotal = chartData.reduce((sum, day) => sum + day.totalFragments, 0);

    // Summary (Relative to 0 offset)
    const last7Days = getWeekDaysInTimezone(0, userTimezone, userWeekStart);
    const weekLogs = allLogs.filter(log => last7Days.includes(log.date));

    const weekFragments = weekLogs.reduce((sum, log) =>
      sum + Object.entries(log.progress).reduce((ps, [id, p]) =>
        moneyHabitIds.has(id) ? ps : ps + ((p as DailyProgress).completions || 0), 0), 0);

    const weekMoney = weekLogs.reduce((sum, log) =>
      sum + Object.entries(log.progress).reduce((ps, [id, p]) =>
        !moneyHabitIds.has(id) ? ps : ps + ((p as DailyProgress).moneyEarned || 0), 0), 0);

    return { totalFragments, totalMoney, monthFragments, monthMoney, weekFragments, weekMoney, weekRange, weekFragmentsTotal };
  }, [logs, moneyHabitIds, userTimezone, userWeekStart, chartData, weekDays]);

  return (
    <div className="space-y-4 pb-6">
      <h2 className="text-xl font-semibold text-cozy-text tracking-tight">Performance</h2>

      {/* Hero Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card p-4 rounded-block text-cozy-text border border-[var(--color-border)] flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-1">
            <Award size={16} className="text-blue-500" />
            <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">Total Frags</span>
          </div>
          <p className="text-4xl font-semibold tabular-nums">{stats.totalFragments}</p>
        </div>
        {hasMoneyHabits ? (
          <div className="bg-card p-4 rounded-block text-cozy-text border border-[var(--color-border)] flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign size={16} className="text-emerald-600" />
              <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">Total Earned</span>
            </div>
            <p className="text-4xl font-semibold tabular-nums">${stats.totalMoney}</p>
          </div>
        ) : null}
      </div>

      {/* Weekly/Monthly Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="surface-panel">
          <Calendar size={20} className="text-blue-400 mb-2" />
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Weekly</p>
          <p className="text-xl font-semibold text-cozy-text tabular-nums">{stats.weekFragments} <span className="text-xs font-semibold text-blue-500">frags</span></p>
          {hasMoneyHabits && (
            <p className="text-lg font-semibold text-emerald-500 tabular-nums mt-1">${stats.weekMoney}</p>
          )}
        </div>
        <div className="surface-panel">
          <Calendar size={20} className="text-blue-400 mb-2" />
          <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Monthly</p>
          <p className="text-xl font-semibold text-cozy-text tabular-nums">{stats.monthFragments} <span className="text-xs font-semibold text-blue-500">frags</span></p>
          {hasMoneyHabits && (
            <p className="text-lg font-semibold text-emerald-500 tabular-nums mt-1">${stats.monthMoney}</p>
          )}
        </div>
      </div>

      {/* Fragments Chart */}
      <div className="surface-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-500 flex items-center gap-2 text-xs uppercase tracking-wide">
            <TrendingUp size={20} className="text-blue-500" />
            Fragments Collected
          </h3>
          <div className="flex items-center gap-3 bg-slate-50 p-1 px-2 rounded-xl">
            <button aria-label="Previous week" onClick={() => setWeekOffset(prev => prev - 1)} className="p-1 hover:bg-card rounded-lg text-slate-400 transition-colors active:scale-95"><ChevronLeft size={16} /></button>
            <div className="text-center min-w-[100px]">
              <h4 className="font-semibold text-slate-800 text-[10px] uppercase tracking-wider leading-none mb-0.5">{stats.weekRange}</h4>
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide leading-none">{stats.weekFragmentsTotal} total</span>
            </div>
            <button aria-label="Next week" onClick={() => setWeekOffset(prev => prev + 1)} className="p-1 hover:bg-card rounded-lg text-slate-400 transition-colors active:scale-95"><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="h-56 w-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 10, left: 0, bottom: 30 }}>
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
                    const r = 12;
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
                  const r = 12;
                  return (
                    <path
                      d={`M${x},${y + height} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + width - r},${y} Q${x + width},${y} ${x + width},${y + r} L${x + width},${y + height} Z`}
                      fill={fill}
                    />
                  );
                }}
              >
                <LabelList
                  dataKey="dailyMinMet"
                  content={(props: any) => {
                    const { x, y, width, value } = props;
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
      </div>

      {/* Money Chart (only if money habits exist) */}
      {hasMoneyHabits && (
        <div className="surface-panel space-y-4">
          <h3 className="font-semibold text-slate-500 flex items-center gap-2 text-xs uppercase tracking-wide">
            <DollarSign size={20} className="text-emerald-500" />
            Money Earned
          </h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="dateLabel" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 900, fill: 'var(--color-text-muted)' }} />
                <Tooltip
                  cursor={{ fill: 'rgba(16, 185, 129, 0.1)', radius: 16 }}
                  itemStyle={{ color: 'var(--color-text)' }}
                  contentStyle={{ borderRadius: 'var(--radius-block)', border: '1px solid var(--color-border)', boxShadow: 'none', backgroundColor: 'var(--color-card)', fontWeight: 600 }}
                  formatter={(value: number) => [`$${value}`, 'Money']}
                />
                <Bar isAnimationActive={false} dataKey="money" fill="#10B981" radius={[12, 12, 12, 12]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

    </div>
  );
};

export default Statistics;
