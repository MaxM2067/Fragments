import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildIntervalAudio, cueLanguage, INTERVAL_SAMPLE_RATE, resampleIntervalPcm } from './intervalAudio.ts';
import { DEFAULT_INTERVAL_SPEECH, NEURAL_INTERVAL_VOICES, STANDARD_INTERVAL_VOICES, normalizeIntervalSpeech } from './intervalVoices.ts';
import handler from '../api/interval-speech.ts';
import { createEspeak } from '@spelling-creator/spellophone/node';
import { trimNeuralPcm } from './intervalPcm.ts';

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

test('the replay padding adds silence after the last round without moving any cues', async () => {
  const clips = [new Blob([new Int16Array([1000])]), new Blob([new Int16Array([-1000])])];
  const original = buildIntervalAudio(timer, clips);
  const padded = buildIntervalAudio(timer, clips, 10);
  const pcm = new Uint8Array(await padded.arrayBuffer());
  assert.equal(padded.size, 44 + 34 * sampleBytes);
  assert.equal(new DataView(pcm.buffer).getUint32(40, true), 34 * sampleBytes);
  assert.deepEqual(pcm.slice(44, original.size), new Uint8Array(await original.slice(44).arrayBuffer()));
  assert.ok(pcm.slice(original.size).every(sample => sample === 0));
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
  assert.equal(cueLanguage('Down', 'en-US'), 'en-us');
  assert.equal(cueLanguage('Down', 'es-ES'), 'en-us');
  assert.equal(cueLanguage('Down', 'es-ES', 'en-gb'), 'en-gb');
  assert.equal(cueLanguage('Abajo', 'es-ES', 'auto'), 'es-ES');
  assert.equal(cueLanguage('Вниз', 'en-US', 'en-gb'), 'ru');
});

test('voice preferences normalize existing settings and preserve valid selections', () => {
  assert.deepEqual(normalizeIntervalSpeech(undefined), DEFAULT_INTERVAL_SPEECH);
  assert.deepEqual(normalizeIntervalSpeech({ voice: 'invalid', pronunciation: 'invalid' }), DEFAULT_INTERVAL_SPEECH);
  for (const voice of STANDARD_INTERVAL_VOICES) {
    assert.deepEqual(normalizeIntervalSpeech({ voice: voice.id, pronunciation: 'en-gb' }), { voice: 'bella', pronunciation: 'en-us' });
  }
  for (const voice of NEURAL_INTERVAL_VOICES) {
    assert.deepEqual(normalizeIntervalSpeech({ voice: voice.id, pronunciation: 'en-gb' }), { voice: voice.id, pronunciation: 'en-us' });
  }
});

test('neural 24 kHz speech converts to exact timer PCM and stays within its interval', async () => {
  const samples = new Float32Array(48000).fill(0.5);
  const clip = resampleIntervalPcm(samples, 24000, 1);
  assert.equal(clip.size, sampleBytes);
  assert.equal(new DataView(await clip.arrayBuffer()).getInt16(0, true), 16384);
  const wav = buildIntervalAudio({ intervals: [{ phrase: 'Down', seconds: 1 }], rounds: 3 }, [clip]);
  assert.equal(wav.size, 44 + 3 * sampleBytes);
});

test('neural cues trim leading silence while retaining the spoken sound', () => {
  const samples = new Float32Array(48000);
  samples.fill(0.5, 18000, 30000);
  const trimmed = trimNeuralPcm(samples, 24000);
  assert.equal(trimmed.length, 14400);
  assert.equal(trimmed.findIndex(sample => sample > 0.1), 1200);
  assert.equal(trimNeuralPcm(new Float32Array(24000), 24000).length, 0);
});

async function requestCue(phrase: string, language: string, voice?: string) {
    const req = { method: 'POST', body: { phrase, language, seconds: 1, voice } } as unknown as IncomingMessage;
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
    return response;
}

test('the speech endpoint generates non-silent English and Russian PCM without an external TTS API', async () => {
  for (const [phrase, language] of [['Up', 'en-US'], ['Вниз', 'ru']]) {
    const response = await requestCue(phrase, language);
    assert.equal(response.statusCode, 200);
    assert.equal(response.contentType, 'application/octet-stream');
    assert.ok(Buffer.isBuffer(response.body));
    assert.ok(response.body.length > 0 && response.body.length <= sampleBytes);
    assert.ok(response.body.some(sample => sample !== 0));
  }
});

test('legacy server voices pronounce Down with the English diphthong and generate distinct cues', async () => {
  const engine = await createEspeak();
  const clips = new Set<string>();
  for (const voice of STANDARD_INTERVAL_VOICES) {
    engine.setVoice(`en-us+${voice.variant}`);
    assert.equal(engine.phonemes('Down').replace('ˈ', ''), 'daʊn');
    const response = await requestCue('Down', 'en-us', voice.id);
    assert.equal(response.statusCode, 200);
    assert.ok(Buffer.isBuffer(response.body));
    assert.ok(response.body.length > 0 && response.body.length <= sampleBytes);
    assert.ok(response.body.some(sample => sample !== 0));
    clips.add(response.body.toString('base64'));
  }
  assert.equal(clips.size, STANDARD_INTERVAL_VOICES.length);
  assert.equal((await requestCue('Down', 'en-us', 'bella')).statusCode, 400);
  assert.equal((await requestCue('Down', 'en-us', 'unknown')).statusCode, 400);
});
