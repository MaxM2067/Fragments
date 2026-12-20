
import React, { useState, useMemo } from 'react';
import { Habit, Category, DailyProgress } from '../types';
import { getIconById, isImageIcon } from '../constants';
import { Play, Pause, Check, Minus, Star, Gem, Pencil, LoaderCircle } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { getStorageValue, NOTES_KEY_PREFIX } from '../utils/storage';
import { formatTimerDuration, getHabitIntervalDuration, intervalSessionElapsed, timerGoalSeconds } from '../utils/intervalTimer';
import type { IntervalAudioStatus } from '../hooks/useIntervalSpeech';

interface Props {
  readOnly?: boolean;
  allowSkip?: boolean;
  subtitle?: React.ReactNode;
  habit: Habit;
  category?: Category;
  progress?: DailyProgress;
  isRunning: boolean;
  intervalAudioStatus?: IntervalAudioStatus;
  onRetryIntervalAudio?: (id: string) => void;
  onUpdate: (habitId: string, update: Partial<DailyProgress>) => void;
  onToggleTimer: (habitId: string) => void;
  onIncrementCompletion: (habitId: string) => void;
  onDecrementCompletion: (habitId: string) => void;
  onSkip: (habitId: string) => void;
  isSwiped: boolean;
  onSwipe: (id: string | null) => void;
  onViewDetail: (id: string) => void;
}

// SVG circular progress ring component
const CircularProgress: React.FC<{
  percent: number;
  size: number;
  stroke?: number;
  segments?: number;
  filledSegments?: number;
  color?: string;
  id: string;
}> = ({ percent, size, stroke = 4, segments, filledSegments, color = '#34D399', id }) => {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const gradId = `habit-grad-${id}`;

  if (segments && segments > 0) {
    // Segmented ring for multi-step habits
    const gap = 4; // gap in degrees between segments
    const totalGap = gap * segments;
    const totalArc = 360 - totalGap;
    const segArc = totalArc / segments;

    return (
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={size} y2={size}>
            <stop offset="0%" stopColor="var(--color-progress-start)" />
            <stop offset="50%" stopColor="var(--color-progress-mid)" />
            <stop offset="100%" stopColor="var(--color-progress-end)" />
          </linearGradient>
        </defs>
        {Array.from({ length: segments }).map((_, i) => {
          const startAngle = i * (segArc + gap) + gap / 2;
          const endAngle = startAngle + segArc;
          const startRad = (startAngle * Math.PI) / 180;
          const endRad = (endAngle * Math.PI) / 180;
          const cx = size / 2;
          const cy = size / 2;

          const x1 = cx + r * Math.cos(startRad);
          const y1 = cy + r * Math.sin(startRad);
          const x2 = cx + r * Math.cos(endRad);
          const y2 = cy + r * Math.sin(endRad);
          const largeArc = segArc > 180 ? 1 : 0;

          const filled = filledSegments !== undefined ? i < filledSegments : false;

          return (
            <path
              key={i}
              d={`M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`}
              fill="none"
              stroke={filled ? `url(#${gradId})` : 'rgba(0,0,0,0.06)'}
              strokeWidth={stroke}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    );
  }

  // Continuous ring for timer-based progress
  return (
    <svg width={size} height={size} className="absolute inset-0 -rotate-90">
      <defs>
        <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={size} y2={size}>
          <stop offset="0%" stopColor="var(--color-progress-start)" />
          <stop offset="50%" stopColor="var(--color-progress-mid)" />
          <stop offset="100%" stopColor="var(--color-progress-end)" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(0,0,0,0.06)" strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={circ - (circ * percent) / 100}
        style={{ transition: 'stroke-dashoffset 0.5s ease' }}
      />
    </svg>
  );
};

const HabitCard: React.FC<Props> = ({
  readOnly = false,
  allowSkip = true,
  subtitle,
  habit,
  category,
  progress,
  isRunning,
  intervalAudioStatus,
  onRetryIntervalAudio,
  onToggleTimer,
  onIncrementCompletion,
  onDecrementCompletion,
  onSkip,
  isSwiped,
  onSwipe,
  onViewDetail
}) => {
  const reduceMotion = useReducedMotion();
  const [showMinus, setShowMinus] = useState(false);
  const [minusTimerKey, setMinusTimerKey] = useState(0);
  const elapsedTime = progress?.elapsedTime || 0;
  const completions = progress?.completions || 0;
  const stepsCompleted = progress?.stepsCompleted || 0;
  const moneyEarned = progress?.moneyEarned || 0;
  const isMultiStep = habit.stepType === 'multiple';
  const isMoneyGoal = habit.goalFormat === '$';
  const isDayCounter = habit.habitType === 'day_counter';

  const daysElapsed = useMemo(() => {
    if (!isDayCounter) return 0;
    const startMs = habit.dayCounterStartedAt ?? habit.createdAt;
    return Math.floor((Date.now() - startMs) / 86400000);
  }, [isDayCounter, habit.dayCounterStartedAt, habit.createdAt]);

  const isDayCounterGoalReached = isDayCounter && !!habit.dayCounterGoalDays && daysElapsed >= habit.dayCounterGoalDays;

  const [hasNotes, setHasNotes] = useState(false);

  React.useEffect(() => {
    let isCancelled = false;
    const loadHasNotes = async () => {
      const saved = await getStorageValue<unknown>(`${NOTES_KEY_PREFIX}${habit.id}`);
      if (isCancelled) return;
      if (!saved) {
        setHasNotes(false);
        return;
      }
      if (typeof saved === 'object' && saved !== null) {
        setHasNotes(
          Object.values(saved as Record<string, string>).some(content =>
            typeof content === 'string' && content.replace(/<[^>]*>/g, '').trim().length > 0
          )
        );
        return;
      }
      if (typeof saved === 'string') {
        setHasNotes(saved.replace(/<[^>]*>/g, '').trim().length > 0);
        return;
      }
      setHasNotes(false);
    };
    void loadHasNotes();
    return () => {
      isCancelled = true;
    };
  }, [habit.id]);

  // 7-second auto-return timer
  React.useEffect(() => {
    if (isSwiped) {
      const timer = setTimeout(() => {
        onSwipe(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [isSwiped, onSwipe]);

  // Timer for minus button
  React.useEffect(() => {
    if (showMinus) {
      const timer = setTimeout(() => setShowMinus(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [showMinus, minusTimerKey]);

  const stepsCount = useMemo(() => {
    if (!isMultiStep || !habit.goal || !habit.stepValue) return 0;
    return Math.floor(habit.goal / habit.stepValue);
  }, [isMultiStep, habit.goal, habit.stepValue]);

  const isActuallyCompleted = isDayCounter
    ? isDayCounterGoalReached
    : isMoneyGoal
      ? (isMultiStep ? stepsCount > 0 && stepsCompleted >= stepsCount : !!progress?.completed || moneyEarned > 0)
      : isMultiStep
        ? (stepsCount > 0 && stepsCompleted >= stepsCount)
        : !!progress?.completed || completions > 0;

  const handleIncrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowMinus(true);
    setMinusTimerKey(prev => prev + 1);
    onIncrementCompletion(habit.id);
  };

  const intervalDuration = getHabitIntervalDuration(habit);
  const goalSeconds = timerGoalSeconds(habit);
  const displayedElapsed = intervalDuration ? intervalSessionElapsed(elapsedTime, intervalDuration, isRunning) : elapsedTime;
  const isGoalHabit = goalSeconds > 0 && !isMultiStep;
  const hasTimer = (isGoalHabit || habit.oneTimeValue) && !isMultiStep;
  const progressPercent = isGoalHabit ? Math.min(100, (displayedElapsed / goalSeconds) * 100) : (isActuallyCompleted ? 100 : 0);

  const displayCount = isMoneyGoal ? moneyEarned : (isMultiStep ? stepsCompleted : completions);
  const shouldShowCountBadge = isMoneyGoal ? displayCount > 0 : ((isMultiStep && displayCount > 0) || (!isMultiStep && displayCount >= 2));
  const formatMoney = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, ''));

  // Circular progress config
  const iconWrapSize = 32;
  const ringSize = iconWrapSize + 6;
  const showRing = isDayCounter ? !!habit.dayCounterGoalDays : (isMultiStep ? stepsCount > 0 : isGoalHabit);
  const ringSegments = isDayCounter ? (habit.dayCounterMilestoneSteps || 0) : (isMultiStep ? stepsCount : 0);
  const ringFilledSegments = isDayCounter
    ? (habit.dayCounterMilestoneSteps && habit.dayCounterGoalDays ? Math.min(Math.floor((daysElapsed / habit.dayCounterGoalDays) * habit.dayCounterMilestoneSteps), habit.dayCounterMilestoneSteps) : undefined)
    : (isMultiStep ? Math.min(stepsCompleted, stepsCount) : undefined);
  const ringPercent = isDayCounter && habit.dayCounterGoalDays ? Math.min(100, (daysElapsed / habit.dayCounterGoalDays) * 100) : (isMultiStep ? 0 : progressPercent);

  return (
    <div className="relative group rounded-block flex flex-col">
      {/* Background Action: Skip today */}
      {allowSkip && <div className="habit-skip-slot" aria-hidden={!isSwiped}>
        <button
          type="button"
          tabIndex={isSwiped ? 0 : -1}
          disabled={!isSwiped}
          aria-label={`Skip ${habit.name} today`}
          onClick={(e) => { e.stopPropagation(); onSkip(habit.id); }}
          className="habit-skip-button active:scale-95"
        >
          <Minus size={16} strokeWidth={2} />
          <span>Skip today</span>
        </button>
      </div>}

      <motion.div
        drag={allowSkip ? "x" : false}
        dragDirectionLock={true}
        dragConstraints={{ left: -110, right: 0 }}
        dragElastic={0.15}
        dragSnapToOrigin={false}
        onDragStart={() => onSwipe(habit.id)}
        onDragEnd={(_, info) => {
          if (info.offset.x < -50) {
            onSwipe(habit.id);
          } else {
            onSwipe(null);
          }
        }}
        animate={{
          x: isSwiped ? -110 : 0,
          opacity: 1,
          scale: 1
        }}
        transition={{ type: 'tween', duration: reduceMotion ? 0 : 0.12 }}
        className={`habit-card relative z-20 w-full rounded-block border cursor-pointer active:scale-[0.995]
          ${isActuallyCompleted ? 'habit-card-completed' : ''}
          ${habit.dailyMinimum ? 'habit-card-minimum' : ''}`}
        style={{
          paddingTop: 'var(--spacing-card-py)',
          paddingBottom: 'var(--spacing-card-py)',
          paddingLeft: 'var(--spacing-card-px)',
          paddingRight: 'var(--spacing-card-px)'
        }}
        onClick={() => onViewDetail(habit.id)}
      >
        {habit.dailyMinimum && <Gem size={10} className="habit-minimum-mark" aria-label="Daily minimum" />}
        {habit.isMain && (
          <div className="absolute -top-2 -left-2 bg-amber-500 text-white p-0.5 rounded-full shadow-md z-30 border-2 border-white">
            <Star size={10} fill="currentColor" />
          </div>
        )}
        {hasNotes && (
          <div className="absolute top-1.5 right-12 z-30 pointer-events-none">
            <Pencil size={11} className="text-slate-400" strokeWidth={2.5} />
          </div>
        )}

        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 w-full">
          {/* Icon with circular progress ring */}
          <div className="relative shrink-0 flex items-center justify-center" style={{ width: ringSize, height: ringSize }}>
            {showRing && (
              <CircularProgress
                percent={ringPercent}
                size={ringSize}
                id={habit.id}
                segments={ringSegments > 0 ? ringSegments : undefined}
                filledSegments={ringFilledSegments}
                color="var(--color-accent, #F59E0B)"
              />
            )}
            <div
              className={`w-[${iconWrapSize}px] h-[${iconWrapSize}px] rounded-full flex items-center justify-center text-white`}
              style={{
                backgroundColor: isImageIcon(habit.icon) ? 'transparent' : category?.color || 'var(--color-text-muted)',
                width: iconWrapSize,
                height: iconWrapSize,
              }}
            >
              {React.cloneElement(getIconById(habit.icon) as React.ReactElement, { size: 18 })}
            </div>
          </div>

          {/* Info + Timer inline */}
          <div className="min-w-0 flex flex-col justify-center">
            <div
              className={`font-bold leading-tight line-clamp-2 ${isActuallyCompleted ? '' : 'text-cozy-text'}`}
              style={{
                fontSize: 'var(--font-size-habit-name, 1.1rem)',
                color: isActuallyCompleted ? 'var(--color-text-completed)' : undefined
              }}
            >
              {habit.name}
            </div>
            {subtitle && <div className="mt-0.5 text-[10px] leading-tight tabular-nums text-slate-500">{subtitle}</div>}
            {isDayCounter && habit.dayCounterGoalDays && !isDayCounterGoalReached ? (
              <div className="flex items-center gap-2 mt-0.5 overflow-hidden text-[11px] font-black tabular-nums text-slate-400 shrink-0">
                Goal: {habit.dayCounterGoalDays} days
              </div>
            ) : (
              <div className="flex items-center gap-2 mt-0.5 overflow-hidden">
                {/* Inline timer */}
                {hasTimer && (
                  <div className="flex items-center gap-1.5 min-w-0">

                    <span className={`text-xs font-semibold tabular-nums truncate ${isRunning ? 'text-amber-500' : 'text-slate-400'}`}>
                      {formatTimerDuration(displayedElapsed)}
                      {isGoalHabit && <span className="text-slate-300">/{intervalDuration ? formatTimerDuration(intervalDuration) : `${habit.goal}m`}</span>}
                    </span>
                  </div>
                )}
                {/* Inline multi-step counter */}
                {isMultiStep && stepsCount > 0 && (
                  <span className="text-[11px] font-black tabular-nums text-amber-500 shrink-0">
                    {stepsCompleted}/{stepsCount}
                  </span>
                )}
              </div>
            )}
            {intervalAudioStatus === 'preparing' && !isRunning && (
              <span role="status" className="text-[10px] text-slate-500">Preparing audio…</span>
            )}
            {intervalAudioStatus === 'unavailable' && (
              <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                <span>Keep screen on · background audio unavailable</span>
                {!isRunning && onRetryIntervalAudio && (
                  <button type="button" className="min-h-8 px-1 text-emerald-700 font-semibold active:scale-95"
                    onClick={e => { e.stopPropagation(); onRetryIntervalAudio(habit.id); }}>
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Check / Decrement buttons */}
          <div className="flex items-center gap-1 shrink-0 justify-end" onClick={(e) => e.stopPropagation()}>
            {hasTimer && !isDayCounter && (
                    <button
                      disabled={readOnly || (!isRunning && intervalAudioStatus === 'preparing')}
                      aria-label={`${isRunning ? "Pause" : intervalAudioStatus === 'preparing' ? "Preparing audio for" : "Start"} ${habit.name}`}
                      onClick={(e) => { e.stopPropagation(); onToggleTimer(habit.id); }}
                      className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border transition-all ${isRunning
                        ? 'bg-amber-500 text-white shadow-sm border-amber-600/20'
                        : 'bg-slate-50 text-amber-500 border-amber-200/50'}`}
                    >
                      {isRunning ? <Pause size={16} fill="currentColor" /> : intervalAudioStatus === 'preparing'
                        ? <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" />
                        : <Play size={16} fill="currentColor" className="ml-0.5" />}
                    </button>
            )}
            {isDayCounter ? (
              <div
                className={`w-11 h-11 rounded-full flex flex-col items-center justify-center relative z-10 border ${isDayCounterGoalReached ? 'bg-emerald-500 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-200'}`}
              >
                <span className="text-[18px] font-black leading-none -mb-0.5">{daysElapsed}</span>
                <span className={`text-[10px] font-bold ${isDayCounterGoalReached ? 'text-emerald-100' : 'text-slate-400'}`}>days</span>
              </div>
            ) : (
              <>

                  {showMinus && (displayCount > 0 || isActuallyCompleted) && (
                    <button
                      disabled={readOnly}
                      aria-label={`Undo ${habit.name}`}
                      onClick={(e) => { e.stopPropagation(); onDecrementCompletion(habit.id); setMinusTimerKey(prev => prev + 1); }}
                      className="w-11 h-11 bg-slate-200/60 text-slate-500 rounded-block flex items-center justify-center active:scale-90 shrink-0 mr-0 border border-slate-300/30"
                    >
                      <Minus size={16} strokeWidth={3} />
                    </button>
                  )}


                <div className="relative">
                  <button
                    disabled={readOnly}
                    aria-label={`Complete ${habit.name}`}
                    onClick={handleIncrement}
                    className={`w-11 h-11 rounded-block flex items-center justify-center transition-colors duration-100 active:scale-95 relative z-10 border ${isActuallyCompleted
                      ? 'bg-emerald-500 text-white border-emerald-600'
                      : 'bg-white text-emerald-500 border-emerald-100'
                      }`}
                  >
                    {isMoneyGoal ? (
                      <span className="text-[10px] font-black">+${formatMoney(habit.stepValue || 1)}</span>
                    ) : !isMultiStep && habit.rewardValue && habit.rewardValue > 1 ? (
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
              </>
            )}
          </div>
        </div>

      </motion.div>
    </div>
  );
};

export default HabitCard;
