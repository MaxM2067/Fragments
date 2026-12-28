// Browser DOM regression test for the shared editor's undo hook.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useNoteUndo, type NoteUndoController } from '../hooks/useNoteUndo';
import { applyRichTextCommand } from './richTextCommands';

const mount = document.createElement('div');
document.body.append(mount);
let controller!: NoteUndoController;
let lastSaved = '';
let canUndo = false;
function Editor() {
    const undo = useNoteUndo(value => { canUndo = value; });
    controller = undo.controller;
    React.useEffect(() => { undo.sync(); }, []);
    return React.createElement('div', {
        ref: undo.editorRef, contentEditable: true, suppressContentEditableWarning: true,
        onInput: (event: React.FormEvent<HTMLDivElement>) => { undo.record(); lastSaved = event.currentTarget.innerHTML; },
    }, 'Important text');
}
flushSync(() => createRoot(mount).render(React.createElement(Editor)));
const editor = mount.firstElementChild as HTMLElement;
const select = (start: number, end = start) => {
    editor.focus();
    window.getSelection()!.setBaseAndExtent(editor.firstChild!, start, editor.firstChild!, end);
};
function equal(actual: unknown, expected: unknown) {
    if (actual !== expected) throw new Error(`Expected ${expected}; got ${actual}`);
}
const results: string[] = [];
function test(name: string, run: () => void) {
    try { run(); results.push(`PASS: ${name}`); }
    catch (error) { results.push(`FAIL: ${name}: ${error}`); }
}
test('deleting an entire note, then undoing, restores markup, selection, focus and autosave', () => {
    select(0, 14);
    editor.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'deleteContentBackward' }));
    document.execCommand('delete');
    equal(editor.textContent, '');
    equal(canUndo, true);
    controller.undo();
    equal(editor.innerHTML, 'Important text');
    equal(lastSaved, 'Important text');
    equal(window.getSelection()?.toString(), 'Important text');
    equal(document.activeElement, editor);
    equal(canUndo, false);
});
test('formatting mutations undo through the same autosave handler', () => {
    select(0, 9);
    controller.runCommand(() => applyRichTextCommand('bold'));
    equal(editor.innerHTML, '<b>Important</b> text');
    controller.undo();
    equal(editor.innerHTML, 'Important text');
    equal(lastSaved, 'Important text');
    equal(window.getSelection()?.toString(), 'Important');
});
test('highlight toggle can be undone independently', () => {
    select(0, 9);
    controller.runCommand(() => applyRichTextCommand('highlight'));
    equal(editor.innerHTML, '<mark>Important</mark> text');
    controller.runCommand(() => applyRichTextCommand('highlight'));
    equal(editor.innerHTML, 'Important text');
    controller.undo();
    equal(editor.innerHTML, '<mark>Important</mark> text');
    controller.undo();
    equal(editor.innerHTML, 'Important text');
});
const output = document.createElement('pre');
output.id = 'results';
output.textContent = results.join('\n');
document.body.append(output);
