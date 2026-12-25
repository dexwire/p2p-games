import * as THREE from '../vendor/three.module.js';
import { changeHero, createFighter, createWorld, step } from './sim.js';
import { createLand, placeAt, PLACES } from './land.js';
import { createMinimap } from './minimap.js';
import { pollInputs } from './input.js';
import { createChaseCamera, createFighterView, createRenderer, createStage } from './scene.js';
import { HEROES, PLAYER_COLORS } from './heroes.js';
import { splitScreen } from './layout.js';
import { BIOME_SIGNS, createQuests, gather, goalOf, payOf, signOf, stepQuests, talkTo, wordsOf } from './quests.js';
import { board, canBoard } from './rides.js';
import { createGuide, createSign } from './guide.js';
import { createPickups } from './pickups.js';
import { createMenu } from './menu.js';
import { rings } from './buttons.js';
import { trailsOf } from './trail.js';
import { createShop } from './shop.js';
import { saveWallets, walletOf } from './wallet.js';
import { createAudio } from './audio.js';

const land = createLand();
trailsOf(land); // takes a moment, so better now than in the middle of the game
const MAX_PLAYERS = land.spawns.length;
const debug = new URLSearchParams(location.search).has('debug');

const renderer = createRenderer(document.querySelector('#game'));
const { scene, environment, effects, shots } = createStage(renderer, land);
const world = createWorld(land);
const minimap = createMinimap(document.querySelector('#map'), environment.survey, land.caves, land.radius + 4);
const views = world.fighters.map((f, i) => createFighterView(f, i, scene, land));

const villagers = world.fighters.filter((f) => f.kind === 'villager');
const villagerViews = villagers.map((f) => views[world.fighters.indexOf(f)]);
const shopkeeper = villagers.find((f) => f.spawn.stays);
const quests = createQuests();
const pickups = createPickups(scene, land);
const signs = villagers.map(() => createSign(scene));
const audio = createAudio(document.querySelector('#sound'), land);

// The heroes line up behind the title menu.
const lineup = HEROES.map((_, i) => createFighterView(createFighter('player', { x: i * 1.7 - 2.55, z: 9 + (i % 2) * 0.25, yaw: Math.PI - 0.22 }, i), i, scene));
const players = []; // sorted by slot: { slot: 0 to 3, which gives the colour and the wallet, device, fighter, chase, hud, wallet, shop, guide, outfit: what the hero wears now, looks: the heroes built so far }
const idleCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

const hudRoot = document.querySelector('#hud');
const benched = []; // players who left, by slot. They keep what was built for them, for when they come back.
const joinHint = document.querySelector('#join-hint');
joinHint.innerHTML = `${rings('jump')} ➕🎮`;

function createHud() {
  const el = document.createElement('div');
  el.className = 'view';
  el.innerHTML = `<div class="tag"><b></b><span class="hearts"></span><span class="gold"></span></div><div class="quests"></div><p class="talk" hidden>${rings('attack')} <span></span></p><p class="place" hidden></p><p class="moves"></p><p class="lost" hidden>🎮 Controller lost. Turn it on and press ${rings('jump')}</p><pre hidden></pre>`;
  el.querySelector('pre').hidden = !debug;
  hudRoot.append(el);
  return { el, name: el.querySelector('b'), hearts: el.querySelector('.hearts'), lost: el.querySelector('.lost'), pre: el.querySelector('pre'), moves: el.querySelector('.moves'), place: el.querySelector('.place'), placeName: 'village', gold: el.querySelector('.gold'), quests: el.querySelector('.quests'), talk: el.querySelector('.talk') };
}

function showHero({ fighter, hud, slot }) {
  hud.el.style.setProperty('--player', PLAYER_COLORS[slot]);
  hud.name.textContent = `P${slot + 1} ${HEROES[fighter.hero].name}`;
  // What the buttons do for this hero, for a few seconds.
  const [a, x, b] = HEROES[fighter.hero].moves;
  const fresh = hud.moves.cloneNode();
  fresh.innerHTML = `${rings('jump')} ${a} ${rings('attack')} ${x} ${rings('block')} ${b}`;
  hud.moves.replaceWith(fresh); // a new element starts its fade again
  hud.moves = fresh;
}

function swapHero(player) {
  const { fighter } = player;
  if (fighter.down > 0) return;
  changeHero(fighter, (fighter.hero + 1) % HEROES.length, world.events);
  const at = world.fighters.indexOf(fighter);
  views[at].remove();
  // Built once and kept, so switching back and forth does not fill up memory.
  views[at] = player.looks[fighter.hero] ??= createFighterView(fighter, player.slot, scene, land);
  views[at].show();
  views[at].wear(player.outfit);
  showHero(player);
}

function join(device, inputs) {
  // A controller that comes back under a new number takes over the player it left.
  const abandoned = players.find((p) => !inputs.has(p.device));
  if (abandoned) {
    abandoned.device = device;
    return;
  }
  if (players.length >= MAX_PLAYERS) return;
  const slot = land.spawns.findIndex((_, i) => players.every((p) => p.slot !== i));
  const player = benched[slot] ?? createPlayer(slot);
  const { fighter } = player;
  // Everyone sets off from the well.
  Object.assign(fighter, createFighter('player', land.spawns[slot], fighter.hero), { player: slot, quest: null });
  Object.assign(player, { device, held: true, leaving: true }); // whatever is still pressed belongs to the menu
  world.fighters.push(fighter);
  const view = player.looks[fighter.hero];
  views.push(view);
  view.show();
  players.push(player);
  players.sort((a, b) => a.slot - b.slot);
  player.dress(player.wallet.wearing);
  showHero(player);
  lineup.forEach((v) => v.remove());
  layout();
  keepScreenAwake();
}

// Takes a player out of the game. The others play on; without any, it is back to the title.
function leave(player) {
  const { fighter } = player;
  if (player.shop.open) player.shop.close();
  player.guide.update(fighter, null, 0, 0);
  const at = world.fighters.indexOf(fighter);
  world.fighters.splice(at, 1);
  views.splice(at, 1)[0].remove();
  for (const f of world.fighters) if (f.taunter === fighter) f.taunter = null;
  players.splice(players.indexOf(player), 1);
  benched[player.slot] = player;
  player.hud.el.remove();
  if (!players.length) {
    lineup.forEach((v) => v.show());
    menu.open('title');
  }
  layout();
}

function createPlayer(slot) {
  const fighter = createFighter('player', land.spawns[slot], slot);
  fighter.player = slot;
  const view = createFighterView(fighter, slot, scene, land);
  const wallet = walletOf(slot);
  const chase = createChaseCamera(fighter, land);
  const hud = createHud();
  const player = { slot, looks: { [fighter.hero]: view }, device: null, fighter, chase, hud, wallet, outfit: wallet.wearing, walked: 0, held: false, leaving: false, guide: createGuide(slot, chase.camera, scene, land) };
  player.dress = (wearing) => {
    player.outfit = wearing;
    views[world.fighters.indexOf(fighter)].wear(wearing);
  };
  player.shop = createShop(hud.el, wallet, player.dress, (sound) => audio.ui(sound));
  return player;
}

const menu = createMenu(document.querySelector('#menu'), {
  start(device) {
    // With a mouse or a finger, the first controller gets to play, or else the keyboard.
    const inputs = pollInputs();
    join(device ?? inputs.keys().next().value, inputs);
    menu.close();
  },
  resume() {
    // The press that closes the menu should not start a special move.
    for (const p of players) p.held = p.leaving = true;
    menu.close();
  },
  leave(_, { player }) {
    menu.close();
    leave(player);
    for (const p of players) p.held = p.leaving = true;
  },
  menu() {
    menu.close();
    for (const p of [...players]) leave(p);
  },
  quit() {
    if (document.fullscreenElement) document.exitFullscreen();
    menu.open('bye');
    window.close(); // works in the installed app. A browser tab stays, with a goodbye.
  },
}, (name) => audio.ui(name));
menu.open('title');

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
    if (hudRoot.children[i] !== hud.el) hudRoot.insertBefore(hud.el, hudRoot.children[i]); // in the order of the views
    Object.assign(hud.el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  });
  document.body.dataset.players = players.length;
  joinHint.hidden = players.length === 0 || players.length >= MAX_PLAYERS;
}
addEventListener('resize', layout);

// What this player can do here with the left button: { villager, quest }, { villager, shop } or { ride }. Null if there is nothing.
function businessOf({ fighter: f }) {
  if (f.down > 0 || f.ride) return null;
  let found = null;
  let best = shopkeeper.stats.hears;
  const offer = (villager, what) => {
    const dist = Math.hypot(villager.x - f.x, villager.z - f.z);
    if (dist > best || Math.abs(villager.y - f.y) > 2) return;
    best = dist;
    found = { villager, ...what };
  };
  for (const quest of quests) {
    if (quest.state === 'open' || quest.state === 'ready') offer(villagers[quest.giver], { quest });
  }
  offer(shopkeeper, { shop: true });
  if (canBoard(world, f)) offer(world.balloon, { ride: true });
  return found;
}

function doBusiness(player, { villager, quest, ride }) {
  if (ride) {
    board(world, player.fighter);
    return;
  }
  if (!quest) {
    player.shop.enter();
    return;
  }
  const pay = payOf(quest);
  const result = talkTo(quest);
  player.fighter.quest = result === 'accept' ? quest : null;
  audio.ui(result);
  if (result !== 'pay') return;
  effects.pay(villager);
  // Everyone gets the full amount, so nobody has to fight over it.
  for (const p of players) {
    p.wallet.gold += pay;
    p.hud.gold.classList.remove('up');
    void p.hud.gold.offsetWidth; // restarts the bounce
    p.hud.gold.classList.add('up');
  }
  saveWallets();
}

const STILL = { x: 0, y: 0, jump: false, attack: false, block: false, swap: false };
function visitVillage(player, state, dt) {
  const { fighter, shop, hud, chase } = player;
  const wasOpen = shop.open;
  if (wasOpen && fighter.down > 0) shop.close();
  else if (wasOpen) shop.update(state, state.block && !player.held, dt);
  player.held = state.block;
  chase.face(shop.open);
  const business = shop.open ? null : businessOf(player);
  hud.talk.hidden = !business;
  if (business) {
    const sign = business.ride ? '🎈' : business.shop ? '🛍️' : business.quest.state === 'ready' ? '💰' : '💬';
    if (hud.talk.lastChild.textContent !== sign) hud.talk.lastChild.textContent = sign;
  }
  // The hero stands still in the shop, and until B is let go after leaving, so that it does not start a special move.
  if (wasOpen || shop.open) player.leaving = true;
  else if (!state.block) player.leaving = false;
  if (shop.open) return STILL;
  if (player.leaving) return { ...state, jump: false, attack: false, block: false };
  if (business && state.attack) {
    doBusiness(player, business);
    return { ...state, attack: false };
  }
  return state;
}

function update(dt, seconds) {
  const inputs = pollInputs();
  const inMenu = menu.page !== null;
  if (inMenu) menu.update(inputs, dt);
  else {
    const who = players.find((p) => inputs.get(p.device)?.start);
    if (who) menu.pause({ player: who, device: who.device, color: PLAYER_COLORS[who.slot], name: `P${who.slot + 1} ${HEROES[who.fighter.hero].name}` }, inputs);
  }
  if (menu.page && players.length) {
    // Everything holds still behind the pause menu, but the wind.
    environment.update(seconds, world.balloon);
    audio.update(dt, players.map((p) => p.fighter), world);
    return;
  }
  const used = new Set(players.map((p) => p.device));
  const joinedNow = new Set();
  for (const [device, state] of inputs) {
    if (!inMenu && (state.jump || state.start) && !used.has(device)) {
      join(device, inputs);
      joinedNow.add(device); // the press that joins should not also jump, or open the menu
    }
  }

  const byFighter = new Map();
  for (const p of players) {
    const state = inputs.get(p.device);
    if (state && !joinedNow.has(p.device)) byFighter.set(p.fighter, state);
  }

  players.forEach((p) => { if (byFighter.get(p.fighter)?.swap) swapHero(p); });

  players.forEach((p) => {
    const state = byFighter.get(p.fighter);
    if (state) byFighter.set(p.fighter, visitVillage(p, state, dt));
  });

  // slow counts real seconds.
  slow = Math.max(0, slow - dt);
  if (slow > 0) dt *= 0.28;

  // Small steps keep movement the same on slow and fast screens.
  const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < steps; i++) {
    step(world, byFighter, dt / steps);
    if (i === 0) for (const [f, s] of byFighter) byFighter.set(f, { ...s, jump: false, attack: false });
  }

  for (const _ of stepQuests(quests, world.events, dt)) audio.ui('ready');
  for (const item of gather(quests, players.map((p) => p.fighter), land)) {
    effects.pay(item);
    audio.ui(item.quest.state === 'ready' ? 'ready' : 'pickup');
  }
  pickups.update(quests, seconds);
  for (const event of world.events) {
    effects.play(event);
    audio.play(event);
    if (event.type === 'slam' || event.type === 'boom') players.forEach((p) => p.chase.bump(event.x, event.z));
    if (event.type === 'hit' || event.type === 'block' || (event.type === 'finisher' && event.fighter.hero < 2)) {
      for (const p of players) {
        if (event.type === 'hit' && event.by === p.fighter) p.chase.impact((event.close ? 0.3 : 0.12) * event.hurts);
        else if (event.fighter === p.fighter) p.chase.impact(event.type === 'finisher' ? 0.35 : 0.8);
      }
    }
    // The last blow plays out in slow motion, unless that would hold up other players.
    if (event.type === 'down' && event.kind === 'rock' && players.length === 1 && Math.hypot(event.x - players[0].fighter.x, event.z - players[0].fighter.z) < 9) slow = 0.45;
  }
  world.events.length = 0;

  views.forEach((v, i) => {
    const f = world.fighters[i];
    v.update(dt, seconds, players.length ? Math.min(...players.map((p) => Math.hypot(p.fighter.x - f.x, p.fighter.z - f.z))) : 0);
  });
  if (!players.length) lineup.forEach((v) => v.update(dt, seconds));
  shots.update(world.shots, seconds);
  effects.update(dt);
  environment.update(seconds, world.balloon);
  const [whirl] = land.ways.whirl;
  const marks = [{ x: whirl.x, z: whirl.z, sign: '🌪️' }, { x: world.balloon.x, z: world.balloon.z, sign: '🎈' }];
  signs[villagers.indexOf(shopkeeper)].update(shopkeeper, '🛍️', seconds, villagerViews[villagers.indexOf(shopkeeper)].tall);
  for (const quest of quests) {
    const giver = villagers[quest.giver];
    const sign = quest.state === 'open' ? '❗' : quest.state === 'ready' ? '💰' : null;
    signs[quest.giver].update(giver, sign, seconds, villagerViews[quest.giver].tall);
    villagerViews[quest.giver].say(wordsOf(quest));
    if (sign) marks.push({ x: giver.x, z: giver.z, sign });
    if (quest.state !== 'active') continue;
    quest.items?.forEach((item) => marks.push({ x: item.x, z: item.z, sign: signOf(quest) }));
    if (!quest.thing) for (const f of world.fighters) if (f.biome === quest.biome && f.down === 0) marks.push({ x: f.x, z: f.z, sign: '🗿' });
  }
  minimap.update(players, marks);
  for (const p of players) {
    updateHud(p, inputs.get(p.device));
    p.guide.update(p.fighter, p.shop.open || p.fighter.ride ? null : goalOf(quests, p.fighter, world.fighters, land), dt, seconds);
    // The trail follows the distance, not the time.
    p.walked += p.fighter.down > 0 || p.fighter.ride ? 0 : Math.abs(p.fighter.speed) * dt;
    const { trail } = p.outfit;
    if (p.walked > (trail === 'rainbow' ? 0.2 : 0.45)) {
      p.walked = 0;
      if (trail) effects.leave(trail, p.fighter);
    }
  }
  audio.update(dt, players.map((p) => p.fighter), world);
}

function updateHud({ fighter: f, hud, wallet }, input) {
  const gold = `💰 ${wallet.gold}`;
  if (hud.gold.textContent !== gold) hud.gold.textContent = gold;
  // The one the arrow follows comes first.
  const list = quests.filter((q) => q.state === 'active' || q.state === 'ready').sort((a, b) => (b === f.quest) - (a === f.quest))
    .map((q) => (q.state === 'ready' ? `${BIOME_SIGNS[q.biome]} ${signOf(q)} ✅ 💰` : `${BIOME_SIGNS[q.biome]} ${signOf(q)} ${q.done}/${q.need}`));
  if (hud.quests.dataset.list !== list.join()) {
    hud.quests.dataset.list = list.join();
    hud.quests.replaceChildren(...list.map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  }
  const hearts = '♥'.repeat(Math.max(0, f.hearts)).padEnd(f.stats.hearts, '♡');
  if (hud.hearts.textContent !== hearts) hud.hearts.textContent = hearts;
  hud.lost.hidden = Boolean(input);
  // Announce each place on the way in.
  const place = f.ride ? null : land.aloft(f.x, f.y, f.z) ? 'sky' : placeAt(f.x, f.z, land.under(f.x, f.y, f.z) ? land.caves : null);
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
    views.forEach((v) => v.cull(camera, focus));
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

// The browser tells when the game can be put on the home screen or the desktop, like an app.
const installButton = document.querySelector('#install');
let installer = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installer = e;
  installButton.hidden = false;
});
addEventListener('appinstalled', () => { installButton.hidden = true; });
installButton.addEventListener('click', () => {
  installButton.blur();
  installButton.hidden = true; // a prompt can be shown only once
  installer?.prompt();
});

// Shows a fault on screen, so that it can be reported instead of looking like a mystery freeze.
addEventListener('error', ({ message, filename, lineno }) => {
  const note = document.querySelector('#fault');
  if (!note.hidden || !message) return;
  note.textContent = `Something broke. Reload to play on. (${message}, ${filename?.split('/').pop()}:${lineno})`;
  note.hidden = false;
});

let slow = 0;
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
