import test from 'node:test';
import assert from 'node:assert/strict';
import { isNoteDetailView, isNoteExpanded } from './noteView.ts';

test('accepts existing saved Notes and Stats preferences and both new views', () => {
    for (const view of ['notes', 'notes-preview', 'notes-grid', 'stats']) {
        assert.equal(isNoteDetailView(view), true);
    }
    assert.equal(isNoteDetailView(undefined), false);
    assert.equal(isNoteDetailView('unknown'), false);
});

test('full mode expands all cards, compact modes expand only the selected card', () => {
    const dates = ['2026-12-28', '2026-12-27', 'legacy'];
    assert.deepEqual(dates.map(date => isNoteExpanded('notes', date, null, null)), [true, true, true]);
    for (const view of ['notes-preview', 'notes-grid'] as const) {
        assert.deepEqual(dates.map(date => isNoteExpanded(view, date, null, null)), [false, false, false]);
        assert.deepEqual(dates.map(date => isNoteExpanded(view, date, dates[1], null)), [false, true, false]);
    }
});

test('a focused note cannot collapse mid-edit', () => {
    assert.equal(isNoteExpanded('notes-grid', '2026-12-28', null, '2026-12-28'), true);
    assert.equal(isNoteExpanded('notes-grid', '2026-12-28', null, null), false);
});
