import { motion, useReducedMotion } from 'framer-motion';
import { Pause, Play, X } from 'lucide-react';
import type { Habit } from '../types';
import { getIconById } from '../constants';
import { formatTimerDuration, getHabitIntervalDuration, intervalSessionElapsed, timerGoalSeconds } from '../utils/intervalTimer';

interface Props {
  item: Habit;
  elapsed: number;
  running: boolean;
  disabled: boolean;
  onToggle: () => void;
  onDismiss: () => void;
}

export default function TimerPlayer({ item, elapsed, running, disabled, onToggle, onDismiss }: Props) {
  const interval = getHabitIntervalDuration(item);
  const seconds = interval ? intervalSessionElapsed(elapsed, interval, running) : elapsed;
  const goal = timerGoalSeconds(item);
  const reducedMotion = useReducedMotion();

  return (
    <div className="overflow-hidden">
      <motion.section
        aria-label="Timer player"
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={reducedMotion ? 0 : 0.5}
        dragMomentum={false}
        onDragEnd={(_, { offset }) => {
          if (Math.abs(offset.x) >= 80 && Math.abs(offset.x) > Math.abs(offset.y) * 1.5) onDismiss();
        }}
        className="relative flex h-14 items-center gap-2 border-t border-[var(--color-border)] bg-white px-3 touch-pan-y"
      >
        <span aria-hidden="true" className="flex w-8 shrink-0 justify-center text-slate-600">{getIconById(item.icon)}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{item.name}</div>
          <div className="text-xs tabular-nums text-slate-600">
            {formatTimerDuration(seconds)}{goal > 0 && ' / ' + formatTimerDuration(goal)}
          </div>
        </div>
        <button type="button" disabled={disabled} onClick={onToggle}
          aria-label={`${running ? 'Pause' : 'Start'} ${item.name}`}
          className="grid place-items-center rounded-full bg-amber-50 text-amber-700 active:scale-95">
          {running ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <button type="button" onClick={onDismiss} aria-label="Hide timer player"
          className="grid place-items-center rounded-full text-slate-500 active:scale-95">
          <X size={16} />
        </button>
        {goal > 0 && <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-50">
          <div className="h-full origin-left bg-[var(--color-accent)]" style={{ transform: `scaleX(${Math.min(1, seconds / goal)})` }} />
        </div>}
      </motion.section>
    </div>
  );
}
