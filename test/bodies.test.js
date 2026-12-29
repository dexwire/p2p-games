import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pack, unpack } from '../src/bodies.js';
import { sources } from '../tools/sources.mjs';

const stored = unpack(gunzipSync(readFileSync(new URL('../src/bodies.bin', import.meta.url))));

test('the stored bodies match the code that shapes them (if not: npm run bake)', () => {
  assert.equal(stored.sources, sources());
});

test('the stored bodies are complete and survive packing', () => {
  const { geometries } = stored;
  assert.deepEqual(Object.keys(geometries).sort(), ['Blinx', 'Blinx folk', 'Gimpers', 'Gimpers folk', 'Muddletop', 'Muddletop folk', 'Muddletop hat', 'Muddletop hat folk', 'Sledge', 'Sledge folk']);
  const again = unpack(pack(geometries, 'x')).geometries;
  for (const [name, g] of Object.entries(geometries)) {
    const points = g.attributes.position.count;
    assert.ok(points > 1000 && g.index.array.every((i) => i < points), name);
    assert.ok(g.attributes.position.array.every((v) => Math.abs(v) < 4), name);
    assert.deepEqual(again[name].index.array, g.index.array);
    g.attributes.position.array.forEach((v, i) => assert.ok(Math.abs(v - again[name].attributes.position.array[i]) < 1e-3));
  }
});
