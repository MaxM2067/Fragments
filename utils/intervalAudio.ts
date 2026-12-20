import type { IntervalTimer } from '../types';
import { getIntervalDuration } from './intervalTimer.ts';
import { DEFAULT_STANDARD_INTERVAL_VOICE, getIntervalVoice } from './intervalVoices.ts';
import type { IntervalPronunciation, IntervalVoice } from './intervalVoices.ts';
import { INTERVAL_SAMPLE_RATE, resampleIntervalPcm } from './intervalPcm.ts';

export { INTERVAL_SAMPLE_RATE, resampleIntervalPcm } from './intervalPcm.ts';
const bytesPerSecond = INTERVAL_SAMPLE_RATE * 2;

// Concatenating Blob slices avoids allocating minutes of silence in a single typed array.
function repeatBlob(blob: Blob, count: number): Blob {
  const parts: Blob[] = [];
  while (count > 0) {
    if (count % 2 === 1) parts.push(blob);
    count = Math.floor(count / 2);
    if (count > 0) blob = new Blob([blob, blob]);
  }
  return new Blob(parts);
}

const silentSecond = new Blob([new Uint8Array(bytesPerSecond)]);

export function buildIntervalAudio(timer: IntervalTimer, clips: Blob[], trailingSilenceSeconds = 0): Blob {
  const duration = getIntervalDuration(timer);
  const pcmSize = (duration + trailingSilenceSeconds) * bytesPerSecond;
  if (!duration || !Number.isSafeInteger(trailingSilenceSeconds) || trailingSilenceSeconds < 0 ||
      pcmSize > 0xffffffff - 36 || clips.length !== timer.intervals.length) {
    throw new Error('Interval audio duration is unsupported');
  }
  const round = new Blob(timer.intervals.map((interval, index) => {
    const size = interval.seconds * bytesPerSecond;
    const spoken = clips[index].slice(0, size);
    const silence = size - spoken.size;
    return new Blob([
      spoken,
      repeatBlob(silentSecond, Math.floor(silence / bytesPerSecond)),
      silentSecond.slice(0, silence % bytesPerSecond),
    ]);
  }));
  return pcmToWav(new Blob([repeatBlob(round, timer.rounds), repeatBlob(silentSecond, trailingSilenceSeconds)]));
}

export function pcmToWav(pcm: Blob): Blob {
  const pcmSize = pcm.size;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, pcmSize + 36, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // 16-bit mono PCM
  view.setUint16(22, 1, true);
  view.setUint32(24, INTERVAL_SAMPLE_RATE, true);
  view.setUint32(28, bytesPerSecond, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, pcmSize, true);
  return new Blob([header, pcm], { type: 'audio/wav' });
}

export function cueLanguage(phrase: string, locale: string, pronunciation: IntervalPronunciation = 'en-us'): string {
  if (/\p{Script=Cyrillic}/u.test(phrase)) {
    return /^(ru|uk|be|bg|sr|mk)(-|$)/i.test(locale) ? locale : 'ru';
  }
  if (/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(phrase)) return 'ja';
  if (/\p{Script=Hangul}/u.test(phrase)) return 'ko';
  if (/\p{Script=Han}/u.test(phrase)) return /^ja/i.test(locale) ? 'ja' : 'cmn';
  if (/\p{Script=Arabic}/u.test(phrase)) return /^(ar|fa|ur)(-|$)/i.test(locale) ? locale : 'ar';
  if (/\p{Script=Devanagari}/u.test(phrase)) return 'hi';
  if (pronunciation !== 'auto' && (/\p{Script=Latin}/u.test(phrase) || !/\p{Letter}/u.test(phrase))) {
    return pronunciation;
  }
  if (/\p{Script=Latin}/u.test(phrase) && /^(ru|uk|be|bg|ar|fa|ur|zh|ja|ko|hi)(-|$)/i.test(locale)) return 'en-us';
  return locale || 'en-us';
}

export async function createIntervalClip(
  phrase: string, seconds: number, language: string, voice: IntervalVoice,
  signal?: AbortSignal,
): Promise<Blob> {
  const selected = getIntervalVoice(voice);
  if (selected?.engine === 'neural' && /^en(?:-|$)/i.test(language)) {
    const { synthesizeNeuralCue } = await import('./intervalNeural');
    const { samples, sampleRate } = await synthesizeNeuralCue(phrase, seconds, selected.variant, signal);
    const clip = resampleIntervalPcm(samples, sampleRate, seconds);
    if (!clip.size) throw new Error('Invalid neural interval audio');
    return clip;
  }

  // The neural model is English-only; retain the existing multilingual engine for other scripts.
  const standardVoice = selected?.engine === 'standard' ? selected.id : DEFAULT_STANDARD_INTERVAL_VOICE;
  const response = await fetch('/api/interval-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phrase, seconds, language, voice: standardVoice }),
    signal: signal ?? AbortSignal.timeout(20000),
  });
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/octet-stream')) {
    throw new Error('Could not prepare spoken interval');
  }
  const clip = await response.blob();
  if (!clip.size || clip.size % 2 !== 0) throw new Error('Invalid interval audio');
  return clip;
}
