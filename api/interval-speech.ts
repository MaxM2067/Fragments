import type { IncomingMessage, ServerResponse } from 'node:http';
import { createEspeak } from '@spelling-creator/spellophone/node';

let engine: ReturnType<typeof createEspeak> | undefined;

// Synthesize locally on the app's server, without a third-party speech API.
async function synthesize(phrase: string, language: string, seconds: number) {
  const speech = await (engine ||= createEspeak());
  try {
    speech.setVoice({ language });
    // Apply the same smooth female timbre while retaining the language and accent.
    speech.setVoice(`${speech.voice!.name}+f5`);
  } catch {
    speech.setVoice('en-us+f5');
  }
  const { samples, sampleRate } = speech.synthesize(phrase);
  const length = Math.min(samples.length, seconds * sampleRate);
  return Buffer.from(samples.buffer, samples.byteOffset, length * 2);
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST');
    res.end();
    return;
  }

  try {
    let body = req.body;
    if (body === undefined) {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        const buffer = Buffer.from(chunk);
        size += buffer.length;
        if (size > 16_384) {
          res.statusCode = 413;
          res.end();
          return;
        }
        chunks.push(buffer);
      }
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } else if (typeof body === 'string') {
      body = JSON.parse(body);
    }
    const { phrase, language, seconds } = (body || {}) as Record<string, unknown>;
    if (typeof phrase !== 'string' || !phrase.trim() || phrase.length > 1000 ||
        typeof language !== 'string' || !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(language) ||
        typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds < 1) {
      res.statusCode = 400;
      res.end('Invalid interval phrase');
      return;
    }
    const pcm = await synthesize(phrase, language, seconds);
    if (!pcm.length || pcm.length > 4_000_000) {
      res.statusCode = 422;
      res.end('Interval phrase audio is too long');
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.end(pcm);
  } catch {
    res.statusCode = 500;
    res.end('Could not prepare interval audio');
  }
}
