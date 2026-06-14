import { copyFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// Known locations the @imagemagick/magick-wasm binary has shipped from.
// Add the path printed by `find` in Task 1 / Step 2 if it differs.
const candidates = [
  'node_modules/@imagemagick/magick-wasm/dist/magick.wasm',
  'node_modules/@dlemstra/magick-native/magick.wasm',
];

const source = candidates.find(existsSync);

if (!source) {
  console.error('[copy-magick-wasm] Could not find magick.wasm in node_modules. Looked in:\n  - ' + candidates.join('\n  - '));
  process.exit(1);
}

await mkdir('public', { recursive: true });
await copyFile(source, 'public/magick.wasm');
console.log(`[copy-magick-wasm] Copied ${source} -> public/magick.wasm`);
