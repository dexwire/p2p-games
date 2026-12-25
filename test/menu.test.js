import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { rings } from '../src/buttons.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('exactly one of the four rings is lit, each in its own place', () => {
  const lit = ['jump', 'attack', 'block', 'swap'].map((which) => rings(which).match(/class="(\w+) lit"/g));
  lit.forEach((found) => assert.equal(found.length, 1));
  assert.equal(new Set(lit.flat()).size, 4);
});

test('everything the game loads is kept for offline play', () => {
  const worker = read('sw.js');
  for (const file of readdirSync(new URL('../src', import.meta.url))) assert.ok(worker.includes(`./src/${file}'`), file);
  for (const file of readdirSync(new URL('../icons', import.meta.url))) assert.ok(worker.includes(`./icons/${file}'`), file);
  for (const file of readdirSync(new URL('../pictures', import.meta.url))) assert.ok(worker.includes(`'${file.replace('.webp', '')}'`), file);
  for (const { src } of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(existsSync(new URL(`../${src}`, import.meta.url)), src);
});
