import path from 'path';
import { createReadStream, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import intervalSpeech from './api/interval-speech';

const ortFiles = [
  'ort.wasm.bundle.min.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];
const ortDirectory = path.resolve(__dirname, 'node_modules/onnxruntime-web/dist');

export default defineConfig({
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  worker: { format: 'es' },
  plugins: [react(), {
    name: 'interval-speech-api',
    configureServer(server) {
      server.middlewares.use('/api/interval-speech', intervalSpeech);
      server.middlewares.use('/tts-ort', (req, res, next) => {
        const filename = req.url?.split('?')[0].replace(/^\/+/, '') || '';
        if (!ortFiles.includes(filename)) return next();
        res.setHeader('Content-Type', filename.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        createReadStream(path.join(ortDirectory, filename)).pipe(res);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/interval-speech', intervalSpeech);
    },
    generateBundle() {
      // Keep the runtime module and WASM sidecar together, loaded only by neural voice users.
      for (const filename of ortFiles) {
        this.emitFile({
          type: 'asset',
          fileName: 'tts-ort/' + filename,
          source: readFileSync(path.join(ortDirectory, filename)),
        });
      }
    },
  }],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  }
});
