import { CategoryLabel } from './CategoryLabel';

import React, { useState, useMemo } from 'react';
import { Habit, Category, DailyProgress } from '../types';
import HabitCard from './HabitCard';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { getIconById, isImageIcon } from '../constants';
import type { IntervalAudioStatus } from '../hooks/useIntervalSpeech';

interface HabitGroupProps {
    title: string;
    category?: Category;
    isFirst?: boolean;
    habits: Habit[];
    categories: Category[];
    todayProgress: Record<string, DailyProgress>;
    activeHabitIds: Set<string>;
    intervalAudioStatuses?: Record<string, IntervalAudioStatus>;
    onRetryIntervalAudio?: (id: string) => void;
    onUpdateProgress: (habitId: string, update: Partial<DailyProgress>) => void;
    onToggleTimer: (habitId: string) => void;
    onIncrementCompletion: (habitId: string) => void;
    onDecrementCompletion: (habitId: string) => void;
    onSkipHabit: (habitId: string) => void;
    onViewDetail: (id: string) => void;
    swipedHabitId: string | null;
    setSwipedHabitId: (id: string | null) => void;
    isCollapsed: boolean;
    onToggleCollapse: () => void;
}

const HabitGroup: React.FC<HabitGroupProps> = ({
    title,
    category,
    isFirst,
    habits,
    categories,
    todayProgress,
    activeHabitIds,
    intervalAudioStatuses,
    onRetryIntervalAudio,
    onUpdateProgress,
    onToggleTimer,
    onIncrementCompletion,
    onDecrementCompletion,
    onSkipHabit,
    onViewDetail,
    swipedHabitId,
    setSwipedHabitId,
    isCollapsed,
    onToggleCollapse,
}) => {
    const isCollapsible = habits.length > 1 || (!category && title === 'Done Today');

    const effectivelyExpanded = !isCollapsible || !isCollapsed;

    const firstHabit = habits[0];
    const firstCategory = categories.find(c => c.id === firstHabit.categoryId);

    const summaryText = useMemo(() => {
        if (habits.length <= 1) return firstHabit.name;
        return `${firstHabit.name}, +${habits.length - 1} more`;
    }, [habits, firstHabit]);

    return (
        <div className="habit-group-container">
            <div className="habit-group-header" style={{ marginTop: isFirst ? '0.1rem' : undefined }}>
                <span className="habit-group-title">{category ? <CategoryLabel category={category} /> : title}</span>
                <div className="habit-group-line" />
                {isCollapsible && (
                    <button
                        onClick={onToggleCollapse}
                        aria-label={`Toggle ${title}`}
                        aria-expanded={!isCollapsed}
                        className="habit-group-toggle"
                    >
                        {!isCollapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                )}
            </div>


                {effectivelyExpanded ? (
                    <div
                        className="space-y-2"
                        style={{
                            gap: 'var(--spacing-list-gap, 0.5rem)',
                            position: 'relative',
                            zIndex: 2, /* Higher than headers */
                        }}
                    >
                        <div className="grid" style={{ gap: 'var(--spacing-list-gap, 0.5rem)' }}>
                            {habits.map(habit => (
                                <HabitCard
                                    key={habit.id}
                                    habit={habit}
                                    category={categories.find(c => c.id === habit.categoryId)}
                                    progress={todayProgress[habit.id]}
                                    isRunning={activeHabitIds.has(habit.id)}
                                    intervalAudioStatus={intervalAudioStatuses?.[habit.id]}
                                    onRetryIntervalAudio={onRetryIntervalAudio}
                                    onUpdate={onUpdateProgress}
                                    onToggleTimer={onToggleTimer}
                                    onIncrementCompletion={onIncrementCompletion}
                                    onDecrementCompletion={onDecrementCompletion}
                                    onSkip={onSkipHabit}
                                    onViewDetail={onViewDetail}
                                    isSwiped={swipedHabitId === habit.id}
                                    onSwipe={(id) => setSwipedHabitId(id)}
                                />
                            ))}
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        aria-label={`Expand ${title}`}
                        aria-expanded={false}
                        className="habit-stack-container w-full text-left"
                        onClick={onToggleCollapse}
                    >
                        <div className="habit-stack-main">
                            <div className="habit-stack-content">
                                <div
                                    className="habit-stack-icon"
                                    style={{ backgroundColor: isImageIcon(firstHabit.icon) ? 'transparent' : firstCategory?.color || 'var(--color-text-muted)' }}
                                >
                                    {React.cloneElement(getIconById(firstHabit.icon) as React.ReactElement, { size: 22 })}
                                </div>
                                <div className="habit-stack-info">
                                    <div className="habit-stack-group-name">{category ? <CategoryLabel category={category} /> : title}</div>
                                    <div className="habit-stack-summary truncate">{summaryText}</div>
                                </div>
                            </div>
                        </div>
                    </button>
                )}

        </div>
    );
};

export default HabitGroup;
