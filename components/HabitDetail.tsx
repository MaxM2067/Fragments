import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Habit, Category, DailyLog, DailyProgress } from '../types';
import { getIconById, isImageIcon } from '../constants';
import { ArrowLeft, Pencil, List, BarChart2, ChevronLeft, ChevronRight, Bold, Highlighter, Italic, List as ListIcon, ListOrdered, ListChecks, Calendar, Gem, RotateCcw, Undo2, ListCollapse, Search, X } from 'lucide-react';
import {
    getWeekDaysInTimezone,
    getMonthCalendarInTimezone,
    formatDateInTimezone,
    formatDateStringForDisplay,
    parseDateString
} from '../utils/dateUtils';
import { hasNoteContent, readNotes } from '../utils/notes';
import { clearNoteSearchHighlights, findNoteMatches, getNoteSearchText, setNoteSearchHighlights } from '../utils/noteSearch';
import { bindChecklist } from '../utils/noteChecklist';
import { bindNoteToggles } from '../utils/noteToggle';
import { applyRichTextCommand, RichTextCommand } from '../utils/richTextCommands';
import { useNoteKeyboard } from '../hooks/useNoteKeyboard';
import { useNoteUndo, NoteUndoController } from '../hooks/useNoteUndo';
import { getHabitIntervalDuration, formatTimerDuration } from '../utils/intervalTimer';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    ReferenceLine
} from 'recharts';
import { getStorageValue, NOTES_KEY_PREFIX, setStorageValue, updateJournal, STORAGE_KEYS } from '../utils/storage';

interface Props {
    headerActions: React.ReactNode;
    today: string;
    taskMode?: boolean;
    habit: Habit;
    category?: Category;
    logs: Record<string, DailyLog>;
    userTimezone: string;
    userWeekStart: 'monday' | 'sunday';
    onBack: () => void;
    onEdit: (id: string) => void;
    onResetDayCounter?: (id: string) => void;
}

// Helper component for a single note block
const NoteBlock: React.FC<{
    date: string;
    content: string;
    label: string;
    onChange: (date: string, newContent: string) => void;
    onFocus: (controller: NoteUndoController) => void;
    onBlur: () => void;
    onUndoChange: (canUndo: boolean) => void;
    hidden?: boolean;
    placeholder?: string;
}> = ({ date, content, label, onChange, onFocus, onBlur, onUndoChange, hidden = false, placeholder = "Write your thoughts here..." }) => {
    const { editorRef: blockRef, controller, sync, record, breakGroup } = useNoteUndo(onUndoChange);

    useEffect(() => {
        const editor = blockRef.current;
        if (!editor) return;
        const unbindToggle = bindNoteToggles(editor);
        const unbindChecklist = bindChecklist(editor);
        return () => { unbindToggle(); unbindChecklist(); };
    }, []);

    // Keep contentEditable value in sync with state.
    useEffect(() => {
        if (blockRef.current && document.activeElement !== blockRef.current && blockRef.current.innerHTML !== content) {
            blockRef.current.innerHTML = content;
            sync();
        } else if (blockRef.current && !blockRef.current.innerHTML && !content && document.activeElement !== blockRef.current) {
            sync();
        }
    }, [content]);

    return (
        <div hidden={hidden} className="mb-6 space-y-2">
            <div className="flex items-center justify-between px-1">
                <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                    {label}
                </div>
                <div className="text-[9px] font-bold text-slate-500 tabular-nums">
                    {date !== 'legacy' ? date : ''}
                </div>
            </div>
            <div
                ref={blockRef}
                data-note-editor
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => {
                    record();
                    onChange(date, e.currentTarget.innerHTML);
                }}
                onBlur={(e) => {
                    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
                    breakGroup();
                    if (e.currentTarget.innerHTML !== content) {
                        e.currentTarget.innerHTML = content;
                        sync();
                    }
                    onBlur();
                }}
                onFocus={() => onFocus(controller)}
                className="w-full min-h-[100px] bg-card rounded-block px-3 py-2 text-slate-700 leading-relaxed outline-none border border-slate-100 font-medium focus:border-emerald-100 transition-colors"
                placeholder={placeholder}
            />
        </div>
    );
};

const HabitDetail: React.FC<Props> = ({
    today,
    headerActions,
    taskMode = false,
    habit,
    category,
    logs,
    userTimezone,
    userWeekStart,
    onBack,
    onEdit,
    onResetDayCounter
}) => {
    const [activeTab, setActiveTab] = useState<'notes' | 'stats'>('notes');
    const [showFullMonth, setShowFullMonth] = useState(false);
    const [prefsLoaded, setPrefsLoaded] = useState(false);

    useEffect(() => {
        let isCancelled = false;
        const loadPrefs = async () => {
            const [savedTab, savedFullMonth] = await Promise.all([
                getStorageValue<'notes' | 'stats' | string>(STORAGE_KEYS.detailTab),
                getStorageValue<boolean | string>(STORAGE_KEYS.showFullMonth),
            ]);
            if (isCancelled) return;
            if (savedTab === 'notes' || savedTab === 'stats') {
                setActiveTab(savedTab);
            }
            if (typeof savedFullMonth === 'boolean') {
                setShowFullMonth(savedFullMonth);
            } else if (savedFullMonth === 'true') {
                setShowFullMonth(true);
            }
            setPrefsLoaded(true);
        };
        void loadPrefs();
        return () => {
            isCancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!prefsLoaded) return;
        void setStorageValue(STORAGE_KEYS.detailTab, activeTab);
    }, [activeTab, prefsLoaded]);

    useEffect(() => {
        if (!prefsLoaded) return;
        void setStorageValue(STORAGE_KEYS.showFullMonth, showFullMonth);
    }, [prefsLoaded, showFullMonth]);

    const [calendarDate, setCalendarDate] = useState(() => {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth() + 1 };
    });

    const { notesRef, headerRef, toolbarRef, isFocused, handleFocus, handleBlur } = useNoteKeyboard(activeTab === 'notes');

    // --- Notes Logic ---
    const [allNotes, setAllNotes] = useState<Record<string, string>>({});
    const [notesLoaded, setNotesLoaded] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const searchInputRef = useRef<HTMLInputElement>(null);
    const searchTerm = searchQuery.trim();
    const searchActive = activeTab === 'notes' && !!searchTerm;

    // Close the field, not the active search, on a tap or focus outside the header.
    useEffect(() => {
        if (!searchOpen || activeTab !== 'notes') return;
        const closeOutside = (event: Event) => {
            if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setSearchOpen(false);
        };
        document.addEventListener('click', closeOutside);
        document.addEventListener('focusin', closeOutside);
        return () => {
            document.removeEventListener('click', closeOutside);
            document.removeEventListener('focusin', closeOutside);
        };
    }, [searchOpen, activeTab, headerRef]);

    useEffect(() => {
        if (activeTab !== 'notes') setSearchOpen(false);
    }, [activeTab]);

    const searchableNotes = useMemo<Record<string, string>>(() => searchActive ? Object.fromEntries(
        Object.entries(allNotes as Record<string, string>).map(([date, html]) => [date, getNoteSearchText(html)])
    ) : {}, [allNotes, searchActive]);
    const matchingDates = useMemo(() => new Set(
        searchTerm ? Object.entries(searchableNotes as Record<string, string>)
            .filter(([, text]) => findNoteMatches(text, searchTerm).length > 0)
            .map(([date]) => date) : []
    ), [searchableNotes, searchTerm]);

    useEffect(() => {
        if (!searchActive || !notesRef.current) {
            clearNoteSearchHighlights();
            return;
        }
        setNoteSearchHighlights(notesRef.current, searchTerm);
        return clearNoteSearchHighlights;
    }, [searchActive, searchTerm, allNotes, notesLoaded, notesRef]);

    const clearSearch = () => {
        setSearchQuery('');
        if (searchOpen) searchInputRef.current?.focus();
    };

    const [editingDate, setEditingDate] = useState<string | null>(null);
    const activeUndo = useRef<NoteUndoController | null>(null);
    const [canUndo, setCanUndo] = useState(false);

    const focusNote = (controller: NoteUndoController, date: string | null = null) => {
        activeUndo.current = controller;
        setCanUndo(controller.canUndo());
        setEditingDate(date);
        handleFocus();
    };
    const blurNote = () => {
        activeUndo.current = null;
        setCanUndo(false);
        setEditingDate(null);
        handleBlur();
    };

    // Scroll to top on mount
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    useEffect(() => {
        let isCancelled = false;
        const loadNotes = async () => {
            const saved = await getStorageValue<unknown>(`${NOTES_KEY_PREFIX}${habit.id}`);
            if (isCancelled) return;

            setAllNotes(readNotes(saved));
            setNotesLoaded(true);
        };
        void loadNotes();

        return () => {
            isCancelled = true;
            setNotesLoaded(false);
        };
    }, [habit.id]);

    const handleNoteCommand = (command: RichTextCommand) => {
        activeUndo.current?.runCommand(() => applyRichTextCommand(command));
    };

    const handleNoteChange = (date: string, newContent: string) => {
        const keep = (date === 'legacy' || newContent !== habit.notesTemplate) && hasNoteContent(newContent);
        const edit = (notes: Record<string, string>) => {
            const next = { ...notes };
            if (keep) next[date] = newContent;
            else delete next[date];
            return next;
        };
        setAllNotes(edit);
        void updateJournal(NOTES_KEY_PREFIX + habit.id, saved => {
            // Startup and backup import both normalize journals to day maps.
            return edit((saved ?? {}) as Record<string, string>);
        });
    };

    const hasAnyNotes = Object.keys(allNotes).length > 0;
    const historyDates = new Set(Object.keys(allNotes));
    if (editingDate) historyDates.add(editingDate);

    // --- Stats Logic ---
    const [weekOffset, setWeekOffset] = useState(0);
    const weekDays = useMemo(() => getWeekDaysInTimezone(weekOffset, userTimezone, userWeekStart), [weekOffset, userTimezone, userWeekStart]);

    const intervalDuration = getHabitIntervalDuration(habit);
    const goalValue = intervalDuration || (habit.stepType === 'multiple' && habit.goal && habit.stepValue
        ? Math.floor(habit.goal / habit.stepValue)
        : habit.goal || 0);

    const getDayValue = (date: string) => {
        const progress = logs[date]?.progress?.[habit.id];
        if (!progress) return 0;

        if (intervalDuration) return progress.elapsedTime;
        if (habit.goalFormat === 'min') {
            const mins = Math.floor(progress.elapsedTime / 60);
            if (mins > 0) return mins;
            // Handle manual completion for single habit without timer
            if (habit.stepType === 'single' && (progress.completed || progress.completions > 0)) {
                return habit.goal || 1;
            }
            return 0;
        }
        if (habit.goalFormat === '$') return progress.moneyEarned;
        if (habit.stepType === 'multiple') return progress.stepsCompleted;
        return progress.completed || progress.completions > 0 ? 1 : 0;
    };

    const chartData = useMemo(() => {
        return weekDays.map(date => {
            const val = getDayValue(date);
            const dayName = formatDateStringForDisplay(date, 'en-US', { weekday: 'short' });
            return {
                name: dayName,
                dayInitial: dayName.charAt(0),
                dateLabel: formatDateStringForDisplay(date, 'en-US', { day: 'numeric', month: 'short' }),
                value: val,
                date: date
            };
        });
    }, [weekDays, logs, habit]);

    const calendarDays = useMemo(() =>
        getMonthCalendarInTimezone(calendarDate.year, calendarDate.month, userWeekStart),
        [calendarDate, userWeekStart]
    );

    const stats = useMemo(() => {
        const calculateTotal = (dates: string[]) => {
            return dates.reduce((acc, date) => acc + getDayValue(date), 0);
        };

        const now = new Date();
        const thisWeek = getWeekDaysInTimezone(weekOffset, userTimezone, userWeekStart);
        const thisWeekTotal = calculateTotal(thisWeek);

        // Date range for week switcher
        const firstWeekDay = thisWeek[0];
        const lastWeekDay = thisWeek[6];
        const firstParts = parseDateString(firstWeekDay);
        const lastParts = parseDateString(lastWeekDay);
        const firstMonthShort = formatDateStringForDisplay(firstWeekDay, 'en-US', { month: 'short' });
        const lastMonthShort = formatDateStringForDisplay(lastWeekDay, 'en-US', { month: 'short' });
        const weekRange = firstParts.month === lastParts.month && firstParts.year === lastParts.year
            ? `${firstMonthShort} ${firstParts.day}-${lastParts.day}`
            : `${firstMonthShort} ${firstParts.day} - ${lastMonthShort} ${lastParts.day}`;

        // Monthly total
        const monthStart = new Date(calendarDate.year, calendarDate.month - 1, 1);
        const monthEnd = new Date(calendarDate.year, calendarDate.month, 0);
        const monthDates: string[] = [];
        for (let d = 1; d <= monthEnd.getDate(); d++) {
            const date = new Date(calendarDate.year, calendarDate.month - 1, d);
            monthDates.push(formatDateInTimezone(date, userTimezone));
        }
        const monthTotalValue = calculateTotal(monthDates);

        // Summary Stats
        const currentYear = now.getFullYear();
        const thisYearDays = Array.from({ length: 366 }, (_, i) => {
            const d = new Date(currentYear, 0, i + 1);
            if (d.getFullYear() !== currentYear) return null;
            return formatDateInTimezone(d, userTimezone);
        }).filter(Boolean) as string[];

        const lastYearDays = Array.from({ length: 366 }, (_, i) => {
            const d = new Date(currentYear - 1, 0, i + 1);
            if (d.getFullYear() !== currentYear - 1) return null;
            return formatDateInTimezone(d, userTimezone);
        }).filter(Boolean) as string[];

        const curWeek = getWeekDaysInTimezone(0, userTimezone, userWeekStart);
        const prevWeek = getWeekDaysInTimezone(-1, userTimezone, userWeekStart);

        const curMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const curMonthDays = Array.from({ length: 31 }, (_, i) => {
            const d = new Date(curMonthStart.getFullYear(), curMonthStart.getMonth(), i + 1);
            if (d.getMonth() !== curMonthStart.getMonth()) return null;
            return formatDateInTimezone(d, userTimezone);
        }).filter(Boolean) as string[];

        const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const prevMonthDays = Array.from({ length: 31 }, (_, i) => {
            const d = new Date(prevMonthStart.getFullYear(), prevMonthStart.getMonth(), i + 1);
            if (d.getMonth() !== prevMonthStart.getMonth()) return null;
            return formatDateInTimezone(d, userTimezone);
        }).filter(Boolean) as string[];

        return {
            thisWeekTotal,
            weekRange,
            monthTotalValue,
            summary: {
                thisWeek: calculateTotal(curWeek),
                lastWeek: calculateTotal(prevWeek),
                thisMonth: calculateTotal(curMonthDays),
                lastMonth: calculateTotal(prevMonthDays),
                thisYear: calculateTotal(thisYearDays),
                lastYear: calculateTotal(lastYearDays)
            }
        };
    }, [logs, habit, userTimezone, userWeekStart, weekOffset, calendarDate]);

    const formatValue = (val: number, isTotal?: boolean) => {
        if (intervalDuration) return formatTimerDuration(val);
        if (habit.goalFormat === 'min') {
            if (val === 0) return '0m';
            const h = Math.floor(val / 60);
            const m = val % 60;
            return h > 0 ? `${h}h ${m}m` : `${m}m`;
        }
        if (habit.goalFormat === '$') return `$${val}`;
        if (habit.stepType === 'multiple') return val;
        // For single habits: show checkmark for daily, count for total
        if (isTotal) return val;
        return val > 0 ? '✓' : '';
    };

    const isCompleted = (date: string) => {
        const progress = logs[date]?.progress?.[habit.id];
        return progress?.completed || false;
    };

    return (
        <div className="habit-detail flex flex-col select-none pb-6">
            {/* Sticky Header — Matches HabitForm style */}
            <div ref={headerRef} className="screen-header detail-header sticky top-0 z-[60] -mx-3 -mt-2 mb-3 px-3 py-2">
                {searchOpen && activeTab === 'notes' ? (
                    <div className="note-search-field flex items-center gap-1 w-full min-w-0">
                        <button type="button" aria-label="Close search" title="Close search"
                            onClick={() => setSearchOpen(false)}
                            className="w-11 h-11 grid place-items-center rounded-full border border-[var(--color-border)] bg-card active:scale-95">
                            <ChevronLeft size={20} />
                        </button>
                        <div className="flex items-center gap-2 min-w-0 flex-1 rounded-block border border-[var(--color-border)] bg-card pl-3">
                            <Search size={18} className="shrink-0 text-slate-500" />
                            <input ref={searchInputRef} autoFocus type="text" inputMode="search" enterKeyHint="search"
                                aria-label="Search notes" placeholder="Search notes…"
                                value={searchQuery} onChange={event => setSearchQuery(event.target.value)}
                                onKeyDown={event => {
                                    if (event.key === 'Escape' || event.key === 'Enter') {
                                        event.preventDefault();
                                        setSearchOpen(false);
                                    }
                                }}
                                className="flex-1 min-w-0 bg-transparent outline-none text-cozy-text" />
                            <button type="button" aria-label="Clear search" title="Clear search"
                                disabled={!searchQuery} onMouseDown={event => event.preventDefault()} onClick={clearSearch}
                                className="w-11 h-11 grid place-items-center text-slate-500 disabled:opacity-30 active:scale-95">
                                <X size={18} />
                            </button>
                        </div>
                    </div>
                ) : <>
                <div className="header-identity flex items-center gap-2 min-w-0 flex-1">
                    <button
                        aria-label={taskMode ? "Back to tasks" : "Back to habits"}
                        onClick={onBack}
                        className="w-11 h-11 bg-card rounded-full active:scale-95 transition-transform border border-[var(--color-border)] flex items-center justify-center"
                    >
                        <ChevronLeft size={18} className="text-cozy-text" />
                    </button>
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div
                            className="w-8 h-8 shrink-0 rounded-block flex items-center justify-center text-white"
                            style={{ backgroundColor: isImageIcon(habit.icon) ? 'transparent' : category?.color || 'var(--color-text-muted)' }}
                        >
                            {React.cloneElement(getIconById(habit.icon) as React.ReactElement, { size: 20 })}
                        </div>
                        <h1 className="font-semibold text-base text-cozy-text tracking-tight min-w-0 flex items-center gap-1.5">
                            {hasAnyNotes ? <Pencil size={14} className="text-slate-400 shrink-0" strokeWidth={3} /> : null}
                            <span className="truncate">{habit.name}</span>
                        </h1>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {activeTab === 'notes' && (
                        <button type="button" aria-label="Search notes" title="Search notes" aria-expanded={searchOpen}
                            onClick={event => { event.stopPropagation(); setSearchOpen(true); }}
                            className={`w-11 h-11 grid place-items-center rounded-block border active:scale-95 ${searchActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-card text-slate-600 border-[var(--color-border)]'}`}>
                            <Search size={20} />
                        </button>
                    )}
                    {headerActions}
                    {habit.habitType === 'day_counter' && onResetDayCounter && (
                        <button
                            onClick={() => onResetDayCounter(habit.id)}
                            className="p-2.5 bg-rose-50 text-rose-600 rounded-block hover:bg-rose-100 transition-colors active:scale-95 border border-rose-100"
                            title="Reset Counter"
                        >
                            <RotateCcw size={20} strokeWidth={2.5} />
                        </button>
                    )}
                    <button
                        aria-label={taskMode ? "Edit task" : "Edit habit"}
                        onClick={() => onEdit(habit.id)}
                        className="p-2.5 bg-emerald-50 text-emerald-700 rounded-block hover:bg-emerald-100 transition-colors active:scale-95 border border-emerald-100"
                    >
                        <Pencil size={20} strokeWidth={2.5} />
                    </button>
                </div>
                </>}
            </div>

            {/* Tabs */}
            <div>
                <div className="segmented-control" role="group" aria-label={taskMode ? "Task detail view" : "Habit detail view"}>
                    <button
                        aria-pressed={activeTab === 'notes'}
                        onClick={() => setActiveTab('notes')}
                        className={`flex-1 flex items-center justify-center gap-2 ${activeTab === 'notes'
                            ? 'segment-active'
                            : 'text-slate-500 hover:text-slate-700'
                            }`}
                    >
                        <List size={18} strokeWidth={activeTab === 'notes' ? 3 : 2} />
                        Notes
                    </button>
                    <button
                        aria-pressed={activeTab === 'stats'}
                        onClick={() => setActiveTab('stats')}
                        className={`flex-1 flex items-center justify-center gap-2 ${activeTab === 'stats'
                            ? 'segment-active'
                            : 'text-slate-500 hover:text-slate-700'
                            }`}
                    >
                        <BarChart2 size={18} strokeWidth={activeTab === 'stats' ? 3 : 2} />
                        Stats
                    </button>
                </div>
            </div>

            <div className="flex-1 pb-4">

                    {activeTab === 'notes' ? (
                        <div
                            key="notes"
                            ref={notesRef}
                            data-note-search-active={searchActive || undefined}
                            className="note-editor-content"
                        >
                            <div className="px-0.5 pt-4">
                                {searchActive && notesLoaded && (
                                    <div className="flex items-center justify-between gap-2 mb-2 px-1 text-sm text-slate-500">
                                        <span role="status">{matchingDates.size ? `${matchingDates.size} matching ${matchingDates.size === 1 ? 'note' : 'notes'}` : 'No matching notes'}</span>
                                        {!searchOpen && <button type="button" onClick={clearSearch} aria-label="Clear search"
                                            className="min-h-11 flex items-center gap-1 text-emerald-700 font-semibold active:scale-95">
                                            <X size={15} /> Clear
                                        </button>}
                                    </div>
                                )}
                                {notesLoaded && <div className="space-y-2">
                                    {/* Today's Block */}
                                    <NoteBlock
                                        key={today}
                                        hidden={searchActive && !matchingDates.has(today) && editingDate !== today}
                                        date={today}
                                        label="Today's Notes"
                                        content={allNotes[today] ?? habit.notesTemplate ?? ''}
                                        onChange={handleNoteChange}
                                        onFocus={controller => focusNote(controller, today)}
                                        onBlur={blurNote}
                                        onUndoChange={setCanUndo}
                                        placeholder="Add a fragment of your day..."
                                    />

                                    {/* Historical Blocks */}
                                    {Array.from(historyDates)
                                        .filter(date => date !== today && date !== 'legacy')
                                        .sort((a, b) => b.localeCompare(a)) // Latest first
                                        .map(date => (
                                            <NoteBlock
                                                key={date}
                                                hidden={searchActive && !matchingDates.has(date) && editingDate !== date}
                                                date={date}
                                                label={formatDateStringForDisplay(
                                                    date,
                                                    Intl.DateTimeFormat().resolvedOptions().locale || 'en-US',
                                                    { weekday: 'long', month: 'short', day: 'numeric' }
                                                )}
                                                content={allNotes[date] || ''}
                                                onChange={handleNoteChange}
                                                onFocus={controller => focusNote(controller, date)}
                                                onBlur={blurNote}
                                                onUndoChange={setCanUndo}
                                            />
                                        ))
                                    }

                                    {/* Legacy Block */}
                                    {historyDates.has('legacy') && (
                                        <NoteBlock
                                            date="legacy"
                                            hidden={searchActive && !matchingDates.has('legacy') && editingDate !== 'legacy'}
                                            label="Older Notes"
                                            content={allNotes.legacy || ''}
                                            onChange={handleNoteChange}
                                            onFocus={controller => focusNote(controller, 'legacy')}
                                            onBlur={blurNote}
                                            onUndoChange={setCanUndo}
                                        />
                                    )}
                                </div>}
                            </div>

                            {/* Sticky Toolbar */}

                                {isFocused && notesRef.current?.closest('.app-shell') && createPortal(
                                    <div
                                        ref={toolbarRef}
                                        className="note-format-toolbar fixed left-0 right-0 z-[100] px-0.5 sm:px-3 pt-2 pointer-events-none"
                                    >
                                        <div className="max-w-md mx-auto pointer-events-auto">
                                            <div className="flex items-center gap-0 py-0.5 bg-card rounded-block border border-[var(--color-border)] overflow-x-auto">
                                                <button
                                                    aria-label="Undo last edit"
                                                    title="Undo last edit"
                                                    disabled={!canUndo}
                                                    onMouseDown={e => e.preventDefault()}
                                                    onClick={() => activeUndo.current?.undo()}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <Undo2 size={22} strokeWidth={2.5} />
                                                </button>
                                                <button
                                                    aria-label="Bold"
                                                    onMouseDown={(e) => { e.preventDefault(); handleNoteCommand('bold'); }}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <Bold size={22} strokeWidth={3} />
                                                </button>
                                                <button
                                                    aria-label="Highlight"
                                                    title="Highlight"
                                                    onMouseDown={(e) => { e.preventDefault(); handleNoteCommand('highlight'); }}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <Highlighter size={22} />
                                                </button>
                                                <button
                                                    aria-label="Italic"
                                                    onMouseDown={(e) => { e.preventDefault(); handleNoteCommand('italic'); }}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <Italic size={22} strokeWidth={3} />
                                                </button>
                                                <button
                                                    aria-label="Bulleted list"
                                                    onMouseDown={(e) => { e.preventDefault(); handleNoteCommand('insertUnorderedList'); }}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <ListIcon size={22} strokeWidth={3} />
                                                </button>
                                                <button
                                                    aria-label="Numbered list"
                                                    onMouseDown={(e) => { e.preventDefault(); handleNoteCommand('insertOrderedList'); }}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <ListOrdered size={22} strokeWidth={3} />
                                                </button>
                                                <button
                                                    aria-label="Checklist"
                                                    onMouseDown={(e) => { e.preventDefault(); handleNoteCommand('insertChecklist'); }}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <ListChecks size={22} strokeWidth={3} />
                                                </button>
                                                <button
                                                    aria-label="Toggle section"
                                                    title="Toggle section"
                                                    onMouseDown={(e) => { e.preventDefault(); handleNoteCommand('insertToggle'); }}
                                                    className="flex-[1_0_44px] grid place-items-center hover:bg-slate-50 rounded-xl text-slate-700 active:scale-95 transition-transform"
                                                >
                                                    <ListCollapse size={22} strokeWidth={2.5} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>,
                                    notesRef.current.closest('.app-shell')!
                                )}

                        </div>
                    ) : (
                        <div
                            key="stats"
                            className="pt-3 space-y-3"
                        >

                                {habit.habitType === 'day_counter' ? (
                                    <div
                                        key="day-counter-stats"
                                        className="surface-panel"
                                    >
                                        <div className="flex flex-col items-center justify-center py-4">
                                            <div className="text-5xl font-semibold leading-none text-slate-800">
                                                {(() => {
                                                    const startMs = habit.dayCounterStartedAt ?? habit.createdAt;
                                                    return Math.floor((Date.now() - startMs) / 86400000);
                                                })()}
                                            </div>
                                            <div className="text-sm font-bold text-slate-400 uppercase tracking-wide mt-2">Days Elapsed</div>
                                            {habit.dayCounterGoalDays && (
                                                <div className="mt-6 px-4 py-2 bg-slate-50 rounded-xl border border-slate-100 text-sm font-semibold text-slate-500">
                                                    Goal: {habit.dayCounterGoalDays} days
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : !showFullMonth ? (
                                    <div
                                        key="weekly-chart"
                                        className="surface-panel"
                                    >
                                        <div className="flex flex-col items-center mb-6">
                                            <div className="flex items-center gap-3">
                                                <button aria-label="Previous week" onClick={() => setWeekOffset(prev => prev - 1)} className="p-1.5 hover:bg-slate-50 rounded-lg text-slate-400"><ChevronLeft size={20} /></button>
                                                <div className="text-center">
                                                    <h3 className="font-semibold text-slate-800 text-sm uppercase tracking-wider">{stats.weekRange}</h3>
                                                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">{formatValue(stats.thisWeekTotal, true)} total</span>
                                                </div>
                                                <button aria-label="Next week" onClick={() => setWeekOffset(prev => prev + 1)} className="p-1.5 hover:bg-slate-50 rounded-lg text-slate-400"><ChevronRight size={20} /></button>
                                            </div>
                                        </div>

                                        <div className="h-[240px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={chartData} margin={{ top: 45, right: 10, left: 0, bottom: 20 }}>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                                                    {(() => {

                                                        if (goalValue && goalValue > 0) {
                                                            return (
                                                                <ReferenceLine
                                                                    y={goalValue}
                                                                    stroke="var(--color-text-muted)"
                                                                    strokeDasharray="4 4"
                                                                    strokeWidth={1.5}
                                                                />
                                                            );
                                                        }
                                                        return null;
                                                    })()}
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
                                                                    <text x={0} y={15} textAnchor="middle" fill="var(--color-text)" fontSize={18} fontWeight={900}>{dayInitial}</text>
                                                                    <text x={0} y={32} textAnchor="middle" fill="var(--color-text-muted)" fontSize={10} fontWeight={500}>{dateStr}</text>
                                                                </g>
                                                            );
                                                        }}
                                                    />
                                                    <YAxis hide domain={[0, (dataMax: number) => {
                                                        const max = Math.max(dataMax, goalValue, 1);
                                                        return max * 1.2;
                                                    }]} />
                                                    <Tooltip
                                                        cursor={{ fill: 'var(--color-surface-selected)', radius: 8 }}
                                                        content={({ active, payload }) => {
                                                            if (active && payload && payload.length) {
                                                                return (
                                                                    <div className="bg-slate-800 text-white px-3 py-1.5 rounded-lg text-[10px] font-semibold">
                                                                        {formatValue(payload[0].value as number)}
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }}
                                                    />
                                                    <Bar
                                                        isAnimationActive={false}
                                                        dataKey="value"
                                                        radius={[4, 4, 4, 4]}
                                                        barSize={32}
                                                        label={{
                                                            position: 'top',
                                                            content: (props: any) => {
                                                                const isMet = goalValue > 0 && props.value >= goalValue;
                                                                return (
                                                                    <g transform={`translate(${props.x + props.width / 2},${props.y})`}>
                                                                        {isMet && (
                                                                            <g transform="translate(-8, 8)">
                                                                                <Gem size={16} fill="white" className="text-white opacity-80" />
                                                                            </g>
                                                                        )}
                                                                        <text
                                                                            x={0}
                                                                            y={-12}
                                                                            textAnchor="middle"
                                                                            fill="var(--color-text)"
                                                                            fontSize={14}
                                                                            fontWeight={999}
                                                                        >
                                                                            {props.value > 0 ? formatValue(props.value, false) : ''}
                                                                        </text>
                                                                    </g>
                                                                );
                                                            }
                                                        }}
                                                    >
                                                        {chartData.map((entry, index) => (
                                                            <Cell
                                                                key={`cell-${index}`}
                                                                fill={entry.value > 0 ? (category?.color || '#6366F1') : 'rgba(203, 213, 225, 0.1)'}
                                                            />
                                                        ))}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        key="monthly-calendar"
                                        className="surface-panel"
                                    >
                                        <div className="flex flex-col items-center mb-6">
                                            <div className="flex items-center gap-3">
                                                <button
                                                    aria-label="Previous month"
                                                    onClick={() => setCalendarDate(prev => prev.month === 1 ? { year: prev.year - 1, month: 12 } : { ...prev, month: prev.month - 1 })}
                                                    className="p-1.5 hover:bg-slate-50 rounded-lg text-slate-400"
                                                >
                                                    <ChevronLeft size={20} />
                                                </button>
                                                <div className="text-center">
                                                    <h3 className="font-semibold text-slate-800 text-sm uppercase tracking-wider">
                                                        {new Date(calendarDate.year, calendarDate.month - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                                                    </h3>
                                                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">{formatValue(stats.monthTotalValue, true)} total</span>
                                                </div>
                                                <button
                                                    aria-label="Next month"
                                                    onClick={() => setCalendarDate(prev => prev.month === 12 ? { year: prev.year + 1, month: 1 } : { ...prev, month: prev.month + 1 })}
                                                    className="p-1.5 hover:bg-slate-50 rounded-lg text-slate-400"
                                                >
                                                    <ChevronRight size={20} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-7 gap-1">
                                            {(userWeekStart === 'sunday' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map((d, i) => (
                                                <div key={i} className="text-center text-[10px] font-semibold text-slate-300 pb-2">{d}</div>
                                            ))}
                                            {calendarDays.map((day, i) => {
                                                const val = getDayValue(day.date);
                                                const completed = isCompleted(day.date);
                                                return (
                                                    <div
                                                        key={i}
                                                        className={`calendar-day aspect-square rounded-lg flex flex-col items-center justify-center relative border transition-colors
                                                            ${day.isCurrentMonth ? 'bg-slate-50/50 border-slate-100' : 'calendar-adjacent border-transparent'}
                                                          `}
                                                        style={val > 0 ? { '--day-color': category?.color || 'var(--color-fragment)', borderColor: 'var(--day-color)', backgroundColor: 'var(--calendar-fill)' } as React.CSSProperties : undefined}
                                                    >
                                                        <span className={`text-[10px] font-bold mb-0.5 ${val > 0 ? 'text-white' : 'text-slate-400'}`}>
                                                            {day.dayOfMonth}
                                                        </span>
                                                        {val > 0 && (
                                                            <span className={`font-medium leading-none transition-colors text-white ${habit.stepType === 'multiple' ? 'text-sm' : 'text-base'}`}>
                                                                {intervalDuration ? formatTimerDuration(val) : habit.goalFormat === 'min' ? `${val}m` : val === 1 && habit.goalFormat !== '$' ? '✓' : val}
                                                            </span>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                            {habit.habitType !== 'day_counter' && (
                                <div className="space-y-3">
                                    {/* Calendar Toggle Button */}
                                    <button
                                        onClick={() => setShowFullMonth(!showFullMonth)}
                                        className="w-full py-2.5 bg-slate-100 text-slate-600 font-bold rounded-block flex items-center justify-center gap-3 active:scale-[0.98] transition-colors border border-slate-200/50"
                                    >
                                        {showFullMonth ? <BarChart2 size={18} /> : <Calendar size={18} />}
                                        {showFullMonth ? 'Back to Weekly Chart' : 'See Full Month View'}
                                    </button>

                                    {/* Dashboard-style Summary Statistics */}
                                    <div className="surface-panel">
                                        <div className="grid grid-cols-3 gap-y-6 gap-x-2">
                                            {[
                                                { label: 'THIS WEEK', value: stats.summary.thisWeek },
                                                { label: 'LAST WEEK', value: stats.summary.lastWeek },
                                                { label: 'THIS MONTH', value: stats.summary.thisMonth },
                                                { label: 'LAST MONTH', value: stats.summary.lastMonth },
                                                { label: 'THIS YEAR', value: stats.summary.thisYear },
                                                { label: 'LAST YEAR', value: stats.summary.lastYear },
                                            ].map((item, i) => (
                                                <div key={i} className="flex flex-col items-center">
                                                    <span className="text-slate-500 text-[9px] font-semibold uppercase tracking-wide mb-1 leading-none text-center">
                                                        {item.label}
                                                    </span>
                                                    <span className={`font-semibold tabular-nums transition-colors leading-none ${item.value > 0 ? 'text-cozy-text text-2xl' : 'text-slate-400 text-xl'}`}>
                                                        {formatValue(item.value, true) || '0'}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

            </div>
        </div>
    );
};

export default HabitDetail;
