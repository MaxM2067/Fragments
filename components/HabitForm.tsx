
import React, { useState, useMemo } from 'react';
import { Habit, Category, TimeOfDay, GoalFormat, StepType, HabitType } from '../types';
import { ICONS, getIconById } from '../constants';
import { ChevronLeft, Check, Save, Star, Layers, Zap, DollarSign, ChevronDown, Gem, Minus, FileText, Bold, Italic, List as ListIcon, ListOrdered, Trash2 } from 'lucide-react';
import { applyRichTextCommand, RichTextCommand } from '../utils/richTextCommands';

interface Props {
  taskMode?: boolean;
  scheduleFields?: React.ReactNode;
  habits: Habit[];
  categories: Category[];
  onSave: (habit: Habit) => void;
  onCancel: () => void;
  initialHabit?: Habit;
  isSkipped?: boolean;
  onToggleSkip?: (habitId: string) => void;
  onDelete?: (habitId: string) => void;
}

const HabitForm: React.FC<Props> = ({
  taskMode = false,
  scheduleFields,
  habits,
  categories,
  onSave,
  onCancel,
  initialHabit,
  isSkipped,
  onToggleSkip,
  onDelete
}) => {
  const [name, setName] = useState(initialHabit?.name || '');
  const [description, setDescription] = useState(initialHabit?.description || '');
  const [categoryId, setCategoryId] = useState(initialHabit?.categoryId || categories[0]?.id || '');
  const [habitType, setHabitType] = useState<HabitType>(initialHabit?.habitType || 'standard');
  const [icon, setIcon] = useState(initialHabit?.icon || ICONS[0].id);
  const [showIcons, setShowIcons] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(initialHabit?.timeOfDay || 'anytime');
  const [stepType, setStepType] = useState<StepType>(initialHabit?.stepType || 'single');
  const [goalFormat, setGoalFormat] = useState<GoalFormat>(initialHabit?.goalFormat || 'times');
  const [goal, setGoal] = useState<number | ''>(initialHabit?.goal || '');
  const [stepValue, setStepValue] = useState<number | ''>(initialHabit?.stepValue || '');
  const [oneTimeValue, setOneTimeValue] = useState<number | ''>(initialHabit?.oneTimeValue || '');
  const [rewardValue, setRewardValue] = useState<number>(initialHabit?.rewardValue || 1);
  const [isMain, setIsMain] = useState<boolean>(initialHabit?.isMain || false);
  const [dailyMinimum, setDailyMinimum] = useState<boolean>(initialHabit?.dailyMinimum || false);
  const [keepInListWhenDone, setKeepInListWhenDone] = useState<boolean>(initialHabit?.keepInListWhenDone || false);
  const [showNotesTemplate, setShowNotesTemplate] = useState<boolean>(!!initialHabit?.notesTemplate);
  const [notesTemplate, setNotesTemplate] = useState<string>(initialHabit?.notesTemplate || '');

  const [dayCounterGoalDays, setDayCounterGoalDays] = useState<number | ''>(initialHabit?.dayCounterGoalDays || '');
  const [dayCounterMilestoneSteps, setDayCounterMilestoneSteps] = useState<number | ''>(initialHabit?.dayCounterMilestoneSteps || '');
  const [dayCounterFragValue, setDayCounterFragValue] = useState<number>(initialHabit?.dayCounterFragValue || 1);
  const [dayCounterFragEveryDays, setDayCounterFragEveryDays] = useState<number>(initialHabit?.dayCounterFragEveryDays || 1);

  const templateRef = React.useRef<HTMLDivElement>(null);
  const [isTemplateFocused, setIsTemplateFocused] = useState(false);

  // Initialize template content once
  React.useEffect(() => {
    if (templateRef.current && templateRef.current.innerHTML !== notesTemplate) {
      templateRef.current.innerHTML = notesTemplate;
    }
  }, [showNotesTemplate]);

  const handleTemplateCommand = (command: RichTextCommand) => {
    applyRichTextCommand(command);
  };

  const mainHabitsCount = habits.filter(h => h.isMain && h.id !== initialHabit?.id).length;
  const isMainDisabled = mainHabitsCount >= 2;

  const stepsCount = useMemo(() => {
    if (stepType !== 'multiple' || !goal || !stepValue) return 0;
    return Math.floor(Number(goal) / Number(stepValue));
  }, [stepType, goal, stepValue]);
  const showStepValueInput = stepType === 'multiple' || goalFormat === '$';

  const goalFormatLabel = (format: GoalFormat) => {
    switch (format) { case 'min': return 'min'; case 'times': return 'times'; case '$': return '$'; }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const isMoneyGoal = goalFormat === '$';
    const habitData: Habit = {
      id: initialHabit?.id || Math.random().toString(36).substr(2, 9),
      name: name.trim(), description, categoryId, icon,
      repetition: 'daily', timeOfDay, stepType, goalFormat,
      goal: goal === '' ? undefined : Number(goal),
      stepValue: stepValue !== '' ? Number(stepValue) : (isMoneyGoal ? 1 : undefined),
      oneTimeValue: oneTimeValue === '' ? undefined : Number(oneTimeValue),
      rewardValue: isMoneyGoal ? 0 : Number(rewardValue),
      isMain,
      dailyMinimum,
      keepInListWhenDone,
      notesTemplate: showNotesTemplate ? notesTemplate : undefined,
      createdAt: initialHabit?.createdAt || Date.now(),
      habitType,
      dayCounterStartedAt: habitType === 'day_counter' ? (initialHabit?.dayCounterStartedAt || Date.now()) : undefined,
      dayCounterGoalDays: dayCounterGoalDays === '' ? undefined : Number(dayCounterGoalDays),
      dayCounterMilestoneSteps: dayCounterMilestoneSteps === '' ? undefined : Number(dayCounterMilestoneSteps),
      dayCounterFragValue: Number(dayCounterFragValue),
      dayCounterFragEveryDays: Number(dayCounterFragEveryDays),
    };
    onSave(habitData);
  };

  const isEditing = !!initialHabit;

  const pill = (label: string, active: boolean, onClick: () => void, iconEl?: React.ReactNode) => (
    <button type="button" onClick={onClick}
      className={`flex items-center gap-1 px-3 py-2 rounded-block text-xs font-semibold transition-colors border ${active
        ? 'bg-emerald-600 text-white border-emerald-700 '
        : 'bg-white text-slate-400 border-slate-100'}`}
    >{iconEl}{label}</button>
  );

  const sectionClass = "surface-panel space-y-3";
  const labelClass = "text-[10px] font-semibold text-slate-500 uppercase tracking-wide";
  const inputClass = "w-full bg-slate-50/50 px-4 py-3 rounded-block border border-slate-100 outline-none focus:border-emerald-600 transition-colors font-bold text-cozy-text";

  return (
    <div className="habit-form flex flex-col relative">
      {/* Sticky Header — Fixed at the very top of the scroll container */}
      <div className="screen-header form-header sticky top-0 z-[60] -mx-3 -mt-2 mb-3 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <button aria-label={taskMode ? "Back to tasks" : "Back to habits"} onClick={onCancel} type="button" className="w-11 h-11 bg-white rounded-full active:scale-95 transition-transform border border-[var(--color-border)] flex items-center justify-center">
            <ChevronLeft size={18} className="text-cozy-text" />
          </button>
          <h2 className="text-base font-semibold text-cozy-text tracking-tight">{isEditing ? (taskMode ? 'Edit Task' : 'Edit Habit') : (taskMode ? 'New Task' : 'New Habit')}</h2>
        </div>
        <div className="form-header-actions flex items-center gap-2">
          {isEditing && onToggleSkip && (
            <button
              type="button"
              aria-label={isSkipped ? 'Restore habit for today' : 'Skip habit today'}
              aria-pressed={isSkipped}
              onClick={() => onToggleSkip(initialHabit.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-block text-[10px] font-semibold uppercase tracking-wide transition-colors border ${isSkipped
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-400 border-slate-100 hover:border-slate-200'}`}
            >
              <Minus size={14} className={isSkipped ? 'text-white' : 'text-slate-300'} />
              <span className="form-skip-label">{isSkipped ? 'Skipped today' : 'Skip today'}</span>
            </button>
          )}
          <button
            onClick={() => {
              const form = document.getElementById('habit-form') as HTMLFormElement;
              if (form) form.requestSubmit();
            }}
            type="button"
            className="bg-emerald-600 text-white px-3 py-2.5 rounded-block text-sm font-semibold border border-emerald-700 flex items-center gap-2 active:scale-95 transition-colors"
          >
            {isEditing ? <Save size={18} /> : <Check size={18} />}
            {isEditing ? 'Save' : 'Create'}
          </button>
        </div>
      </div>

      <form id="habit-form" onSubmit={handleSubmit} className="space-y-4 pb-6">
        {/* ═══ BLOCK 1: Main Info ═══ */}
        <div className={sectionClass}>
          <p className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wide">Main Info</p>

          {/* Name */}
          <div>
            <label className={labelClass}>Name</label>
            <input type="text" value={name} onChange={e => setName(e.target.value)}
              placeholder={taskMode ? "e.g. Send the proposal" : "e.g. Daily Meditation"} className={`${inputClass} text-base font-semibold`} required />
          </div>

          {/* Category */}
          <div>
            <label className={labelClass}>Category</label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {categories.map(cat => (
                <button key={cat.id} type="button" onClick={() => setCategoryId(cat.id)}
                  className={`px-3 py-1.5 rounded-block text-[11px] font-semibold transition-colors border ${categoryId === cat.id
                    ? ' translate-y-[-1px]' : 'bg-white text-slate-400 border-slate-100'}`}
                  style={categoryId === cat.id ? { backgroundColor: `${cat.color}30`, borderColor: cat.color, color: 'var(--color-text)' } : {}}
                >{cat.name}</button>
              ))}
            </div>
          </div>

          {/* Time of Day */}
          <div>
            <label className={labelClass}>Time of Day</label>
            <select value={timeOfDay} onChange={e => setTimeOfDay(e.target.value as TimeOfDay)}
              className={`${inputClass} py-2.5 capitalize appearance-none`}>
              <option value="anytime">Anytime</option>
              <option value="morning">Morning</option>
              <option value="afternoon">{taskMode ? "Daytime" : "Afternoon"}</option>
              <option value="evening">Evening</option>
            </select>
          </div>

          {/* Icon — collapsible */}
          {!taskMode && <div>
            <button type="button" onClick={() => setShowIcons(!showIcons)}
              className="flex items-center justify-between w-full py-2"
            >
              <div className="flex items-center gap-2">
                <span className={labelClass}>Icon</span>
                <div className="w-8 h-8 rounded-block bg-emerald-50 flex items-center justify-center text-emerald-700">
                  {React.cloneElement(getIconById(icon) as React.ReactElement, { size: 18 })}
                </div>
              </div>
              <div style={{ transform: showIcons ? 'rotate(180deg)' : undefined }}>
                <ChevronDown size={16} className="text-slate-300" />
              </div>
            </button>

              {showIcons && (
                <div
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-6 gap-2 pt-2 max-h-[180px] overflow-y-auto">
                    {ICONS.map(i => (
                      <button key={i.id} type="button"
                        onClick={() => { setIcon(i.id); setShowIcons(false); }}
                        className={`p-2.5 rounded-block flex items-center justify-center transition-colors ${icon === i.id
                          ? 'bg-indigo-100 text-emerald-700 '
                          : 'bg-slate-50 text-slate-300 hover:bg-slate-50'}`}
                      >
                        {React.cloneElement(i.component as React.ReactElement, { size: 20 })}
                      </button>
                    ))}
                  </div>
                </div>
              )}

          </div>}

          {/* Main Habit Toggle */}
          {!taskMode && <button type="button" disabled={isMainDisabled && !isMain} aria-pressed={isMain} onClick={() => setIsMain(!isMain)}
            className={`w-full px-4 py-2.5 rounded-block border transition-colors flex items-center justify-between font-semibold text-sm ${isMain
              ? 'bg-emerald-600 text-white border-emerald-700'
              : isMainDisabled ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed' : 'bg-white text-slate-400 border-slate-100'}`}
          >
            <div className="flex items-center gap-2">
              <Star size={16} fill={isMain ? "currentColor" : "none"} />
              <span>Main Goal</span>
              {isMainDisabled && !isMain && <span className="text-[9px] text-rose-400 normal-case ml-1">max 2</span>}
            </div>
            <div className={`w-8 h-5 rounded-full relative transition-colors ${isMain ? 'bg-white/30' : 'bg-slate-100'}`}>
              <div style={{ transform: `translateX(${ isMain ? 14 : 2 }px)` }}
                className={`absolute top-0.5 w-4 h-4 rounded-full ${isMain ? 'bg-white' : 'bg-slate-300'}`} />
            </div>
          </button>}

          {/* Daily Minimum Toggle */}
          <button type="button" aria-pressed={dailyMinimum} onClick={() => setDailyMinimum(!dailyMinimum)}
            className={`w-full px-4 py-2.5 rounded-block border transition-colors flex items-center justify-between font-semibold text-sm ${dailyMinimum
              ? 'bg-amber-50 text-amber-800 border-amber-300'
              : 'bg-white text-slate-400 border-slate-100'}`}
          >
            <div className="flex items-center gap-2">
              <Gem size={16} fill={dailyMinimum ? "currentColor" : "none"} />
              <span>Daily Minimum</span>
            </div>
            <div className={`w-8 h-5 rounded-full relative transition-colors ${dailyMinimum ? 'bg-white/30' : 'bg-slate-100'}`}>
              <div style={{ transform: `translateX(${ dailyMinimum ? 14 : 2 }px)` }}
                className={`absolute top-0.5 w-4 h-4 rounded-full ${dailyMinimum ? 'bg-amber-600' : 'bg-slate-300'}`} />
            </div>
          </button>

          {/* Keep in List Toggle */}
          <button type="button" aria-pressed={keepInListWhenDone} onClick={() => setKeepInListWhenDone(!keepInListWhenDone)}
            className={`w-full px-4 py-2.5 rounded-block border transition-colors flex items-center justify-between font-semibold text-sm ${keepInListWhenDone
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-white text-slate-400 border-slate-100'}`}
          >
            <div className="flex items-center gap-2">
              <Layers size={16} />
              <span>Keep in list when done</span>
            </div>
            <div className={`w-8 h-5 rounded-full relative transition-colors ${keepInListWhenDone ? 'bg-white/30' : 'bg-slate-100'}`}>
              <div style={{ transform: `translateX(${ keepInListWhenDone ? 14 : 2 }px)` }}
                className={`absolute top-0.5 w-4 h-4 rounded-full ${keepInListWhenDone ? 'bg-emerald-600' : 'bg-slate-300'}`} />
            </div>
          </button>

          {/* Notes Template Toggle */}
          <button type="button" aria-pressed={showNotesTemplate} onClick={() => setShowNotesTemplate(!showNotesTemplate)}
            className={`w-full px-4 py-2.5 rounded-block border transition-colors flex items-center justify-between font-semibold text-sm ${showNotesTemplate
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-white text-slate-400 border-slate-100'}`}
          >
            <div className="flex items-center gap-2">
              <FileText size={16} />
              <span>Add notes template</span>
            </div>
            <div className={`w-8 h-5 rounded-full relative transition-colors ${showNotesTemplate ? 'bg-white/30' : 'bg-slate-100'}`}>
              <div style={{ transform: `translateX(${ showNotesTemplate ? 14 : 2 }px)` }}
                className={`absolute top-0.5 w-4 h-4 rounded-full ${showNotesTemplate ? 'bg-emerald-600' : 'bg-slate-300'}`} />
            </div>
          </button>

            {showNotesTemplate && (
              <div
                className="overflow-hidden"
              >
                <div className="pt-2 space-y-2 relative">
                  <div
                    ref={templateRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={(e) => setNotesTemplate(e.currentTarget.innerHTML)}
                    onFocus={() => setIsTemplateFocused(true)}
                    onBlur={() => setTimeout(() => setIsTemplateFocused(false), 200)}
                    className="w-full min-h-[120px] bg-white rounded-block px-4 py-3 text-slate-700 leading-relaxed outline-none border border-slate-100 font-medium focus:border-indigo-300 transition-colors"
                    placeholder="Write your template here... (e.g. Daily reflection: <br>1. <br>2.)"
                  />

                    {isTemplateFocused && (
                      <div
                        className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 p-1 bg-white border border-[var(--color-border)] rounded-block"
                      >
                        <button
                          type="button"
                          aria-label="Bold"
                          onMouseDown={(e) => { e.preventDefault(); handleTemplateCommand('bold'); }}
                          className="p-2 hover:bg-slate-50 rounded-lg text-slate-700 transition-colors"
                        >
                          <Bold size={16} strokeWidth={3} />
                        </button>
                        <button
                          type="button"
                          aria-label="Italic"
                          onMouseDown={(e) => { e.preventDefault(); handleTemplateCommand('italic'); }}
                          className="p-2 hover:bg-slate-50 rounded-lg text-slate-700 transition-colors"
                        >
                          <Italic size={16} strokeWidth={3} />
                        </button>
                        <button
                          type="button"
                          aria-label="Bulleted list"
                          onMouseDown={(e) => { e.preventDefault(); handleTemplateCommand('insertUnorderedList'); }}
                          className="p-2 hover:bg-slate-50 rounded-lg text-slate-700 transition-colors"
                        >
                          <ListIcon size={16} strokeWidth={3} />
                        </button>
                        <button
                          type="button"
                          aria-label="Numbered list"
                          onMouseDown={(e) => { e.preventDefault(); handleTemplateCommand('insertOrderedList'); }}
                          className="p-2 hover:bg-slate-50 rounded-lg text-slate-700 transition-colors"
                        >
                          <ListOrdered size={16} strokeWidth={3} />
                        </button>
                      </div>
                    )}

                </div>
              </div>
            )}

        </div>

        {scheduleFields}

        {/* ═══ BLOCK 2: Goal Details ═══ */}
        <div className={sectionClass}>
          <p className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wide">Goal Details</p>

          {/* Goal Format */}
          <div>
            <label className={labelClass}>Goal Format</label>
            <div className="flex gap-1.5 mt-1 flex-wrap">
              {pill('Times', habitType === 'standard' && goalFormat === 'times', () => { setHabitType('standard'); setGoalFormat('times'); })}
              {pill('Minutes', habitType === 'standard' && goalFormat === 'min', () => { setHabitType('standard'); setGoalFormat('min'); })}
              {pill('$', habitType === 'standard' && goalFormat === '$', () => { setHabitType('standard'); setGoalFormat('$'); }, <DollarSign size={12} />)}
              {!taskMode && pill('Day Counter', habitType === 'day_counter', () => setHabitType('day_counter'))}
            </div>
          </div>

          {/* --- Standard Habit Fields --- */}
          {habitType === 'standard' && (
            <>
              {/* Frag Value (only for non-$ goals) */}
              {goalFormat !== '$' && (
                <div>
                  <label className={labelClass}>Frag Value</label>
                  <input type="number" value={rewardValue === 0 ? '' : rewardValue}
                    onChange={e => setRewardValue(e.target.value === '' ? 0 : Math.max(1, Number(e.target.value)))}
                    placeholder="1" className={inputClass} min="1" />
                </div>
              )}

              {/* Step Type */}
              <div>
                <label className={labelClass}>Steps</label>
                <div className="flex gap-1.5 mt-1">
                  {pill('Single', stepType === 'single', () => setStepType('single'), <Zap size={12} />)}
                  {pill('Multiple', stepType === 'multiple', () => setStepType('multiple'), <Layers size={12} />)}
                </div>
              </div>

              {/* Goal */}
              <div>
                <label className={labelClass}>Goal ({goalFormatLabel(goalFormat)})</label>
                <input type="number" value={goal}
                  onChange={e => setGoal(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Optional" className={inputClass} />
              </div>

              {/* Step Value (+ Steps Count for multi-step goals) */}
              {showStepValueInput && (
                <div className={stepType === 'multiple' ? 'grid grid-cols-2 gap-3' : ''}>
                  <div>
                    <label className={labelClass}>
                      {goalFormat === '$' && stepType === 'single'
                        ? 'Amount Per Tap ($)'
                        : `Step Value (${goalFormatLabel(goalFormat)})`}
                    </label>
                    <input
                      type="number"
                      value={stepValue}
                      onChange={e => setStepValue(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder={goalFormat === '$' ? 'e.g. 5' : 'Per step'}
                      className={inputClass}
                      min={goalFormat === '$' ? '0.01' : '1'}
                      step={goalFormat === '$' ? '0.01' : '1'}
                    />
                  </div>
                  {stepType === 'multiple' && (
                    <div>
                      <label className={labelClass}>Steps Count</label>
                      <div className="bg-slate-50 px-4 py-3 rounded-block border border-[var(--color-border)] font-semibold text-cozy-text flex items-center justify-center gap-1.5">
                        {stepsCount > 0 ? (
                          <>
                            <Layers size={14} className="text-emerald-700" />
                            <span className="text-lg tabular-nums">{stepsCount}</span>
                            <span className="text-[10px] text-slate-500">steps</span>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-500">—</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* --- Day Counter Fields --- */}
          {habitType === 'day_counter' && (
            <>
              {/* Goal Days */}
              <div>
                <label className={labelClass}>Goal (Days)</label>
                <input type="number" value={dayCounterGoalDays}
                  onChange={e => setDayCounterGoalDays(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Optional e.g. 21" className={inputClass} min="1" />
              </div>

              {/* Milestones */}
              <div>
                <label className={labelClass}>Divide goal in N steps (Milestones)</label>
                <input type="number" value={dayCounterMilestoneSteps}
                  onChange={e => setDayCounterMilestoneSteps(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="Optional e.g. 3" className={inputClass} min="1" />
              </div>

              {/* Fragment Rewards */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Frag Value</label>
                  <input type="number" value={dayCounterFragValue === 0 ? '' : dayCounterFragValue}
                    onChange={e => setDayCounterFragValue(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                    placeholder="1" className={inputClass} min="0" />
                </div>
                <div>
                  <label className={labelClass}>For (Days)</label>
                  <input type="number" value={dayCounterFragEveryDays === 0 ? '' : dayCounterFragEveryDays}
                    onChange={e => setDayCounterFragEveryDays(e.target.value === '' ? 1 : Math.max(1, Number(e.target.value)))}
                    placeholder="1" className={inputClass} min="1" />
                </div>
              </div>
            </>
          )}
        </div>
      </form>
      {isEditing && onDelete && (
        <section className="mt-6 border-t border-[var(--color-border)] pt-4 pb-6" aria-label={taskMode ? "Delete task" : "Delete habit"}>
          <button
            type="button"
            onClick={() => onDelete(initialHabit.id)}
            className="flex items-center justify-center gap-2 w-full rounded-block border border-rose-200 px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50 active:scale-95"
          >
            <Trash2 size={16} />
            {taskMode ? 'Delete task' : 'Delete habit'}
          </button>
        </section>
      )}
    </div>
  );
};

export default HabitForm;
