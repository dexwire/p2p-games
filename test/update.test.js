import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../src/update.js';

const MINUTE = 60000;
const back = (more) => decide({ running: 1000, newest: 2000, tried: null, playing: false, away: 5000, took: 100, ...more });

test('reopening the game on the menu loads a newer version', () => {
  assert.equal(back(), 'load');
  assert.equal(back({ running: null }), 'load', 'started offline');
});

test('nothing happens without a newer version', () => {
  assert.equal(back({ newest: 1000 }), 'no');
  assert.equal(back({ newest: 500 }), 'no', 'an older answer');
  assert.equal(back({ newest: null }), 'no', 'offline');
  assert.equal(back({ tried: 2000 }), 'no', 'loaded for this one before');
});

test('a game that is going on is only replaced after a long time away', () => {
  assert.equal(back({ playing: true }), 'later');
  assert.equal(back({ playing: true, away: 11 * MINUTE }), 'load');
  assert.equal(back({ playing: true, away: 11 * MINUTE, took: 9000 }), 'later', 'the answer came late');
});
