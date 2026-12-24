import * as THREE from '../vendor/three.module.js';
import { changeHero, createFighter, createWorld, step } from './sim.js';
import { createLand, placeAt, PLACES } from './land.js';
import { createMinimap } from './minimap.js';
import { pollInputs } from './input.js';
import { createChaseCamera, createFighterView, createRenderer, createStage } from './scene.js';
import { HEROES, PLAYER_COLORS } from './heroes.js';
import { splitScreen } from './layout.js';

const land = createLand();
const MAX_PLAYERS = land.spawns.length;
const debug = new URLSearchParams(location.search).has('debug');

const renderer = createRenderer(document.querySelector('#game'));
const { scene, environment, effects, shots } = createStage(renderer, land);
const world = createWorld(land);
const minimap = createMinimap(document.querySelector('#map'), environment.survey, land.radius + 4);
const views = world.fighters.map((f, i) => createFighterView(f, i, scene, land));

// The heroes line up behind the title until someone joins.
let lineup = HEROES.map((_, i) => createFighterView(createFighter('player', { x: i * 1.7 - 2.55, z: 9 + (i % 2) * 0.25, yaw: Math.PI - 0.22 }, i), i, scene));
const players = []; // { device, fighter, chase, hud, looks: the heroes built so far }
const idleCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

const hudRoot = document.querySelector('#hud');
const title = document.querySelector('#title');
const joinHint = document.querySelector('#join-hint');

function createHud(index) {
  const el = document.createElement('div');
  el.className = 'view';
  el.innerHTML = '<div class="tag"><b></b><span class="hearts"></span></div><p class="place" hidden></p><p class="moves"></p><p class="lost" hidden>Controller lost. Turn it on and press A.</p><pre hidden></pre>';
  el.querySelector('pre').hidden = !debug;
  hudRoot.append(el);
  return { el, name: el.querySelector('b'), hearts: el.querySelector('.hearts'), lost: el.querySelector('.lost'), pre: el.querySelector('pre'), moves: el.querySelector('.moves'), place: el.querySelector('.place'), placeName: 'village' };
}

function showHero({ fighter, hud }, index) {
  hud.el.style.setProperty('--player', PLAYER_COLORS[index]);
  hud.name.textContent = `P${index + 1} ${HEROES[fighter.hero].name}`;
  // What the buttons do for this hero, for a few seconds.
  const [a, x, b] = HEROES[fighter.hero].moves;
  const fresh = hud.moves.cloneNode();
  fresh.innerHTML = `<kbd class="a">A</kbd> ${a} <kbd class="x">X</kbd> ${x} <kbd class="b">B</kbd> ${b}`;
  hud.moves.replaceWith(fresh); // a new element starts its fade again
  hud.moves = fresh;
}

function swapHero(player, index) {
  const { fighter } = player;
  if (fighter.down > 0) return;
  changeHero(fighter, (fighter.hero + 1) % HEROES.length, world.events);
  const at = world.fighters.indexOf(fighter);
  views[at].remove();
  // Built once and kept, so switching back and forth does not fill up memory.
  views[at] = player.looks[fighter.hero] ??= createFighterView(fighter, index, scene, land);
  views[at].show();
  showHero(player, index);
}

function join(device, inputs) {
  // A controller that comes back under a new number takes over the player it left.
  const abandoned = players.find((p) => !inputs.has(p.device));
  if (abandoned) {
    abandoned.device = device;
    return;
  }
  if (players.length >= MAX_PLAYERS) return;
  const index = players.length;
  const fighter = createFighter('player', land.spawns[index], index);
  fighter.player = index;
  world.fighters.push(fighter);
  const view = createFighterView(fighter, index, scene, land);
  views.push(view);
  players.push({ looks: { [fighter.hero]: view }, device, fighter, chase: createChaseCamera(fighter, land), hud: createHud(index) });
  showHero(players[index], index);
  title.hidden = true;
  lineup.forEach((view) => view.remove());
  lineup = [];
  layout();
  keepScreenAwake();
}

// Controller input does not count as activity, so the screen could otherwise turn off mid-game.
let wakeLock = null;
async function keepScreenAwake() {
  if (wakeLock && !wakeLock.released) return;
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    // Not allowed right now (for example in battery saver). The game still works.
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && players.length) keepScreenAwake();
});

// Lowers the sharpness (and thins the grass) step by step when the device can't keep up, and raises it again when it can.
const SHARPNESS = [0.6, 0.75, 0.9, 1.1, 1.35, 1.7];
let sharpness = 4;
let slowest = SHARPNESS.length - 1; // never go back to a level that was too slow
let frames = 0;
let frameTime = 0;
let settle = 30; // ignore the stutter while loading or joining
function adaptSharpness(dt) {
  if (settle > 0) { settle--; return; }
  frameTime += dt;
  if (++frames < 60) return;
  const average = frameTime / frames;
  frames = frameTime = 0;
  if (average > 1 / 48 && sharpness > 0) {
    slowest = --sharpness;
    layout();
  } else if (average < 1 / 57 && sharpness < slowest) {
    sharpness++;
    layout();
  }
}

let rects = [];
function layout() {
  settle = 30;
  renderer.setPixelRatio(Math.min(devicePixelRatio, SHARPNESS[sharpness]));
  environment.setGrass((players.length > 2 ? 0.5 : 1) * (sharpness < 2 ? 0.5 : 1));
  renderer.setSize(innerWidth, innerHeight, false);
  rects = splitScreen(players.length, innerWidth, innerHeight);
  players.forEach(({ hud }, i) => {
    const r = rects[i];
    Object.assign(hud.el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  });
  document.body.dataset.players = players.length;
  joinHint.hidden = players.length === 0 || players.length >= MAX_PLAYERS;
}
addEventListener('resize', layout);

function update(dt, seconds) {
  const inputs = pollInputs();
  const used = new Set(players.map((p) => p.device));
  const joinedNow = new Set();
  for (const [device, state] of inputs) {
    if (state.jump && !used.has(device)) {
      join(device, inputs);
      joinedNow.add(device); // the press that joins should not also jump
    }
  }

  const byFighter = new Map();
  for (const p of players) {
    const state = inputs.get(p.device);
    if (state && !joinedNow.has(p.device)) byFighter.set(p.fighter, state);
  }

  players.forEach((p, i) => { if (byFighter.get(p.fighter)?.swap) swapHero(p, i); });

  // Small steps keep movement the same on slow and fast screens.
  const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < steps; i++) {
    step(world, byFighter, dt / steps);
    if (i === 0) for (const [f, s] of byFighter) byFighter.set(f, { ...s, jump: false, attack: false });
  }

  for (const event of world.events) {
    effects.play(event);
    if (event.type === 'slam' || event.type === 'boom') players.forEach((p) => p.chase.bump(event.x, event.z));
  }
  world.events.length = 0;

  views.forEach((v) => v.update(dt, seconds));
  lineup.forEach((v) => v.update(dt, seconds));
  shots.update(world.shots, seconds);
  effects.update(dt);
  environment.update(seconds);
  for (const p of players) updateHud(p, inputs.get(p.device));
  minimap.update(players);
}

function updateHud({ fighter: f, hud }, input) {
  const hearts = '♥'.repeat(Math.max(0, f.hearts)).padEnd(f.stats.hearts, '♡');
  if (hud.hearts.textContent !== hearts) hud.hearts.textContent = hearts;
  hud.lost.hidden = Boolean(input);
  // Announce each place on the way in.
  const place = placeAt(f.x, f.z);
  if (place && place !== hud.placeName) {
    hud.placeName = place;
    hud.place.textContent = PLACES[place].name;
    hud.place.hidden = true;
    void hud.place.offsetWidth; // restarts the fade
    hud.place.hidden = false;
  }
  if (!debug) return;
  const n = (v) => v.toFixed(2);
  const state = f.down > 0 ? 'down' : f.stun > 0 ? 'stunned' : f.dash > 0 ? 'dash' : f.gliding ? 'glide' : f.attackTime >= 0 ? 'attack' : f.blocking ? 'block' : f.grounded ? 'ground' : 'air';
  hud.pre.textContent = [
    input?.name ?? 'no input',
    `stick ${n(input?.x ?? 0)} ${n(input?.y ?? 0)}`,
    `pos ${n(f.x)} ${n(f.y)} ${n(f.z)}`,
    `yaw ${n(f.yaw)}`,
    `state ${state}`,
    `sharpness ${renderer.getPixelRatio().toFixed(2)}`,
  ].join('\n');
}

function draw(dt, time) {
  rects.forEach((r, i) => {
    let camera = idleCamera;
    let focus = players[i]?.fighter;
    if (players.length) {
      players[i].chase.update(dt, r.w / r.h);
      camera = players[i].chase.camera;
    } else {
      const sway = Math.sin(time * 0.0003) * 0.5;
      const aspect = r.w / r.h;
      const back = Math.max(8.2, 13 / aspect); // keeps all four heroes in view
      camera.position.set(sway, 1.9, 9 + back);
      camera.lookAt(0, 1.05, 9);
      focus = { x: 0, y: 0, z: 5 };
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    environment.prepare(camera, focus, dt, (r.h * renderer.getPixelRatio()) / 700);
    // WebGL measures from the bottom left.
    const bottom = innerHeight - r.y - r.h;
    renderer.setViewport(r.x, bottom, r.w, r.h);
    renderer.setScissor(r.x, bottom, r.w, r.h);
    renderer.render(scene, camera);
  });
}

const fullscreenButton = document.querySelector('#fullscreen');
fullscreenButton.hidden = !document.fullscreenEnabled;
fullscreenButton.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
  fullscreenButton.blur(); // so Space and Enter go back to the game
});

// Shows a fault on screen, so that it can be reported instead of looking like a mystery freeze.
addEventListener('error', ({ message, filename, lineno }) => {
  const note = document.querySelector('#fault');
  if (!note.hidden || !message) return;
  note.textContent = `Something broke. Reload to play on. (${message}, ${filename?.split('/').pop()}:${lineno})`;
  note.hidden = false;
});

let last = performance.now();
renderer.setAnimationLoop((time) => {
  const dt = Math.min(0.1, Math.max(0.001, (time - last) / 1000));
  last = time;
  update(dt, time / 1000);
  draw(dt, time);
  adaptSharpness(dt);
});
layout();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((e) => console.warn('Offline mode unavailable:', e));
}
