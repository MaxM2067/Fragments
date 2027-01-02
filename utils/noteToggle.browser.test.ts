// DOM regression tests, run in a browser or a DOM implementation with Selection/Range.
import { applyRichTextCommand } from './richTextCommands';
import { bindNoteToggles, normalizeNoteToggles } from './noteToggle';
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
test('Enter after a title creates a sibling toggle, and Enter on the empty title exits', () => {
    const first = get('.note-toggle');
    const title = get('.note-toggle-title');
    title.textContent = 'Details';
    select(title.firstChild!, 7);
    input();
    equal(title.dataset.empty, 'false');
    equal(beforeInput('insertParagraph'), false);
    const next = first.nextElementSibling as HTMLElement;
    equal(next.matches('.note-toggle'), true);
    equal(next.parentElement, first.parentElement);
    equal(next.querySelector('.note-toggle-title')!.contains(selection.focusNode), true);
    equal(first.querySelector('.note-toggle-body')!.textContent, '');
    equal(editor.querySelectorAll('.note-toggle').length, 2);
    equal(beforeInput('insertParagraph'), false);
    equal(editor.querySelectorAll('.note-toggle').length, 1);
    equal(first.contains(selection.focusNode), false);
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

test('Backspace removes an emptied heading and restores its collapsed content as ordinary note content', () => {
    editor.innerHTML = '<div>Before</div><div>After</div>';
    select(editor, 1);
    applyRichTextCommand('insertToggle');
    const toggle = get('.note-toggle');
    const title = get('.note-toggle-title');
    const body = get('.note-toggle-body');
    title.textContent = 'Heading';
    body.innerHTML = '<div><b>Keep this text</b></div>';
    get('.note-toggle-trigger').click();
    equal(body.hidden, true);
    select(title.firstChild!, 0, 7);
    equal(beforeInput('deleteContentBackward'), false);
    equal(title.textContent, '');
    equal(editor.contains(toggle), true);

    // The keyboard can report the caret before the body rather than in the title.
    select(toggle, 1);
    equal(editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })), false);
    equal(editor.contains(toggle), false);
    equal(editor.innerHTML, '<div>Before</div><div><br></div><div><b>Keep this text</b></div><div>After</div>');
    equal(selection.focusNode, editor.children[1]);
});

test('Backspace in an empty nested heading keeps the outer toggle and promotes only the inner body', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const body = get('.note-toggle-body');
    select(body.firstChild!, 0);
    applyRichTextCommand('insertToggle');
    const nested = body.querySelector<HTMLElement>('.note-toggle')!;
    const content = nested.querySelector<HTMLElement>('.note-toggle-body')!;
    content.innerHTML = '<div>Nested body</div>';
    equal(beforeInput('deleteContentBackward'), false);
    equal(body.querySelector('.note-toggle'), null);
    equal(body.textContent, 'Nested body');
    equal(body.contains(selection.focusNode), true);
    equal(editor.querySelectorAll('.note-toggle').length, 1);
});

test('Enter in the middle of a formatted title splits only the title, preserving its body', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const first = get('.note-toggle');
    const title = get('.note-toggle-title');
    const body = get('.note-toggle-body');
    title.innerHTML = '<b>First Second</b>';
    body.innerHTML = '<div>Keep this text</div>';
    get('.note-toggle-trigger').click();
    select(title.querySelector('b')!.firstChild!, 6);
    equal(beforeInput('insertParagraph'), false);
    const next = first.nextElementSibling as HTMLElement;
    equal(title.innerHTML, '<b>First </b>');
    equal(next.querySelector('.note-toggle-title')!.innerHTML, '<b>Second</b>');
    equal(body.hidden, true);
    equal(body.textContent, 'Keep this text');
    equal(next.querySelector('.note-toggle-body')!.textContent, '');
    equal(next.querySelector('.note-toggle-title')!.contains(selection.focusNode), true);
});
test('Enter from the browser-normalized heading boundary creates a sibling, not a grid child', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const first = get('.note-toggle');
    const heading = get('.note-toggle-heading');
    get('.note-toggle-title').textContent = 'Heading';
    select(heading, heading.childNodes.length);
    equal(beforeInput('insertLineBreak'), false);
    equal(heading.children.length, 2);
    equal(first.nextElementSibling?.matches('.note-toggle'), true);
});
test('an empty heading with existing hidden body is not discarded on Enter', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const first = get('.note-toggle');
    get('.note-toggle-body').textContent = 'Do not delete';
    get('.note-toggle-trigger').click();
    select(get('.note-toggle-title'), 0);
    equal(beforeInput('insertParagraph'), false);
    equal(first.querySelector('.note-toggle-body')!.textContent, 'Do not delete');
    equal(first.nextElementSibling?.matches('.note-toggle'), true);
});
test('Enter after a nested title creates another toggle at the same nested level', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const body = get('.note-toggle-body');
    select(body.firstChild!, 0);
    applyRichTextCommand('insertToggle');
    const nested = body.querySelector<HTMLElement>('.note-toggle')!;
    const title = nested.querySelector<HTMLElement>('.note-toggle-title')!;
    title.textContent = 'Nested';
    select(title.firstChild!, 6);
    equal(beforeInput('insertParagraph'), false);
    equal(nested.nextElementSibling?.matches('.note-toggle'), true);
    equal(nested.nextElementSibling?.parentElement, body);
});
test('keyboard Enter uses the same beforeinput path and Undo restores the original toggle', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const title = get('.note-toggle-title');
    title.textContent = 'One';
    input();
    select(title.firstChild!, 3);
    const snapshot = captureNoteSnapshot(editor);
    const history = new NoteUndoHistory(snapshot);
    equal(editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })), false);
    equal(editor.querySelectorAll('.note-toggle').length, 2);
    history.record(captureNoteSnapshot(editor));
    restoreNoteSnapshot(editor, history.undo()!);
    equal(editor.innerHTML, snapshot.html);
    equal(editor.querySelectorAll('.note-toggle').length, 1);
});

test('six consecutive toggles stay independent, including a browser-normalized caret', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    for (let i = 0; i < 6; i++) {
        const block = editor.querySelectorAll<HTMLElement>(':scope > .note-toggle')[i];
        const title = block.querySelector<HTMLElement>('.note-toggle-title')!;
        title.textContent = 'Heading ' + (i + 1);
        block.querySelector<HTMLElement>('.note-toggle-body')!.textContent = 'Body ' + (i + 1);
        input();
        if (i < 5) {
            select(block, 1);
            if (i % 2) applyRichTextCommand('insertToggle');
            else equal(beforeInput('insertParagraph'), false);
        }
    }
    const blocks = editor.querySelectorAll<HTMLElement>(':scope > .note-toggle');
    equal(blocks.length, 6);
    blocks.forEach((block, i) => {
        const heading = block.querySelector<HTMLElement>('.note-toggle-heading')!;
        const title = block.querySelector<HTMLElement>('.note-toggle-title')!;
        const body = block.querySelector<HTMLElement>('.note-toggle-body')!;
        const trigger = block.querySelector<HTMLElement>('.note-toggle-trigger')!;
        equal(title.textContent, 'Heading ' + (i + 1));
        trigger.click();
        equal(body.hidden, true);
        trigger.click();
        equal(body.hidden, false);
        // Some mobile selections include the outer heading boundary.
        selection.setBaseAndExtent(heading, 1, block, 1);
        equal(beforeInput('deleteContentBackward'), false);
        equal(title.textContent, '');
        equal(body.textContent, 'Body ' + (i + 1));
        trigger.click();
        equal(body.hidden, true);
    });
    equal(normalizeNoteToggles(editor), false);
});
test('malformed saved toggles regain an editable title and working disclosure control', () => {
    editor.innerHTML = '<div class="note-toggle"><div class="note-toggle-heading"><button class="note-toggle-trigger" aria-expanded="false" contenteditable="false">Extra</button><div class="note-toggle-title" contenteditable="false"><b>Saved heading</b></div></div></div><div class="note-toggle"><div class="note-toggle-body" hidden><i>Saved body</i></div></div>';
    equal(normalizeNoteToggles(editor), true);
    const blocks = editor.querySelectorAll<HTMLElement>(':scope > .note-toggle');
    equal(blocks.length, 2);
    const title = blocks[0].querySelector<HTMLElement>('.note-toggle-title')!;
    equal(title.querySelector('b')!.textContent, 'Saved heading');
    equal(title.textContent, 'Saved headingExtra');
    equal(title.hasAttribute('contenteditable'), false);
    for (const block of blocks) {
        const body = block.querySelector<HTMLElement>(':scope > .note-toggle-body')!;
        const trigger = block.querySelector<HTMLElement>('.note-toggle-trigger')!;
        equal(body.hidden, true);
        trigger.click();
        equal(body.hidden, false);
    }
    equal(blocks[1].querySelector('i')!.textContent, 'Saved body');
    equal(normalizeNoteToggles(editor), false);
});
test('typing at the outer heading boundary does not create a broken field', () => {
    editor.innerHTML = '';
    select(editor, 0);
    applyRichTextCommand('insertToggle');
    const block = get('.note-toggle');
    get('.note-toggle-title').textContent = 'Heading';
    select(block, 1);
    equal(editor.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType: 'insertText', data: '!' })), false);
    equal(get('.note-toggle-title').textContent, 'Heading!');
    equal(block.children.length, 2);
});

unbind();
const output = document.createElement('pre');
output.id = 'results';
output.textContent = results.join('\n');
document.body.append(output);
