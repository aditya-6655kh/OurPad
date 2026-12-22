// Fails when the JavaScript downloaded on first load outgrows its budget, for example
// because an editor package was imported from a file the landing page also uses.
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 120;
const dist = new URL('../dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');

// Vite lists the entry file and everything it statically imports in index.html.
const files = [...new Set([...html.matchAll(/(?:src|href)="\/([^"]+\.js)"/g)].map(match => match[1]))];
if (!files.length) {
  console.error('No JavaScript files found in dist/index.html.');
  process.exit(1);
}

const totalKb = files.reduce((sum, file) => sum + gzipSync(readFileSync(new URL(file, dist))).length, 0) / 1000;
const summary = `First-load JavaScript: ${totalKb.toFixed(1)} kB gzipped (limit ${LIMIT_KB} kB)`;
if (totalKb > LIMIT_KB) {
  console.error(`${summary}\nLoad large packages on demand, or raise LIMIT_KB if the growth is intended.`);
  process.exit(1);
}
console.log(summary);
