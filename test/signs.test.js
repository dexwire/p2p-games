// Every sign in the game has to be in the font that comes with it, or it can be blank on a device that does not have it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

const root = new URL('../', import.meta.url);

/** All characters that a woff2 font has. */
function charactersOf(file) {
  let at = 48;
  const number = () => { // base 128, the first bit says that there is more
    let value = 0, byte;
    do {
      byte = file[at++];
      value = value * 128 + (byte & 127);
    } while (byte & 128);
    return value;
  };
  const CMAP = 0, GLYF = 10, LOCA = 11; // their places in the list of known tables
  let start = 0, cmap = null;
  for (let left = file.readUInt16BE(12); left > 0; left--) {
    const flags = file[at++], tag = flags & 63, version = flags >> 6;
    if (tag === 63) at += 4;
    let length = number();
    if (tag === GLYF || tag === LOCA ? version !== 3 : version !== 0) length = number();
    if (tag === CMAP) cmap = start;
    start += length;
  }
  const data = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20))).subarray(cmap);
  const found = new Set();
  for (let i = 0; i < data.readUInt16BE(2); i++) {
    const table = data.subarray(data.readUInt32BE(4 + i * 8 + 4));
    if (table.readUInt16BE(0) !== 12) continue;
    for (let g = 0; g < table.readUInt32BE(12); g++) {
      const [first, last] = [table.readUInt32BE(16 + g * 12), table.readUInt32BE(20 + g * 12)];
      for (let c = first; c <= last; c++) found.add(String.fromCodePoint(c));
    }
  }
  return found;
}

test('the font of the game has every emoji and arrow that is used anywhere', () => {
  const font = charactersOf(readFileSync(new URL('vendor/twemoji.woff2', root)));
  assert.ok(font.size > 1000);
  const files = [...readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`), 'index.html'];
  const seen = new Set();
  for (const file of files) {
    for (const [sign] of readFileSync(new URL(file, root), 'utf8').matchAll(/[\u2190-\u2bff\u3030-\u3299\u{1f000}-\u{1ffff}]/gu)) {
      assert.ok(font.has(sign), `${sign} (${sign.codePointAt(0).toString(16)}) in ${file} is not in vendor/twemoji.woff2. Take another one, or draw it.`);
      seen.add(sign);
    }
  }
  assert.ok(seen.size > 100);
});

test('no sign is a digit in a box: those need a font for the digits too', () => {
  for (const file of readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js'))) {
    assert.ok(!readFileSync(new URL(`src/${file}`, root), 'utf8').includes('\u20e3'), file);
  }
});
