import { useEffect, useRef } from 'react';
import { captureNoteSnapshot, NoteEdit, NoteUndoHistory, restoreNoteSnapshot } from '../utils/noteUndo';

export interface NoteUndoController {
    undo: () => void;
    runCommand: (command: () => void) => void;
    canUndo: () => boolean;
}

export function useNoteUndo(onChange: (canUndo: boolean) => void, enabled = true) {
    const history = useRef<NoteUndoHistory | null>(null);
    const pending = useRef<NoteEdit | undefined>(undefined);
    const editorRef = useRef<HTMLDivElement>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const notify = () => {
        if (document.activeElement === editorRef.current) onChangeRef.current(history.current?.canUndo ?? false);
    };
    const prepare = (kind: string, groupable = false) => {
        const editor = editorRef.current;
        if (!editor) return;
        const before = captureNoteSnapshot(editor);
        history.current ??= new NoteUndoHistory(before);
        pending.current = { kind, selection: before.selection, groupable, time: performance.now() };
    };
    const undo = () => {
        const editor = editorRef.current;
        if (!editor || document.activeElement !== editor) return;
        const previous = history.current?.undo();
        if (!previous) return;
        pending.current = undefined;
        restoreNoteSnapshot(editor, previous);
        // Use the existing autosave and caret-visibility path, without making undo a new edit.
        editor.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const controller: NoteUndoController = {
        undo,
        canUndo: () => history.current?.canUndo ?? false,
        runCommand: command => {
            prepare('format');
            try { command(); } finally { pending.current = undefined; }
        },
    };

    useEffect(() => {
        if (!enabled) return;
        const editor = editorRef.current;
        if (!editor) return;
        const beforeInput = (event: InputEvent) => {
            if (event.inputType === 'historyUndo' && event.cancelable) {
                event.preventDefault();
                undo();
                return;
            }
            // Do not allow the browser's obsolete redo history to overwrite custom undo.
            if (event.inputType === 'historyRedo' && event.cancelable) {
                event.preventDefault();
                return;
            }
            const groupable = ['insertText', 'insertCompositionText', 'deleteContentBackward', 'deleteContentForward'].includes(event.inputType)
                && !!window.getSelection()?.isCollapsed;
            prepare(event.inputType, groupable);
        };
        const keyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z' && !event.isComposing) {
                event.preventDefault();
                undo();
            }
        };
        editor.addEventListener('beforeinput', beforeInput);
        editor.addEventListener('keydown', keyDown);
        return () => {
            editor.removeEventListener('beforeinput', beforeInput);
            editor.removeEventListener('keydown', keyDown);
        };
    }, [enabled]);

    return {
        editorRef, controller,
        sync: () => {
            if (editorRef.current) history.current = new NoteUndoHistory(captureNoteSnapshot(editorRef.current));
        },
        record: () => {
            if (!editorRef.current) return;
            const after = captureNoteSnapshot(editorRef.current);
            history.current ??= new NoteUndoHistory(after);
            history.current.record(after, pending.current);
            pending.current = undefined;
            notify();
        },
        breakGroup: () => {
            pending.current = undefined;
            history.current?.breakGroup();
        },
    };
}
