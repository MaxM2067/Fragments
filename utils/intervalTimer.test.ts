import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { HabitTimerEntry, IntervalTimer } from '../types';
import {
  formatTimerDuration, getIntervalDuration, getIntervalPhase,
  intervalSessionElapsed, nextIntervalEnd,
} from './intervalTimer.ts';

const timer: IntervalTimer = {
  intervals: [{ phrase: 'Up', seconds: 5 }, { phrase: 'Down', seconds: 3 }],
  rounds: 3,
};
const entry: HabitTimerEntry = { startedAt: 1000, accumulatedTime: 0, endElapsed: 24 };

test('total time includes every interval in every round', () => {
  assert.equal(getIntervalDuration(timer), 24);
  assert.equal(formatTimerDuration(24), '0:24');
  assert.equal(getIntervalDuration({ ...timer, rounds: 0 }), 0);
  assert.equal(getIntervalDuration({ ...timer, intervals: [{ phrase: 'Up', seconds: 1.5 }] }), 0);
});

test('phrases repeat in their original order and stop at the exact workout end', () => {
  const boundaries = [
    [0, 'Up'], [5, 'Down'], [8, 'Up'], [13, 'Down'], [16, 'Up'], [21, 'Down'],
  ] as const;
  boundaries.forEach(([seconds, phrase], index) => {
    const phase = getIntervalPhase(timer, entry, 1000 + seconds * 1000);
    assert.equal(phase?.phrase, phrase);
    assert.equal(phase?.key, index);
  });
  assert.equal(getIntervalPhase(timer, entry, 5999)?.phrase, 'Up');
  assert.equal(getIntervalPhase(timer, entry, 25000), undefined);
  assert.equal(getIntervalPhase(timer, entry, 60000), undefined);
});

test('a resumed timer uses the current interval and its remaining time', () => {
  const resumed = { ...entry, accumulatedTime: 6 };
  assert.deepEqual(getIntervalPhase(timer, resumed, 1000), { key: 1, phrase: 'Down', remainingMs: 2000 });
  assert.equal(getIntervalPhase(timer, resumed, 3000)?.phrase, 'Up');
});

test('the progress ring spans a whole session and resets only for another session', () => {
  assert.equal(nextIntervalEnd(7, 24), 24);
  assert.equal(nextIntervalEnd(24, 24), 48);
  assert.equal(intervalSessionElapsed(13, 24, true), 13);
  assert.equal(intervalSessionElapsed(24, 24, false), 24);
  assert.equal(intervalSessionElapsed(24, 24, true), 0);
  assert.equal(intervalSessionElapsed(31, 24, true), 7);
});
