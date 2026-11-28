import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// One web app, three backends. In Docker, nginx does the same routing (see nginx.conf).
const api = (prefix: string, target: string) => ({
  target,
  changeOrigin: true,
  rewrite: (path: string) => path.replace(new RegExp(`^/api/${prefix}`), '/api'),
});

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api/diary': api('diary', 'http://localhost:8787'),
      '/api/workout': api('workout', 'http://localhost:8788'),
      '/api/coach': api('coach', 'http://localhost:8000'),
    },
  },
  test: { environment: 'node' },
});
