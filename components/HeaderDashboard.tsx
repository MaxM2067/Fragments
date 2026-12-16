import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Gem, ChevronDown } from 'lucide-react';
import { Habit, DailyLog, DailyProgress } from '../types';
import { getTodayInTimezone, formatDateInTimezone, getWeekDaysInTimezone } from '../utils/dateUtils';
import { getStorageValue, setStorageValue, STORAGE_KEYS } from '../utils/storage';

interface Props {
    habits: Habit[];
    logs: Record<string, DailyLog>;
    todayProgress: Record<string, DailyProgress>;
    userTimezone: string;
    userWeekStart: 'monday' | 'sunday';
}

const HeaderDashboard: React.FC<Props> = ({
    habits,
    logs,
    todayProgress,
    userTimezone,
    userWeekStart,
}) => {
    const [isCollapsed, setIsCollapsed] = useState(true);
    const [isLoaded, setIsLoaded] = useState(false);

    useEffect(() => {
        let isCancelled = false;
        const loadPreference = async () => {
            const saved = await getStorageValue<boolean | string>(STORAGE_KEYS.headerCollapsed);
            if (isCancelled) return;
            const collapsed = saved === undefined ? true : typeof saved === 'boolean' ? saved : saved === 'true';
            setIsCollapsed(collapsed);
            setIsLoaded(true);
        };
        void loadPreference();
        return () => {
            isCancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!isLoaded) return;
        void setStorageValue(STORAGE_KEYS.headerCollapsed, isCollapsed);
    }, [isCollapsed, isLoaded]);

    const today = getTodayInTimezone(userTimezone);
    const moneyHabitIds = useMemo(() => new Set(habits.filter(h => h.goalFormat === '$').map(h => h.id)), [habits]);

    const getDayFragments = useCallback((dateStr: string) => {
        const log = logs[dateStr];
        if (!log) return 0;
        return (Object.entries(log.progress) as [string, DailyProgress][]).reduce((sum, [id, p]) => {
            if (moneyHabitIds.has(id)) return sum;
            return sum + (p.completions || 0);
        }, 0);
    }, [logs, moneyHabitIds]);

    const stats = useMemo(() => {
        const todayFrags = (Object.entries(todayProgress) as [string, DailyProgress][]).reduce((sum, [id, p]) => {
            if (moneyHabitIds.has(id)) return sum;
            return sum + (p.completions || 0);
        }, 0);
        const [year, month, day] = today.split('-').map(Number);

        // Yesterday in the selected timezone
        const todayDate = new Date(year, month - 1, day);
        const yesterdayDate = new Date(todayDate);
        yesterdayDate.setDate(todayDate.getDate() - 1);
        const yesterdayStr = formatDateInTimezone(yesterdayDate, userTimezone);
        const yesterdayFrags = getDayFragments(yesterdayStr);

        // This Week honoring user's selected week start
        const weekDates = getWeekDaysInTimezone(0, userTimezone, userWeekStart).filter(dateStr => dateStr <= today);
        const weekFrags = weekDates.reduce((sum, dateStr) => sum + getDayFragments(dateStr), 0);

        // This Month up to today (timezone-aware because `today` already is)
        let monthFrags = 0;
        for (let d = 1; d <= day; d++) {
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            monthFrags += getDayFragments(dateStr);
        }

        return {
            today: todayFrags,
            yesterday: yesterdayFrags,
            week: weekFrags,
            month: monthFrags
        };
    }, [todayProgress, today, userTimezone, userWeekStart, moneyHabitIds, getDayFragments]);

    const dailyMinimumHabits = useMemo(() => habits.filter(h => h.dailyMinimum), [habits]);
    const dailyMinimumCompleted = useMemo(() => {
        if (dailyMinimumHabits.length === 0) return 0;
        return dailyMinimumHabits.filter(h => {
            const p = todayProgress[h.id];
            if (!p) return false;
            if (h.stepType === 'multiple') {
                const stepsCount = h.goal && h.stepValue ? Math.floor(h.goal / h.stepValue) : 0;
                return stepsCount > 0 && p.stepsCompleted >= stepsCount;
            }
            return p.completed || p.completions > 0;
        }).length;
    }, [dailyMinimumHabits, todayProgress]);

    const isDailyMinimumMet = dailyMinimumHabits.length > 0 && dailyMinimumCompleted === dailyMinimumHabits.length;

    return (
        <section className="compact-dashboard">
            <button
                type="button"
                onClick={() => setIsCollapsed(value => !value)}
                className="dashboard-summary"
                aria-expanded={!isCollapsed}
                aria-controls="fragment-summary-details"
            >
                <span className="font-semibold">Today</span>
                <span className="flex items-center gap-1.5 font-bold tabular-nums">
                    <Gem size={16} className={isDailyMinimumMet ? 'text-amber-600' : 'text-blue-500'} />
                    {stats.today}
                </span>
                {dailyMinimumHabits.length > 0 && (
                    <span className="dashboard-minimum">
                        <span>Daily min</span>
                        <span className={isDailyMinimumMet ? 'text-emerald-600' : ''}>{dailyMinimumCompleted}/{dailyMinimumHabits.length}</span>
                    </span>
                )}
                <ChevronDown size={16} className={`ml-auto shrink-0 ${!isCollapsed ? 'rotate-180' : ''}`} />
            </button>
            {!isCollapsed && (
                <div id="fragment-summary-details" className="dashboard-details">
                    {([['Yesterday', stats.yesterday], ['This week', stats.week], ['This month', stats.month]] as const).map(([label, value]) => (
                        <div key={label} className="flex items-center justify-between gap-2">
                            <span>{label}</span><strong className="tabular-nums">{value}</strong>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
};

export default HeaderDashboard;
