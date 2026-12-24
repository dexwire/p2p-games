// Small maths helpers shared by the land and the models.

/** Repeatable random numbers, so the world looks the same every time. */
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
export const fade = (t) => t * t * (3 - 2 * t);
export const mix = (a, b, t) => a + (b - a) * t;

/** Smooth noise from 0 to 1. */
export function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = fade(x - X), v = fade(y - Y), w = fade(z - Z);
  const layer = (k) => mix(
    mix(hash(X, Y, k), hash(X + 1, Y, k), u),
    mix(hash(X, Y + 1, k), hash(X + 1, Y + 1, k), u), v);
  return mix(layer(Z), layer(Z + 1), w);
}

/** 0 below a, 1 above b, smooth between. Works with a > b too. */
export const smooth = (a, b, v) => fade(Math.min(1, Math.max(0, (v - a) / (b - a))));
