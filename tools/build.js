import { build } from 'esbuild';
import { mkdir, rm, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
await rm('dist', { recursive: true, force: true }); await mkdir('dist', { recursive: true });
const r = await build({
  entryPoints: { app: 'client/main.js' }, bundle: true, format: 'esm', minify: true, target: ['es2022', 'safari16'], outdir: 'dist',
  entryNames: '[name]-[hash]', assetNames: 'fonts/[name]-[hash]', loader: { '.woff2': 'file', '.woff': 'empty' }, metafile: true, logLevel: 'warning',
});
const out = Object.keys(r.metafile.outputs).map((f) => path.relative('dist', f));
let html = await readFile('client/index.html', 'utf8');
html = html.replace('%JS%', out.find((f) => f.startsWith('app-') && f.endsWith('.js'))).replace('%CSS%', out.find((f) => f.endsWith('.css')));
await writeFile('dist/index.html', html);
for (const f of ['icon.svg', 'you3.woff2', 'icon-180.png', 'icon-512.png', 'app.webmanifest', 'legal.html']) await copyFile('client/' + f, 'dist/' + f);
console.log('built', out.length, 'files');
