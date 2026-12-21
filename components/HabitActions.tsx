import React, { useEffect, useState } from 'react';
import { Check, LoaderCircle, Minus, Pause, Play } from 'lucide-react';
import type { DailyProgress, Habit } from '../types';
import type { IntervalAudioStatus } from '../hooks/useIntervalSpeech';
import { timerGoalSeconds } from '../utils/intervalTimer';

export function getHabitActionState(habit: Habit, progress?: DailyProgress) {
  const isMultiStep = habit.stepType === 'multiple';
  const isMoneyGoal = habit.goalFormat === '$';
  const stepsCount = isMultiStep && habit.goal && habit.stepValue ? Math.floor(habit.goal / habit.stepValue) : 0;
  const steps = progress?.stepsCompleted ?? 0;
  const displayCount = isMoneyGoal ? progress?.moneyEarned ?? 0 : isMultiStep ? steps : progress?.completions ?? 0;
  const completed = isMultiStep ? stepsCount > 0 && steps >= stepsCount : !!progress?.completed || displayCount > 0;
  const hasTimer = !isMultiStep && !!(timerGoalSeconds(habit) || habit.oneTimeValue);
  return { stepsCount, isMultiStep, isMoneyGoal, displayCount, completed, hasTimer };
}

interface Props {
  habit: Habit;
  progress?: DailyProgress;
  isRunning: boolean;
  readOnly?: boolean;
  header?: boolean;
  intervalAudioStatus?: IntervalAudioStatus;
  onIncrementCompletion: (id: string) => void;
  onDecrementCompletion: (id: string) => void;
  onToggleTimer: (id: string) => void;
}

const formatMoney = (value: number) => Number(value.toFixed(2)).toString();

export default function HabitActions({ habit, progress, isRunning, readOnly, header, intervalAudioStatus,
  onIncrementCompletion, onDecrementCompletion, onToggleTimer }: Props) {
  const { isMultiStep, isMoneyGoal, displayCount, completed, hasTimer } = getHabitActionState(habit, progress);
  const shouldShowCountBadge = displayCount > 0 && (isMoneyGoal || isMultiStep || displayCount >= 2);
  const [undoClicks, setUndoClicks] = useState(0);
  const undoVisible = undoClicks > 0;
  const showUndo = () => setUndoClicks(count => count + 1);
  useEffect(() => {
    if (!undoClicks) return;
    const timeout = setTimeout(() => setUndoClicks(0), 5000);
    return () => clearTimeout(timeout);
  }, [undoClicks]);

  return (
    <div className="flex items-center gap-1 shrink-0" onClick={event => event.stopPropagation()}>
      {hasTimer && (
        <button
          disabled={readOnly || (!isRunning && intervalAudioStatus === 'preparing')}
          aria-label={`${isRunning ? "Pause" : intervalAudioStatus === 'preparing' ? "Preparing audio for" : "Start"} ${habit.name}`}
          onClick={() => onToggleTimer(habit.id)}
          className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border active:scale-95 transition-colors ${isRunning
            ? 'bg-amber-500 text-white shadow-sm border-amber-600/20'
            : 'bg-slate-50 text-amber-500 border-amber-200/50'}`}
        >
          {isRunning ? <Pause size={16} fill="currentColor" /> : intervalAudioStatus === 'preparing'
            ? <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" />
            : <Play size={16} fill="currentColor" className="ml-0.5" />}
        </button>
      )}
      {undoVisible && (displayCount > 0 || completed) && (
        <button
          disabled={readOnly}
          aria-label={`Undo ${habit.name}`}
          onClick={() => { onDecrementCompletion(habit.id); showUndo(); }}
          className="w-11 h-11 bg-slate-200/60 text-slate-500 rounded-block flex items-center justify-center active:scale-90 shrink-0 mr-0 border border-slate-300/30"
        >
          <Minus size={16} strokeWidth={3} />
        </button>
      )}
      <div className="relative">
        <button
          disabled={readOnly}
          aria-label={`Complete ${habit.name}`}
          onClick={() => { showUndo(); onIncrementCompletion(habit.id); }}
          className={`w-11 h-11 rounded-block flex items-center justify-center transition-colors duration-100 active:scale-95 relative z-10 border ${completed
            ? 'bg-emerald-500 text-white border-emerald-600'
            : 'bg-card text-emerald-500 border-emerald-100'
            }`}
        >
          {!header && isMoneyGoal ? (
            <span className="text-[10px] font-black">+${formatMoney(habit.stepValue || 1)}</span>
          ) : !header && !isMultiStep && habit.rewardValue && habit.rewardValue > 1 ? (
            <span className="text-base font-black">+{habit.rewardValue}</span>
          ) : (
            <Check size={24} strokeWidth={4} />
          )}
        </button>
        {shouldShowCountBadge && (
          <span
            className="absolute -top-1 -right-1 bg-emerald-500 text-white text-[10px] font-black min-w-[1.25rem] h-5 px-1 rounded-full flex items-center justify-center shadow-sm border-2 border-white z-20"
          >
            {isMoneyGoal ? `$${formatMoney(displayCount)}` : displayCount}
          </span>
        )}
      </div>
    </div>
  );
}
