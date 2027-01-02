import { useLayoutEffect, type RefObject } from 'react';
import type { NoteDetailView } from '../utils/noteView';

type NotesView = Exclude<NoteDetailView, 'stats'>;

type NoteScrollPosition = {
    date: string;
    offset: number;
    view: NotesView;
    expanded: boolean;
};

const storageKey = (id: string) => `fragments_note_scroll_${id}`;

export function readNoteScrollPosition(id: string): NoteScrollPosition | null {
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey(id)) ?? 'null') as Partial<NoteScrollPosition> | null;
        if (saved && typeof saved.date === 'string' && typeof saved.offset === 'number' && Number.isFinite(saved.offset) &&
            (saved.view === 'notes' || saved.view === 'notes-preview' || saved.view === 'notes-grid')) {
            return { date: saved.date, offset: saved.offset, view: saved.view, expanded: saved.expanded === true };
        }
    } catch {
        // The journal still works when browser storage is unavailable.
    }
    return null;
}

// Cards have ordered tops, including pairs of cards in the same grid row.
function getNoteAtScrollLine(cards: HTMLCollection, line: number) {
    let start = 0;
    let end = cards.length;
    while (start < end) {
        const middle = Math.floor((start + end) / 2);
        if (cards[middle].getBoundingClientRect().top <= line) start = middle + 1;
        else end = middle;
    }

    const index = Math.max(0, start - 1);
    const card = cards[index] as HTMLElement;
    const bounds = card.getBoundingClientRect();
    const previous = cards[index - 1] as HTMLElement | undefined;
    const previousBounds = previous?.getBoundingClientRect();
    if (previousBounds?.top === bounds.top && previousBounds.bottom > line) return previous;
    return (bounds.bottom <= line ? cards[index + 1] as HTMLElement | undefined : undefined) ?? card;
}

export function useNoteScrollPosition(
    id: string,
    view: NoteDetailView,
    enabled: boolean,
    listRef: RefObject<HTMLDivElement | null>,
    headerRef: RefObject<HTMLDivElement | null>,
) {
    useLayoutEffect(() => {
        const list: HTMLDivElement | null = listRef.current;
        const header: HTMLDivElement | null = headerRef.current;
        if (!enabled || view === 'stats' || !list || !header) return;

        const saved = readNoteScrollPosition(id);
        const card = saved && Array.from(list.children).find(note => note.getAttribute('data-note-date') === saved.date);
        const bounds = card ? card.getBoundingClientRect() : null;
        const offset = saved?.view === view && bounds ? Math.min(saved.offset, bounds.height - 1) : 0;
        window.scrollTo({
            top: bounds ? window.scrollY + bounds.top - header.getBoundingClientRect().bottom + offset : 0,
            behavior: 'instant',
        });

        let lastScrollY = window.scrollY;
        let pending: NoteScrollPosition | null = null;
        let writeTimer: number | undefined;
        const flush = () => {
            if (writeTimer === undefined) return;
            window.clearTimeout(writeTimer);
            writeTimer = undefined;
            try {
                if (pending) localStorage.setItem(storageKey(id), JSON.stringify(pending));
                else localStorage.removeItem(storageKey(id));
            } catch {
                // Position is a preference, so a failed write never interrupts editing.
            }
        };

        const onScroll = () => {
            const scrollY = Math.max(0, window.scrollY);
            if (scrollY === lastScrollY || !list.children.length) return;
            lastScrollY = scrollY;
            if (scrollY === 0) pending = null;
            else {
                const line = header.getBoundingClientRect().bottom;
                const note = getNoteAtScrollLine(list.children, line);
                const date = note.dataset.noteDate;
                if (!date) return;
                pending = {
                    date,
                    offset: line - note.getBoundingClientRect().top,
                    view,
                    expanded: view !== 'notes' && note.dataset.noteExpanded === 'true',
                };
            }
            window.clearTimeout(writeTimer);
            writeTimer = window.setTimeout(flush, 200);
        };

        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') flush();
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('pagehide', flush);
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('pagehide', flush);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            flush();
        };
    }, [id, view, enabled, listRef, headerRef]);
}
