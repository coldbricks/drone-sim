// Every program of the page can be built. The other tests never load the main one: it needs a browser.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';

const src = new URL('../src/', import.meta.url);

test('the page and all of its workers can be put together', async () => {
  const entryPoints = ['main.js', ...readdirSync(src).filter((f) => f.endsWith('-worker.js'))].map((f) => decodeURIComponent(new URL(f, src).pathname).replace(/^\/(?=[A-Z]:)/i, ''));
  const { errors } = await build({ entryPoints, bundle: true, write: false, outdir: 'out', format: 'esm', target: 'chrome120', logLevel: 'silent', define: { DEV: 'false' } }).catch((e) => e);
  assert.deepEqual(errors.map((e) => `${e.location?.file}:${e.location?.line} ${e.text}`), []);
});
