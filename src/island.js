// The floating islands of the owls, and the ways up: a hot spring by the volcano throws heroes up to the big one,
// and the goblins in the snow have a balloon that goes to the small one over Frostpeak.
// Where everything is, and the paths through the air. No drawing.
import { PLACES } from './atlas.js';
import { mix, smooth } from './noise.js';

// name: the section of the map. lobes: the round pieces that make up an island, from its middle: [x, z, radius].
// root: the rock below, [radius, depth of its lower end]. islets: small ones that float around it, [x, height above the big one, z, radius].
// roosts: [x, z, size] from the middle. The doors face it. drums: to get onto the roofs.
export const ISLE = {
  name: 'sky', x: PLACES.sky.x, z: PLACES.sky.z, top: 34, thick: 2.6,
  lobes: [[0, 0, 13.5], [-9.5, -5.5, 7], [6.5, -9.5, 6.5], [10, 6, 7], [-7, 9.5, 6.5]],
  root: [[10.5, 6.5], [5.5, 11]],
  islets: [[-25, 3.5, 7, 3], [25, -4, -10, 2.6], [21, 4.5, 21, 3.4], [-12, -6, 25, 2.7]],
  roosts: [[11.5, 7, 1.1], [-7.5, 10.8, 1], [2.2, 11.2, 0.85], [12, -2.6, 0.9]],
  drums: [[8, 9.6], [-5.4, 12.6]],
  owls: [[-4.5, -4.5], [4.5, -5], [6, 3.5], [-5, 5], [0.5, -7.5]],
  nests: [[-3.6, 13, 0.8], [15, 2.6, 0.7]],
  perches: [[-6.8, -8.8], [-13.4, -3], [3, -12.6], [9.8, -8.2], [6.6, 9.6], [-2, 7.4]],
  starglass: [-10.6, 6.2],
};
/** The snowy owls live high over Frostpeak. */
export const SNOW_ISLE = {
  name: 'snowsky', x: PLACES.snowsky.x, z: PLACES.snowsky.z, top: 72, thick: 2.6,
  lobes: [[0, 0, 11], [-7.5, 4.5, 6.5], [7, -5, 6], [5, 8, 5.5]],
  root: [[8.5, 6], [4.5, 9.5]],
  islets: [[-21, 3, -8, 2.7], [20, -3.5, 9, 2.6], [4, 5, 22, 3]],
  roosts: [[8.8, -4.6, 0.95], [-8.2, 5.6, 1], [4.6, 9, 0.85]],
  drums: [[7.4, -1.4]],
  owls: [[-4, -4], [4.4, 4.2], [-3.6, 7.2]],
  nests: [[-11, 2.4, 0.75]],
  perches: [[-8, -2.6], [2, -9.4], [9.2, 6.4], [-1.4, 8.6]],
};
export const ISLES = [ISLE, SNOW_ISLE];

/** How far an island reaches in a direction from its middle. */
export function reachOf(angle, isle = ISLE) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  let most = 0;
  for (const [x, z, r] of isle.lobes) {
    const along = dx * x + dz * z, inside = r * r - x * x - z * z + along * along;
    if (inside > 0) most = Math.max(most, along + Math.sqrt(inside));
  }
  return most;
}

/** The island that a point is on, or in the air around. Otherwise null. */
export const isleAt = (x, y, z) => ISLES.find((i) => y > i.top - 8 && Math.hypot(x - i.x, z - i.z) < 32) ?? null;
/** The name of that island, or null. */
export const aloft = (x, y, z) => isleAt(x, y, z)?.name ?? null;

/** What stands and floats up there: { props, colliders, drums, owls }, in the forms that land.js uses. */
export function layIsland(isle) {
  const { x, z, top, thick, lobes, root, islets, roosts, drums, owls, nests, perches, starglass } = isle;
  const look = isle === SNOW_ISLE ? 'snow' : 'green';
  const props = [{ kind: 'skyisle', x, y: top, z, yaw: 0, scale: 1, look }];
  const colliders = [];
  for (const [dx, dz, r] of lobes) colliders.push({ x: x + dx, z: z + dz, r, top, bottom: top - thick });
  let from = top - thick;
  for (const [r, deep] of root) {
    colliders.push({ x, z, r, top: from, bottom: top - deep });
    from = top - deep;
  }
  islets.forEach(([dx, up, dz, r], seed) => {
    props.push({ kind: 'islet', x: x + dx, y: top + up, z: z + dz, yaw: seed * 1.9, scale: r / 3, seed, look });
    colliders.push({ x: x + dx, z: z + dz, r: r * 0.92, top: top + up, bottom: top + up - r * 0.8 });
  });
  const put = (kind, dx, dz, collider, more = {}) => {
    props.push({ kind, x: x + dx, y: top, z: z + dz, yaw: 0, scale: 1, ...more });
    if (collider) colliders.push({ x: x + dx, z: z + dz, bottom: top - 0.5, ...collider, top: top + (collider.tall ?? 12) });
  };
  put('skytree', 0, 1, { r: 1.25 }, { look });
  roosts.forEach(([dx, dz, scale], seed) => put('roost', dx, dz, { r: 1.75 * scale, tall: 3.3 * scale, peak: top + 4.55 * scale }, { yaw: Math.atan2(dx, dz), scale, seed: look === 'snow' ? 3 : seed }));
  if (starglass) put('starglass', ...starglass, { r: 1, tall: 1.6 }, { yaw: 0.9 });
  for (const [dx, dz, scale] of nests) put('nest', dx, dz, { r: scale, tall: 0.6 * scale }, { scale });
  for (const [dx, dz] of perches) put('perch', dx, dz, { r: 0.18, tall: 2.6 }, { yaw: Math.atan2(dx, dz) });
  return { props, colliders, drums: drums.map(([dx, dz]) => ({ x: x + dx, z: z + dz })), owls: owls.map(([dx, dz], i) => ({ x: x + dx, y: top, z: z + dz, yaw: i * 1.3, folk: 'owl', roam: 1.6 })) };
}

// ---------------------------------------------------------------- The ways up

/** The hot spring at the foot of the volcano, on the side of the hills. */
export const SPRING = { x: -78, z: 114, r: 1.9, time: 4.2, arc: 24 };
export const BALLOON_SPOT = { x: PLACES.snowcamp.x - 9, z: PLACES.snowcamp.z + 6.5 }; // with the goblins in the snow
export const BALLOON = { time: 13, floor: 0.35, seats: [[-0.42, -0.4], [0.42, -0.4], [-0.42, 0.4], [0.42, 0.4]] };

/**
 * The ends of both, on the ground (0) and on the island (1): { spring: [a, b], balloon: [a, b] }.
 * middle: what the spring turns heroes to.
 */
export function layWays(height) {
  const ground = (px, pz) => ({ x: px, y: height(px, pz), z: pz });
  return {
    middle: { x: ISLE.x, z: ISLE.z },
    spring: [ground(SPRING.x, SPRING.z), { x: ISLE.x + 6.6, y: ISLE.top, z: ISLE.z - 11.6 }],
    balloon: [ground(BALLOON_SPOT.x, BALLOON_SPOT.z), { x: SNOW_ISLE.x - 5.4, y: SNOW_ISLE.top, z: SNOW_ISLE.z - 6.6 }],
  };
}

/** Where the hot spring has thrown someone after a share t of the way: they bob on the water for a moment, and then up and over in a high arc. */
export function springPath([from, to], t) {
  const wait = 0.16;
  if (t < wait) return { x: from.x, y: from.y + 0.35 * Math.sin((t / wait) * Math.PI), z: from.z };
  const s = (t - wait) / (1 - wait);
  return { x: mix(from.x, to.x, s), y: mix(from.y, to.y, s) + SPRING.arc * 4 * s * (1 - s), z: mix(from.z, to.z, s) };
}

/** The balloon after a share t of the way up. Straight up at first, over the roofs, and down onto the lawn at the end. */
export function balloonPath([from, to], t) {
  const across = smooth(0.2, 0.94, t);
  return {
    x: mix(from.x, to.x, across), z: mix(from.z, to.z, across),
    y: mix(from.y, to.y + 5, smooth(0, 0.82, t)) - 5 * smooth(0.86, 1, t),
  };
}
