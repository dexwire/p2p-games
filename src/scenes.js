// The little films of the adventure: what everyone does in them, second by second. Rules only, no drawing: see theater.js.
// The actors are real heroes in the real valley. The script holds their controllers, so they walk and fight like in the game.
import { createFighter, step, strikeStorm } from './sim.js';
import { PLACES } from './atlas.js';
import { ISLE, SPRING } from './island.js';
import { FRIENDS, playedBy } from './campaign.js';
import { HEARTS } from './quests.js';
import { MOUTHS } from './caves.js';

const [BLINX, SLEDGE, GIMPERS, MUDDLETOP] = [0, 1, 2, 3];
const KING = 22; // see land.js
const SOUTH = Math.PI, NORTH = 0, WEST = Math.PI / 2, EAST = -Math.PI / 2;

// Scenes are written down around one spot: [x, z, yaw, ...] or [x, metres up, z] from there. turn: degrees, clockwise as seen from above.
function from(place, turn = 0) {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const X = (x, z) => place.x + x * c - z * s, Z = (x, z) => place.z + x * s + z * c;
  return {
    at: ([x, z, yaw, ...rest]) => [X(x, z), Z(x, z), ...(yaw === undefined ? [] : [yaw - a]), ...rest],
    see: ([x, up, z]) => [X(x, z), up, Z(x, z)],
  };
}
const party = from({ x: 0, z: -1 }, 180);
const home = from(PLACES.colony, 4.8), hall = from(PLACES.crystal, 4.8), isle = from(ISLE), oak = from(PLACES.treehouse), glow = from(PLACES.shrooms, -8.8);
const ice = from(PLACES.icecave, 33), sands = from(PLACES.desert, 4.8), deep = from(PLACES.magma, 25), spring = from(SPRING, 34), coats = from(PLACES.snowcamp), red = from(PLACES.redcamp);
const frost = from(MOUTHS[0], 18), burrow = from(MOUTHS[1], 4.8), vent = from(MOUTHS[7], 25);
const pit = from(MOUTHS[11], -10.8), gold = from(PLACES.goldmine), delve = from(PLACES.delve);
const fall = from(MOUTHS[13], -16.7), grotto = from(PLACES.grotto);
const [bog, fiery] = [GIMPERS, SLEDGE].map((hero) => from(FRIENDS[hero]));
const cone = from(PLACES.volcano, 8); // its side towards the town is at -z

/**
 * where: what the heights in a scene are measured from: the 'hills', or the floor of a 'cave'.
 * cast: name -> { hero, or rock: its biome, or person: number of a villager, or build: a character from the mirror, at: [x, z, yaw, metres up], hidden: until their first cue }
 * shots: [second it starts, { eye, to: where the camera moves, look: a name or a place, lookTo, fov, where }], places are [x, metres up, z].
 * cues: [second, name, what to do, ...]. See ACTS. Without a name: 'open' the new part of the map, 'gild' the trophies, 'shake', a 'sound', 'gold', or a 'boom'.
 * unlocked: everything is open until the cue 'open'.
 */
export const SCENES = {
  // A happy day in the town, until a stone giant drops in. The friends are blown away, and walls of light go up.
  opening: {
    length: 10, where: 'hills', unlocked: true,
    cast: {
      blinx: { hero: BLINX, at: [-2.9, 9.6, SOUTH - 0.4] }, sledge: { hero: SLEDGE, at: [-1.05, 8.6, SOUTH - 0.1] },
      gimpers: { hero: GIMPERS, at: [0.95, 8.6, SOUTH + 0.1] }, muddletop: { hero: MUDDLETOP, at: [2.7, 9.6, SOUTH + 0.4] },
      giant: { rock: 'volcano', at: [0, 3.9, SOUTH, 16], hidden: true },
    },
    shots: [
      [0, { eye: [3.4, 1.1, 14.6], to: [0.6, 1.9, 17], look: [0, 1.1, 8.6], lookTo: [0, 1.5, 8], fov: 38 }],
      [4.1, { eye: [-6.6, 1.2, 11.6], to: [-5.6, 1, 12.6], look: [0, 1.9, 5.6], fov: 48 }],
      [5.7, { eye: [-5, 1.6, 25], to: [-6.5, 6, 32.5], look: [-0.5, 11, 12], lookTo: [0, 5.4, 14], fov: 58 }],
    ],
    cues: [
      [0.3, 'blinx', 'jump'], [0.5, 'muddletop', 'say', '🎉', 1.7], [0.8, 'gimpers', 'jump'], [1, 'sledge', 'jump'], [1.15, 'blinx', 'attack'], [1.4, 'muddletop', 'jump'], [1.45, 'blinx', 'attack'], [1.6, 'gimpers', 'say', '🎶', 1.1],
      [2, null, 'shake', 0.5], [2, null, 'sound', 'growl'], [2.4, 'sledge', 'say', '❓', 1.2],
      [2.35, 'giant', 'drop'], [3.35, null, 'shake', 1], [3.35, 'giant', 'slam'], [3.4, 'muddletop', 'say', '❗', 1],
      [3.5, 'blinx', 'face', 'giant'], [3.55, 'sledge', 'face', 'giant'], [3.6, 'gimpers', 'face', 'giant'], [3.65, 'muddletop', 'face', 'giant'],
      [4.2, 'giant', 'swing'], [4.4, 'muddletop', 'block', 0.55], [5, null, 'shake', 1],
      [5.02, 'blinx', 'fly', [56, 1, 4], 4.6, 17], [5.04, 'sledge', 'fly', [-17, 1, 62], 4.6, 17], [5.06, 'gimpers', 'fly', [-22, 1, -58], 4.8, 19], [5.08, 'muddletop', 'fly', [-50, 0, 34], 3.9, 12],
      [6.9, null, 'open'], [6.9, null, 'sound', 'whirl'], [6.9, null, 'shake', 0.4],
    ],
  },
  // Muddletop comes down in the hills, all alone, and sets out to find the others.
  muddletop: {
    length: 8.5, where: 'hills',
    cast: { muddletop: { hero: MUDDLETOP, at: isle.at([-2, -32, SOUTH, 15]) } },
    shots: [
      [0, { eye: isle.see([-8.8, 0.8, -11.8]), to: isle.see([-8, 0.9, -12.8]), look: 'muddletop', fov: 50 }],
      [2.5, { eye: isle.see([-3.9, 1.3, -13.4]), to: isle.see([-4.5, 1.4, -13.8]), look: isle.see([-6, 1.15, -16.6]), fov: 46 }],
      [5.6, { eye: isle.see([-4.5, 2, -11.5]), to: isle.see([-4.7, 3.4, -11.5]), look: isle.see([-6.4, 0.9, -19]), lookTo: isle.see([-2, 3, -38]), fov: 55 }],
    ],
    cues: [
      [0, 'muddletop', 'fly', isle.see([-6, 0, -16.6]), 1.3, 3], [1.3, 'muddletop', 'fall'], [1.3, null, 'shake', 0.7], [1.3, null, 'sound', 'heroDown'],
      [2.8, 'muddletop', 'rise'], [2.9, 'muddletop', 'face', isle.at([-4, -14])], [3.2, 'muddletop', 'say', '🧡 💜 💛 ❓', 2.1],
      [5.5, 'muddletop', 'face', isle.at([-3, -42])], [5.8, 'muddletop', 'say', '🌳 ❗', 1.5], [6.7, 'muddletop', 'go', isle.at([-3.5, -29])], [7.3, 'muddletop', 'jump'],
    ],
  },
  // The wall around the swamp melts away. Far in the mist, in the village of the goblins, somebody is waiting.
  mire: {
    length: 9, where: 'hills',
    cast: { gimpers: { hero: GIMPERS, at: bog.at([0, 0, SOUTH]) } },
    shots: [
      [0, { eye: [-12, 4, -42], to: [-17, 7, -52], look: [-30, 2, -84], fov: 58 }],
      [3, { eye: [-82, 8, -112], to: [-74, 6, -108], look: [-52, 2, -128], fov: 56 }],
      [6, { eye: bog.see([2.4, 1.4, 5.6]), to: bog.see([1.7, 1.5, 4.6]), look: bog.see([0, 1.2, 0]), fov: 50 }],
    ],
    cues: [
      [0.5, null, 'open'], [0.5, null, 'sound', 'ready'], [6.2, 'gimpers', 'say', '🧡 💜 💚 ❓', 1.6], [7.1, 'gimpers', 'attack'], [7.9, 'gimpers', 'jump'], [8, 'gimpers', 'say', '👋', 0.9],
    ],
  },
  // Found! Gimpers has made friends with the goblins.
  gimpers: {
    length: 9, where: 'hills',
    cast: { gimpers: { hero: GIMPERS, at: bog.at([0, 0, SOUTH + 0.6]) }, muddletop: { hero: MUDDLETOP, at: bog.at([1.6, 13, NORTH]) } },
    shots: [
      [0, { eye: bog.see([-1.8, 1.8, 13]), to: bog.see([-1.4, 1.7, 10]), look: bog.see([0.4, 1.3, 1.5]), fov: 52 }],
      [2.7, { eye: bog.see([-3.4, 1.2, 4.2]), to: bog.see([-3, 1.2, 4.8]), look: bog.see([0.6, 1.3, 1]), fov: 52 }],
      [5.7, { eye: bog.see([1.9, 2, 6.4]), to: bog.see([2.6, 3.4, 8]), look: bog.see([0.4, 1.4, 0]), lookTo: bog.see([-0.6, 1.8, -8]), fov: 54 }],
    ],
    cues: [
      [0.1, 'muddletop', 'go', bog.at([1.2, 2.1])], [0.3, 'muddletop', 'say', '💛 ❗', 1.1], [0.9, 'gimpers', 'face', 'muddletop'], [1.3, 'gimpers', 'say', '❗', 0.8], [1.9, 'gimpers', 'jump'],
      [2.9, 'muddletop', 'face', 'gimpers'], [3.1, 'gimpers', 'say', '💚', 1.3], [3.5, 'muddletop', 'jump'], [3.8, 'muddletop', 'say', '💛', 1.1], [4, 'gimpers', 'jump'], [4.8, 'muddletop', 'jump'],
      [5.6, 'gimpers', 'face', bog.at([-1, -9])], [5.9, 'muddletop', 'face', bog.at([-1, -9])], [6, 'gimpers', 'say', '🐸 🏠 👍', 1.7], [7.2, 'gimpers', 'attack'], [7.6, 'gimpers', 'attack'], [8, 'gimpers', 'attack'],
    ],
  },
  // Far back in the swamp, water falls over a rock, and there is a way in behind it. The hall below leads on to the mushrooms.
  falls: {
    length: 10, where: 'hills',
    cast: { gimpers: { hero: GIMPERS, at: fall.at([-0.9, 11, NORTH]) }, muddletop: { hero: MUDDLETOP, at: fall.at([1.2, 11.8, NORTH]) } },
    shots: [
      [0, { eye: fall.see([-4.6, 2.2, 16.5]), to: fall.see([-3.4, 2, 15]), look: fall.see([0, 2.8, 1]), fov: 56 }],
      [3.2, { eye: fall.see([-2.6, 1.3, 6.4]), to: fall.see([-2.2, 1.3, 7]), look: fall.see([0.2, 1.1, 11]), fov: 52 }],
      [5.2, { eye: fall.see([3.4, 1.8, 12.6]), to: fall.see([2.6, 1.8, 11.6]), look: fall.see([0, 1.8, 2]), fov: 54 }],
      [7.2, { eye: grotto.see([14, 3.4, 10.6]), to: grotto.see([9.5, 4.4, 8]), look: grotto.see([-3, 4, -2]), fov: 62, where: 'cave' }],
    ],
    cues: [
      [0.5, null, 'open'], [0.5, null, 'sound', 'ready'], [1, 'gimpers', 'say', '💦 😮', 1.6], [3.4, 'muddletop', 'face', 'gimpers'], [3.5, 'muddletop', 'say', '👀 💦 🕳️ ❓', 1.5], [4.3, 'gimpers', 'jump'],
      [5.1, 'gimpers', 'say', '💪', 0.9], [5.2, 'gimpers', 'go', fall.at([0, 1.6])], [5.7, 'muddletop', 'go', fall.at([0.3, 3])], [6.4, null, 'sound', 'splash'], [7.3, null, 'sound', 'ready'],
    ],
  },
  // Up into the cold, where the goblins wear coats. Their balloon goes to the white owls.
  frost: {
    length: 9.5, where: 'hills',
    cast: { gimpers: { hero: GIMPERS, at: coats.at([-6, 8.5, NORTH]) }, muddletop: { hero: MUDDLETOP, at: coats.at([-4, 9.2, NORTH]) } },
    shots: [
      [0, { eye: [20, 4, -38], to: [25, 7, -44], look: [50, 4, -82], fov: 58 }],
      [3, { eye: coats.see([-2.6, 1.5, 4]), to: coats.see([-3, 1.5, 4.6]), look: coats.see([-5, 1.1, 8.8]), fov: 54 }],
      [6, { eye: coats.see([-13.6, 9, 18.4]), to: coats.see([-14.4, 11, 21.4]), look: coats.see([-8, 6, 6]), lookTo: coats.see([4, 34, -12]), fov: 60 }],
    ],
    cues: [
      [0.5, null, 'open'], [0.5, null, 'sound', 'ready'], [3.2, 'gimpers', 'say', '🥶', 1.2], [3.5, 'muddletop', 'face', 'gimpers'], [4.5, 'muddletop', 'say', '🧥 😍', 1.3], [4.7, 'gimpers', 'jump'],
      [6, 'gimpers', 'face', coats.at([-9, 6])], [6, 'muddletop', 'face', coats.at([-9, 6])], [6.4, null, 'sound', 'whirl'], [6.8, 'gimpers', 'say', '🎈 ⬆️ 🦉', 1.8], [7.4, 'muddletop', 'jump'],
    ],
  },
  // Below the ground, Blinx holds a monster off from the colony. The others come just in time to cheer. The crystal hall is open.
  blinx: {
    length: 9.5, where: 'cave',
    cast: {
      blinx: { hero: BLINX, at: home.at([-3.4, 3.3, EAST]) }, giant: { rock: 'crystal', at: home.at([2.2, 3.1, WEST]), hearts: 9 },
      gimpers: { hero: GIMPERS, at: home.at([-9, 9.5, EAST]), hidden: true }, muddletop: { hero: MUDDLETOP, at: home.at([-10.2, 10.6, EAST]), hidden: true },
    },
    shots: [
      [0, { eye: home.see([0.2, 1.3, 8.8]), to: home.see([0.7, 1.2, 8.5]), look: home.see([0.4, 1.2, 3]), lookTo: home.see([3.8, 1.2, 3.2]), fov: 64 }],
      [4.4, { eye: home.see([-4.6, 1.3, -1]), to: home.see([-4.2, 1.4, -0.4]), look: home.see([-2.4, 1.15, 4.4]), fov: 50 }],
      [7.2, { eye: hall.see([-11.5, 2.2, 7]), to: hall.see([-9, 3.4, 4.5]), look: hall.see([0, 2.8, -2]), fov: 58 }],
    ],
    cues: [
      [0.1, null, 'open'], [0.1, 'giant', 'swing'], [0.2, 'blinx', 'say', '❗', 0.8], [0.9, null, 'shake', 0.7], [1.35, 'blinx', 'special'],
      [1.75, 'blinx', 'face', 'giant'], [2, 'blinx', 'attack'], [2.4, 'blinx', 'attack'], [2.8, 'blinx', 'attack'], [3.4, 'blinx', 'attack'], [3.8, 'blinx', 'attack'], [4.2, 'giant', 'beaten'], [8.4, 'giant', 'beaten'],
      [3.3, 'gimpers', 'go', home.at([-3.1, 5.1])], [3.4, 'muddletop', 'go', home.at([-4.4, 4.4])], [4.4, 'blinx', 'put', home.at([-2.6, 2.8, SOUTH])], [4.5, 'blinx', 'face', home.at([-2, 6])],
      [4.9, 'gimpers', 'face', 'blinx'], [4.9, 'muddletop', 'face', 'blinx'], [5, 'gimpers', 'say', '👏', 1.2], [5.2, 'muddletop', 'jump'], [5.6, 'gimpers', 'jump'], [5.6, 'blinx', 'jump'], [5.7, 'muddletop', 'jump'],
      [5.9, 'blinx', 'face', home.at([-4.2, -1])], [6.1, 'blinx', 'say', '💎 ❗', 1.1], [7.2, null, 'sound', 'ready'],
    ],
  },
  // The volcano wakes up. At its foot, somebody waits in the ashes.
  cinder: {
    length: 9, where: 'hills',
    cast: { sledge: { hero: SLEDGE, at: fiery.at([0, 0, NORTH]) } },
    shots: [
      [0, { eye: [-1, 3, 42], to: [-2, 6, 52], look: [-22, 16, 130], fov: 58 }],
      [3, { eye: cone.see([-24, 26, -44]), to: cone.see([-15, 30, -42]), look: cone.see([0, 6, 0]), fov: 60 }],
      [6, { eye: fiery.see([-3.6, 1.6, -5.8]), to: fiery.see([-2.8, 1.7, -5]), look: fiery.see([0, 1.3, 0]), fov: 50 }],
    ],
    cues: [
      [0.5, null, 'open'], [0.5, null, 'sound', 'ready'], [3.2, null, 'boom', cone.see([1, 5, -9])], [3.2, null, 'shake', 0.8], [4, null, 'boom', cone.see([-4, 6, -8])], [4.6, null, 'boom', cone.see([4, 7, -8])], [4.6, null, 'shake', 0.6],
      [6.2, 'sledge', 'say', '🧡 💛 💚 ❓', 1.6], [7.2, 'sledge', 'attack'], [7.9, 'sledge', 'jump'], [8, 'sledge', 'say', '👋', 0.9],
    ],
  },
  // Just when everyone is together, a monster drops in. Sledge takes off and strikes it with lightning.
  sledge: {
    length: 9.5, where: 'hills',
    cast: {
      sledge: { hero: SLEDGE, at: fiery.at([0, 0, NORTH]) }, giant: { rock: 'volcano', at: fiery.at([6, 5, NORTH + 0.8, 15]), hearts: 3, hidden: true },
      blinx: { hero: BLINX, at: fiery.at([-2.4, -13, SOUTH]) }, gimpers: { hero: GIMPERS, at: fiery.at([-4.4, -14, SOUTH]) }, muddletop: { hero: MUDDLETOP, at: fiery.at([-6, -13, SOUTH]) },
    },
    shots: [
      [0, { eye: fiery.see([-8, 2, -6]), to: fiery.see([-7, 1.8, -5.4]), look: fiery.see([-1, 1.2, -1.4]), fov: 54 }],
      [2.7, { eye: fiery.see([-6, 1.8, -6.5]), to: fiery.see([-6.6, 2.2, -7]), look: fiery.see([3, 2.4, 2.5]), fov: 60 }],
      [6.7, { eye: fiery.see([-2.6, 2.2, -8]), to: fiery.see([-2.2, 4.2, -10]), look: fiery.see([0.4, 1.6, 0]), lookTo: fiery.see([-4, 9, 24]), fov: 56 }],
    ],
    cues: [
      [0.1, 'blinx', 'go', fiery.at([-1.2, -2.4])], [0.1, 'gimpers', 'go', fiery.at([-2.9, -1.6])], [0.1, 'muddletop', 'go', fiery.at([-3.4, 0.4])], [0.3, 'blinx', 'say', '💜 ❗', 1], [0.8, 'sledge', 'say', '🧡 💛 💚', 1.4], [1.4, 'sledge', 'jump'], [2, 'gimpers', 'jump'],
      [2.7, 'giant', 'drop'], [2.7, null, 'sound', 'growl'], [2.7, null, 'shake', 0.5], [2.9, 'blinx', 'face', 'giant'], [2.9, 'gimpers', 'face', 'giant'], [2.9, 'muddletop', 'face', 'giant'], [2.9, 'sledge', 'face', 'giant'], [3, 'muddletop', 'say', '❗', 0.8],
      [3.8, null, 'shake', 1], [3.8, 'giant', 'slam'], [4, 'sledge', 'glide', fiery.see([3.4, 4.6, 2]), 1, 2.4], [4.6, 'sledge', 'storm'], [4.6, null, 'shake', 1], [5.7, 'sledge', 'special'], [6.1, 'giant', 'beaten'], [5.8, null, 'shake', 0.6],
      [5.6, 'blinx', 'jump'], [5.8, 'gimpers', 'say', '👏', 1], [6, 'muddletop', 'jump'],
      [6.7, 'sledge', 'put', fiery.at([0.2, -1, SOUTH])], [6.7, 'blinx', 'face', fiery.at([-10, 50])], [6.7, 'gimpers', 'face', fiery.at([-10, 50])], [6.7, 'muddletop', 'face', fiery.at([-10, 50])], [6.8, 'sledge', 'face', fiery.at([-10, 50])], [6.9, 'sledge', 'say', '🌋 🗿 ❗', 1.7], [8, 'blinx', 'attack'],
    ],
  },
  // In the middle of a chapter, the way below opens. First the gnomes' hollow oak.
  trunk: {
    length: 9, where: 'hills',
    cast: { muddletop: { hero: MUDDLETOP, at: oak.at([10.5, 3.4, SOUTH]) } },
    shots: [
      [0, { eye: oak.see([13.4, 1.4, 6.4]), to: oak.see([12.8, 1.3, 6]), look: 'muddletop', fov: 46 }],
      [2.5, { eye: oak.see([14.6, 2.9, 6]), to: oak.see([11.6, 2.4, 4.8]), look: oak.see([2, 1.8, 0.4]), fov: 56 }],
      [5.9, { eye: glow.see([13, 2.4, 12]), to: glow.see([9.5, 4, 10]), look: glow.see([-2, 4, -3]), fov: 62, where: 'cave' }],
    ],
    cues: [
      [0.2, 'muddletop', 'say', '🧡 💜 💛 ❓', 1.2], [1.5, null, 'shake', 0.5], [1.5, null, 'sound', 'growl'], [1.6, 'muddletop', 'say', '❗', 0.8], [1.7, 'muddletop', 'face', oak.at([2, 0.5])],
      [2.9, null, 'open'], [2.9, null, 'sound', 'ready'], [3.1, 'muddletop', 'say', '🌳 🕳️ 🍄 😮', 1.6], [4, 'muddletop', 'go', oak.at([5.4, 1.2])], [4.7, 'muddletop', 'jump'], [6, null, 'sound', 'whirl'],
    ],
  },
  // The ice below Frostpeak cracks open.
  halls: {
    length: 9, where: 'hills',
    cast: { gimpers: { hero: GIMPERS, at: frost.at([-0.9, 9.5, NORTH]) }, muddletop: { hero: MUDDLETOP, at: frost.at([1, 10.2, NORTH]) } },
    shots: [
      [0, { eye: frost.see([-1.6, 5.8, 15.5]), to: frost.see([-1.2, 4.9, 14.4]), look: frost.see([0, 2.2, 0]), fov: 56 }],
      [3.2, { eye: frost.see([1.4, 1.2, 4]), to: frost.see([0.8, 1.2, 4.6]), look: frost.see([0, 1.1, 9.4]), fov: 50 }],
      [5.8, { eye: ice.see([10, 2, 9]), to: ice.see([7, 3.4, 6]), look: ice.see([-3, 3.5, -4]), fov: 62, where: 'cave' }],
    ],
    cues: [
      [0.3, 'gimpers', 'say', '🥶', 1], [1.4, null, 'shake', 0.8], [1.4, null, 'sound', 'growl'], [1.7, null, 'open'], [1.7, null, 'sound', 'ready'], [1.9, 'muddletop', 'say', '❗', 1],
      [3.3, 'gimpers', 'say', '🧊 🗿 ❗', 1.5], [3.8, 'muddletop', 'face', 'gimpers'], [4.2, 'muddletop', 'say', '💪', 1.2], [4.3, 'gimpers', 'jump'], [4.8, 'muddletop', 'jump'], [5.1, 'gimpers', 'face', frost.at([0, 0])],
    ],
  },
  // The way to the desert is open. Below the sand, Blinx is waiting.
  dunes: {
    length: 9.5, where: 'hills',
    cast: { blinx: { hero: BLINX, at: [FRIENDS[BLINX].x, FRIENDS[BLINX].z, SOUTH], hidden: true }, gimpers: { hero: GIMPERS, at: burrow.at([-0.8, 11.5, NORTH]) }, muddletop: { hero: MUDDLETOP, at: burrow.at([1.4, 11, NORTH]) } },
    shots: [
      [0, { eye: sands.see([-24, 5, 16]), to: sands.see([-19, 9, 12]), look: sands.see([0, 3, -4]), fov: 60 }],
      [3.2, { eye: burrow.see([3, 1.7, 16]), to: burrow.see([2.4, 1.7, 15]), look: burrow.see([0, 1.5, 2]), fov: 54 }],
      [6.4, { eye: home.see([-3.4, 1.3, 7.2]), to: home.see([-2.9, 1.3, 6.4]), look: home.see([-2.4, 1.1, 2.8]), fov: 52, where: 'cave' }],
    ],
    cues: [
      [0.4, null, 'open'], [0.4, null, 'sound', 'ready'], [3.4, 'muddletop', 'say', '🥵', 1.1], [4.2, 'gimpers', 'say', '🕳️ ⬇️ ❗', 1.5], [4.6, 'gimpers', 'go', burrow.at([0, 4])], [4.9, 'muddletop', 'go', burrow.at([0.4, 5])],
      [6.4, 'blinx', 'put', [FRIENDS[BLINX].x, FRIENDS[BLINX].z, SOUTH], 'cave'], [6.6, 'blinx', 'say', '💜 💛 💚 ❓', 1.6], [7.4, 'blinx', 'attack'], [8.2, 'blinx', 'jump'], [8.3, 'blinx', 'say', '👋', 0.9],
    ],
  },
  // Red rocks as tall as towers.
  gorge: {
    length: 9, where: 'hills',
    cast: { blinx: { hero: BLINX, at: red.at([-5.6, -6.2, SOUTH]) }, gimpers: { hero: GIMPERS, at: red.at([-7.4, -6.4, SOUTH]) } },
    shots: [
      [0, { eye: [27, 4, 34], to: [33, 7, 42], look: [70, 4, 90], fov: 60 }],
      [3, { eye: [62, 14, 88], to: [70, 11, 94], look: [100, 4, 122], fov: 60 }],
      [6, { eye: red.see([-5, 1.6, -1.4]), to: red.see([-4.6, 1.7, -0.8]), look: red.see([-6.4, 1.1, -6.2]), fov: 54 }],
    ],
    cues: [
      [0.5, null, 'open'], [0.5, null, 'sound', 'ready'], [6.2, 'blinx', 'say', '🏞️ 😍', 1.4], [6.8, 'blinx', 'jump'], [7.4, 'gimpers', 'say', '🌵 🗿 ❗', 1.3], [7.6, 'blinx', 'face', 'gimpers'], [8, 'gimpers', 'attack'],
    ],
  },
  // Something glitters behind the red cliffs. Down there, the dark gnomes dig for gold, and they are not alone.
  lode: {
    length: 10, where: 'hills',
    cast: { blinx: { hero: BLINX, at: pit.at([-0.7, -4.4, SOUTH]) }, gimpers: { hero: GIMPERS, at: pit.at([1.1, -5, SOUTH]) }, muddletop: { hero: MUDDLETOP, at: pit.at([-2.2, -5.2, SOUTH]) } },
    shots: [
      [0, { eye: pit.see([3, 2.9, -12.4]), to: pit.see([2.2, 2.6, -11.4]), look: pit.see([-0.3, 1.5, -2]), fov: 56 }],
      [2.6, { eye: pit.see([1.6, 1.3, -1.6]), to: pit.see([1.2, 1.2, -1.9]), look: pit.see([-0.8, 0.8, -4.9]), fov: 54 }],
      [4.9, { eye: gold.see([-13, 3.4, -10]), to: gold.see([-9, 3.8, -8]), look: gold.see([5, 1.6, 4]), fov: 60, where: 'cave' }],
      [7.6, { eye: delve.see([-4.4, 2.3, 6]), to: delve.see([-3.6, 2, 5.2]), look: delve.see([1, 1.4, -2]), fov: 58, where: 'cave' }],
    ],
    cues: [
      [0.5, null, 'open'], [0.5, null, 'sound', 'ready'], [0.8, null, 'gold', pit.see([0, 1.5, -0.5])], [1.2, 'gimpers', 'say', '✨ ❓', 1.2],
      [2.8, 'blinx', 'say', '⛏️ 🪙 😍', 1.6], [3.2, 'muddletop', 'jump'], [3.6, 'gimpers', 'jump'], [4, 'blinx', 'attack'], [7.7, null, 'sound', 'talk'],
    ],
  },
  // Below the crater it glows.
  depths: {
    length: 9, where: 'hills',
    cast: {
      sledge: { hero: SLEDGE, at: vent.at([-0.6, -9, SOUTH]) }, blinx: { hero: BLINX, at: vent.at([-2.4, -10, SOUTH]) }, gimpers: { hero: GIMPERS, at: vent.at([1.2, -10, SOUTH]) }, muddletop: { hero: MUDDLETOP, at: vent.at([2.6, -9.2, SOUTH]) },
    },
    shots: [
      [0, { eye: vent.see([1.4, 2.6, -16]), to: vent.see([1, 2.2, -14.8]), look: vent.see([0, 2, 0]), fov: 56 }],
      [3.3, { eye: vent.see([-1.6, 1.4, -4]), to: vent.see([-1, 1.4, -4.4]), look: vent.see([0, 1.3, -9.6]), fov: 54 }],
      [5.8, { eye: deep.see([-13, 2.4, -10]), to: deep.see([-9.5, 4, -7.5]), look: deep.see([2, 3, 2]), fov: 62, where: 'cave' }],
    ],
    cues: [
      [0.4, null, 'shake', 0.7], [0.4, null, 'sound', 'growl'], [0.6, 'gimpers', 'say', '😱', 1], [1.5, null, 'shake', 1], [1.6, null, 'boom', vent.see([0, 2.5, -2])], [1.7, null, 'open'], [1.7, null, 'sound', 'ready'],
      [3.4, 'sledge', 'say', '♨️ 🔥 🗿', 1.4], [3.7, 'blinx', 'face', 'sledge'], [4.2, 'blinx', 'say', '😎', 1.2], [4.4, 'muddletop', 'jump'], [4.7, 'sledge', 'attack'], [4.8, 'gimpers', 'jump'],
    ],
  },
  // A hot spring wakes up at the edge of the volcano. It reaches all the way to the island of the owls.
  sky: {
    length: 9, where: 'hills',
    cast: {
      sledge: { hero: SLEDGE, at: spring.at([-0.7, -9, SOUTH]) }, blinx: { hero: BLINX, at: spring.at([-2.4, -9.8, SOUTH]) }, gimpers: { hero: GIMPERS, at: spring.at([1, -9.8, SOUTH]) }, muddletop: { hero: MUDDLETOP, at: spring.at([2.5, -9.1, SOUTH]) },
    },
    shots: [
      [0, { eye: spring.see([-1.4, 2.6, -15]), to: spring.see([-1, 2.9, -16]), look: spring.see([0, 1, 0]), lookTo: spring.see([0, 3, 0]), fov: 58 }],
      [3.4, { eye: spring.see([-1.4, 1.2, -4.6]), to: spring.see([-0.8, 1.2, -4.9]), look: spring.see([0, 1.4, -9.6]), fov: 52 }],
      [5.9, { eye: spring.see([-14, 14, -24]), to: spring.see([-20, 26, -26]), look: isle.see([0, 28, 0]), lookTo: isle.see([0, 34, 0]), fov: 58 }],
    ],
    cues: [
      [0.3, 'muddletop', 'say', '🧡 💜 💛 💚', 1.3], [1.7, null, 'shake', 0.5], [1.7, null, 'open'], [1.7, null, 'sound', 'whirl'], [2, 'gimpers', 'say', '♨️ ❗', 1.2],
      [3.5, 'sledge', 'say', '⬆️ 🦉 🏝️', 1.7], [4, 'blinx', 'face', 'sledge'], [4.2, 'gimpers', 'jump'], [4.5, 'muddletop', 'jump'], [4.9, 'blinx', 'jump'], [5, 'blinx', 'say', '😍', 0.8],
    ],
  },
  // The giant from the first day is back, and it has brought its friends. This time, the heroes are ready.
  siege: {
    length: 10, where: 'hills',
    cast: {
      blinx: { hero: BLINX, at: [-2.9, 9.6, SOUTH - 0.4] }, sledge: { hero: SLEDGE, at: [-1.05, 8.6, SOUTH - 0.1] }, gimpers: { hero: GIMPERS, at: [0.95, 8.6, SOUTH + 0.1] }, muddletop: { hero: MUDDLETOP, at: [2.7, 9.6, SOUTH + 0.4] },
      sandy: { rock: 'desert', at: [41, 0, WEST] }, red: { rock: 'canyon', at: [25.8, 31.9, 0.68] }, mossy: { rock: 'swamp', at: [-14, -38.5, SOUTH - 0.35] },
    },
    shots: [
      [0, { eye: [3.4, 1.1, 14.6], to: [1.6, 1.5, 16], look: [0, 1.2, 8.6], fov: 40 }],
      [2.7, { eye: [29, 1.4, 1.6], to: [31.5, 1.4, 1.2], look: [41, 1.9, 0], fov: 52 }],
      [4.5, { eye: [19.2, 1.4, 22], to: [20.4, 1.4, 23.8], look: [25.8, 1.9, 31.9], fov: 52 }],
      [6.3, { eye: [-3.8, 1, 13.4], to: [-2.6, 0.9, 15.6], look: [0, 1.5, 8.6], fov: 48 }],
    ],
    cues: [
      [0.3, 'muddletop', 'say', '😊', 1.1], [0.6, 'gimpers', 'jump'], [1.4, null, 'shake', 0.6], [1.4, null, 'sound', 'growl'], [1.7, 'blinx', 'say', '❗', 0.9], [1.7, 'sledge', 'jump'],
      [3, 'sandy', 'swing'], [3.8, null, 'shake', 0.9], [4.8, 'red', 'swing'], [5.6, null, 'shake', 0.9], [6.1, null, 'sound', 'growl'], [6.3, null, 'open'],
      [6.5, 'sledge', 'say', '🏰 ❗', 1.4], [7, 'blinx', 'attack'], [7.3, 'muddletop', 'block', 1], [7.6, 'gimpers', 'attack'], [7.8, 'sledge', 'attack'], [8, 'blinx', 'say', '💪', 1.5], [8.4, 'gimpers', 'jump'], [8.7, 'muddletop', 'jump'], [8.8, 'blinx', 'attack'],
    ],
  },
  // All together again, and the castle is safe. A party!
  ending: {
    length: 10, where: 'hills',
    cast: {
      blinx: { hero: BLINX, at: party.at([-8, -22, SOUTH, -6]) }, sledge: { hero: SLEDGE, at: party.at([8, -24, SOUTH, 6]) }, gimpers: { hero: GIMPERS, at: party.at([-4, -24, SOUTH, -6]) }, muddletop: { hero: MUDDLETOP, at: party.at([4, -22, SOUTH, -6]) },
    },
    shots: [
      [0, { eye: party.see([-4.4, 1.5, -16]), to: party.see([-3.2, 1.5, -16.4]), look: party.see([0, 1.5, -9.6]), fov: 54 }],
      [3.6, { eye: party.see([0, 1.1, -16.4]), to: party.see([0, 1.4, -17.2]), look: party.see([0, 1.5, -10]), fov: 46 }],
      [6.7, { eye: party.see([-2, 5, -24]), to: party.see([-26, 17, -44]), look: party.see([0, 1, -8]), lookTo: party.see([0, 2, -4]), fov: 54 }],
    ],
    cues: [
      [0, null, 'open'], [0.1, 'muddletop', 'fly', party.see([2.4, 0, -10]), 1.1, 9], [0.4, 'gimpers', 'fly', party.see([-1, 0, -9.6]), 1.2, 9], [0.8, 'blinx', 'fly', party.see([-2.6, 0, -10.2]), 1.2, 9], [0.9, 'sledge', 'glide', party.see([0.7, 0, -9.5]), 1.9, 2],
      [2.9, 'blinx', 'face', party.at([0, -18])], [2.95, 'sledge', 'face', party.at([0, -18])], [3, 'gimpers', 'face', party.at([0, -18])], [3.05, 'muddletop', 'face', party.at([0, -18])],
      [3.7, null, 'sound', 'pay'], [3.7, null, 'gold', party.see([-2.4, 2, -9.4])], [3.9, 'blinx', 'jump'], [4, 'gimpers', 'say', '🎉', 1.6], [4.1, null, 'gold', party.see([2.4, 2, -9.4])], [4.2, 'sledge', 'jump'], [6, 'muddletop', 'block', 1.2], [4.5, 'sledge', 'say', '❤️', 1.7], [4.6, 'gimpers', 'jump'], [4.7, null, 'gold', party.see([0, 2.6, -9])], [4.8, null, 'sound', 'pay'],
      [5.1, 'blinx', 'attack'], [5.4, 'blinx', 'attack'], [5.7, 'blinx', 'attack'], [5.7, 'gimpers', 'jump'], [5.6, 'sledge', 'special'],
      [6.9, null, 'gold', party.see([-4, 4, -10])], [6.9, null, 'sound', 'ready'], [7.2, 'blinx', 'jump'], [7.4, null, 'gold', party.see([4, 4, -10])], [7.7, 'muddletop', 'jump'], [7.8, 'gimpers', 'jump'], [7.9, null, 'gold', party.see([0, 5, -11])], [7.9, null, 'sound', 'pay'], [8.1, 'sledge', 'jump'], [8.4, 'blinx', 'jump'], [8.6, 'muddletop', 'jump'],
    ],
  },
  // The king thanks the heroes in his hall, and shows them their trophy and the magic mirror, where players make a character of their own.
  gift: {
    length: 10, where: 'hills',
    cast: {
      king: { person: KING, at: [0, -27.4, SOUTH, 0.6] },
      blinx: { hero: BLINX, at: [-1.5, -22.6, NORTH] }, sledge: { hero: SLEDGE, at: [-0.55, -21.7, NORTH] }, gimpers: { hero: GIMPERS, at: [0.55, -21.7, NORTH] }, muddletop: { hero: MUDDLETOP, at: [1.5, -22.6, NORTH] },
      first: { build: { creature: 1, move: 1, color: 6, weapon: 0, special: 0, size: 2 }, at: [2, -21, WEST], hidden: true },
      second: { build: { creature: 0, move: 0, color: 8, weapon: 1, special: 1, size: 2 }, at: [2.6, -21, WEST], hidden: true },
    },
    shots: [
      [0, { eye: [2.2, 2.7, -18.6], to: [1.3, 2.3, -20], look: [0, 1.3, -26.5], fov: 50 }],
      [3, { eye: [-4.8, 1.75, -23.7], to: [-5.1, 1.75, -23.2], look: [-6.1, 1.4, -21.2], fov: 58 }],
      [5.8, { eye: [1.4, 1.8, -24.6], to: [2, 1.7, -24.2], look: [5.6, 1.4, -22.9], fov: 56 }],
    ],
    cues: [
      [0.4, 'king', 'say', '👑 ❤️ 👏 🎉', 2.1], [0.9, 'gimpers', 'jump'], [1.2, 'blinx', 'jump'], [1.5, 'muddletop', 'jump'], [1.7, 'sledge', 'jump'],
      [3, 'king', 'put', [-5.35, -20.9, NORTH]], [3, 'muddletop', 'put', [-6.8, -21.9, SOUTH]], [3.1, 'king', 'face', [-4.2, -24.2]], [3, 'muddletop', 'face', [-6.3, -21.1]],
      [3.8, null, 'gild'], [3.8, null, 'gold', [-6.1, 2.2, -21.2]], [3.8, null, 'sound', 'ready'], [3.9, 'king', 'say', '🏆 👈 😊', 1.7], [4.2, 'muddletop', 'jump'], [4.9, 'muddletop', 'jump'],
      [5.8, 'king', 'put', [4.2, -21.5, NORTH]], [5.8, 'gimpers', 'put', [5.4, -23.2, WEST]], [5.8, 'king', 'face', [2, -24.2]], [5.9, 'king', 'say', '🎭 👉 ⭐ 🤩', 2.2],
      [7.2, 'first', 'become', 'gimpers'], [7.6, 'first', 'jump'], [8.4, 'second', 'become', 'first'], [8.8, 'second', 'jump'], [8.8, 'king', 'say', '👍 ❤️', 1.1],
    ],
  },
};

const turnTo = (f, [x, z]) => Math.atan2(f.x - x, f.z - z);
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Plays a script. lead: the hero the story is about, who takes the part of Muddletop. actors: hero number -> the fighter to use for it, so that whoever draws them can keep their views.
 * act: { open(), cue(what, value) } for everything that is not done by an actor.
 */
export function createScene(name, land, { actors = [], act = {}, lead } = {}) {
  const script = SCENES[name];
  // The hearts in what they say are those of the heroes.
  const told = (words) => words.split(' ').map((w) => (HEARTS.includes(w) ? HEARTS[playedBy(HEARTS.indexOf(w), lead)] : w)).join(' ');
  const floor = (x, z, where = script.where) => land.height(x, z, where === 'cave');
  const at = ([x, up, z], where) => ({ x, y: floor(x, z, where) + up, z });
  const cast = {};
  for (const [who, { hero: part, rock, person, build, at: [x, z, yaw, up = 0], hearts, hidden = false }] of Object.entries(script.cast)) {
    const hero = part === undefined ? undefined : playedBy(part, lead);
    const spawn = { x, y: floor(x, z) + up, z, yaw, ...(rock && { biome: rock, calm: true, anywhere: true }) };
    const fighter = Object.assign(actors[hero] ?? {}, createFighter(rock ? 'rock' : 'player', spawn, person === undefined ? build?.creature ?? hero : MUDDLETOP, build));
    if (person !== undefined) fighter.person = person; // moves like a gnome
    if (hearts) fighter.hearts = hearts;
    cast[who] = { fighter, hidden, to: null, look: null, flight: null, guard: 0, lying: false, words: null, until: 0 };
  }
  const world = { land, balloon: null, shots: [], marks: [], events: [], fighters: [] };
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
    put: (a, [x, z, yaw], where) => Object.assign(a.fighter, { x, z, yaw, y: floor(x, z, where), pushX: 0, pushZ: 0, speed: 0 }),
    /** Takes the place of someone else. */
    become: (a, who) => {
      const { x, y, z, yaw } = cast[who].fighter;
      Object.assign(a.fighter, { x, y, z, yaw });
      cast[who].hidden = true;
      emit('change', a.fighter);
    },
    say: (a, words, seconds) => Object.assign(a, { words: told(words), until: time + seconds }),
    /** From where it hangs in the air. */
    drop: ({ fighter: f }) => { f.vy = -5; },
    /** Through the air to a place, in so many seconds, over an arc of so many metres. */
    fly: (a, to, seconds, arc) => begin(a, to, seconds, arc, 'whirl'),
    glide: (a, to, seconds, arc) => begin(a, to, seconds, arc, 'glide'),
    /** The end of a monster, if the heroes have not done it already. */
    beaten: ({ fighter: f }) => {
      if (f.down > 0) return;
      Object.assign(f, { hearts: 0, down: f.stats.downTime });
      emit('down', f);
    },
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
      world.fighters = [...seen.map((a) => a.fighter), ...extras.filter((_, i) => !Object.values(cast).some((a) => a.fighter.person === i))];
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
