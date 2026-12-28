// DOM regression cases; bundle and run in a browser with Selection/Range APIs.
import { getNoteSearchText, getNoteSearchRanges, setNoteSearchHighlights, clearNoteSearchHighlights, NOTE_SEARCH_HIGHLIGHT } from './noteSearch';

const root = document.createElement('div');
const editor = document.createElement('div');
editor.contentEditable = 'true';
editor.setAttribute('data-note-editor', '');
root.append(editor);
document.body.append(root);

const equal = (actual: unknown, expected: unknown) => {
    if (actual !== expected) throw new Error(`Expected ${expected}; got ${actual}`);
};
const results: string[] = [];
const test = (name: string, run: () => void) => {
    try { run(); results.push(`PASS: ${name}`); }
    catch (error) { results.push(`FAIL: ${name}: ${error}`); }
};

test('matches split inline formatting and decoded entities, not HTML attributes', () => {
    editor.innerHTML = '<div>co<b>ff</b>ee &amp; <mark>tea</mark></div><div title="coffee">water</div>';
    equal(getNoteSearchText(editor.innerHTML), 'coffee & tea\nwater\n');
    equal(getNoteSearchRanges(editor, 'COFFEE').length, 1);
    equal(getNoteSearchRanges(editor, 'coffee')[0].toString(), 'coffee');
    equal(getNoteSearchRanges(editor, '&')[0].toString(), '&');
    equal(getNoteSearchRanges(editor, 'teawater').length, 0);
});

test('includes collapsed section content but ignores noneditable controls', () => {
    editor.innerHTML = '<div class="note-toggle"><div class="note-toggle-heading"><button contenteditable="false">control</button><div>Heading</div></div><div class="note-toggle-body" hidden>secret</div></div>';
    equal(getNoteSearchRanges(editor, 'secret')[0].toString(), 'secret');
    equal(getNoteSearchRanges(editor, 'control').length, 0);
    equal(editor.querySelector('.note-toggle-body')?.hasAttribute('hidden'), true);
});

test('search ignores caret placeholders and keeps original text offsets', () => {
    editor.innerHTML = 'a\u200b<b>b</b>c';
    equal(getNoteSearchText(editor.innerHTML), 'abc');
    equal(getNoteSearchRanges(editor, 'bc')[0].toString(), 'bc');
});

test('registering and clearing highlights never changes saved HTML', () => {
    editor.innerHTML = '<mark>coffee</mark> <b>coffee</b>';
    const html = editor.innerHTML;
    setNoteSearchHighlights(root, 'coffee');
    equal(editor.innerHTML, html);
    if (typeof CSS !== 'undefined' && CSS.highlights) equal(CSS.highlights.has(NOTE_SEARCH_HIGHLIGHT), true);
    clearNoteSearchHighlights();
    if (typeof CSS !== 'undefined' && CSS.highlights) equal(CSS.highlights.has(NOTE_SEARCH_HIGHLIGHT), false);
    equal(editor.innerHTML, html);
});

test('read-only preview remains searchable while noneditable internal controls are excluded', () => {
    editor.contentEditable = 'false';
    editor.innerHTML = '<b>cof</b>fee <button contenteditable="false">control</button>';
    equal(getNoteSearchRanges(editor, 'coffee')[0].toString(), 'coffee');
    equal(getNoteSearchRanges(editor, 'control').length, 0);
    editor.contentEditable = 'true';
});

const output = document.createElement('pre');
output.textContent = results.join('\n');
document.body.append(output);
