/// <reference types="vite/client" />
import { KittenTTS } from '@biwills/kittentts';
import workerUrl from '../workers/intervalNeural.worker.ts?worker&url';
import { trimNeuralPcm } from './intervalPcm';

let model: Promise<KittenTTS> | undefined;
let queue = Promise.resolve();
let pendingJobs = 0;
let idleTimeout: ReturnType<typeof setTimeout>;

function releaseModel() {
  const previous = model;
  model = undefined;
  void previous?.then(tts => tts.dispose()).catch(() => {});
}

function getModel(): Promise<KittenTTS> {
  if (!model) {
    // The SDK validates and caches the pinned model and voice assets locally.
    const ortUrl = new URL('/tts-ort/ort.wasm.bundle.min.mjs', location.origin).href;
    model = KittenTTS.create({
      model: 'nano-int8',
      transport: 'worker',
      workerUrl: new URL(workerUrl, location.href),
      executionMode: 'wasm',
      ortModuleUrls: { wasm: ortUrl },
      numThreads: 1,
    }).catch(error => {
      model = undefined;
      throw error;
    });
  }
  return model;
}

export function synthesizeNeuralCue(phrase: string, seconds: number, voice: string, signal?: AbortSignal) {
  clearTimeout(idleTimeout);
  pendingJobs++;
  // One inference at a time avoids competing for memory on mobile devices.
  const job = queue.then(async () => {
    signal?.throwIfAborted();
    const tts = await getModel();
    signal?.throwIfAborted();
    const speed = 0.95;
    let result = await tts.generate(phrase, { voice, speed, signal });
    let samples = trimNeuralPcm(result.audio, result.sampleRate);
    const duration = samples.length / result.sampleRate;
    if (duration > seconds) {
      const faster = Math.min(2, speed * duration / seconds);
      result = await tts.generate(phrase, { voice, speed: faster, signal });
      samples = trimNeuralPcm(result.audio, result.sampleRate);
    }
    return { samples, sampleRate: result.sampleRate };
  }).catch(error => {
    if (!signal?.aborted) releaseModel();
    throw error;
  }).finally(() => {
    pendingJobs--;
    if (pendingJobs === 0) {
      idleTimeout = setTimeout(releaseModel, 60000);
    }
  });
  queue = job.then(() => {}, () => {});
  return job;
}
