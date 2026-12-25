// The little films of the adventure: what everyone does in them, second by second. Rules only, no drawing: see theater.js.
// The actors are real heroes in the real valley. The script holds their controllers, so they walk and fight like in the game.
import { createFighter, step, strikeStorm } from './sim.js';
import { ISLE } from './island.js';

const [BLINX, SLEDGE, RANG, MUDDLETOP] = [0, 1, 2, 3];
const SOUTH = Math.PI, NORTH = 0, WEST = Math.PI / 2, EAST = -Math.PI / 2;

/**
 * where: what the heights in a scene are measured from: the 'hills', the floor of a 'cave' or the owls' 'isle'.
 * cast: name -> { hero, or rock: its biome, at: [x, z, yaw, metres up], hidden: until their first cue }
 * shots: [second it starts, { eye, to: where the camera moves, look: a name or a place, lookTo, fov, where }], places are [x, metres up, z].
 * cues: [second, name, what to do, ...]. See ACTS. Without a name: 'open' the new part of the map, 'shake', a 'sound', 'gold', or a 'boom'.
 * unlocked: everything is open until the cue 'open'.
 */
export const SCENES = {
  // A happy day in the village, until a stone giant drops in. The friends are blown away, and walls of light go up.
  opening: {
    length: 10, where: 'hills', unlocked: true,
    cast: {
      blinx: { hero: BLINX, at: [-2.9, 9.6, SOUTH - 0.4] }, sledge: { hero: SLEDGE, at: [-1.05, 8.6, SOUTH - 0.1] },
      rang: { hero: RANG, at: [0.95, 8.6, SOUTH + 0.1] }, muddletop: { hero: MUDDLETOP, at: [2.7, 9.6, SOUTH + 0.4] },
      giant: { rock: 'volcano', at: [0, 3.9, SOUTH, 16], hidden: true },
    },
    shots: [
      [0, { eye: [3.4, 1.1, 14.6], to: [0.6, 1.9, 17], look: [0, 1.1, 8.6], lookTo: [0, 1.5, 8], fov: 38 }],
      [4.1, { eye: [-6.6, 1.2, 11.6], to: [-5.6, 1, 12.6], look: [0, 1.9, 5.6], fov: 48 }],
      [5.7, { eye: [-2.4, 1.6, 34], to: [-2.6, 4.4, 41], look: [-0.5, 11, 12], lookTo: [0, 5.4, 14], fov: 58 }],
    ],
    cues: [
      [0.3, 'blinx', 'jump'], [0.5, 'muddletop', 'say', '🎉', 1.7], [0.8, 'rang', 'jump'], [1, 'sledge', 'jump'], [1.15, 'blinx', 'attack'], [1.4, 'muddletop', 'jump'], [1.45, 'blinx', 'attack'], [1.6, 'rang', 'say', '🎶', 1.1],
      [2, null, 'shake', 0.5], [2, null, 'sound', 'growl'], [2.4, 'sledge', 'say', '❓', 1.2],
      [2.35, 'giant', 'drop'], [3.35, null, 'shake', 1], [3.35, 'giant', 'slam'], [3.4, 'muddletop', 'say', '❗', 1],
      [3.5, 'blinx', 'face', 'giant'], [3.55, 'sledge', 'face', 'giant'], [3.6, 'rang', 'face', 'giant'], [3.65, 'muddletop', 'face', 'giant'],
      [4.2, 'giant', 'swing'], [4.4, 'muddletop', 'block', 0.55], [5, null, 'shake', 1],
      [5.02, 'blinx', 'fly', [27, 6, -32], 4.6, 17], [5.04, 'sledge', 'fly', [62, 4, 14], 4.6, 17], [5.06, 'rang', 'fly', [-9, 1, 6], 4.8, 19], [5.08, 'muddletop', 'fly', [7, 0, 62], 3.9, 12],
      [6.9, null, 'open'], [6.9, null, 'sound', 'whirl'], [6.9, null, 'shake', 0.4],
    ],
  },
  // Muddletop comes down in the field, all alone, and sets out to find the others.
  muddletop: {
    length: 8.5, where: 'hills',
    cast: { muddletop: { hero: MUDDLETOP, at: [10, 40, SOUTH, 15] } },
    shots: [
      [0, { eye: [3.2, 0.8, 60.2], to: [4, 0.9, 59.2], look: 'muddletop', fov: 50 }],
      [2.5, { eye: [8.1, 1.3, 58.6], to: [7.5, 1.4, 58.2], look: [6, 1.15, 55.4], fov: 46 }],
      [5.6, { eye: [9.6, 2, 59], to: [9.4, 3.4, 59], look: [4, 0.9, 53], lookTo: [-14, 3, 40], fov: 55 }],
    ],
    cues: [
      [0, 'muddletop', 'fly', [6, 0, 55.4], 1.3, 3], [1.3, 'muddletop', 'fall'], [1.3, null, 'shake', 0.7], [1.3, null, 'sound', 'heroDown'],
      [2.8, 'muddletop', 'rise'], [2.9, 'muddletop', 'face', [8, 58]], [3.2, 'muddletop', 'say', '🧡 💜 💛 ❓', 2.1],
      [5.5, 'muddletop', 'face', [-14, 42]], [5.8, 'muddletop', 'say', '🌳 ❗', 1.5], [6.7, 'muddletop', 'go', [-8, 44]], [7.3, 'muddletop', 'jump'],
    ],
  },
  // The wall around the village melts away, and there is Rang.
  rang: {
    length: 9, where: 'hills',
    cast: { rang: { hero: RANG, at: [0.4, 11, NORTH + 0.6] }, muddletop: { hero: MUDDLETOP, at: [2, 33, NORTH] } },
    shots: [
      [0, { eye: [3.6, 1.7, 39.6], to: [2.8, 1.8, 34.5], look: [1, 1.6, 26], fov: 52 }],
      [2.7, { eye: [-3.4, 1.2, 14.2], to: [-3, 1.2, 15], look: [0.9, 1.45, 12.9], fov: 52 }],
      [5.7, { eye: [1.9, 2.1, 17], to: [2.4, 3.2, 18.6], look: [0.4, 1.5, 9], lookTo: [-0.6, 3.6, -8], fov: 52 }],
    ],
    cues: [
      [0.2, 'muddletop', 'say', '💛 ❓', 1], [0.8, null, 'open'], [0.8, null, 'sound', 'ready'], [1.2, 'muddletop', 'go', [1.2, 14]],
      [2.9, 'rang', 'face', 'muddletop'], [3, 'rang', 'say', '❗', 0.8], [3.7, 'rang', 'go', [0.7, 12.4]], [4.3, 'muddletop', 'face', 'rang'],
      [4.2, 'rang', 'say', '💙', 1.3], [4.2, 'rang', 'face', 'muddletop'], [4.6, 'muddletop', 'jump'], [4.7, 'muddletop', 'say', '💛', 0.9], [4.8, 'rang', 'jump'],
      [5.6, 'rang', 'face', [-1, -40]], [5.8, 'muddletop', 'face', [-1, -40]], [6, 'rang', 'say', '❄️ ❗', 1.7], [6.8, 'rang', 'attack'], [7.2, 'rang', 'attack'], [7.6, 'rang', 'attack'],
    ],
  },
  // Below the ground, Blinx holds a monster off from the colony. The others come just in time to cheer.
  blinx: {
    length: 9.5, where: 'cave',
    cast: {
      blinx: { hero: BLINX, at: [32.6, -20.7, EAST] }, giant: { rock: 'crystal', at: [38.2, -20.9, WEST], hearts: 7 },
      rang: { hero: RANG, at: [36.6, -10.5, NORTH], hidden: true }, muddletop: { hero: MUDDLETOP, at: [37.2, -8.5, NORTH], hidden: true },
    },
    shots: [
      [0, { eye: [36.2, 1.3, -15.2], to: [36.7, 1.2, -15.5], look: [35.6, 1.2, -21], lookTo: [38, 1.2, -20.8], fov: 60 }],
      [4.4, { eye: [31.4, 1.3, -25], to: [31.8, 1.4, -24.4], look: [33.6, 1.15, -19.6], fov: 50 }],
      [7.2, { eye: [51.5, 2.2, -44], to: [54, 3.4, -46.5], look: [63, 2.8, -53], fov: 58 }],
    ],
    cues: [
      [0.1, null, 'open'], [0.1, 'giant', 'swing'], [0.2, 'blinx', 'say', '❗', 0.8], [0.9, null, 'shake', 0.7], [1.35, 'blinx', 'special'],
      [1.75, 'blinx', 'face', 'giant'], [2, 'blinx', 'attack'], [2.4, 'blinx', 'attack'], [2.8, 'blinx', 'attack'], [3.4, 'blinx', 'attack'], [3.8, 'blinx', 'attack'],
      [3.3, 'rang', 'go', [32.9, -18.9]], [3.4, 'muddletop', 'go', [35, -19.3]], [4.4, 'blinx', 'put', [33.4, -21.2, SOUTH]], [4.5, 'blinx', 'face', [34, -18]],
      [4.9, 'rang', 'face', 'blinx'], [4.9, 'muddletop', 'face', 'blinx'], [5, 'rang', 'say', '👏', 1.2], [5.2, 'muddletop', 'jump'], [5.6, 'rang', 'jump'], [5.6, 'blinx', 'jump'], [5.7, 'muddletop', 'jump'],
      [5.9, 'blinx', 'face', [31.8, -25]], [6.1, 'blinx', 'say', '💎 ❗', 1.1], [7.2, null, 'sound', 'ready'],
    ],
  },
  // The volcano wakes up. Sledge sails off, strikes the giant below with lightning, and lands among friends with a thunderclap.
  sledge: {
    length: 9.5, where: 'hills',
    cast: {
      sledge: { hero: SLEDGE, at: [76, 19, 1.4, 5] }, giant: { rock: 'volcano', at: [59, 20.8, 0.9], hearts: 3 },
      blinx: { hero: BLINX, at: [4, 7.6, EAST] }, rang: { hero: RANG, at: [5.4, 12.6, EAST] }, muddletop: { hero: MUDDLETOP, at: [3.2, 10, EAST] },
    },
    shots: [
      [0, { eye: [50, 7, 13], to: [48.5, 7, 13], look: 'sledge', fov: 60 }],
      [3.5, { eye: [0.4, 1.7, 13.6], to: [1, 1.6, 13], look: [6.6, 2.4, 8.4], lookTo: [6, 1.2, 9], fov: 52 }],
      [7.3, { eye: [-0.6, 3, 11], to: [-3, 9.5, 11], look: [7, 1.5, 9], lookTo: [24, 6, 12.4], fov: 52 }],
    ],
    cues: [
      [0, 'sledge', 'glide', [44, 6, 18], 3.6, 5], [0.3, null, 'boom', [67, 5, 19]], [0.3, null, 'shake', 0.8], [0.9, null, 'boom', [69, 8, 24]], [0.8, 'sledge', 'say', '😱', 0.9], [1.4, null, 'boom', [66, 6, 15]], [1.4, null, 'shake', 0.6],
      [1.2, 'giant', 'swing'], [1.85, 'sledge', 'storm'], [1.85, null, 'shake', 1], [2.7, null, 'boom', [69, 9, 20]],
      [3.45, 'sledge', 'put', [22, 4, 1.05]], [3.5, 'sledge', 'glide', [7.6, 0, 9.4], 1.5, 5], [3.7, 'blinx', 'say', '🦉 ❗', 1.1], [3.9, 'muddletop', 'jump'],
      [5.05, 'sledge', 'special'], [5.36, null, 'shake', 0.9], [5.9, 'sledge', 'face', 'rang'], [6, 'sledge', 'say', '💜', 1.1], [6, 'rang', 'jump'], [6.1, 'blinx', 'jump'], [6.2, 'muddletop', 'jump'],
      [7.2, null, 'open'], [7.2, null, 'sound', 'ready'], [7.2, 'sledge', 'face', [74, 20]], [7.3, 'blinx', 'face', [74, 20]], [7.4, 'rang', 'face', [74, 20]], [7.5, 'muddletop', 'face', [74, 20]], [7.5, 'sledge', 'say', '🌋 ❗', 1.6],
    ],
  },
  // All together again, up where the owls live. A party!
  ending: {
    length: 10, where: 'isle',
    cast: {
      blinx: { hero: BLINX, at: [4, 50, SOUTH, -6] }, sledge: { hero: SLEDGE, at: [20, 48, SOUTH, 6] }, rang: { hero: RANG, at: [8, 48, SOUTH, -6] }, muddletop: { hero: MUDDLETOP, at: [16, 50, SOUTH, -6] },
    },
    shots: [
      [0, { eye: [7.6, 1.5, 56], to: [8.8, 1.5, 55.6], look: [12, 1.5, 62.4], fov: 54 }],
      [3.6, { eye: [12, 1.1, 55.6], to: [12, 1.4, 54.8], look: [12, 1.5, 62], fov: 46 }],
      [6.7, { eye: [10, 5, 48], to: [-14, 17, 28], look: [12, 1, 64], lookTo: [12, 2, 68], fov: 54 }],
    ],
    cues: [
      [0, null, 'open'], [0.1, 'muddletop', 'fly', [14.4, 0, 62], 1.1, 9], [0.4, 'rang', 'fly', [11, 0, 62.4], 1.2, 9], [0.8, 'blinx', 'fly', [9.4, 0, 61.8], 1.2, 9], [0.9, 'sledge', 'glide', [12.7, 0, 62.5], 1.9, 2],
      [2.9, 'blinx', 'face', [12, 54]], [2.95, 'sledge', 'face', [12, 54]], [3, 'rang', 'face', [12, 54]], [3.05, 'muddletop', 'face', [12, 54]],
      [3.7, null, 'sound', 'pay'], [3.7, null, 'gold', [9.6, 2, 62.6]], [3.9, 'blinx', 'jump'], [4, 'rang', 'say', '🎉', 1.6], [4.1, null, 'gold', [14.4, 2, 62.6]], [4.2, 'sledge', 'jump'], [4.3, 'muddletop', 'jump'], [4.5, 'sledge', 'say', '❤️', 1.7], [4.6, 'rang', 'jump'], [4.7, null, 'gold', [12, 2.6, 63]], [4.8, null, 'sound', 'pay'],
      [5.1, 'blinx', 'attack'], [5.4, 'blinx', 'attack'], [5.7, 'blinx', 'attack'], [5.4, 'muddletop', 'jump'], [5.7, 'rang', 'jump'], [5.6, 'sledge', 'special'],
      [6.9, null, 'gold', [8, 4, 62]], [6.9, null, 'sound', 'ready'], [7.2, 'blinx', 'jump'], [7.4, null, 'gold', [16, 4, 62]], [7.5, 'muddletop', 'jump'], [7.8, 'rang', 'jump'], [7.9, null, 'gold', [12, 5, 61]], [7.9, null, 'sound', 'pay'], [8.1, 'sledge', 'jump'], [8.4, 'blinx', 'jump'], [8.6, 'muddletop', 'jump'],
    ],
  },
};
/** The scene that begins each chapter. The last one ends the adventure instead. */
export const CHAPTER_SCENES = ['muddletop', 'rang', 'blinx', 'sledge'];

const turnTo = (f, [x, z]) => Math.atan2(f.x - x, f.z - z);
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Plays a script. actors: hero number -> the fighter to use for it, so that whoever draws them can keep their views.
 * act: { open(), cue(what, value) } for everything that is not done by an actor.
 */
export function createScene(name, land, { actors = [], act = {} } = {}) {
  const script = SCENES[name];
  const floor = (x, z, where = script.where) => (where === 'isle' ? ISLE.top : land.height(x, z, where === 'cave'));
  const at = ([x, up, z], where) => ({ x, y: floor(x, z, where) + up, z });
  const cast = {};
  for (const [who, { hero, rock, at: [x, z, yaw, up = 0], hearts, hidden = false }] of Object.entries(script.cast)) {
    const spawn = { x, y: floor(x, z) + up, z, yaw, ...(rock && { biome: rock, calm: true, anywhere: true }) };
    const fighter = Object.assign(actors[hero] ?? {}, createFighter(rock ? 'rock' : 'player', spawn, hero));
    if (hearts) fighter.hearts = hearts;
    cast[who] = { fighter, hidden, to: null, look: null, flight: null, guard: 0, lying: false, words: null, until: 0 };
  }
  const world = { land, balloon: null, shots: [], events: [], fighters: [] };
  const cues = script.cues.map((cue, i) => [cue, i]).sort(([a, i], [b, j]) => a[0] - b[0] || i - j).map(([cue]) => cue);
  let next = 0, time = 0;

  /** What an actor can do. Buttons only count for the one step that comes. */
  const ACTS = {
    /** A hop for joy, also for those who roll in the game. */
    jump: ({ fighter: f }) => {
      if (!f.grounded || f.ride) return;
      Object.assign(f, { vy: 6.6, grounded: false });
      emit('jump', f);
    },
    attack: (a) => { a.press = { ...a.press, attack: true }; },
    /** The right button. */
    special: (a) => { a.press = { ...a.press, block: true }; },
    /** Lightning straight away, also in mid-flight. */
    storm: ({ fighter: f }) => strikeStorm(f, world),
    block: (a, seconds) => { a.guard = seconds; },
    go: (a, to) => Object.assign(a, { to, look: null }),
    face: (a, look) => Object.assign(a, { look, to: null }),
    put: (a, [x, z, yaw]) => Object.assign(a.fighter, { x, z, yaw, y: floor(x, z), pushX: 0, pushZ: 0, speed: 0 }),
    say: (a, words, seconds) => Object.assign(a, { words, until: time + seconds }),
    /** From where it hangs in the air. */
    drop: ({ fighter: f }) => { f.vy = -5; },
    /** Through the air to a place, in so many seconds, over an arc of so many metres. */
    fly: (a, to, seconds, arc) => begin(a, to, seconds, arc, 'whirl'),
    glide: (a, to, seconds, arc) => begin(a, to, seconds, arc, 'glide'),
    fall: (a) => { a.lying = true; a.fighter.down = a.fighter.stats.downTime; },
    rise: (a) => { a.lying = false; a.fighter.down = 0; },
    swing: ({ fighter: f }) => { f.attackTime = 0; f.hitThisSwing.clear(); emit('windup', f); },
    slam: ({ fighter: f }) => emit('slam', f),
  };
  const emit = (type, f) => world.events.push({ type, kind: f.kind, fighter: f, x: f.x, y: f.y, z: f.z });

  function begin(a, to, seconds, arc, kind) {
    const f = a.fighter, end = at(to);
    const { x, y, z } = f;
    Object.assign(f, { attackTime: -1, blocking: false, gliding: kind === 'glide', grounded: false, yaw: kind === 'glide' ? turnTo(f, [end.x, end.z]) : f.yaw });
    a.flight = { from: { x, y, z }, end, seconds, arc, t: 0 };
    a.to = a.look = null;
    f.ride = { kind, t: 0 };
  }

  function fly(a, dt) {
    const { fighter: f, flight } = a;
    const t = flight.t = Math.min(1, flight.t + dt / flight.seconds);
    for (const k of ['x', 'y', 'z']) f[k] = flight.from[k] + (flight.end[k] - flight.from[k]) * t;
    f.y += Math.sin(Math.PI * t) * flight.arc;
    f.ride.t = t;
    if (t < 1) return;
    a.flight = null;
    Object.assign(f, { ride: null, vy: -4, gliding: false });
  }

  function control(a, dt) {
    const { fighter: f } = a;
    const input = { x: 0, y: 0, jump: false, attack: false, block: a.guard > 0, ...a.press };
    a.press = null;
    a.guard -= dt;
    // Down on the ground until the script says otherwise
    if (a.lying) f.down = Math.max(f.down, 1);
    if (a.to && Math.hypot(a.to[0] - f.x, a.to[1] - f.z) < 0.35) a.to = null;
    const look = a.to ?? (a.look && cast[a.look] ? [cast[a.look].fighter.x, cast[a.look].fighter.z] : a.look);
    if (look && !f.ride) {
      const off = turnTo(f, look) - f.yaw;
      f.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-(a.to ? 14 : 9) * dt));
    }
    if (a.to) input.y = -Math.min(1, 0.35 + Math.hypot(a.to[0] - f.x, a.to[1] - f.z));
    return input;
  }

  return {
    name, script, cast, world, floor,
    get time() { return time; },
    get over() { return time >= script.length; },
    /** extras: others who are around, like the villagers. */
    step(dt, extras = []) {
      time += dt;
      for (; next < cues.length && cues[next][0] <= time; next++) {
        const [, who, what, ...rest] = cues[next];
        if (who) {
          cast[who].hidden = false;
          ACTS[what](cast[who], ...rest);
        } else act[what]?.(what === 'boom' || what === 'gold' ? at(rest[0]) : rest[0]);
      }
      const inputs = new Map();
      const seen = Object.values(cast).filter((a) => !a.hidden);
      for (const a of seen) {
        inputs.set(a.fighter, control(a, dt));
        if (a.words && time > a.until) a.words = null;
      }
      world.fighters = [...seen.map((a) => a.fighter), ...extras];
      step(world, inputs, dt);
      for (const a of seen) if (a.flight) fly(a, dt);
    },
    /** The camera now: { eye, look, fov, cut: number of the shot }. */
    camera() {
      const cut = script.shots.findLastIndex(([from]) => from <= time);
      const [from, { eye, to = eye, look, lookTo = look, fov, where }] = script.shots[Math.max(0, cut)];
      const end = script.shots[cut + 1]?.[0] ?? script.length;
      const t = smooth(Math.min(1, Math.max(0, (time - from) / (end - from))));
      const between = (a, b) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
      const eyeNow = between(at(eye, where), at(to, where));
      if (typeof look !== 'string') return { eye: eyeNow, look: between(at(look, where), at(lookTo, where)), fov, cut };
      const { x, y, z } = cast[look].fighter;
      return { eye: eyeNow, look: { x, y: y + 0.8, z }, fov, cut };
    },
  };
}
