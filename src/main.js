import { splash, splashShown } from './splash.js'; // first, so that it can tell of faults in the others
import { updateIfWaiting, updateUnless } from './update.js'; // also early, so that a new version can mend a broken one
import * as THREE from '../vendor/three.module.js';
import { changeHero, createFighter, createWorld, step } from './sim.js';
import { createLand, placeAt, PLACES } from './land.js';
import { createMinimap } from './minimap.js';
import { addDevice, pollInputs } from './input.js';
import { createTouch } from './touch.js';
import { createChaseCamera } from './chase.js';
import { createPost } from './post.js';
import { createFighterView, createPainter, createRenderer, createStage } from './scene.js';
import { HEROES, PLAYER_COLORS } from './heroes.js';
import { splitScreen } from './layout.js';
import { signsReady } from './signs.js';
import { BIOME_SIGNS, HEARTS, HUSH, WAVES, createQuests, createSiege, gather, goalAt, goalOf, isFound, isOffered, lookAhead, payOf, settle as settleQuest, signOf, stepQuests, talkTo, wordsOf } from './quests.js';
import { board, canBoard } from './rides.js';
import { ISLE } from './island.js';
import { createGuide, createSign } from './guide.js';
import { createPickups } from './pickups.js';
import { createMenu } from './menu.js';
import { rings, stick } from './buttons.js';
import { trailsOf } from './trail.js';
import { BADGES, CHAPTERS, advance, callDown, canSwitch, createLessons, filmBefore, firstPage, isBegun, isFresh, learn, lessonOf, lessonsNow, loadProgress, playable, openIn, playedBy, saveProgress, taskOf } from './campaign.js';
import { createVeils } from './veil.js';
import { createTheater } from './theater.js';
import { createShop } from './shop.js';
import { createBuilder } from './builder.js';
import { CREATURES, PARTS, STARTER, faceOf, loadBuild, partOf, saveBuild } from './builds.js';
import { isDone, isUnlocked, pictureOf, unlock } from './unlocks.js';
import { BOSS, FINISH, GRAND, SHOPPER, award, beat, bossesBeaten, isBeaten, isWon } from './trophies.js';
import { VALLEY } from './zones.js';
import { createTrophyHall, trophyRow } from './trophyhall.js';
import { saveWallets, walletOf } from './wallet.js';
import { createAudio } from './audio.js';

await Promise.all([splashShown(), signsReady()]);
const land = createLand();
trailsOf(land); // takes a moment, so better now than in the middle of the game
const MAX_PLAYERS = land.spawns.length;
const debug = new URLSearchParams(location.search).has('debug');

const renderer = createRenderer(document.querySelector('#game'));
const { scene, environment, effects, shots, omens } = createStage(renderer, land);
const painter = createPainter(renderer, scene);
const post = createPost(renderer);
const world = createWorld(land);
const minimap = createMinimap(document.querySelector('#map'), environment.survey, land.caves, land.radius + 4);
const views = world.fighters.map((f, i) => createFighterView(f, i, scene, land));

const bosses = world.fighters.filter((f) => f.boss);
const bossViews = bosses.map((f) => views[world.fighters.indexOf(f)]);
const villagers = world.fighters.filter((f) => f.kind === 'villager');
const villagerViews = villagers.map((f) => views[world.fighters.indexOf(f)]);
const sellers = villagers.filter((f) => f.spawn.shop); // each with one kind of goods
const GOODS_SIGNS = { hat: '🎩', face: '👓', trail: '✨' };
const quests = createQuests(Math.random, isDone); // in the adventure, its own quest comes first, and then all others in the open parts of the map
let sides = []; // those others, open or not
const giverZones = land.villagers.map((v) => land.gates.zoneAt(v.x, v.y ?? land.height(v.x, v.z, v.under), v.z));
const pickups = createPickups(scene, land);
const signs = villagers.map(() => createSign(scene));
const mirrorSign = createSign(scene);
const lock = createSign(scene); // on the balloon, while it can't fly
const trophyHall = createTrophyHall(scene, land.trophies, HEARTS);
const heartSign = createSign(scene); // over a friend who waits to be found
const veils = createVeils(scene, land);
const audio = createAudio(document.querySelector('#sound'), land);

// The heroes line up behind the title menu.
const lineUp = (i) => createFighter('player', { x: i * 1.7 - 2.55, z: 9 + (i % 2) * 0.25, yaw: Math.PI - 0.22 }, i);
const posers = HEROES.map((_, i) => lineUp(i));
const lineup = posers.map((f, i) => createFighterView(f, i, scene, land));
// They are also the actors in the scenes of the adventure.
const theater = createTheater(document.querySelector('#scene'), { land, scene, effects, shots, audio, heroes: posers.map((fighter, i) => ({ fighter, view: lineup[i] })), extras: villagers, gild: () => trophyHall.polish() });
const players = []; // sorted by slot: { slot: 0 to 3, which gives the colour and the wallet, device, fighter, chase, hud, wallet, shop, guide, outfit: what the hero wears now, looks: the heroes built so far, builder, own: the character from the castle, or null }
const idleCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

const hudRoot = document.querySelector('#hud');
const benched = []; // players who left, by slot. They keep what was built for them, for when they come back.
const joinHint = document.querySelector('#join-hint');
const TOUCH = 'touch'; // the device of a player who plays with their fingers. There is only ever one, and nobody beside them.
const touch = createTouch(document.querySelector('#touch'));
addDevice(TOUCH, touch.read);
joinHint.innerHTML = `${rings('jump')} ➕🎮`;

function createHud() {
  const el = document.createElement('div');
  el.className = 'view';
  el.innerHTML = `<div class="tag"><b></b><span class="hearts"></span><span class="gold"></span></div><div class="quests"></div><p class="talk" hidden>${rings('attack')} <span></span></p><p class="place" hidden></p><p class="prize" hidden></p><p class="moves"></p><p class="lesson" hidden></p><p class="barred" hidden>🔒</p><p class="boss" hidden><b></b><i><s></s></i></p><p class="lost" hidden>🎮 Controller lost. Turn it on and press ${rings('jump')}<span class="or-touch">, or touch the screen</span></p><pre hidden></pre>`;
  el.querySelector('pre').hidden = !debug;
  hudRoot.append(el);
  return { el, name: el.querySelector('b'), hearts: el.querySelector('.hearts'), lost: el.querySelector('.lost'), pre: el.querySelector('pre'), moves: el.querySelector('.moves'), place: el.querySelector('.place'), placeName: 'town', prize: el.querySelector('.prize'), gold: el.querySelector('.gold'), quests: el.querySelector('.quests'), talk: el.querySelector('.talk'), lesson: el.querySelector('.lesson'), barred: el.querySelector('.barred'), boss: el.querySelector('.boss') };
}

/** What a quest would still unlock. */
const prizesOf = (quest) => quest.gives.filter((id) => !isUnlocked(id));

/** Their own characters have a star for a name. */
const nameOf = ({ player, hero, build }) => `P${player + 1} ${build ? '⭐' : HEROES[hero].name}`;

/** A sign for what the bottom, left and right buttons do. */
const movesOf = (fighter) => [fighter.move, fighter.weapon, fighter.power].map((from, i) => HEROES[from].moves[i]);

function showHero({ fighter, hud, slot }) {
  hud.el.style.setProperty('--player', PLAYER_COLORS[slot]);
  hud.name.textContent = nameOf(fighter);
  // What this hero can do, for a few seconds.
  const fresh = hud.moves.cloneNode();
  fresh.innerHTML = movesOf(fighter).map((move) => `<span>${move}</span>`).join('');
  hud.moves.replaceWith(fresh); // a new element starts its fade again
  hud.moves = fresh;
}

/** Who comes after the hero of a player: a number or OWN. Null if they can't change. */
function nextOf(player) {
  const { fighter } = player;
  if (isLead(player) || (tale && !canSwitch(tale))) return null;
  const heroes = heroesNow();
  const choices = player.own && ownAllowed(player) ? [...heroes, OWN] : heroes;
  return choices.length < 2 ? null : choices[(choices.indexOf(fighter.build ? OWN : fighter.hero) + 1) % choices.length];
}

function swapHero(player) {
  const { fighter } = player;
  if (fighter.down > 0 || player.shop.open || player.builder.open) return;
  // Round through the heroes and the player's own character. In the adventure, everyone is the hero of the chapter until they reach the owls.
  if (isLead(player)) return;
  if (tale && !canSwitch(tale)) {
    audio.ui('poor');
    announce(player.hud, `${HEARTS[fighter.hero]} 🔒 <small>👉 🏝️ 🦉</small>`);
    return;
  }
  const lesson = tale && lessonOf(player.lessons);
  if (lesson && lesson.on !== 'change') return; // the others are about one hero
  const next = nextOf(player);
  if (next === null) return;
  become(player, next);
  player.favourite = next;
}

const OWN = 'own'; // stands for a player's own character where others have the number of a hero
const become = (player, who) => (who === OWN ? becomeHero(player, player.own.creature, player.own) : becomeHero(player, who));

/** The magic mirror is the gift of the king for finishing the adventure. In a later one, it waits until everyone may be who they like. */
const mirrorOpen = () => saved.done && (!tale || canSwitch(tale));
const ownAllowed = (player) => mirrorOpen() && !isLead(player) && (!tale || !lessonOf(player.lessons));

/** build: for a character from the castle. */
function becomeHero(player, hero, build = null) {
  const { fighter } = player;
  if (fighter.hero === hero && fighter.build === build) return;
  changeHero(fighter, hero, world.events, build);
  const at = world.fighters.indexOf(fighter);
  views[at].remove();
  views[at] = lookOf(player);
  views[at].show();
  views[at].wear(player.outfit);
  showHero(player);
}

/** How a player looks now. Built once and kept, so switching back and forth does not fill up memory. */
function lookOf(player) {
  const { fighter, looks, slot } = player;
  const make = () => createFighterView(fighter, slot, scene, land);
  if (!fighter.build) return (looks[fighter.hero] ??= make());
  if (looks.own?.build !== fighter.build) {
    looks.own?.view.dispose();
    looks.own = { build: fighter.build, view: make() };
  }
  return looks.own.view;
}

/** The magic mirror. What the player sees is what they get, or else they are the one they were before. */
function openBuilder(player) {
  const { fighter } = player;
  const { hero, build } = fighter;
  if (players.every((p) => p === player || !p.builder.open)) Object.assign(fighter, { x: land.mirror.x, y: land.mirror.y, z: land.mirror.z });
  Object.assign(fighter, { yaw: land.mirror.yaw, pushX: 0, pushZ: 0, vy: 0 });
  const start = build ?? player.own ?? STARTER;
  becomeHero(player, start.creature, start);
  player.builder.enter(start, (made) => {
    if (!made) {
      becomeHero(player, hero, build);
      return;
    }
    player.own = made;
    saveBuild(player.slot, made);
    player.favourite = OWN;
    becomeHero(player, made.creature, made);
    effects.pay(fighter);
  });
}

// ---------------------------------------------------------------- The adventure

// What the players are in the middle of. tale: null in free play, or what loadProgress returns, without done.
let tale = null;
let turning = 0; // seconds until the next film or chapter card
let hush = 0; // seconds until the side quests are offered again, see HUSH
let ended = false; // the last quest of all is done
let wild = false; // someone fights a boss
let practice = null; // the calm monster of the first lessons: its fighter
let friend = null; // who waits to be found: a hero number
const saved = loadProgress();

/** The heroes that can be played now. */
const heroesNow = () => (tale ? playable(tale) : HEROES.map((_, i) => i));
/** When the adventure is played as one hero, the first player can be nobody else. The others can be anyone. */
const isLead = (player) => Boolean(tale?.again) && (players[0] ?? player) === player;
/** Who a player is when they come in. */
const heroFor = (player) => {
  if (isLead(player)) return tale.lead;
  const heroes = heroesNow();
  return (player.favourite === OWN && mirrorOpen()) || heroes.includes(player.favourite) ? player.favourite : heroes.at(-1);
};

const startOf = (slot) => {
  // Beside whoever is here already
  const other = players.find((p) => p.slot !== slot && !p.fighter.ride && p.fighter.down === 0)?.fighter;
  if (other) return { x: other.x + (slot - 1.5) * 0.3, y: other.y + 0.3, z: other.z + 0.3, yaw: other.yaw };
  // An adventure goes on where it was left.
  if (tale?.spot) return { yaw: 0, ...tale.spot };
  const start = tale && CHAPTERS[tale.chapter].start;
  if (!start) return land.spawns[slot];
  // Side by side
  const side = (slot - 1.5) * 1.7;
  const x = start.x + Math.cos(start.yaw) * side, z = start.z - Math.sin(start.yaw) * side;
  return { x, y: land.height(x, z), z, yaw: start.yaw };
};

function keep() {
  const { fighter: f } = players.find((p) => !p.fighter.ride && p.fighter.down === 0) ?? players[0];
  tale.spot = { x: f.x, y: f.y + 0.2, z: f.z, yaw: f.yaw };
  saveProgress(Object.assign(saved, tale));
}

/** Takes a fighter who is not a player out of the world. */
function dismiss(fighter) {
  const at = world.fighters.indexOf(fighter);
  if (at < 0) return;
  world.fighters.splice(at, 1);
  views.splice(at, 1)[0].remove();
}
function enlist(spawn, index = 0) {
  const fighter = createFighter('rock', spawn);
  world.fighters.push(fighter);
  views.push(createFighterView(fighter, index, scene, land));
  return fighter;
}

// The bosses are only there in free play. In the adventure, they would be work for nothing.
function seatBosses(there) {
  bosses.forEach((boss, i) => {
    if (world.fighters.includes(boss) === there) return;
    if (!there) {
      dismiss(boss);
      return;
    }
    world.fighters.push(boss);
    views.push(bossViews[i]);
    bossViews[i].show();
  });
}

// Opens and closes the sections, and brings the quests that belong to it.
function setUp() {
  // The lairs of the bosses open once the adventure has been finished, and never during one.
  land.gates.set(tale ? openIn(tale.chapter, tale.step) : saved.done ? null : VALLEY);
  world.marks.length = 0;
  seatBosses(!tale);
  minimap.shade(land.gates);
  quests.forEach((q) => q.foes?.forEach(dismiss));
  quests.splice(0, quests.length, ...(tale ? [taskOf(tale)] : createQuests(Math.random, isDone)));
  if (tale && !sides.length) sides = createQuests(Math.random, isDone);
  if (!tale) sides = [];
  offerSides();
  audio.battle(Boolean(quests[0].battle));
  if (!theater.playing) placeFriend();
  villagerViews.forEach((v) => v.say(null));
  signs.forEach((sign, i) => sign.update(villagers[i], null, 0));
  callDown(villagers, land, tale !== null);
  if (!theater.playing) placePractice();
}

// The calm monster of the first lessons. Not during a film, where it would stand in the way.
function placePractice() {
  const spot = tale && tale.step === 0 && CHAPTERS[tale.chapter].practice;
  if (practice) {
    dismiss(practice);
    practice = null;
  }
  if (spot) practice = enlist({ ...spot, y: land.height(spot.x, spot.z) });
}

// A friend stands where they can be found. Not during a film, which needs the heroes for itself.
function placeFriend() {
  if (friend !== null) lineup[friend].remove();
  friend = tale ? quests[0].find ?? null : null;
  if (friend === null) return;
  const { x, z, yaw, under } = quests[0].place;
  Object.assign(posers[friend], createFighter('player', { x, y: land.height(x, z, under), z, yaw }, friend));
  lineup[friend].show();
}

// In the adventure, everyone in the open parts of the map has quests too, as long as those lead to somewhere open.
function offerSides() {
  if (!tale) return;
  const [main] = quests, { gates } = land;
  const isOpen = (biome) => gates.has(biome === 'meadow' ? 'hills' : biome);
  const shown = sides.filter((q) => gates.has(giverZones[q.giver]) && settleQuest(q, isOpen, Math.random, isDone) && isOffered(q, main, hush));
  quests.splice(1, quests.length, ...shown);
}

// The fight for the castle: the next monsters come when the last ones are down.
function followBattle(dt) {
  const [battle] = quests;
  if (!battle.battle || battle.state !== 'active') return;
  for (const event of world.events) if (event.type === 'down' && event.fighter.spawn.siege) battle.done++;
  battle.foes = battle.foes.filter((f) => {
    if (f.down === 0 || f.stats.downTime - f.down < 2.6) return true;
    dismiss(f); // these do not get up again
    return false;
  });
  if (battle.done === battle.need) {
    battle.state = 'done';
    finishTask();
  } else if (battle.done === WAVES.slice(0, battle.wave).flat().length) {
    battle.foes.push(...createSiege(battle.wave, land).map(enlist));
    battle.wave++;
    audio.ui('growl');
  }
}

function beginLessons(player) {
  player.lessons = createLessons(tale ? lessonsNow(tale) : []);
}

// A short film without the players, and then what comes next. begin: opens the new part of the map, somewhere in the middle.
function showScene(name, begin, done, lead = tale?.lead) {
  const theirs = players.map((p) => views[world.fighters.indexOf(p.fighter)]);
  theirs.forEach((v) => v.remove());
  hudRoot.hidden = true;
  if (friend !== null) lineup[friend].remove();
  friend = null;
  // Monsters that ran after someone go home, out of the picture.
  for (const f of world.fighters) if (f.kind === 'rock' && !f.spawn.siege) Object.assign(f, { x: f.spawn.x, y: f.spawn.y, z: f.spawn.z, vy: 0, attackTime: -1, wander: null });
  if (practice) dismiss(practice);
  practice = null;
  theater.show(name, begin, () => {
    placeFriend();
    placePractice();
    theirs.forEach((v) => v.show());
    hudRoot.hidden = false;
    settle = 30;
    done();
  }, lead);
}

function showCard() {
  const { hero, signs: news, picture } = CHAPTERS[tale.chapter];
  const badges = BADGES.map((sign, i) => `<b class="${i < tale.chapter ? 'won' : i === tale.chapter ? 'now' : ''}">${i > tale.chapter ? '🔒' : sign}</b>`).join('');
  menu.open('chapter', {
    heading: hero === null ? '🔓' : HEROES[playedBy(hero, tale.lead)].name,
    body: `<figure class="scene"><img src="./pictures/${picture}.webp" alt="" width="480" height="300"><figcaption>🔓 ${news}</figcaption></figure><p class="badges">${badges}</p>`,
  });
}

function nextChapter() {
  audio.ui('ready');
  if (ended) {
    const { lead, again } = tale;
    tale = null;
    for (const player of players) player.lessons = createLessons([]); // whoever has not finished theirs
    const party = () => menu.open('chapter', { heading: `🎉 🏆 ${again ? HEROES[lead].name : ''} 🎉`, body: `<figure class="scene"><img src="./pictures/swap.webp" alt="" width="480" height="300"><figcaption>🏆 🎭 👉 🏰</figcaption></figure>${trophyRow()}` });
    // The king shows what there is in his hall now. As one hero, players have seen that before.
    showScene('ending', setUp, () => {
      if (!again) showScene('gift', () => {}, () => { trophyHall.polish(); party(); });
      else {
        trophyHall.polish();
        party();
      }
    }, lead);
    return;
  }
  // On they go from where they are. If a friend was found, everyone gets to know their moves.
  const fresh = isFresh(tale), { hero } = CHAPTERS[tale.chapter];
  for (const player of players) {
    if (player.shop.open) player.shop.close();
    if (player.builder.open) player.builder.close();
    if (fresh && hero !== null && !tale.again) becomeHero(player, hero);
    beginLessons(player);
  }
  const film = filmBefore(tale), after = isFresh(tale) ? showCard : () => players.forEach((p) => { p.held = p.leaving = true; });
  if (film) showScene(film, setUp, after);
  else {
    setUp();
    after();
  }
}

// The first hero sets foot on the island of the owls: from now on, everyone can be any of the four, and learns how.
function learnToSwitch() {
  tale.switching = true;
  keep();
  for (const player of players) {
    if (player.shop.open) player.shop.close();
    player.hud.prize.hidden = true; // it may still say that this is locked
    beginLessons(player);
  }
  audio.ui('ready');
  menu.open('chapter', {
    heading: `🔓 ${heroesNow().map((hero) => HEARTS[hero]).join(' ')}`,
    body: `<figure class="scene"><img src="./pictures/swap.webp" alt="" width="480" height="300"><figcaption>${rings('swap')} 👉 ${heroesNow().map((hero) => faceOf(CREATURES[hero])).join(' ')}</figcaption></figure>`,
  });
}

// Counts what the players learn, and goes on with the story a moment after a quest is paid.
function followTale(dt) {
  if (!tale) return;
  for (const player of players) {
    const { fighter, lessons } = player;
    if (learn(lessons, fighter, world.events, dt)) audio.ui(lessonOf(lessons) ? 'pickup' : 'ready');
  }
  if (turning === 0) hush = Math.max(0, hush - dt); // not before a film, so that there is time left after it
  offerSides();
  const arrived = ({ fighter: f }) => f.grounded && !f.ride && f.down === 0 && land.aloft(f.x, f.y, f.z) === ISLE.name;
  if (turning === 0 && tale.chapter === CHAPTERS.length - 1 && !canSwitch(tale) && players.some(arrived)) learnToSwitch();
  if (turning === 0 && quests[0].find !== undefined && isFound(quests[0], players.map((p) => p.fighter), land)) finishTask();
  if (turning === 0) followBattle(dt);
  if (turning === 0) return;
  turning = Math.max(0, turning - dt);
  if (turning === 0) nextChapter();
}

// Where the arrows of a player lead: main is the blue one, for the adventure.
function goalFor({ fighter: f, shop, builder, lessons }, main) {
  if (shop.open || builder.open || f.ride || turning > 0) return null;
  const lesson = lessonOf(lessons);
  if (lesson && !main) return null;
  if (lesson) return lesson.on === 'hit' && practice?.down === 0 ? goalAt(f, { x: practice.x, y: practice.y, z: practice.z }, land) : null;
  return goalOf(quests.filter((q) => Boolean(q.main) === main), f, world.fighters, land);
}

function showLesson({ hud, lessons, fighter }) {
  const lesson = lessonOf(lessons);
  hud.lesson.hidden = !lesson;
  hud.el.classList.toggle('learning', lesson !== null);
  if (!lesson) return;
  const dots = lesson.dots ?? lesson.need, full = Math.floor((lessons.done / lesson.need) * dots + 1e-6);
  const faces = lesson.on === 'change'; // instead of the dots
  const key = `${lessons.at} ${full}${faces ? ` ${fighter.hero}` : ''}`;
  if (hud.lesson.dataset.key === key && hud.lesson.dataset.sign === lesson.sign) return;
  Object.assign(hud.lesson.dataset, { key, sign: lesson.sign });
  const button = lesson.button === 'stick' ? stick('all') : rings(lesson.button);
  // In the air first, then the button
  const before = lesson.flying ? `<span class="press twice">${rings('jump')}</span>` : '';
  hud.lesson.innerHTML = `${before}<span class="press${lesson.hold ? ' hold' : lesson.twice ? ' twice' : lesson.button === 'stick' ? '' : ' tap'}">${button}</span>${faces ? `<span class="faces">${heroesNow().map((hero) => `<i class="${lessons.met.includes(hero) ? 'full' : ''}${hero === fighter.hero ? ' on' : ''}">${faceOf(CREATURES[hero])}</i>`).join('')}</span>` : `<span class="sign">${lesson.sign}</span><span class="dots">${Array.from({ length: dots }, (_, i) => `<i class="${i < full ? 'full' : ''}"></i>`).join('')}</span>`}`;
}

function place(player) {
  const { fighter, slot } = player;
  Object.assign(fighter, createFighter('player', startOf(slot), fighter.hero, fighter.build), { player: slot, quest: null });
}

function join(device, inputs) {
  // A controller that comes back under a new number takes over the player it left.
  // And whoever played with their fingers goes on with the controller or keyboard they picked up.
  const abandoned = players.find((p) => !inputs.has(p.device) || p.device === TOUCH);
  if (abandoned) {
    abandoned.device = device;
    layout();
    return;
  }
  if (players.length >= MAX_PLAYERS) return;
  const slot = land.spawns.findIndex((_, i) => players.every((p) => p.slot !== i));
  const player = benched[slot] ?? createPlayer(slot);
  const { fighter } = player;
  const who = heroFor(player);
  fighter.build = who === OWN ? player.own : null;
  fighter.hero = fighter.build?.creature ?? who;
  place(player);
  beginLessons(player);
  Object.assign(player, { device, held: true, leaving: true }); // whatever is still pressed belongs to the menu
  world.fighters.push(fighter);
  const view = lookOf(player);
  views.push(view);
  view.show();
  players.push(player);
  players.sort((a, b) => a.slot - b.slot);
  player.dress(player.wallet.wearing);
  showHero(player);
  if (isLead(players[0])) becomeHero(players[0], tale.lead); // also when the first player comes back later
  lineup.forEach((v) => v.remove());
  layout();
  keepScreenAwake();
}

// Takes a player out of the game. The others play on; without any, it is back to the title.
function leave(player) {
  const { fighter } = player;
  if (player.shop.open) player.shop.close();
  if (player.builder.open) player.builder.close();
  player.guide.update(fighter, null, 0, 0);
  player.mainGuide.update(fighter, null, 0, 0);
  const at = world.fighters.indexOf(fighter);
  world.fighters.splice(at, 1);
  views.splice(at, 1)[0].remove();
  for (const f of world.fighters) if (f.taunter === fighter) f.taunter = null;
  players.splice(players.indexOf(player), 1);
  benched[player.slot] = player;
  if (players.length && isLead(players[0])) becomeHero(players[0], tale.lead); // someone has to be
  player.hud.el.remove();
  if (!players.length) {
    quests.forEach((q) => q.foes?.splice(0).forEach(dismiss));
    audio.battle(false);
    // The story ends here for now. Without this, a film that was about to begin would run behind the title.
    tale = null;
    turning = 0;
    trophyHall.polish();
    friend = null;
    lineup.forEach((v, i) => {
      Object.assign(posers[i], lineUp(i));
      v.show();
    });
    menu.open('title');
    updateIfWaiting();
  }
  layout();
}

function createPlayer(slot) {
  const fighter = createFighter('player', land.spawns[slot], slot);
  fighter.player = slot;
  const wallet = walletOf(slot);
  const chase = createChaseCamera(fighter, land);
  const hud = createHud();
  const own = loadBuild(slot);
  // Whoever made a character before its parts had a price keeps them.
  if (own) for (const { part } of PARTS) wallet.owned.add(partOf(part, own[part]).id);
  const player = { slot, looks: {}, own, favourite: own ? OWN : slot, lessons: createLessons([]), device: null, fighter, chase, hud, wallet, outfit: wallet.wearing, walked: 0, held: false, leaving: false, guide: createGuide(slot, chase.camera, scene, land), mainGuide: createGuide(slot, chase.camera, scene, land, true) };
  player.dress = (wearing) => {
    player.outfit = wearing;
    views[world.fighters.indexOf(fighter)].wear(wearing);
  };
  player.shop = createShop(hud.el, wallet, player.dress, (sound) => audio.ui(sound), land.villagers, checkGoods);
  player.builder = createBuilder(hud.el, wallet, (build) => becomeHero(player, build.creature, build), (sound) => audio.ui(sound), land.villagers, checkGoods);
  return player;
}

// From the title into the game
function begin(device) {
  turning = 0;
  ended = false;
  sides = [];
  setUp();
  // A finger gets the controls on the screen. With a mouse, the first controller gets to play, or else the keyboard.
  const inputs = pollInputs();
  const chosen = device ?? (touch.finger ? TOUCH : inputs.keys().next().value);
  join(chosen, inputs);
  if (chosen === TOUCH) fillPhone();
}

// A phone has no room to spare for the address bar. Where the screen can't be turned from here (iPhone, iPad), it stays as it is.
async function fillPhone() {
  if (!document.fullscreenEnabled || !screen.orientation?.lock) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch {
    // Not allowed here. The game works in any shape.
  }
}

// Whoever lost their controller can go on with their fingers.
document.querySelector('#game').addEventListener('pointerdown', () => {
  if (!touch.finger || players.length !== 1 || players[0].device === TOUCH || pollInputs().has(players[0].device)) return;
  players[0].device = TOUCH;
  layout();
});

function startAdventure(device, page) {
  tale = page;
  begin(device);
  keep();
  menu.close();
  land.gates.set(VALLEY);
  showScene('opening', setUp, () => showScene(filmBefore(tale), setUp, showCard));
}

const menu = createMenu(document.querySelector('#menu'), {
  adventure(device) {
    if (saved.done) menu.open('pick');
    else startAdventure(device, firstPage());
  },
  together: (device) => startAdventure(device, firstPage()),
  lead: (device, hero) => startAdventure(device, firstPage(hero, true)),
  carryOn(device) {
    const { done, ...page } = saved;
    tale = page;
    begin(device);
    showCard();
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
}, (name) => audio.ui(name), () => ({ begun: isBegun(saved), done: saved.done, trophies: trophyRow(), heroes: HEROES.map(({ name }, i) => ({ name, heart: HEARTS[i], won: isWon(i) })) }));
if (saved.done && !isWon(FINISH)) award(FINISH); // finished before there were trophies
trophyHall.polish();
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
  post.resize(renderer.domElement.width, renderer.domElement.height, renderer.getPixelRatio());
  rects = splitScreen(players.length, innerWidth, innerHeight);
  players.forEach(({ hud }, i) => {
    const r = rects[i];
    if (hudRoot.children[i] !== hud.el) hudRoot.insertBefore(hud.el, hudRoot.children[i]); // in the order of the views
    Object.assign(hud.el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  });
  document.body.dataset.players = players.length;
  joinHint.hidden = players.length === 0 || players.length >= MAX_PLAYERS || players[0].device === TOUCH;
}
addEventListener('resize', layout);

// What this player can do here with the left button: { villager, quest }, { villager, shop }, { build } or { ride }. Null if there is nothing.
function businessOf(player) {
  const { fighter: f } = player;
  if (f.down > 0 || f.ride) return null;
  let found = null;
  let best = sellers[0].stats.hears;
  const offer = (villager, what) => {
    const dist = Math.hypot(villager.x - f.x, villager.z - f.z);
    if (dist > best || Math.abs(villager.y - f.y) > 2) return;
    best = dist;
    found = { villager, ...what };
  };
  for (const quest of quests) {
    if (quest.giver === undefined || (!quest.main && quest.giver === quests[0].giver && ['open', 'ready'].includes(quests[0].state))) continue;
    if (turning === 0 && (quest.state === 'open' || quest.state === 'ready')) offer(villagers[quest.giver], { quest });
  }
  if (land.gates.has('town')) for (const seller of sellers) offer(seller, { shop: seller.spawn.shop });
  if (land.gates.has('town') && turning === 0 && ownAllowed(player)) offer(land.mirror, { build: true });
  if (canBoard(world, f)) offer(world.balloon, { ride: true });
  return found;
}

function doBusiness(player, { villager, quest, ride, build, shop }) {
  if (build) {
    openBuilder(player);
    return;
  }
  if (ride) {
    board(world, player.fighter);
    return;
  }
  if (!quest) {
    player.shop.enter(shop);
    return;
  }
  const pay = payOf(quest), fresh = quest.state === 'ready' ? unlock(quest) : [];
  const result = talkTo(quest);
  player.fighter.quest = result === 'accept' ? quest : null;
  audio.ui(result);
  if (quest.main) {
    hush = HUSH;
    offerSides(); // at once, before another player can press
  }
  if (result !== 'pay') return;
  effects.pay(villager);
  earn(pay);
  if (fresh.length) for (const p of players) showPrize(p.hud, fresh);
  if (fresh.length && isWon(GRAND)) celebrate('👑');
  if (quest.main) finishTask();
}

// Something was bought. Once the players have everything there is, the shopping bag in the castle turns to gold.
let stocked = isWon(SHOPPER);
function checkGoods() {
  if (stocked || !isWon(SHOPPER)) return;
  stocked = true;
  celebrate('🛍️');
}

// Every quest in the valley has been done, or everything has been bought: a trophy in the castle turns to gold.
function celebrate(sign) {
  trophyHall.polish();
  audio.ui('ready');
  for (const p of players) {
    effects.pay(p.fighter);
    announce(p.hud, `🏆 ${sign} 💯 <small>👉 🏰</small>`);
  }
}

// Whoever is in the lair sees how much is left of its boss. When it falls, there is gold for everyone, and maybe the trophy.
function followBosses() {
  for (const event of world.events) {
    if (event.type !== 'down' || !event.fighter.boss) continue;
    const { id, sign, pay } = event.fighter.boss, had = isWon(BOSS);
    beat(id);
    audio.ui('ready');
    for (let i = 0; i < 3; i++) effects.pay({ x: event.x + Math.cos(i * 2.1) * 1.5, y: event.y, z: event.z + Math.sin(i * 2.1) * 1.5 });
    earn(pay);
    for (const p of players) announce(p.hud, isWon(BOSS) && !had ? '🏆 💀 💯 <small>👉 🏰</small>' : `🎉 ${sign} 💥 <small>💀 ${bossesBeaten()} / ${bosses.length}</small>`);
    trophyHall.polish();
  }
  const fighting = bosses.some((f) => f.boss.awake);
  if (fighting !== wild) audio.battle(wild = fighting);
}
function showBoss({ fighter: f, hud, chase }) {
  const boss = bosses.find((b) => b.boss.awake && Math.abs(b.y - f.y) < 9 && Math.hypot(b.spawn.x - f.x, b.spawn.z - f.z) < b.spawn.r + 3);
  hud.boss.hidden = !boss;
  chase.widen(Boolean(boss));
  if (!boss) return;
  const { sign, name, most, angry, id } = boss.boss;
  if (hud.boss.dataset.id !== id) {
    hud.boss.dataset.id = id;
    hud.boss.firstChild.textContent = `${sign} ${name}`;
  }
  hud.boss.classList.toggle('angry', angry);
  hud.boss.lastChild.firstChild.style.width = `${(100 * Math.max(0, boss.hearts)) / most}%`;
}

// Everyone gets the full amount in a purse of their own, so nobody has to fight over it, and nobody can spend the gold of another.
// That goes for all four, also those who are not playing right now: whoever joins later is not behind.
function earn(gold) {
  for (let slot = 0; slot < MAX_PLAYERS; slot++) walletOf(slot).gold += gold;
  for (const p of players) {
    p.hud.gold.classList.remove('up');
    void p.hud.gold.offsetWidth; // restarts the bounce
    p.hud.gold.classList.add('up');
    p.shop.refresh(); // someone else may have earned it
  }
  saveWallets();
}

// The quest of the adventure is done. On to the next one, maybe with a film before it.
function finishTask() {
  const [task] = quests, next = advance(tale);
  if (next === 'end') {
    ended = true;
    award(tale.again ? tale.lead : FINISH);
    saveProgress(Object.assign(saved, firstPage(), { done: true }));
  } else keep();
  if (next !== 'end' && !filmBefore(tale)) setUp();
  else turning = task.find === undefined ? 2.6 : 0.4; // time to see the gold and what is new
}

// What a quest unlocked, for a few seconds. It is waiting at a stall in the town or at the magic mirror.
function showPrize(hud, ids) {
  const at = [...new Set(ids.map((id) => (!id.includes(':') ? '🛍️' : saved.done ? '🎭' : '🎭🔒')))].join('');
  announce(hud, `🔓 ${ids.map(pictureOf).join(' ')} <small>${at} 🏰</small>`);
}
function announce(hud, html) {
  const fresh = hud.prize.cloneNode();
  fresh.hidden = false;
  fresh.innerHTML = html;
  hud.prize.replaceWith(fresh); // a new element starts its fade again
  hud.prize = fresh;
}

const STILL = { x: 0, y: 0, jump: false, attack: false, block: false, swap: false };
function visitVillage(player, state, dt) {
  const { fighter, shop, builder, hud, chase } = player;
  const panel = shop.open ? shop : builder.open ? builder : null;
  if (panel && fighter.down > 0) panel.close();
  else if (panel) panel.update(state, state.block && !player.held, dt);
  player.held = state.block;
  const isOpen = () => shop.open || builder.open;
  chase.face(isOpen());
  const business = isOpen() ? null : businessOf(player);
  hud.talk.hidden = !business;
  player.sign = null;
  if (business) {
    const sign = player.sign = business.ride ? '🎈' : business.build ? '🎭' : business.shop ? `🛍️ ${GOODS_SIGNS[business.shop[0]]}` : business.quest.state === 'ready' ? '💰' : '💬';
    if (hud.talk.lastChild.textContent !== sign) hud.talk.lastChild.textContent = sign;
  }
  // The hero stands still in the shop and at the mirror, and until B is let go after leaving, so that it does not start a special move.
  if (panel || isOpen()) player.leaving = true;
  else if (!state.block) player.leaving = false;
  if (isOpen()) return STILL;
  if (player.leaving) return { ...state, jump: false, attack: false, block: false };
  if (business && state.attack) {
    doBusiness(player, business);
    return { ...state, attack: false };
  }
  return state;
}

// The controls on the touch screen, with what the hero can do on the buttons.
function showTouch() {
  const [player] = players;
  if (player?.device !== TOUCH) {
    touch.update({ fingers: !player && touch.finger });
    return;
  }
  const { fighter, sign = null, lessons } = player, next = nextOf(player);
  touch.update({
    fingers: true,
    playing: !theater.playing && menu.page === null,
    panel: player.shop.open || player.builder.open,
    moves: movesOf(fighter),
    next: next === null ? '🔒' : faceOf(CREATURES[next === OWN ? player.own.creature : next]),
    sign,
    lesson: lessonOf(lessons)?.button ?? null,
  });
}

const NOBODY = new Map();
function update(dt, seconds) {
  const polled = pollInputs(), inputs = splash.up ? NOBODY : polled;
  if (theater.playing) {
    theater.update(inputs, dt, seconds);
    views.forEach((v, i) => { if (world.fighters[i].kind !== 'player') v.update(dt, seconds); });
    effects.update(dt);
    environment.update(seconds, world.balloon);
    veils.update(dt, seconds, true);
    trophyHall.update([theater.focus]);
    return;
  }
  const inMenu = menu.page !== null;
  if (inMenu) menu.update(inputs, dt);
  else {
    const who = players.find((p) => inputs.get(p.device)?.start);
    if (who) menu.pause({ player: who, device: who.device, color: PLAYER_COLORS[who.slot], name: nameOf(who.fighter) }, inputs);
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

  for (const _ of stepQuests(quests, world.events, dt, Math.random, isDone)) audio.ui('ready');
  for (const item of gather(quests, players.map((p) => p.fighter), land, Math.random, performance.now() + AHEAD.title)) {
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
    if (event.type === 'slam' || event.type === 'crash' || event.type === 'ray' || event.type === 'roar' || event.type === 'boom' || event.type === 'storm' || event.type === 'nova') players.forEach((p) => p.chase.bump(event.x, event.z));
    if (event.type === 'hit' || event.type === 'block' || event.type === 'blaze' || (event.type === 'finisher' && event.fighter.weapon < 2)) {
      for (const p of players) {
        if (event.type === 'hit' && event.by === p.fighter) p.chase.impact((event.close ? 0.3 : 0.12) * event.hurts);
        else if (event.fighter === p.fighter) p.chase.impact(event.type === 'block' ? 0.8 : 0.35);
      }
    }
    // The last blow plays out in slow motion, unless that would hold up other players.
    if (event.type === 'down' && event.kind === 'rock' && players.length === 1 && Math.hypot(event.x - players[0].fighter.x, event.z - players[0].fighter.z) < 9) slow = 0.45;
  }
  followBosses();
  world.events.length = 0;

  views.forEach((v, i) => {
    const f = world.fighters[i];
    v.update(dt, seconds, players.length ? Math.min(...players.map((p) => Math.hypot(p.fighter.x - f.x, p.fighter.z - f.z))) : 0);
  });
  if (!players.length) lineup.forEach((v) => v.update(dt, seconds));
  shots.update(world.shots, seconds);
  omens.update(world.marks, seconds);
  for (const f of world.fighters) if (f.fire) effects.flames(f, dt);
  effects.update(dt);
  environment.update(seconds, world.balloon);
  const [spring] = land.ways.spring;
  const flying = land.gates.has('snowsky');
  const marks = flying ? [{ x: world.balloon.x, z: world.balloon.z, sign: '🎈' }] : [];
  if (land.gates.has('sky')) marks.push({ x: spring.x, z: spring.z, sign: '♨️' });
  const mirrorFree = land.gates.has('town') && !players.some((p) => p.builder.open);
  mirrorSign.update(land.mirror, !mirrorFree ? null : mirrorOpen() ? '🎭' : '🔒', seconds, 3.7);
  if (mirrorFree && mirrorOpen()) marks.push({ x: land.mirror.x, z: land.mirror.z, sign: '🎭' });
  lock.update(world.balloon, flying ? null : '🔒', seconds, 4.6);
  veils.update(dt, seconds);
  for (const seller of sellers) {
    const at = villagers.indexOf(seller);
    signs[at].update(seller, GOODS_SIGNS[seller.spawn.shop[0]], seconds, villagerViews[at].tall);
  }
  if (friend !== null) {
    const { x, z } = posers[friend];
    lineup[friend].update(dt, seconds);
    marks.push({ x, z, sign: HEARTS[friend], main: true });
  }
  trophyHall.update(players.map((p) => p.fighter));
  heartSign.update(friend === null ? posers[0] : posers[friend], friend === null ? null : HEARTS[friend], seconds, 2.2, true);
  for (const f of bosses) if (land.gates.has(f.boss.id)) marks.push({ x: f.spawn.x, z: f.spawn.z, sign: isBeaten(f.boss.id) ? '🏅' : '💀', main: true });
  if (quests[0].battle) for (const f of quests[0].foes) if (f.down === 0) marks.push({ x: f.x, z: f.z, sign: '🗿', main: true });
  // Whoever has nothing to offer any more
  const talking = new Set(quests.map((q) => q.giver));
  villagers.forEach((v, i) => {
    if (talking.has(i) || sellers.includes(v)) return;
    signs[i].update(v, null, seconds);
    villagerViews[i].say(null);
  });
  // The quest of the adventure comes last, so that its sign counts.
  for (const quest of [...quests].reverse()) {
    if (quest.giver === undefined || (!quest.main && quest.giver === quests[0].giver && quests[0].main && quests[0].state !== 'active')) continue;
    const giver = villagers[quest.giver], main = quest.main === true;
    const sign = quest.state === 'open' ? '❗' : quest.state === 'ready' ? '💰' : null;
    // While the players are out for the main quest, the same villager may offer another one.
    if (main && !sign && quests.some((q) => !q.main && q.giver === quest.giver && q.state !== 'resting')) {
      quest.items?.forEach((item) => marks.push({ x: item.x, z: item.z, sign: signOf(quest), main }));
      continue;
    }
    const fresh = !isDone(quest);
    signs[quest.giver].update(giver, sign, seconds, villagerViews[quest.giver].tall, main, sign === '❗' && !fresh);
    villagerViews[quest.giver].say(wordsOf(quest, fresh));
    // The map would be full of the quests on the side. It shows only those that are done and wait for the pay.
    if (sign && (main || quest.state === 'ready')) marks.push({ x: giver.x, z: giver.z, sign, main });
    if (quest.state !== 'active' || !main) continue;
    quest.items?.forEach((item) => marks.push({ x: item.x, z: item.z, sign: signOf(quest), main }));
    if (!quest.thing) for (const f of world.fighters) if (f.biome === quest.biome && !f.boss && f.down === 0) marks.push({ x: f.x, z: f.z, sign: '🗿', main });
  }
  minimap.update(players, marks);
  for (const p of players) {
    updateHud(p, inputs.get(p.device));
    showBoss(p);
    showLesson(p);
    const main = goalFor(p, true);
    p.mainGuide.update(p.fighter, main, dt, seconds);
    p.guide.update(p.fighter, goalFor(p, false), dt, seconds, main !== null);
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
  // Beside each what it unlocks.
  const prize = (q) => { const ids = prizesOf(q); return ids.length ? ` <small>🔓 ${ids.map(pictureOf).join(' ')}</small>` : ''; };
  const list = quests.filter((q) => q.state === 'active' || q.state === 'ready' || (q.once && q.state === 'open')).sort((a, b) => Boolean(b.main) - Boolean(a.main) || (b === f.quest) - (a === f.quest))
    .map((q) => `${q.main ? '<b hidden></b>' : ''}${q.state === 'ready' ? `${BIOME_SIGNS[q.biome]} ${signOf(q)} ✅ 💰` : q.state === 'open' || q.find !== undefined ? `👉 ${q.find === undefined ? '❗' : HEARTS[q.find]}` : `${BIOME_SIGNS[q.biome]} ${signOf(q)} ${q.done}/${q.need}`}${prize(q)}`);
  if (hud.quests.dataset.list !== list.join()) {
    hud.quests.dataset.list = list.join();
    hud.quests.replaceChildren(...list.map((text) => Object.assign(document.createElement('span'), { innerHTML: text, className: text.startsWith('<b hidden') ? 'main' : '' })));
  }
  const hearts = Array.from({ length: f.stats.hearts }, (_, i) => (i < f.hearts ? '❤️' : '🤍')).join('');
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
  painter.begin();
  if (theater.playing) {
    const { camera, focus } = theater;
    theater.frame(innerWidth / innerHeight);
    views.forEach((v, i) => {
      const f = world.fighters[i];
      // Nobody stands in front of the camera, or beside themselves.
      if (Math.hypot(f.x - camera.position.x, f.z - camera.position.z) < 3.8 || theater.plays(f)) v.hide();
      else v.cull(camera, focus);
    });
    environment.prepare(camera, focus, focus.cut ? 100 : dt, (innerHeight * renderer.getPixelRatio()) / 700);
    post.view(0, 0, innerWidth, innerHeight);
    painter.draw(camera);
    post.show();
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
    if (friend !== null) lineup[friend].cull(camera, focus);
    environment.prepare(camera, focus, dt, (r.h * renderer.getPixelRatio()) / 700);
    // WebGL measures from the bottom left.
    const bottom = innerHeight - r.y - r.h;
    post.view(r.x, bottom, r.w, r.h);
    painter.draw(camera);
  });
  post.show();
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

// What a quest needs is made ready beforehand, a little in every frame: where its things can lie, and how they look.
// Doing it when a quest is taken would hold up the game.
const AHEAD = { title: 8, game: 3 }; // milliseconds in each frame
const TRAIL = 4; // milliseconds in each frame to look for the way of the arrows
let ready = false;
function prepare() {
  if (ready || splash.up) return;
  const playing = players.length > 0;
  if (!playing) settle = 30; // the title is no measure for the sharpness while this goes on
  const model = pickups.prepare();
  if (model) {
    post.view(0, 0, 1, 1); // as it is drawn later
    renderer.compile(model, idleCamera, scene);
  }
  else ready = lookAhead(playing || !isBegun(saved) ? quests : [taskOf(saved), ...quests], land, performance.now() + (playing ? AHEAD.game : AHEAD.title));
}

// Draws everything there is once, very small, while the loading screen is up. Otherwise the graphics card gets
// a whole cavern at the moment someone walks up to it, and the game stops for that long.
function warmUp() {
  const hidden = [], culled = [];
  scene.traverse((o) => {
    if (!o.visible) hidden.push(o);
    if (o.frustumCulled) culled.push(o);
  });
  for (const o of hidden) o.visible = true;
  for (const o of culled) o.frustumCulled = false;
  const camera = idleCamera.clone();
  camera.layers.enableAll();
  post.view(0, 0, 1, 1);
  renderer.shadowMap.needsUpdate = true;
  painter.begin();
  painter.draw(camera);
  for (const o of hidden) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
}

let slow = 0;
let warm = false;
let last = performance.now();
renderer.setAnimationLoop((time) => {
  const dt = Math.min(0.1, Math.max(0.001, (time - last) / 1000));
  last = time;
  prepare();
  trailsOf(land).hurry(performance.now() + TRAIL);
  update(dt, time / 1000);
  showTouch();
  if (!warm) {
    warmUp();
    warm = true;
  }
  draw(dt, time);
  if (splash.up) settle = 30;
  adaptSharpness(dt);
  splash.drawn(performance.now());
});
layout();

updateUnless(() => players.length > 0);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((e) => console.warn('Offline mode unavailable:', e));
}
