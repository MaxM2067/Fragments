import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NoteUndoHistory, type NoteSnapshot, type NoteEdit } from './noteUndo.ts';

const snapshot = (html: string, offset = html.length): NoteSnapshot => {
    const point = { path: [0], offset, textOffset: offset };
    return { html, selection: { anchor: point, focus: point } };
};
const edit = (before: NoteSnapshot, kind = 'insertText', time = 0, groupable = true): NoteEdit =>
    ({ kind, time, groupable, selection: before.selection });

test('undo restores a completely deleted note, including markup and selection', () => {
    const original = snapshot('<b>Important</b>', 3);
    const history = new NoteUndoHistory(original);
    history.record(snapshot(''), edit(original, 'deleteContentBackward', 0, false));
    assert.deepEqual(history.undo(), original);
    assert.equal(history.canUndo, false);
});

test('five most recent independent edits are retained', () => {
    const history = new NoteUndoHistory(snapshot('0'));
    for (let i = 1; i <= 8; i++) history.record(snapshot(String(i)));
    for (let i = 7; i >= 3; i--) assert.equal(history.undo()?.html, String(i));
    assert.equal(history.undo(), null);
});

test('continuous typing groups characters into one undo', () => {
    const history = new NoteUndoHistory(snapshot(''));
    history.record(snapshot('a'), edit(snapshot(''), 'insertText', 0));
    history.record(snapshot('ab'), edit(snapshot('a'), 'insertText', 100));
    history.record(snapshot('abc'), edit(snapshot('ab'), 'insertText', 200));
    assert.equal(history.undo()?.html, '');
    assert.equal(history.canUndo, false);
});

test('pause or maximum batch duration starts a new undo step', () => {
    const history = new NoteUndoHistory(snapshot(''));
    for (let i = 1; i <= 6; i++) history.record(snapshot('a'.repeat(i)), edit(snapshot('a'.repeat(i - 1)), 'insertText', (i - 1) * 500));
    history.record(snapshot('aaaaaaa'), edit(snapshot('aaaaaa'), 'insertText', 3500));
    assert.equal(history.undo()?.html, 'aaaaaa');
    assert.equal(history.undo()?.html, 'aaaaa');
    assert.equal(history.undo()?.html, '');
});

test('caret relocation separates typing groups and restores the prior caret', () => {
    const history = new NoteUndoHistory(snapshot('ab'));
    history.record(snapshot('abc'), edit(snapshot('ab'), 'insertText', 0));
    const before = snapshot('abc', 0);
    history.record(snapshot('xabc', 1), edit(before, 'insertText', 100));
    assert.deepEqual(history.undo(), before);
    assert.equal(history.undo()?.html, 'ab');
});

test('formatting, paste and deletion undo separately from typing', () => {
    const history = new NoteUndoHistory(snapshot('hello'));
    history.record(snapshot('<b>hello</b>'), edit(snapshot('hello'), 'format', 0, false));
    history.record(snapshot('<b>hello</b> world'), edit(snapshot('<b>hello</b>'), 'insertFromPaste', 50, false));
    history.record(snapshot('<b>hello</b> worl'), edit(snapshot('<b>hello</b> world'), 'deleteContentBackward', 100));
    assert.equal(history.undo()?.html, '<b>hello</b> world');
    assert.equal(history.undo()?.html, '<b>hello</b>');
    assert.equal(history.undo()?.html, 'hello');
});

test('unchanged input or an undo notification does not add another step', () => {
    const history = new NoteUndoHistory(snapshot('a'));
    history.record(snapshot('ab'));
    history.record(snapshot('abc'));
    const restored = history.undo()!;
    history.record(restored);
    assert.equal(history.undo()?.html, 'a');
    assert.equal(history.undo(), null);
});

test('typing after undo produces a new step, and blur separates groups', () => {
    const history = new NoteUndoHistory(snapshot('a'));
    history.record(snapshot('ab'), edit(snapshot('a')));
    history.breakGroup();
    history.record(snapshot('abc'), edit(snapshot('ab'), 'insertText', 100));
    assert.equal(history.undo()?.html, 'ab');
    history.record(snapshot('abx'), edit(snapshot('ab'), 'insertText', 200));
    assert.equal(history.undo()?.html, 'ab');
    assert.equal(history.undo()?.html, 'a');
});
