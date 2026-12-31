import { formatDateStringForDisplay } from './dateUtils.ts';

export type NoteDetailView = 'notes' | 'notes-preview' | 'notes-grid' | 'stats';

export function isNoteDetailView(value: unknown): value is NoteDetailView {
    return value === 'notes' || value === 'notes-preview' || value === 'notes-grid' || value === 'stats';
}

/** Keep an editor expanded until it loses focus, even if the view changes. */
export function isNoteExpanded(view: NoteDetailView, date: string, expandedDate: string | null, editingDate: string | null, today: string): boolean {
    return view === 'notes' || (view === 'notes-preview' && date === today) || date === expandedDate || date === editingDate;
}

/** One date label, with a two-digit year only outside the current app calendar year. */
export function formatNoteDateLabel(date: string, today: string, locale: string): string {
    if (date === today) {
        return "Today's Notes · " + formatDateStringForDisplay(date, locale, { month: 'short', day: 'numeric' });
    }
    return formatDateStringForDisplay(date, locale, {
        weekday: 'long', month: 'short', day: 'numeric',
        ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: '2-digit' } : {}),
    });
}
