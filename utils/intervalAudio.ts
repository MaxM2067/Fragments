import type { IntervalTimer } from '../types';
import { getIntervalDuration } from './intervalTimer.ts';

export const INTERVAL_SAMPLE_RATE = 22050;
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

export function buildIntervalAudio(timer: IntervalTimer, clips: Blob[]): Blob {
  const duration = getIntervalDuration(timer);
  const pcmSize = duration * bytesPerSecond;
  if (!duration || pcmSize > 0xffffffff - 36 || clips.length !== timer.intervals.length) {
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
  return new Blob([header, repeatBlob(round, timer.rounds)], { type: 'audio/wav' });
}

export function cueLanguage(phrase: string, locale: string): string {
  if (/\p{Script=Cyrillic}/u.test(phrase)) {
    return /^(ru|uk|be|bg|sr|mk)(-|$)/i.test(locale) ? locale : 'ru';
  }
  if (/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(phrase)) return 'ja';
  if (/\p{Script=Hangul}/u.test(phrase)) return 'ko';
  if (/\p{Script=Han}/u.test(phrase)) return /^ja/i.test(locale) ? 'ja' : 'cmn';
  if (/\p{Script=Arabic}/u.test(phrase)) return /^(ar|fa|ur)(-|$)/i.test(locale) ? locale : 'ar';
  if (/\p{Script=Devanagari}/u.test(phrase)) return 'hi';
  if (/\p{Script=Latin}/u.test(phrase) && /^(ru|uk|be|bg|ar|fa|ur|zh|ja|ko|hi)(-|$)/i.test(locale)) return 'en-us';
  return locale || 'en-us';
}
