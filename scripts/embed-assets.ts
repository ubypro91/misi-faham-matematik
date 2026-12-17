/**
 * Membundel dist/ ke dalam src/worker/assets.gen.ts untuk entri production (src/worker/prod-entry.ts).
 * Digunakan kerana muat naik Static Assets tidak boleh melalui proksi persekitaran pembinaan.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.ico': 'image/x-icon',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};
const files: Record<string, { type: string; b64: string }> = {};
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files['/' + relative('dist', p).split('\\').join('/')] = { type: TYPES[extname(p)] ?? 'application/octet-stream', b64: readFileSync(p).toString('base64') };
  }
};
walk('dist');
if (!files['/index.html']) throw new Error('dist/index.html tiada – jalankan `vite build` dahulu');
writeFileSync('src/worker/assets.gen.ts', `// DIJANA oleh scripts/embed-assets.ts – jangan sunting.\nimport type { EmbeddedFiles } from './static.ts';\nconst files: EmbeddedFiles = ${JSON.stringify(files)};\nexport default files;\n`);
console.log(`assets.gen.ts: ${Object.keys(files).length} fail`);
