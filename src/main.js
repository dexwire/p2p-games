import * as THREE from '../vendor/three.module.js';
import { changeHero, createFighter, createWorld, step } from './sim.js';
import { createLand, placeAt, PLACES } from './land.js';
import { createMinimap } from './minimap.js';
import { pollInputs } from './input.js';
import { createChaseCamera, createFighterView, createRenderer, createStage } from './scene.js';
import { HEROES, PLAYER_COLORS } from './heroes.js';
import { splitScreen } from './layout.js';
import { BIOME_SIGNS, createQuests, gather, goalAt, goalOf, payOf, signOf, stepQuests, talkTo, wordsOf } from './quests.js';
import { board, canBoard } from './rides.js';
import { createGuide, createSign } from './guide.js';
import { createPickups } from './pickups.js';
import { createMenu } from './menu.js';
import { rings, stick } from './buttons.js';
import { trailsOf } from './trail.js';
import { BADGES, CHAPTERS, advance, createLessons, learn, lessonOf, loadProgress, openIn, saveProgress, taskOf } from './campaign.js';
import { createVeils } from './veil.js';
import { CHAPTER_SCENES } from './scenes.js';
import { createTheater } from './theater.js';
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
const lock = createSign(scene); // on the balloon, while it can't fly
const veils = createVeils(scene, land);
const audio = createAudio(document.querySelector('#sound'), land);

// The heroes line up behind the title menu.
const lineUp = (i) => createFighter('player', { x: i * 1.7 - 2.55, z: 9 + (i % 2) * 0.25, yaw: Math.PI - 0.22 }, i);
const posers = HEROES.map((_, i) => lineUp(i));
const lineup = posers.map((f, i) => createFighterView(f, i, scene, land));
// They are also the actors in the scenes of the adventure.
const theater = createTheater(document.querySelector('#scene'), { land, scene, effects, shots, audio, heroes: posers.map((fighter, i) => ({ fighter, view: lineup[i] })), extras: villagers });
const players = []; // sorted by slot: { slot: 0 to 3, which gives the colour and the wallet, device, fighter, chase, hud, wallet, shop, guide, outfit: what the hero wears now, looks: the heroes built so far }
const idleCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

const hudRoot = document.querySelector('#hud');
const benched = []; // players who left, by slot. They keep what was built for them, for when they come back.
const joinHint = document.querySelector('#join-hint');
joinHint.innerHTML = `${rings('jump')} ➕🎮`;

function createHud() {
  const el = document.createElement('div');
  el.className = 'view';
  el.innerHTML = `<div class="tag"><b></b><span class="hearts"></span><span class="gold"></span></div><div class="quests"></div><p class="talk" hidden>${rings('attack')} <span></span></p><p class="place" hidden></p><p class="moves"></p><p class="lesson" hidden></p><p class="barred" hidden>🔒</p><p class="lost" hidden>🎮 Controller lost. Turn it on and press ${rings('jump')}</p><pre hidden></pre>`;
  el.querySelector('pre').hidden = !debug;
  hudRoot.append(el);
  return { el, name: el.querySelector('b'), hearts: el.querySelector('.hearts'), lost: el.querySelector('.lost'), pre: el.querySelector('pre'), moves: el.querySelector('.moves'), place: el.querySelector('.place'), placeName: 'village', gold: el.querySelector('.gold'), quests: el.querySelector('.quests'), talk: el.querySelector('.talk'), lesson: el.querySelector('.lesson'), barred: el.querySelector('.barred') };
}

function showHero({ fighter, hud, slot }) {
  hud.el.style.setProperty('--player', PLAYER_COLORS[slot]);
  hud.name.textContent = `P${slot + 1} ${HEROES[fighter.hero].name}`;
  // What this hero can do, for a few seconds.
  const fresh = hud.moves.cloneNode();
  fresh.innerHTML = HEROES[fighter.hero].moves.map((move) => `<span>${move}</span>`).join('');
  hud.moves.replaceWith(fresh); // a new element starts its fade again
  hud.moves = fresh;
}

function swapHero(player) {
  const { fighter } = player;
  if (fighter.down > 0 || heroOfAll() !== null) return;
  becomeHero(player, (fighter.hero + 1) % HEROES.length);
  player.favourite = fighter.hero;
}

function becomeHero(player, hero) {
  const { fighter } = player;
  if (fighter.hero === hero) return;
  changeHero(fighter, hero, world.events);
  const at = world.fighters.indexOf(fighter);
  views[at].remove();
  // Built once and kept, so switching back and forth does not fill up memory.
  views[at] = player.looks[fighter.hero] ??= createFighterView(fighter, player.slot, scene, land);
  views[at].show();
  views[at].wear(player.outfit);
  showHero(player);
}

// ---------------------------------------------------------------- The adventure

// What the players are in the middle of. tale: null in free play, or { chapter, step }.
let tale = null;
let turning = 0; // seconds until the next chapter card
let arrived = false; // someone reached the owls, which ends the adventure
let practice = null; // the calm monster of the first lessons: its fighter
const saved = loadProgress();

/** The hero that everyone has to play now, or null for a free choice. */
const heroOfAll = () => (tale ? CHAPTERS[tale.chapter].hero : null);

const startOf = (slot) => {
  const start = tale && CHAPTERS[tale.chapter].start;
  if (!start) return land.spawns[slot];
  // Side by side
  const side = (slot - 1.5) * 1.7;
  const x = start.x + Math.cos(start.yaw) * side, z = start.z - Math.sin(start.yaw) * side;
  return { x, y: land.height(x, z, start.under), z, yaw: start.yaw };
};

const keep = () => saveProgress(Object.assign(saved, tale));

// Opens and closes the sections, and brings the quests that belong to it.
function setUp() {
  land.gates.set(tale && openIn(tale.chapter));
  minimap.shade(land.gates);
  const tasks = tale ? CHAPTERS[tale.chapter].tasks : null;
  quests.splice(0, quests.length, ...(!tale ? createQuests() : tasks.length ? [taskOf(tale)] : []));
  villagerViews.forEach((v) => v.say(null));
  signs.forEach((sign, i) => sign.update(villagers[i], null, 0));
  const spot = tale && tale.step === 0 && CHAPTERS[tale.chapter].practice;
  if (practice) {
    const at = world.fighters.indexOf(practice);
    world.fighters.splice(at, 1);
    views.splice(at, 1)[0].remove();
    practice = null;
  }
  if (spot) {
    practice = createFighter('rock', { ...spot, y: land.height(spot.x, spot.z) });
    world.fighters.push(practice);
    views.push(createFighterView(practice, 0, scene, land));
  }
}

function beginLessons(player) {
  player.lessons = createLessons(tale && tale.step === 0 ? CHAPTERS[tale.chapter].lessons : []);
}

// A short film without the players, and then what comes next. begin: opens the new part of the map, somewhere in the middle.
function showScene(name, begin, done) {
  const theirs = players.map((p) => views[world.fighters.indexOf(p.fighter)]);
  theirs.forEach((v) => v.remove());
  hudRoot.hidden = true;
  theater.show(name, begin, () => {
    theirs.forEach((v) => v.show());
    hudRoot.hidden = false;
    settle = 30;
    done();
  });
}

function showCard() {
  const { hero, signs: news, picture } = CHAPTERS[tale.chapter];
  const badges = BADGES.map((sign, i) => `<b class="${i < tale.chapter ? 'won' : i === tale.chapter ? 'now' : ''}">${i > tale.chapter ? '🔒' : sign}</b>`).join('');
  menu.open('chapter', {
    heading: hero === null ? '🔓' : HEROES[hero].name,
    body: `<figure class="scene"><img src="./pictures/${picture}.webp" alt="" width="480" height="300"><figcaption>🔓 ${news}</figcaption></figure><p class="badges">${badges}</p>`,
  });
}

function nextChapter() {
  audio.ui('ready');
  if (arrived) { // up on the island: that was all
    tale = null;
    saveProgress(Object.assign(saved, { chapter: 0, step: 0, done: true }));
    menu.prefer(1);
    showScene('ending', setUp, () => menu.open('chapter', { heading: '🎉 🏆 🎉', body: `<figure class="scene"><img src="./pictures/swap.webp" alt="" width="480" height="300"><figcaption>🌈 🗺️ 🔓</figcaption></figure><p class="badges">${BADGES.map((b) => `<b class="won">${b}</b>`).join('')}</p>` }));
    return;
  }
  const { hero, start } = CHAPTERS[tale.chapter];
  for (const player of players) {
    if (player.shop.open) player.shop.close();
    if (hero !== null) becomeHero(player, hero);
    if (start) place(player);
    beginLessons(player);
  }
  const film = CHAPTER_SCENES[tale.chapter];
  if (film) showScene(film, setUp, showCard);
  else {
    setUp();
    showCard();
  }
}

// Counts what the players learn, and notices the end of a chapter.
function followTale(dt) {
  if (!tale) return;
  for (const player of players) {
    const { fighter, lessons } = player;
    if (learn(lessons, fighter, world.events, dt)) audio.ui(lessonOf(lessons) ? 'pickup' : 'ready');
  }
  if (CHAPTERS[tale.chapter].tasks.length === 0 && turning === 0 && players.some(({ fighter: f }) => land.aloft(f.x, f.y, f.z) && f.grounded && !f.ride)) {
    turning = 1.5;
    arrived = true;
  }
  if (turning === 0) return;
  turning = Math.max(0, turning - dt);
  if (turning === 0) nextChapter();
}

// Where the arrow of a player leads.
function goalFor({ fighter: f, shop, lessons }) {
  if (shop.open || f.ride || turning > 0) return null;
  const lesson = lessonOf(lessons);
  if (lesson) return lesson.on === 'hit' && practice?.down === 0 ? goalAt(f, { x: practice.x, y: practice.y, z: practice.z }, land) : null;
  if (tale && !CHAPTERS[tale.chapter].tasks.length) return land.aloft(f.x, f.y, f.z) ? null : goalAt(f, { ...land.ways.middle, y: land.ways.whirl[1].y }, land);
  return goalOf(quests, f, world.fighters, land);
}

function showLesson({ hud, lessons }) {
  const lesson = lessonOf(lessons);
  hud.lesson.hidden = !lesson;
  hud.el.classList.toggle('learning', lesson !== null);
  if (!lesson) return;
  const dots = lesson.dots ?? lesson.need, full = Math.floor((lessons.done / lesson.need) * dots + 1e-6);
  const key = `${lessons.at} ${full}`;
  if (hud.lesson.dataset.key === key && hud.lesson.dataset.sign === lesson.sign) return;
  Object.assign(hud.lesson.dataset, { key, sign: lesson.sign });
  const button = lesson.button === 'stick' ? stick('all') : rings(lesson.button);
  // In the air first, then the button
  const before = lesson.flying ? `<span class="press twice">${rings('jump')}</span>` : '';
  hud.lesson.innerHTML = `${before}<span class="press${lesson.hold ? ' hold' : lesson.twice ? ' twice' : lesson.button === 'stick' ? '' : ' tap'}">${button}</span><span class="sign">${lesson.sign}</span><span class="dots">${Array.from({ length: dots }, (_, i) => `<i class="${i < full ? 'full' : ''}"></i>`).join('')}</span>`;
}

function place(player) {
  const { fighter, slot } = player;
  Object.assign(fighter, createFighter('player', startOf(slot), fighter.hero), { player: slot, quest: null });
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
  fighter.hero = heroOfAll() ?? player.favourite;
  place(player);
  beginLessons(player);
  Object.assign(player, { device, held: true, leaving: true }); // whatever is still pressed belongs to the menu
  world.fighters.push(fighter);
  const view = (player.looks[fighter.hero] ??= createFighterView(fighter, slot, scene, land));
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
    lineup.forEach((v, i) => {
      Object.assign(posers[i], lineUp(i));
      v.show();
    });
    menu.open('title');
  }
  layout();
}

function createPlayer(slot) {
  const fighter = createFighter('player', land.spawns[slot], slot);
  fighter.player = slot;
  const wallet = walletOf(slot);
  const chase = createChaseCamera(fighter, land);
  const hud = createHud();
  const player = { slot, looks: {}, favourite: slot, lessons: createLessons([]), device: null, fighter, chase, hud, wallet, outfit: wallet.wearing, walked: 0, held: false, leaving: false, guide: createGuide(slot, chase.camera, scene, land) };
  player.dress = (wearing) => {
    player.outfit = wearing;
    views[world.fighters.indexOf(fighter)].wear(wearing);
  };
  player.shop = createShop(hud.el, wallet, player.dress, (sound) => audio.ui(sound));
  return player;
}

// From the title into the game
function begin(device) {
  turning = 0;
  arrived = false;
  setUp();
  // With a mouse or a finger, the first controller gets to play, or else the keyboard.
  const inputs = pollInputs();
  join(device ?? inputs.keys().next().value, inputs);
}

const menu = createMenu(document.querySelector('#menu'), {
  adventure(device) {
    tale = { chapter: saved.chapter, step: saved.step };
    begin(device);
    if (tale.step > 0 || !CHAPTER_SCENES[tale.chapter]) {
      showCard();
      return;
    }
    menu.close();
    const chapter = () => showScene(CHAPTER_SCENES[tale.chapter], setUp, showCard);
    if (tale.chapter > 0) {
      land.gates.set(openIn(tale.chapter - 1)); // it opens during the scene
      chapter();
    } else {
      land.gates.set(null);
      showScene('opening', setUp, chapter);
    }
  },
  go() {
    for (const p of players) p.held = p.leaving = true;
    menu.close();
  },
  start(device) {
    tale = null;
    begin(device);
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
}, (name) => audio.ui(name), { first: saved.done ? 1 : 0 }); // the first time, the adventure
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
    if (turning === 0 && (quest.state === 'open' || quest.state === 'ready')) offer(villagers[quest.giver], { quest });
  }
  if (land.gates.has('town')) offer(shopkeeper, { shop: true });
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
  if (!tale) return;
  if (advance(tale)) turning = 2.2; // time to see the gold
  else setUp();
  keep();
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
  if (theater.playing) {
    theater.update(inputs, dt, seconds);
    views.forEach((v, i) => { if (world.fighters[i].kind !== 'player') v.update(dt, seconds); });
    effects.update(dt);
    environment.update(seconds, world.balloon);
    veils.update(dt, seconds, true);
    return;
  }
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
  followTale(dt);
  if (menu.page && players.length) { // a chapter card came up
    world.events.length = 0;
    return;
  }
  pickups.update(quests, seconds);
  for (const event of world.events) {
    effects.play(event);
    audio.play(event);
    if (event.type === 'slam' || event.type === 'boom' || event.type === 'storm' || event.type === 'nova') players.forEach((p) => p.chase.bump(event.x, event.z));
    if (event.type === 'hit' || event.type === 'block' || event.type === 'blaze' || (event.type === 'finisher' && event.fighter.hero < 2)) {
      for (const p of players) {
        if (event.type === 'hit' && event.by === p.fighter) p.chase.impact((event.close ? 0.3 : 0.12) * event.hurts);
        else if (event.fighter === p.fighter) p.chase.impact(event.type === 'block' ? 0.8 : 0.35);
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
  for (const f of world.fighters) if (f.fire) effects.flames(f, dt);
  effects.update(dt);
  environment.update(seconds, world.balloon);
  const [whirl] = land.ways.whirl;
  const flying = land.gates.has('sky');
  const marks = flying ? [{ x: whirl.x, z: whirl.z, sign: '🌪️' }, { x: world.balloon.x, z: world.balloon.z, sign: '🎈' }] : [];
  lock.update(world.balloon, flying ? null : '🔒', seconds, 4.6);
  veils.update(dt, seconds);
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
    showLesson(p);
    p.guide.update(p.fighter, goalFor(p), dt, seconds);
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
  const list = quests.filter((q) => q.state === 'active' || q.state === 'ready' || (q.once && q.state === 'open')).sort((a, b) => (b === f.quest) - (a === f.quest))
    .map((q) => (q.state === 'ready' ? `${BIOME_SIGNS[q.biome]} ${signOf(q)} ✅ 💰` : q.state === 'open' ? '👉 ❗' : `${BIOME_SIGNS[q.biome]} ${signOf(q)} ${q.done}/${q.need}`));
  if (hud.quests.dataset.list !== list.join()) {
    hud.quests.dataset.list = list.join();
    hud.quests.replaceChildren(...list.map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  }
  const hearts = '♥'.repeat(Math.max(0, f.hearts)).padEnd(f.stats.hearts, '♡');
  if (hud.hearts.textContent !== hearts) hud.hearts.textContent = hearts;
  hud.lost.hidden = Boolean(input);
  hud.barred.hidden = f.barred === 0;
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
  const state = f.down > 0 ? 'down' : f.stun > 0 ? 'stunned' : f.dash > 0 ? 'dash' : f.spin > 0 ? 'spin' : f.gliding ? 'glide' : f.attackTime >= 0 ? 'attack' : f.blocking ? 'block' : f.grounded ? 'ground' : 'air';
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
  if (theater.playing) {
    const { camera, focus } = theater;
    theater.frame(innerWidth / innerHeight);
    views.forEach((v, i) => {
      const f = world.fighters[i];
      // Nobody stands in front of the camera.
      if (Math.hypot(f.x - camera.position.x, f.z - camera.position.z) < 3.8) v.hide();
      else v.cull(camera, focus);
    });
    environment.prepare(camera, focus, focus.cut ? 100 : dt, (innerHeight * renderer.getPixelRatio()) / 700);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
    renderer.setScissor(0, 0, innerWidth, innerHeight);
    renderer.render(scene, camera);
    return;
  }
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
