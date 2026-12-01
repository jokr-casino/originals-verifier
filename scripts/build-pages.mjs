// Copies src/ into docs/lib/ so that the static page in docs/ runs the very same files (GitHub Pages serves the docs/ folder only).
// `npm test` fails when the copy is out of date.
import { cpSync, rmSync } from 'node:fs';
const from = new URL('../src/', import.meta.url), to = new URL('../docs/lib/', import.meta.url);
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log('docs/lib is up to date');
