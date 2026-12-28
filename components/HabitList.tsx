import { CategoryLabel, categoryName } from './CategoryLabel';

import React, { useState, useMemo } from 'react';
import { Habit, DailyLog, Category, DailyProgress } from '../types';
import { getRecentHabitUsage, rankHabitsByUsage } from '../utils/frequentHabits';
import HabitGroup from './HabitGroup';
import HeaderDashboard from './HeaderDashboard';
import { LayoutGrid, Clock, Filter, Gem, Zap } from 'lucide-react';
import { getStorageValue, setStorageValue, STORAGE_KEYS } from '../utils/storage';
import type { IntervalAudioStatus } from '../hooks/useIntervalSpeech';

interface Props {
  today: string;
  showFrequentHabits: boolean;
  habits: Habit[];
  logs: Record<string, DailyLog>;
  todayProgress: Record<string, DailyProgress>;
  activeHabitIds: Set<string>;
  intervalAudioStatuses?: Record<string, IntervalAudioStatus>;
  onRetryIntervalAudio?: (id: string) => void;
  categories: Category[];
  userTimezone: string;
  userWeekStart: 'monday' | 'sunday';
  onUpdateProgress: (habitId: string, update: Partial<DailyProgress>) => void;
  onToggleTimer: (habitId: string) => void;
  onIncrementCompletion: (habitId: string) => void;
  onDecrementCompletion: (habitId: string) => void;
  onSkipHabit: (habitId: string) => void;
  onAddClick: () => void;
  onViewDetail: (id: string) => void;
}

type HabitSection = { title: string; category?: Category; habits: Habit[] };

const HabitList: React.FC<Props> = ({
  today,
  showFrequentHabits,
  habits,
  logs,
  todayProgress,
  activeHabitIds,
  intervalAudioStatuses,
  onRetryIntervalAudio,
  categories,
  userTimezone,
  userWeekStart,
  onUpdateProgress,
  onToggleTimer,
  onIncrementCompletion,
  onDecrementCompletion,
  onSkipHabit,
  onViewDetail
}) => {
  const [sortBy, setSortBy] = useState<'time' | 'category'>('time');
  const [selectedFilter, setFilterCategoryId] = useState('all');
  const filterCategoryId = !showFrequentHabits && selectedFilter === 'frequent' ? 'all' : selectedFilter;
  const isFrequent = filterCategoryId === 'frequent';
  const [swipedHabitId, setSwipedHabitId] = useState<string | null>(null);
  const [recentlyCompleted, setRecentlyCompleted] = useState<Set<string>>(new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set(['Done Today'])); // Done Today collapsed by default
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const prevProgressRef = React.useRef(todayProgress);

  React.useEffect(() => {
    let isCancelled = false;
    const loadPrefs = async () => {
      const [savedSortBy, savedFilter, savedCollapsed] = await Promise.all([
        getStorageValue<'time' | 'category'>(STORAGE_KEYS.sortBy),
        getStorageValue<string>(STORAGE_KEYS.filterCategory),
        getStorageValue<string[] | Set<string>>(STORAGE_KEYS.collapsedGroups),
      ]);
      if (isCancelled) return;

      if (savedSortBy === 'time' || savedSortBy === 'category') {
        setSortBy(savedSortBy);
      }
      if (savedFilter) {
        setFilterCategoryId(savedFilter);
      }
      if (Array.isArray(savedCollapsed) || savedCollapsed instanceof Set) {
        const collapsed = new Set(savedCollapsed);
        const legacyNames = new Set(savedCollapsed);
        for (const category of categories) {
          if (!legacyNames.has(category.name)) continue;
          // These names also identify built-in groups and must keep their own preference.
          if (['Morning', 'Day & Anytime', 'Evening', 'Done Today', 'Frequently used', 'Uncategorized'].includes(category.name)) continue;
          collapsed.add(`cat:${category.id}`);
          collapsed.delete(category.name);
        }
        setCollapsedGroups(collapsed);
      }
      setPrefsLoaded(true);
    };
    void loadPrefs();
    return () => {
      isCancelled = true;
    };
  }, []);

  // Persist settings
  React.useEffect(() => {
    if (!prefsLoaded) return;
    void Promise.all([
      setStorageValue(STORAGE_KEYS.sortBy, sortBy),
      setStorageValue(STORAGE_KEYS.filterCategory, filterCategoryId),
    ]);
  }, [filterCategoryId, prefsLoaded, sortBy]);

  React.useEffect(() => {
    if (!prefsLoaded) return;
    void setStorageValue(STORAGE_KEYS.collapsedGroups, Array.from(collapsedGroups));
  }, [collapsedGroups, prefsLoaded]);

  const toggleGroupCollapse = (title: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  // Track completions to trigger the 3s delay
  React.useEffect(() => {
    const newlyDone = habits.filter(h => {
      if (h.keepInListWhenDone) return false;

      const p = todayProgress[h.id];
      const isDone = (p?.completions || 0) > 0 || p?.completed;

      const prevP = prevProgressRef.current[h.id];
      const wasDone = (prevP?.completions || 0) > 0 || prevP?.completed;

      return isDone && !wasDone;
    });

    if (newlyDone.length > 0) {
      newlyDone.forEach(h => {
        setRecentlyCompleted(prev => {
          const next = new Set(prev);
          next.add(h.id);
          return next;
        });

        setTimeout(() => {
          setRecentlyCompleted(prev => {
            const next = new Set(prev);
            next.delete(h.id);
            return next;
          });
        }, 3000);
      });
    }
    prevProgressRef.current = todayProgress;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayProgress, habits]);

  const getUsage = useMemo(() => getRecentHabitUsage(logs, today), [logs, today]);
  // Rank by finished days only so check-ins never move cards within a group.
  const rankedHabits = useMemo(() => rankHabitsByUsage(habits, logs, today), [habits, logs, today]);

  const filteredHabits = useMemo(() => {
    let result = rankedHabits;
    if (filterCategoryId === 'daily-minimum') {
      result = result.filter(h => h.dailyMinimum);
    } else if (!isFrequent && filterCategoryId !== 'all') {
      result = result.filter(h => h.categoryId === filterCategoryId);
    }
    // Filter out skipped habits for today
    result = result.filter(h => !todayProgress[h.id]?.skipped);
    return result;
  }, [rankedHabits, filterCategoryId, todayProgress, isFrequent]);

  const groupedHabits = useMemo<HabitSection[]>(() => {
    const groups: HabitSection[] = [];
    const doneTodayHabits: Habit[] = [];

    const getIsDone = (h: Habit) => (todayProgress[h.id]?.completions || 0) > 0 || todayProgress[h.id]?.completed;
    const getWasDone = (h: Habit) => (prevProgressRef.current[h.id]?.completions || 0) > 0 || prevProgressRef.current[h.id]?.completed;

    if (isFrequent) {
      const frequent = filteredHabits.filter(habit => getUsage(habit).days > 0);
      return frequent.length ? [{ title: 'Frequently used', habits: frequent }] : [];
    }

    const filteredAndSplit = filteredHabits.filter(h => {
      const isDone = getIsDone(h);
      const wasDone = getWasDone(h);
      const isJustDone = isDone && !wasDone;

      if (isDone && !h.keepInListWhenDone && !recentlyCompleted.has(h.id) && !isJustDone) {
        doneTodayHabits.push(h);
        return false;
      }
      return true;
    });

    if (sortBy === 'time') {
      const timeGroups: Record<string, Habit[]> = {
        'Morning': [],
        'Day & Anytime': [],
        'Evening': []
      };

      filteredAndSplit.forEach(h => {
        if (h.timeOfDay === 'morning') timeGroups['Morning'].push(h);
        else if (h.timeOfDay === 'evening') timeGroups['Evening'].push(h);
        else timeGroups['Day & Anytime'].push(h);
      });

      if (timeGroups['Morning'].length > 0) groups.push({ title: 'Morning', habits: timeGroups['Morning'] });
      if (timeGroups['Day & Anytime'].length > 0) groups.push({ title: 'Day & Anytime', habits: timeGroups['Day & Anytime'] });
      if (timeGroups['Evening'].length > 0) groups.push({ title: 'Evening', habits: timeGroups['Evening'] });
    } else {
      for (const category of categories) {
        const members = filteredAndSplit.filter(habit => habit.categoryId === category.id);
        if (members.length) groups.push({ title: categoryName(category), category, habits: members });
      }
      const uncategorized = filteredAndSplit.filter(habit => !categories.some(category => category.id === habit.categoryId));
      if (uncategorized.length) groups.push({ title: 'Uncategorized', habits: uncategorized });
    }

    // Stable partition keeps the weekly usage order within each priority.
    groups.forEach(group => {
      group.habits.sort((a, b) => {
        return Number(!!b.isMain) - Number(!!a.isMain);
      });
    });

    // Add Done Today group at the end
    if (doneTodayHabits.length > 0) {
      groups.push({ title: 'Done Today', habits: doneTodayHabits });
    }

    return groups;
  }, [isFrequent, filteredHabits, sortBy, categories, todayProgress, recentlyCompleted, getUsage]);

  const moneyHabitIds = useMemo(() => new Set(habits.filter(h => h.goalFormat === '$').map(h => h.id)), [habits]);

  const totalFragments = useMemo(() => {
    return (Object.entries(todayProgress) as [string, DailyProgress][]).reduce((sum, [id, p]) => {
      if (moneyHabitIds.has(id)) return sum;
      return sum + (p.completions || 0);
    }, 0);
  }, [todayProgress, moneyHabitIds]);

  const totalMoney = useMemo(() => {
    return (Object.entries(todayProgress) as [string, DailyProgress][]).reduce((sum, [id, p]) => {
      if (!moneyHabitIds.has(id)) return sum;
      return sum + (p.moneyEarned || 0);
    }, 0);
  }, [todayProgress, moneyHabitIds]);

  const hasMoneyHabits = moneyHabitIds.size > 0;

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
    <div className="compact-workspace space-y-2 pb-4">
      {/* Header Dashboard */}
      <HeaderDashboard
        habits={habits}
        logs={logs}
        todayProgress={todayProgress}
        userTimezone={userTimezone}
        userWeekStart={userWeekStart}
      />

      {/* Filter & Sort Bar — transparent, no background plate */}
      <div className="habit-filters relative z-10 flex items-center gap-0.5 overflow-x-auto scrollbar-hide py-1">
        <button
          disabled={isFrequent}
          onClick={() => setSortBy(sortBy === 'time' ? 'category' : 'time')}
          aria-label={`Group by ${sortBy === 'time' ? 'category' : 'time'}`}
          title={`Grouped by ${sortBy === 'time' ? 'time' : 'category'}. Switch grouping`}
          className="habit-filter-button habit-grouping-button flex items-center justify-center active:scale-95"
        >
          {sortBy === 'time' ? <Clock size={14} /> : <LayoutGrid size={14} />}
        </button>

        <button
          onClick={() => setFilterCategoryId('all')}
          aria-pressed={filterCategoryId === 'all'}
          className="habit-filter-button active:scale-95"
        >
          All
        </button>

        {showFrequentHabits && (
          <button
            onClick={() => setFilterCategoryId('frequent')}
            aria-pressed={isFrequent}
            aria-label="Frequently used habits"
            title="Frequently used habits"
            className="habit-filter-button flex items-center justify-center active:scale-95"
          >
            <Zap size={16} aria-hidden="true" />
          </button>
        )}

        <button
          onClick={() => setFilterCategoryId('daily-minimum')}
          aria-pressed={filterCategoryId === 'daily-minimum'}
          aria-label="Daily minimum habits"
          title="Daily minimum habits"
          className="habit-filter-button flex items-center justify-center active:scale-95"
        >
          <Gem size={16} aria-hidden="true" fill={filterCategoryId === 'daily-minimum' ? "currentColor" : "none"} />
        </button>

        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setFilterCategoryId(cat.id)}
            aria-pressed={filterCategoryId === cat.id}
            className="habit-filter-button active:scale-95"
          >
            <CategoryLabel category={cat} />
          </button>
        ))}
      </div>

      {/* Habit List with Groups */}
      <div className="pb-4 flex flex-col">
        {groupedHabits.length > 0 ? (
          groupedHabits.map((group, idx) => {
            const key = group.category ? `cat:${group.category.id}` : group.title;
            return (
              <div
                key={key}
                style={{ position: 'relative', zIndex: groupedHabits.length - idx }}
              >
                <HabitGroup
                  title={group.title}
                  category={group.category}
                  isFirst={idx === 0}
                  habits={group.habits}
                  categories={categories}
                  todayProgress={todayProgress}
                  activeHabitIds={activeHabitIds}
                  intervalAudioStatuses={intervalAudioStatuses}
                  onRetryIntervalAudio={onRetryIntervalAudio}
                  onUpdateProgress={onUpdateProgress}
                  onToggleTimer={onToggleTimer}
                  onIncrementCompletion={onIncrementCompletion}
                  onDecrementCompletion={onDecrementCompletion}
                  onSkipHabit={onSkipHabit}
                  onViewDetail={onViewDetail}
                  swipedHabitId={swipedHabitId}
                  setSwipedHabitId={setSwipedHabitId}
                  isCollapsed={collapsedGroups.has(key)}
                  onToggleCollapse={() => toggleGroupCollapse(key)}
                />
              </div>
            );
          })
        ) : (
          <div className="habit-empty text-center py-12 rounded-block border">
            <div className="w-14 h-14 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-3 text-white/30">
              <Filter size={24} />
            </div>
            <h3 className="text-base font-bold text-white/60 tracking-tight">{isFrequent ? 'No recent habits' : 'Nothing here...'}</h3>
            <p className="text-xs text-white/40 mt-1">{isFrequent ? 'Habits appear here when you record progress in the last 7 days.' : 'Try another category or add a new habit!'}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default HabitList;
