// Copies MediaPipe's WASM runtime from node_modules into public/, so the app
// serves it itself (no CDN) and runs offline inside Docker.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const dest = join(here, '..', 'public', 'mediapipe', 'wasm');

if (!existsSync(src)) {
  console.error('MediaPipe WASM not found. Run `npm install` first.');
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log('Copied MediaPipe WASM to public/mediapipe/wasm');
