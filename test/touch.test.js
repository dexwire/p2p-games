import test from 'node:test';
import assert from 'node:assert/strict';
import { lean } from '../src/touch.js';

test('the stick on the screen goes with the finger, up to a full push', () => {
  assert.deepEqual(lean(0, 0, 50), { x: 0, y: 0 });
  assert.deepEqual(lean(25, 0, 50), { x: 0.5, y: 0 });
  assert.deepEqual(lean(0, -400, 50), { x: 0, y: -1 });
  const { x, y } = lean(300, 300, 50);
  assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9 && Math.abs(x - y) < 1e-9);
});
