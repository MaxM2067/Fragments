// DOM regression tests, run in a browser or a DOM implementation with Selection/Range.
import { applyRichTextCommand } from './richTextCommands';
import { bindNoteToggles } from './noteToggle';
import { hasNoteContent } from './notes';
import { captureNoteSnapshot, NoteUndoHistory, restoreNoteSnapshot } from './noteUndo';

const editor = document.createElement('div');
editor.setAttribute('contenteditable', 'true');
document.body.append(editor);
const unbind = bindNoteToggles(editor);
const selection = window.getSelection()!;
const select = (node: Node, start: number, end = start) => selection.setBaseAndExtent(node, start, node, end);
const get = (selector: string) => editor.querySelector<HTMLElement>(selector)!;
const input = () => editor.dispatchEvent(new Event('input', { bubbles: true }));
const beforeInput = (inputType: string) => editor.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType }));
const equal = (actual: unknown, expected: unknown) => {
    if (actual !== expected) throw new Error(`Expected ${expected}; got ${actual}`);
};
const results: string[] = [];
const test = (name: string, run: () => void) => {
    try { run(); results.push(`PASS: ${name}`); }
    catch (error) { results.push(`FAIL: ${name}: ${error}`); }
};

test('empty note creates an expanded toggle with editable title, body, and a following line', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    equal(get('.note-toggle-trigger').getAttribute('aria-expanded'), 'true');
    equal(get('.note-toggle-body').hidden, false);
    equal(get('.note-toggle-title').contains(selection.focusNode), true);
    equal(hasNoteContent(editor.innerHTML), true);
    equal(!!get('.note-toggle').nextElementSibling, true);
});
test('typing the heading clears its placeholder; Enter enters the body; a blank Enter exits', () => {
    const title = get('.note-toggle-title');
    title.textContent = 'Details';
    select(title.firstChild!, 7);
    input();
    equal(title.dataset.empty, 'false');
    equal(beforeInput('insertParagraph'), false);
    equal(get('.note-toggle-body').contains(selection.focusNode), true);
    equal(beforeInput('insertParagraph'), false);
    equal(get('.note-toggle').contains(selection.focusNode), false);
});
test('collapse keeps text and is saved/reopened after HTML round-trip', () => {
    const body = get('.note-toggle-body');
    body.innerHTML = '<b>Private details</b>';
    let saved = '';
    const save = () => { saved = editor.innerHTML; };
    editor.addEventListener('input', save);
    get('.note-toggle-trigger').click();
    equal(body.hidden, true);
    equal(body.textContent, 'Private details');
    equal(saved.includes('hidden'), true);
    editor.innerHTML = saved;
    get('.note-toggle-trigger').click();
    equal(get('.note-toggle-body').hidden, false);
    equal(get('.note-toggle-body').innerHTML, '<b>Private details</b>');
    editor.removeEventListener('input', save);
});
test('inserting in the middle splits the paragraph without losing surrounding text', () => {
    editor.innerHTML = '<p>before after</p>';
    select(editor.firstChild!.firstChild!, 7);
    applyRichTextCommand('insertToggle');
    const toggle = get('.note-toggle');
    equal(toggle.previousElementSibling?.textContent, 'before ');
    equal(toggle.nextElementSibling?.textContent, 'after');
    equal(toggle.parentElement, editor);
});
test('selected existing content becomes the toggle body and retains formatting', () => {
    editor.innerHTML = '<div>Before <b>secret</b> after</div>';
    const bold = get('b');
    const range = document.createRange();
    range.selectNode(bold);
    selection.removeAllRanges(); selection.addRange(range);
    applyRichTextCommand('insertToggle');
    equal(get('.note-toggle-body').innerHTML, '<b>secret</b>');
    equal(get('.note-toggle').previousElementSibling?.textContent, 'Before ');
    equal(get('.note-toggle').nextElementSibling?.textContent, ' after');
});
test('undo snapshot restores the original note without leaving the inserted toggle', () => {
    editor.innerHTML = 'Original note';
    select(editor.firstChild!, 8);
    const history = new NoteUndoHistory(captureNoteSnapshot(editor));
    applyRichTextCommand('insertToggle');
    history.record(captureNoteSnapshot(editor));
    restoreNoteSnapshot(editor, history.undo()!);
    equal(editor.innerHTML, 'Original note');
    equal(selection.focusOffset, 8);
});
test('nested toggle is inserted in its body and the outer triangle hides all descendants', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const outer = get('.note-toggle');
    const outerBody = get('.note-toggle-body');
    select(outerBody.firstChild!, 0);
    applyRichTextCommand('insertToggle');
    equal(outerBody.querySelectorAll('.note-toggle').length, 1);
    outer.querySelector<HTMLElement>('.note-toggle-trigger')!.click();
    equal(outerBody.hidden, true);
    equal(outerBody.querySelector<HTMLElement>('.note-toggle-body')!.hidden, false);
});
test('Backspace at the start of an otherwise empty heading removes its empty toggle', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    equal(beforeInput('deleteContentBackward'), false);
    equal(editor.querySelector('.note-toggle'), null);
});

unbind();
const output = document.createElement('pre');
output.id = 'results';
output.textContent = results.join('\n');
document.body.append(output);
