export const KEYBOARD_OPEN_THRESHOLD = 100;
export const KEYBOARD_CLOSE_THRESHOLD = 60;

export interface NoteViewportGeometry {
    layoutHeight: number;
    visualHeight: number;
    offsetTop: number;
}

/** Fixed CSS bottom offset relative to the actual visible viewport edge. */
export function getNoteKeyboardInset({ layoutHeight, visualHeight, offsetTop }: NoteViewportGeometry) {
    return Math.max(0, layoutHeight - visualHeight - offsetTop);
}

export function isNoteKeyboardOpen(geometry: NoteViewportGeometry, fullHeight: number, wasOpen: boolean) {
    const shrink = Math.max(geometry.layoutHeight - geometry.visualHeight, fullHeight - geometry.visualHeight);
    return shrink >= (wasOpen ? KEYBOARD_CLOSE_THRESHOLD : KEYBOARD_OPEN_THRESHOLD);
}

/** Extra room for browsers that shrink only the visual viewport; zero for resizes-content. */
export function getNoteViewportScrollRoom({ layoutHeight, visualHeight }: NoteViewportGeometry) {
    return Math.ceil(Math.max(0, layoutHeight - visualHeight));
}

/** Add only the scroll range actually missing for a downward caret correction. */
export function getNoteCaretExtraRoom(delta: number, remainingScroll: number) {
    return delta > 0 ? Math.max(0, Math.ceil(delta - Math.max(0, remainingScroll))) : 0;
}
