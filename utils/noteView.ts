export type NoteDetailView = 'notes' | 'notes-preview' | 'notes-grid' | 'stats';

export function isNoteDetailView(value: unknown): value is NoteDetailView {
    return value === 'notes' || value === 'notes-preview' || value === 'notes-grid' || value === 'stats';
}

/** Keep an editor expanded until it loses focus, even if the view changes. */
export function isNoteExpanded(view: NoteDetailView, date: string, expandedDate: string | null, editingDate: string | null): boolean {
    return view === 'notes' || date === expandedDate || date === editingDate;
}
