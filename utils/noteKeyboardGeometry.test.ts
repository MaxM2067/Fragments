import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getNoteCaretExtraRoom, getNoteKeyboardInset, getNoteViewportScrollRoom, isNoteKeyboardOpen } from './noteKeyboardGeometry.ts';

test('resized layout naturally pins toolbar at bottom without translation or extra occlusion space', () => {
    const viewport = { layoutHeight: 440, visualHeight: 440, offsetTop: 0 };
    assert.equal(isNoteKeyboardOpen(viewport, 800, false), true);
    assert.equal(getNoteKeyboardInset(viewport), 0);
    assert.equal(getNoteViewportScrollRoom(viewport), 0);
});

test('visual-only resize: anchor is the actual visual bottom, not the keyboard height', () => {
    const viewport = { layoutHeight: 800, visualHeight: 440, offsetTop: 0 };
    assert.equal(getNoteKeyboardInset(viewport), 360);
    const panned = { ...viewport, offsetTop: 120 };
    assert.equal(getNoteKeyboardInset(panned), 240);
    assert.equal(panned.layoutHeight - getNoteKeyboardInset(panned), panned.offsetTop + panned.visualHeight);
});

test('visual panning never changes required document padding or open state', () => {
    const viewport = { layoutHeight: 800, visualHeight: 440, offsetTop: 0 };
    const panned = { ...viewport, offsetTop: 120 };
    assert.equal(getNoteViewportScrollRoom(viewport), getNoteViewportScrollRoom(panned));
    assert.equal(isNoteKeyboardOpen(viewport, 800, true), isNoteKeyboardOpen(panned, 800, true));
});

test('ordinary browser chrome changes do not trigger keyboard opening', () => {
    const viewport = { layoutHeight: 750, visualHeight: 750, offsetTop: 0 };
    assert.equal(isNoteKeyboardOpen(viewport, 800, false), false);
});

test('opening/closing thresholds have hysteresis and remove room when fully closed', () => {
    const partial = { layoutHeight: 720, visualHeight: 720, offsetTop: 0 };
    assert.equal(isNoteKeyboardOpen(partial, 800, false), false);
    assert.equal(isNoteKeyboardOpen(partial, 800, true), true);
    const closed = { layoutHeight: 800, visualHeight: 800, offsetTop: 0 };
    assert.equal(isNoteKeyboardOpen(closed, 800, true), false);
    assert.equal(getNoteKeyboardInset(closed), 0);
    assert.equal(getNoteViewportScrollRoom(closed), 0);
});

test('no new space for caret already visible or with enough available scroll', () => {
    assert.equal(getNoteCaretExtraRoom(0, 0), 0);
    assert.equal(getNoteCaretExtraRoom(-50, 0), 0);
    assert.equal(getNoteCaretExtraRoom(120, 150), 0);
});

test('at end of document, add only the missing scroll range', () => {
    assert.equal(getNoteCaretExtraRoom(130, 90), 40);
    assert.equal(getNoteCaretExtraRoom(130.4, 90), 41);
    assert.equal(getNoteCaretExtraRoom(90, -10), 90);
});
