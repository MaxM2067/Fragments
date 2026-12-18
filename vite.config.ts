import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import intervalSpeech from './api/interval-speech';

export default defineConfig({
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [react(), {
    name: 'interval-speech-api',
    configureServer(server) {
      server.middlewares.use('/api/interval-speech', intervalSpeech);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/interval-speech', intervalSpeech);
    },
  }],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  }
});
