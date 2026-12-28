
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface Category {
  icon?: string;
  id: string;
  name: string;
  color: string;
}

export type GoalFormat = 'min' | 'times' | '$';
export type StepType = 'single' | 'multiple';
export type HabitType = 'standard' | 'day_counter' | 'interval_timer';

export interface TimerInterval {
  phrase: string;
  seconds: number;
}

export interface IntervalTimer {
  intervals: TimerInterval[];
  rounds: number;
}

export interface HabitTimerEntry {
  startedAt: number;
  accumulatedTime: number;
  endElapsed?: number; // Stop at the end of the current interval workout.
  date?: string; // Day on which an interval workout was started.
}

export interface Habit {
  id: string;
  name: string;
  categoryId: string;
  description?: string;
  icon: string;
  repetition: 'daily' | 'weekly' | 'custom';
  timeOfDay: TimeOfDay;
  oneTimeValue?: number; // In minutes
  goal?: number; // Goal value in goalFormat units
  rewardValue?: number; // Fragments earned per completion (for min/times)
  stepType?: StepType; // 'single' (default) or 'multiple'
  goalFormat?: GoalFormat; // 'min' (default), 'times', or '$'
  stepValue?: number; // Value per step in goalFormat units (also $ per step for '$' goals)
  isMain?: boolean;
  dailyMinimum?: boolean;
  keepInListWhenDone?: boolean;
  notesTemplate?: string;
  createdAt: number;
  // Day Counter fields
  habitType?: HabitType;
  intervalTimer?: IntervalTimer;
  dayCounterStartedAt?: number; // unix ms — start of current run
  dayCounterGoalDays?: number; // optional day target
  dayCounterMilestoneSteps?: number; // how many equal milestone segments
  dayCounterFragValue?: number; // fragments awarded per reward period
  dayCounterFragEveryDays?: number; // reward period in days
}

export interface DailyProgress {
  habitId: string;
  completed: boolean;
  completions: number; // Fragment completions (for min/times habits)
  rewardCycles?: number; // Full reward-earning cycles recorded on this date.
  rewardTenths?: number; // Earned this day before carrying fractions across days.
  elapsedTime: number; // In seconds
  stepsCompleted: number; // Steps done today (for multi-step habits)
  moneyEarned: number; // $ earned today (for $ habits)
  skipped?: boolean;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  mood: number; // -3 to 3
  progress: Record<string, DailyProgress>;
}

export interface TaskSchedule {
  startDate: string;
  startTime?: string; // HH:mm, device-local wall time (no UTC conversion)
  endTime?: string; // Optional interval end, same local clock
  repeat: 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
  weekdays: number[]; // Sunday = 0
}

export interface Task extends Habit {
  schedule: TaskSchedule;
}

export interface TaskOccurrence extends DailyProgress {
  dueDate: string;
  completedOn?: string;
  updatedOn?: string;
  timerStartedAt?: number;
}

export type TaskRecords = Record<string, Record<string, TaskOccurrence>>;

export type TaskPeriod = 'all' | 'yesterday' | 'today' | 'tomorrow' | 'week' | 'month';
export interface TaskPeriodRange {
  start: string;
  end: string;
}
export interface TaskPeriodEntry {
  progress: TaskOccurrence;
  displayDate: string; // Carried-over date in the selected period; original dueDate is retained.
}

export type ViewState = 'habits' | 'tasks' | 'statistics' | 'settings' | 'add-habit' | 'habit-detail' | 'add-task' | 'task-detail';
