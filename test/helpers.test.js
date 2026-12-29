// The checks in a real browser (whole_in_chrome.py, smash_in_chrome.py) do not run on GitHub. At least what they load into the page has to be readable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

for (const name of ['whole_in_chrome.js']) test(`${name} can be read`, () => {
  const code = readFileSync(new URL(name, import.meta.url), 'utf8');
  assert.doesNotThrow(() => new Script(code));
});
