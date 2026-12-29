// The sculpted bodies, ready made. Working them out takes several seconds, so `npm run bake` does it once
// and stores the result in bodies.bin. If that file cannot be loaded, the bodies are made on the spot.
import * as THREE from '../vendor/three.module.js';
import { clad } from './sculpt.js';

// name, numbers per point, type, scale. Every value is stored as its difference from the one before, which packs well.
const FIELDS = [
  ['position', 3, Int16Array, 8000], ['normal', 3, Int8Array, 127], ['color', 3, Uint8Array, 255],
  ['grain', 1, Uint8Array, 1], ['skinIndex', 4, Uint8Array, 1], ['skinWeight', 4, Uint8Array, 255],
];

/** geometries: name -> geometry. Returns the bytes before compression. */
export function pack(geometries, sources) {
  const parts = [];
  const list = Object.entries(geometries).map(([name, g]) => {
    const points = g.attributes.position.count;
    for (const [field, wide, Type, scale] of FIELDS) {
      const from = g.attributes[field].array;
      const to = new Type(from.length);
      for (let k = 0, o = 0; k < wide; k++) {
        for (let i = 0, last = 0; i < points; i++, o++) {
          const v = Math.round(from[i * wide + k] * scale);
          to[o] = v - last;
          last = v;
        }
      }
      parts.push(to);
    }
    const index = g.index.array;
    parts.push(Int32Array.from(index, (v, i) => v - (i ? index[i - 1] : 0)));
    return { name, points, corners: index.length };
  });
  const head = new TextEncoder().encode(JSON.stringify({ sources, list }));
  const bytes = [new Uint8Array(Uint32Array.of(head.length).buffer), head, ...parts.map((p) => new Uint8Array(p.buffer))];
  const out = new Uint8Array(bytes.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of bytes) { out.set(b, at); at += b.length; }
  return out;
}

/** The other way round. */
export function unpack(bytes) {
  const { buffer } = bytes;
  let at = bytes.byteOffset;
  const take = (Type, count) => {
    const end = at + count * Type.BYTES_PER_ELEMENT;
    const values = new Type(buffer.slice(at, end)); // a copy, because the numbers may not start on a round address
    at = end;
    return values;
  };
  const { sources, list } = JSON.parse(new TextDecoder().decode(take(Uint8Array, take(Uint32Array, 1)[0])));
  const geometries = {};
  for (const { name, points, corners } of list) {
    const g = new THREE.BufferGeometry();
    for (const [field, wide, Type, scale] of FIELDS) {
      const from = take(Type, points * wide);
      const to = field === 'skinIndex' ? new Uint16Array(from.length) : new Float32Array(from.length);
      const wrap = new Type(1); // adds up within the range of the type, as when it was packed
      for (let k = 0, o = 0; k < wide; k++) {
        wrap[0] = 0;
        for (let i = 0; i < points; i++, o++) {
          wrap[0] += from[o];
          to[i * wide + k] = wrap[0] / scale;
        }
      }
      g.setAttribute(field, new THREE.BufferAttribute(to, wide));
    }
    // Rounding can leave the four shares of a point just off 1.
    const w = g.attributes.skinWeight.array;
    for (let i = 0; i < w.length; i += 4) {
      const sum = w[i] + w[i + 1] + w[i + 2] + w[i + 3];
      for (let k = 0; k < 4; k++) w[i + k] /= sum;
    }
    const index = Uint32Array.from(take(Int32Array, corners));
    for (let i = 1; i < corners; i++) index[i] += index[i - 1];
    g.setIndex(new THREE.BufferAttribute(index, 1));
    geometries[name] = g;
  }
  return { sources, geometries };
}

async function load() {
  if (typeof document === 'undefined') return {}; // tests and tools
  try {
    const file = await fetch(new URL('./bodies.bin', import.meta.url));
    if (!file.ok) throw new Error(`bodies.bin: ${file.status}`);
    const plain = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return unpack(new Uint8Array(plain)).geometries;
  } catch (error) {
    console.warn('Making the heroes from scratch.', error);
    return {};
  }
}
const ready = await load();

/** Everything that was asked for so far, for the bake. */
export const made = {};

export function bodyOf(name, clay) {
  if (!made[name]) made[name] = clad(ready[name] ?? clay.build(), { hair: name.startsWith('Sledge') ? 'feather' : 'fur' });
  return made[name];
}
