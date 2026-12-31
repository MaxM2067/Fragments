import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNoteDateLabel, isNoteDetailView, isNoteExpanded } from './noteView.ts';

test('accepts existing saved Notes and Stats preferences and both new views', () => {
    for (const view of ['notes', 'notes-preview', 'notes-grid', 'stats']) {
        assert.equal(isNoteDetailView(view), true);
    }
    assert.equal(isNoteDetailView(undefined), false);
    assert.equal(isNoteDetailView('unknown'), false);
});

test('full mode expands all cards; Preview pins today and Grid only expands the selected card', () => {
    const dates = ['2026-12-28', '2026-12-27', 'legacy'];
    const today = dates[0];
    assert.deepEqual(dates.map(date => isNoteExpanded('notes', date, null, null, today)), [true, true, true]);
    assert.deepEqual(dates.map(date => isNoteExpanded('notes-preview', date, null, null, today)), [true, false, false]);
    assert.deepEqual(dates.map(date => isNoteExpanded('notes-preview', date, dates[1], null, today)), [true, true, false]);
    assert.deepEqual(dates.map(date => isNoteExpanded('notes-grid', date, null, null, today)), [false, false, false]);
    assert.deepEqual(dates.map(date => isNoteExpanded('notes-grid', date, dates[1], null, today)), [false, true, false]);
});

test('a focused note cannot collapse mid-edit', () => {
    assert.equal(isNoteExpanded('notes-grid', '2026-12-28', null, '2026-12-28', '2026-12-29'), true);
    assert.equal(isNoteExpanded('notes-grid', '2026-12-28', null, null, '2026-12-29'), false);
});

test('single note date label includes only a two-digit year for dates outside the current year', () => {
    const today = '2026-12-29';
    assert.equal(formatNoteDateLabel(today, today, 'en-US'), "Today's Notes · Dec 29");
    assert.equal(formatNoteDateLabel('2026-12-28', today, 'en-US'), 'Monday, Dec 28');
    assert.equal(formatNoteDateLabel('2025-12-29', today, 'en-US'), 'Monday, Dec 29, 25');
    assert.equal(formatNoteDateLabel('2026-12-31', '2027-01-01', 'en-US'), 'Thursday, Dec 31, 26');
});
