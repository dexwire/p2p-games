import * as THREE from '../vendor/three.module.js';
import { createFighter, createWorld, PLAYER_SPAWNS, step, TUNING } from './sim.js';
import { pollInputs } from './input.js';
import { createChaseCamera, createFighterView, createScene, PLAYER_COLORS } from './scene.js';
import { splitScreen } from './layout.js';

const MAX_PLAYERS = PLAYER_SPAWNS.length;
const debug = new URLSearchParams(location.search).has('debug');

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#game'), antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // drawn once per frame, not once per player
renderer.setScissorTest(true);

const scene = createScene();
const world = createWorld();
const views = world.fighters.map((f) => createFighterView(f, f.kind === 'bonker' ? '#e76f51' : '#c9b79c', scene));
const players = []; // { device, fighter, chase, hud }
const idleCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 150);

const hudRoot = document.querySelector('#hud');
const title = document.querySelector('#title');
const joinHint = document.querySelector('#join-hint');

function createHud(index) {
  const el = document.createElement('div');
  el.className = 'view';
  el.style.setProperty('--player', PLAYER_COLORS[index]);
  el.innerHTML = '<div class="tag"><b></b><span class="hearts"></span></div><p class="lost" hidden>Controller lost. Turn it on and press A.</p><pre hidden></pre>';
  el.querySelector('b').textContent = `P${index + 1}`;
  el.querySelector('pre').hidden = !debug;
  hudRoot.append(el);
  return { el, hearts: el.querySelector('.hearts'), lost: el.querySelector('.lost'), pre: el.querySelector('pre') };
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
  const fighter = createFighter('player', PLAYER_SPAWNS[index]);
  world.fighters.push(fighter);
  views.push(createFighterView(fighter, PLAYER_COLORS[index], scene));
  players.push({ device, fighter, chase: createChaseCamera(fighter), hud: createHud(index) });
  title.hidden = true;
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

let rects = [];
function layout() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, players.length > 2 ? 1.25 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  rects = splitScreen(players.length, innerWidth, innerHeight);
  players.forEach(({ hud }, i) => {
    const r = rects[i];
    Object.assign(hud.el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  });
  joinHint.hidden = players.length === 0 || players.length >= MAX_PLAYERS;
}
addEventListener('resize', layout);

function update(dt) {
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

  // Small steps keep movement the same on slow and fast screens.
  const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < steps; i++) {
    step(world, byFighter, dt / steps);
    if (i === 0) for (const [f, s] of byFighter) byFighter.set(f, { ...s, jump: false, attack: false });
  }

  views.forEach((v) => v.update(dt));
  for (const p of players) updateHud(p, inputs.get(p.device));
}

function updateHud({ fighter: f, hud }, input) {
  const hearts = '♥'.repeat(Math.max(0, f.hearts)).padEnd(TUNING.maxHearts, '♡');
  if (hud.hearts.textContent !== hearts) hud.hearts.textContent = hearts;
  hud.lost.hidden = Boolean(input);
  if (!debug) return;
  const n = (v) => v.toFixed(2);
  const state = f.down > 0 ? 'down' : f.stun > 0 ? 'stunned' : f.attackTime >= 0 ? 'attack' : f.blocking ? 'block' : f.grounded ? 'ground' : 'air';
  hud.pre.textContent = [
    input?.name ?? 'no input',
    `stick ${n(input?.x ?? 0)} ${n(input?.y ?? 0)}`,
    `pos ${n(f.x)} ${n(f.y)} ${n(f.z)}`,
    `yaw ${n(f.yaw)}`,
    `state ${state}`,
  ].join('\n');
}

function draw(dt, time) {
  renderer.shadowMap.needsUpdate = true;
  rects.forEach((r, i) => {
    let camera = idleCamera;
    if (players.length) {
      players[i].chase.update(dt, r.w / r.h);
      camera = players[i].chase.camera;
    } else {
      const a = time * 0.0001;
      camera.position.set(Math.sin(a) * 27, 14, Math.cos(a) * 27);
      camera.lookAt(0, 0, 0);
      camera.aspect = r.w / r.h;
      camera.updateProjectionMatrix();
    }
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

let last = performance.now();
renderer.setAnimationLoop((time) => {
  const dt = Math.min(0.1, Math.max(0.001, (time - last) / 1000));
  last = time;
  update(dt);
  draw(dt, time);
});
layout();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((e) => console.warn('Offline mode unavailable:', e));
}
