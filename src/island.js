// The floating island of the owls, and the two ways up: a whirlwind in the open field and a balloon in the village.
// Where everything is, and the paths through the air. No drawing.
import { mix, smooth } from './noise.js';

// lobes: the round pieces that make up the island, from its middle: [x, z, radius].
export const ISLE = {
  x: 12, z: 72, top: 34, thick: 2.6,
  lobes: [[0, 0, 13.5], [-9.5, -5.5, 7], [6.5, -9.5, 6.5], [10, 6, 7], [-7, 9.5, 6.5]],
  // The root of rock below: [radius, depth of its lower end]
  root: [[10.5, 6.5], [5.5, 11]],
};
// Small ones that float around it: [x, height above the big one, z, radius]
export const ISLETS = [[-25, 3.5, 7, 3], [25, -4, -10, 2.6], [21, 4.5, 21, 3.4], [-12, -6, 25, 2.7]];
// [x, z, size] from the middle. The doors face it.
const ROOSTS = [[11.5, 7, 1.1], [-7.5, 10.8, 1], [2.2, 11.2, 0.85], [12, -2.6, 0.9]];
const DRUMS = [[8, 9.6], [-5.4, 12.6]]; // to get onto the roofs
const OWLS = [[-4.5, -4.5], [4.5, -5], [6, 3.5], [-5, 5], [0.5, -7.5]];

/** How far the island reaches in a direction from its middle. */
export function reachOf(angle) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  let most = 0;
  for (const [x, z, r] of ISLE.lobes) {
    const along = dx * x + dz * z, inside = r * r - x * x - z * z + along * along;
    if (inside > 0) most = Math.max(most, along + Math.sqrt(inside));
  }
  return most;
}

/** True up on the island, or in the air around it. */
export const aloft = (x, y, z) => y > ISLE.top - 8 && Math.hypot(x - ISLE.x, z - ISLE.z) < 32;

/** What stands and floats up there: { props, colliders, drums, owls }, in the forms that land.js uses. */
export function layIsland() {
  const { x, z, top, thick, lobes, root } = ISLE;
  const props = [{ kind: 'skyisle', x, y: top, z, yaw: 0, scale: 1 }];
  const colliders = [];
  for (const [dx, dz, r] of lobes) colliders.push({ x: x + dx, z: z + dz, r, top, bottom: top - thick });
  let from = top - thick;
  for (const [r, deep] of root) {
    colliders.push({ x, z, r, top: from, bottom: top - deep });
    from = top - deep;
  }
  ISLETS.forEach(([dx, up, dz, r], seed) => {
    props.push({ kind: 'islet', x: x + dx, y: top + up, z: z + dz, yaw: seed * 1.9, scale: r / 3, seed });
    colliders.push({ x: x + dx, z: z + dz, r: r * 0.92, top: top + up, bottom: top + up - r * 0.8 });
  });
  const put = (kind, dx, dz, collider, more = {}) => {
    props.push({ kind, x: x + dx, y: top, z: z + dz, yaw: 0, scale: 1, ...more });
    if (collider) colliders.push({ x: x + dx, z: z + dz, bottom: top - 0.5, ...collider, top: top + (collider.tall ?? 12) });
  };
  put('skytree', 0, 1, { r: 1.25 });
  ROOSTS.forEach(([dx, dz, scale], seed) => put('roost', dx, dz, { r: 1.75 * scale, tall: 3.3 * scale, peak: top + 4.55 * scale }, { yaw: Math.atan2(dx, dz), scale, seed }));
  put('starglass', -10.6, 6.2, { r: 1, tall: 1.6 }, { yaw: 0.9 });
  for (const [dx, dz, scale] of [[-3.6, 13, 0.8], [15, 2.6, 0.7]]) put('nest', dx, dz, { r: scale, tall: 0.6 * scale }, { scale });
  for (const [dx, dz] of [[-6.8, -8.8], [-13.4, -3], [3, -12.6], [9.8, -8.2], [6.6, 9.6], [-2, 7.4]]) put('perch', dx, dz, { r: 0.18, tall: 2.6 }, { yaw: Math.atan2(dx, dz) });
  return { props, colliders, drums: DRUMS.map(([dx, dz]) => ({ x: x + dx, z: z + dz })), owls: OWLS.map(([dx, dz], i) => ({ x: x + dx, y: top, z: z + dz, yaw: i * 1.3, folk: 'owl', roam: 1.6 })) };
}

// ---------------------------------------------------------------- The ways up

export const WHIRL = { x: -10, z: 55, r: 1.7, time: 4.6 };
export const BALLOON_SPOT = { x: -19.5, z: 13.8 }; // in the village
export const BALLOON = { time: 11, floor: 0.35, seats: [[-0.42, -0.4], [0.42, -0.4], [-0.42, 0.4], [0.42, 0.4]] };

/**
 * The ends of both, on the ground (0) and on the island (1): { whirl: [a, b], balloon: [a, b] }.
 * exits: the angles at which riders step out of the basket at each end. middle: what the whirlwind turns heroes to.
 */
export function layWays(height) {
  const { x, z, top } = ISLE;
  const ground = (px, pz) => ({ x: px, y: height(px, pz), z: pz });
  return {
    middle: { x, z }, exits: [-0.6, 1.9],
    whirl: [ground(WHIRL.x, WHIRL.z), { x: x - 10, y: top, z: z - 6 }],
    balloon: [ground(BALLOON_SPOT.x, BALLOON_SPOT.z), { x: x + 6.6, y: top, z: z - 11.6 }],
  };
}

/** Where the whirlwind has carried someone after a share t of the way: round and round, up, and over the edge. */
export function whirlPath([from, to], t, angle = 0) {
  const rise = smooth(0, 0.78, t), over = smooth(0.7, 1, t);
  const r = mix(0.9, 1.9, rise) * (1 - over) * smooth(0, 0.06, t);
  const a = angle + t * 17;
  return {
    x: mix(from.x, to.x, over) + Math.cos(a) * r,
    y: mix(from.y, to.y + 4.5, rise) - 4.5 * smooth(0.82, 1, t),
    z: mix(from.z, to.z, over) + Math.sin(a) * r,
  };
}

/** The balloon after a share t of the way up. Straight up at first, over the roofs, and down onto the lawn at the end. */
export function balloonPath([from, to], t) {
  const across = smooth(0.2, 0.94, t);
  return {
    x: mix(from.x, to.x, across), z: mix(from.z, to.z, across),
    y: mix(from.y, to.y + 5, smooth(0, 0.82, t)) - 5 * smooth(0.86, 1, t),
  };
}
