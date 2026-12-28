import test from 'node:test';
import assert from 'node:assert/strict';
import { findNoteMatches } from './noteSearch.ts';

test('finds all literal occurrences, ignoring case and query whitespace', () => {
    assert.deepEqual(findNoteMatches('Coffee coffee COFFEE', ' coffee '), [
        { start: 0, end: 6 }, { start: 7, end: 13 }, { start: 14, end: 20 },
    ]);
});

test('supports Cyrillic and Japanese and returns UTF-16 offsets', () => {
    assert.deepEqual(findNoteMatches('📚 ТЕСТ тест 日本語', 'тест'), [
        { start: 3, end: 7 }, { start: 8, end: 12 },
    ]);
    assert.deepEqual(findNoteMatches('📚 日本語', '日本'), [{ start: 3, end: 5 }]);
});

test('treats regex characters literally and empty query as no matches', () => {
    assert.deepEqual(findNoteMatches('a.b a+b [a] a?b', 'a.b'), [{ start: 0, end: 3 }]);
    assert.deepEqual(findNoteMatches('a.b a+b [a] a?b', '[a]'), [{ start: 8, end: 11 }]);
    assert.deepEqual(findNoteMatches('anything', '  '), []);
    assert.deepEqual(findNoteMatches('anything', 'missing'), []);
});
