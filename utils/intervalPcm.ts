export const INTERVAL_SAMPLE_RATE = 22050;

// Neural voices can have substantial silence before a short command. Leave a
// little room for consonants but start the instruction at the interval boundary.
export function trimNeuralPcm(samples: Float32Array, sampleRate: number): Float32Array {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (!Number.isFinite(peak) || peak < 0.001) return new Float32Array();
  const threshold = Math.min(0.015, Math.max(0.003, peak * 0.015));
  const first = samples.findIndex(sample => Math.abs(sample) >= threshold);
  if (first < 0) return new Float32Array();
  let last = samples.length - 1;
  while (last > first && Math.abs(samples[last]) < threshold) last--;
  const padding = Math.round(sampleRate * 0.05);
  return samples.subarray(Math.max(0, first - padding), Math.min(samples.length, last + padding + 1));
}

// Convert the neural model's float PCM to the timer's existing 22050 Hz mono format.
export function resampleIntervalPcm(samples: Float32Array, sampleRate: number, seconds: number): Blob {
  const length = Math.min(Math.floor(samples.length * INTERVAL_SAMPLE_RATE / sampleRate), seconds * INTERVAL_SAMPLE_RATE);
  const pcm = new ArrayBuffer(length * 2);
  const view = new DataView(pcm);
  for (let i = 0; i < length; i++) {
    const position = i * sampleRate / INTERVAL_SAMPLE_RATE;
    const left = Math.floor(position);
    const fraction = position - left;
    const sample = samples[left] * (1 - fraction) + samples[Math.min(left + 1, samples.length - 1)] * fraction;
    view.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true);
  }
  return new Blob([pcm]);
}
