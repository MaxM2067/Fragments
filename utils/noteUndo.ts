export const NOTE_UNDO_LIMIT = 5;
const GROUP_PAUSE_MS = 700;
const GROUP_MAX_MS = 2000;

export interface NotePoint { path: number[]; offset: number; textOffset: number }
export interface NoteSelection { anchor: NotePoint; focus: NotePoint }
export interface NoteSnapshot { html: string; selection: NoteSelection | null }
export interface NoteEdit { kind: string; selection: NoteSelection | null; groupable: boolean; time: number }

const sameSelection = (a: NoteSelection | null, b: NoteSelection | null) =>
    a !== null && b !== null && JSON.stringify(a) === JSON.stringify(b);

/** A bounded history, independent of the browser's native rich-text undo stack. */
export class NoteUndoHistory {
    private past: NoteSnapshot[] = [];
    private current: NoteSnapshot;
    private group: { kind: string; start: number; last: number } | null = null;

    constructor(initial: NoteSnapshot) { this.current = initial; }
    get canUndo() { return this.past.length > 0; }

    reset(snapshot: NoteSnapshot) {
        this.current = snapshot;
        this.past = [];
        this.group = null;
    }

    breakGroup() { this.group = null; }

    record(after: NoteSnapshot, edit?: NoteEdit) {
        if (after.html === this.current.html) {
            this.current = after;
            return;
        }
        const merge = !!(edit?.groupable && this.group && this.group.kind === edit.kind
            && edit.time - this.group.last <= GROUP_PAUSE_MS
            && edit.time - this.group.start <= GROUP_MAX_MS
            && sameSelection(this.current.selection, edit.selection));
        if (!merge) {
            this.past.push({ ...this.current, selection: edit?.selection ?? this.current.selection });
            if (this.past.length > NOTE_UNDO_LIMIT) this.past.shift();
        }
        this.group = edit?.groupable ? {
            kind: edit.kind, start: merge ? this.group!.start : edit.time, last: edit.time,
        } : null;
        this.current = after;
    }

    undo(): NoteSnapshot | null {
        const previous = this.past.pop();
        if (!previous) return null;
        this.current = previous;
        this.group = null;
        return previous;
    }
}

function capturePoint(editor: HTMLElement, node: Node, offset: number): NotePoint {
    const path: number[] = [];
    for (let current = node; current !== editor && current.parentNode; current = current.parentNode) {
        path.unshift(Array.prototype.indexOf.call(current.parentNode.childNodes, current));
    }
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.setEnd(node, offset);
    return { path, offset, textOffset: range.toString().length };
}

export function captureNoteSnapshot(editor: HTMLElement): NoteSnapshot {
    const selection = window.getSelection();
    const anchor = selection?.anchorNode;
    const focus = selection?.focusNode;
    let savedSelection: NoteSelection | null = null;
    if (selection && anchor && focus && editor.contains(anchor) && editor.contains(focus)) {
        const start = capturePoint(editor, anchor, selection.anchorOffset);
        savedSelection = { anchor: start, focus: selection.isCollapsed ? start : capturePoint(editor, focus, selection.focusOffset) };
    }
    return { html: editor.innerHTML, selection: savedSelection };
}

function resolvePoint(editor: HTMLElement, point: NotePoint): [Node, number] {
    let node: Node | undefined = editor;
    for (const index of point.path) node = node?.childNodes[index];
    const length = node?.nodeType === Node.TEXT_NODE ? node.textContent?.length ?? 0 : node?.childNodes.length ?? 0;
    if (node && point.offset <= length) {
        // Parsing HTML may combine adjacent text nodes; verify the saved position.
        const actual = capturePoint(editor, node, point.offset);
        if (actual.textOffset === point.textOffset) return [node, point.offset];
    }
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let remaining = point.textOffset;
    while (walker.nextNode()) {
        const text = walker.currentNode;
        const size = text.textContent?.length ?? 0;
        if (remaining <= size) return [text, remaining];
        remaining -= size;
    }
    return [editor, editor.childNodes.length];
}

export function restoreNoteSnapshot(editor: HTMLElement, snapshot: NoteSnapshot) {
    editor.innerHTML = snapshot.html;
    const selection = window.getSelection();
    if (!selection) return;
    if (!snapshot.selection) {
        selection.collapse(editor, editor.childNodes.length);
        return;
    }
    const [anchor, anchorOffset] = resolvePoint(editor, snapshot.selection.anchor);
    const [focus, focusOffset] = resolvePoint(editor, snapshot.selection.focus);
    selection.setBaseAndExtent(anchor, anchorOffset, focus, focusOffset);
}
