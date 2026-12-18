import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildIntervalAudio, cueLanguage, INTERVAL_SAMPLE_RATE } from './intervalAudio.ts';
import handler from '../api/interval-speech.ts';

const timer = { intervals: [{ phrase: 'Up', seconds: 5 }, { phrase: 'Down', seconds: 3 }], rounds: 3 };
const sampleBytes = INTERVAL_SAMPLE_RATE * 2;

test('one continuous WAV includes the cues at every round boundary and has the exact workout duration', async () => {
  const up = new Blob([new Int16Array([1000, 2000])]);
  const down = new Blob([new Int16Array([-1000, -2000])]);
  const wav = buildIntervalAudio(timer, [up, down]);
  const data = new DataView(await wav.arrayBuffer());
  assert.equal(wav.type, 'audio/wav');
  assert.equal(wav.size, 44 + 24 * sampleBytes);
  assert.equal(data.getUint32(24, true), INTERVAL_SAMPLE_RATE);
  assert.equal(data.getUint32(40, true), 24 * sampleBytes);
  for (const time of [0, 8, 16]) {
    assert.equal(data.getInt16(44 + time * sampleBytes, true), 1000);
  }
  for (const time of [5, 13, 21]) {
    assert.equal(data.getInt16(44 + time * sampleBytes, true), -1000);
  }
  for (const time of [1, 4, 6, 7, 12, 14, 23]) {
    assert.equal(data.getInt16(44 + time * sampleBytes, true), 0);
  }
});

test('a long phrase is clipped at the next interval without moving its start', async () => {
  const longPhrase = new Int16Array(INTERVAL_SAMPLE_RATE * 2).fill(1000);
  const wav = buildIntervalAudio({ intervals: [{ phrase: 'A', seconds: 1 }, { phrase: 'B', seconds: 1 }], rounds: 1 },
    [new Blob([longPhrase]), new Blob([new Int16Array([2000])])]);
  const data = new DataView(await wav.arrayBuffer());
  assert.equal(wav.size, 44 + 2 * sampleBytes);
  assert.equal(data.getInt16(44 + sampleBytes - 2, true), 1000);
  assert.equal(data.getInt16(44 + sampleBytes, true), 2000);
});

test('English and Cyrillic phrases choose an appropriate synthesis language', () => {
  assert.equal(cueLanguage('Up', 'ru-RU'), 'en-us');
  assert.equal(cueLanguage('Вниз', 'en-US'), 'ru');
  assert.equal(cueLanguage('Down', 'en-US'), 'en-US');
});

test('the speech endpoint generates non-silent English and Russian PCM without an external TTS API', async () => {
  for (const [phrase, language] of [['Up', 'en-US'], ['Вниз', 'ru']]) {
    const req = { method: 'POST', body: { phrase, language, seconds: 1 } } as unknown as IncomingMessage;
    const response = {
      statusCode: 200,
      body: undefined as unknown,
      contentType: '',
      setHeader(name: string, value: string) {
        if (name === 'Content-Type') this.contentType = value;
      },
      end(body: unknown) { this.body = body; },
    };
    await handler(req, response as unknown as ServerResponse);
    assert.equal(response.statusCode, 200);
    assert.equal(response.contentType, 'application/octet-stream');
    assert.ok(Buffer.isBuffer(response.body));
    assert.ok(response.body.length > 0 && response.body.length <= sampleBytes);
    assert.ok(response.body.some(sample => sample !== 0));
  }
});
