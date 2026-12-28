import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getNoteCaretScroll } from './noteCaretScroll.ts';

const visible = { top: 60, bottom: 360 };

test('opening the keyboard centers a caret obscured by the toolbar or keyboard', () => {
    assert.equal(getNoteCaretScroll({ top: 450, bottom: 470 }, visible, true), 250);
});

test('opening leaves a comfortably visible caret alone', () => {
    assert.equal(getNoteCaretScroll({ top: 150, bottom: 170 }, visible, true), 0);
});

test('opening creates writing room for a caret in the lower part of the screen', () => {
    assert.equal(getNoteCaretScroll({ top: 278, bottom: 298 }, visible, true), 78);
});

test('typing does not continually recenter the caret', () => {
    assert.equal(getNoteCaretScroll({ top: 278, bottom: 298 }, visible, false), 0);
});

test('typing near the bottom scrolls back to the middle, then settles', () => {
    const caret = { top: 325, bottom: 345 };
    const delta = getNoteCaretScroll(caret, visible, false);
    assert.equal(delta, 125);
    assert.equal(getNoteCaretScroll({ top: caret.top - delta, bottom: caret.bottom - delta }, visible, false), 0);
});

test('caret above the visible area scrolls in the opposite direction', () => {
    assert.equal(getNoteCaretScroll({ top: 30, bottom: 50 }, visible, false), -170);
});

test('does not scroll when there is almost no usable viewport', () => {
    assert.equal(getNoteCaretScroll({ top: 100, bottom: 120 }, { top: 80, bottom: 110 }, true), 0);
});

test('works with offset visual viewports', () => {
    assert.equal(getNoteCaretScroll({ top: 505, bottom: 525 }, { top: 220, bottom: 500 }, true), 155);
});
