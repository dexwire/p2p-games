// Plays the sounds from sounds.js: how loud, from which side, and when.
import { biomes } from './land.js';
import { MUSIC_PITCH, RATE, SOUNDS, makeEcho, makeSound } from './sounds.js';

const KEY = 'bonk-buddies-muted';
const FAR = 34; // metres. Nothing is heard beyond this.
const MOST = 36; // sounds at once
const STRIDE = { player: 1.65, villager: 1.1, rock: 2.1 };

// Which hero makes which sound, by hero number: Blinx, Sledge, Gimpers, Muddletop.
const HITS = ['hitSword', 'hitHammer', 'hitPebble', 'hitMagic'];

// Notes in half steps above the low D, and how lively each place is. beat: seconds between notes.
const TUNES = {
  village: { notes: [0, 2, 4, 7, 9, 12, 14, 16, 19], bass: [0, 7, 9, 5], beat: 0.36, voice: 'string', rest: [2, 5] },
  forest: { notes: [0, 2, 5, 7, 9, 12, 14, 17, 19], bass: [0, 5, 7, 0], beat: 0.42, voice: 'string', rest: [3, 7] },
  snow: { notes: [12, 14, 16, 19, 21, 24, 26, 28], bass: [0, 4, 9, 7], beat: 0.6, voice: 'bell', rest: [4, 8] },
  // Low and a little crooked
  swamp: { notes: [0, 3, 5, 6, 7, 10, 12, 15, 17], bass: [0, 3, 5, -2], beat: 0.44, voice: 'string', rest: [2, 6] },
  canyon: { notes: [0, 2, 5, 7, 10, 12, 14, 17], bass: [0, -2, 5, 0], beat: 0.34, voice: 'string', rest: [2, 5] },
  // The battle for the castle
  battle: { notes: [0, 3, 5, 7, 8, 12, 15, 17, 19], bass: [0, 0, 3, -2], beat: 0.24, voice: 'string', rest: [0.5, 1] },
  volcano: { notes: [0, 3, 5, 7, 10, 12, 15], bass: [0, 3, -2, 0], beat: 0.5, voice: 'string', rest: [4, 8] },
  crystal: { notes: [7, 11, 14, 16, 19, 23, 26, 28], bass: [0, 4, -3, 2], beat: 0.7, voice: 'bell', rest: [3, 6] },
  colony: { notes: [0, 3, 5, 7, 10, 12, 15, 17], bass: [0, 5, 3, 7], beat: 0.3, voice: 'string', rest: [2, 5] },
  desert: { notes: [0, 1, 4, 5, 7, 8, 12, 13, 16], bass: [0, 5, 1, 0], beat: 0.38, voice: 'string', rest: [3, 6] },
  icecave: { notes: [7, 9, 14, 16, 21, 23, 26, 28], bass: [4, 0, 9, 7], beat: 0.8, voice: 'bell', rest: [3, 7] },
  shrooms: { notes: [2, 6, 7, 9, 13, 14, 18, 21], bass: [2, 7, 9, 2], beat: 0.44, voice: 'bell', rest: [2, 5] },
  // A hammering beat
  goldmine: { notes: [0, 3, 5, 7, 10, 12, 15, 17, 19], bass: [0, 0, 5, 3], beat: 0.32, voice: 'string', rest: [2, 5] },
  // Drops that fall into still water
  grotto: { notes: [0, 3, 7, 10, 14, 15, 19, 22, 26], bass: [0, 3, -2, 5], beat: 0.56, voice: 'bell', rest: [2, 6] },
  magma: { notes: [0, 1, 3, 7, 8, 12, 13, 15], bass: [0, 1, -4, 0], beat: 0.46, voice: 'string', rest: [3, 7] },
  sky: { notes: [4, 7, 9, 12, 14, 16, 19, 21, 24], bass: [5, 0, 9, 7], beat: 0.5, voice: 'bell', rest: [2, 5] },
};

function readMuted() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

/** button: turns the sound on and off. It also asks for a click while the browser still blocks sound. */
export function createAudio(button, land) {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) {
    button.hidden = true;
    return { play() {}, ui() {}, battle() {}, update() {} };
  }
  let muted = readMuted();
  let ctx = null;
  let out, echo;
  let listeners = []; // the heroes of the players
  // Made in small portions while the title shows, so that the game does not stutter.
  const samples = new Map();
  const waiting = [...SOUNDS];
  setTimeout(function make() {
    const until = performance.now() + (listeners.length ? 8 : 40);
    while (waiting.length && performance.now() < until) {
      const name = waiting.shift();
      samples.set(name, makeSound(name));
    }
    if (waiting.length) setTimeout(make, 4);
  });
  const buffers = new Map();
  /** All versions of a sound, or undefined while they are not ready yet. */
  function get(name) {
    if (!buffers.has(name) && samples.has(name)) {
      buffers.set(name, samples.get(name).map((data) => {
        const buffer = ctx.createBuffer(1, data.length, RATE);
        buffer.copyToChannel(data, 0);
        return buffer;
      }));
      samples.delete(name);
    }
    return buffers.get(name);
  }
  const loops = {};
  let playing = 0;

  function start() {
    ctx = new Context();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.8;
    // Holds back the peaks when a lot happens at once.
    const press = new DynamicsCompressorNode(ctx, { threshold: -14, knee: 12, ratio: 5, attack: 0.004, release: 0.2 });
    out.connect(press).connect(ctx.destination);
    echo = ctx.createConvolver();
    const [left, right] = makeEcho(ctx.sampleRate);
    const room = ctx.createBuffer(2, left.length, ctx.sampleRate);
    room.copyToChannel(left, 0);
    room.copyToChannel(right, 1);
    echo.buffer = room;
    echo.connect(new GainNode(ctx, { gain: 0.5 })).connect(out);
    ctx.addEventListener('statechange', show);
    show();
  }

  function show() {
    const blocked = !ctx || ctx.state !== 'running';
    button.textContent = blocked || muted ? '🔇' : '🔊';
    button.classList.toggle('waiting', Boolean(ctx) && blocked && !muted && !document.hidden);
  }

  // Browsers keep the sound off until someone clicks or presses a key. Some count a controller button, others don't.
  let asked = -1e9;
  function wake() {
    if (!ctx) start();
    if (ctx.state === 'running' || document.hidden || performance.now() - asked < 400) return;
    asked = performance.now();
    ctx.resume().catch(() => {});
  }
  function setMuted(value) {
    muted = value;
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* Not saved, that's all. */ }
    if (ctx) out.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.03);
    show();
  }
  button.addEventListener('click', () => {
    const blocked = !ctx || ctx.state !== 'running';
    asked = -1e9;
    wake();
    setMuted(blocked ? false : !muted);
    button.blur(); // so Space and Enter go back to the game
  });
  addEventListener('keydown', (e) => {
    wake();
    if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setMuted(!muted);
  });
  addEventListener('pointerup', (e) => { if (!button.contains(e.target)) wake(); });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else { asked = -1e9; wake(); }
  });
  show();

  const buried = ({ x, y, z }) => y !== undefined && land.under(x, y, z);

  /** at: where it happens, or null for everywhere. */
  function sound(name, at = null, { gain = 1, pitch = 1, spread = 0.05, delay = 0, wet = 0.12 } = {}) {
    if (at && buried(at)) wet = Math.max(wet, 0.12) * 3.5; // caves echo
    if (!ctx || ctx.state !== 'running' || muted || playing >= MOST || !get(name)) return;
    let side = 0;
    if (at) {
      let near = Infinity;
      for (const f of listeners) {
        const dx = at.x - f.x, dz = at.z - f.z;
        const dist = Math.hypot(dx, (at.y ?? f.y) - f.y, dz);
        if (dist >= near) continue;
        near = dist;
        side = dist < 0.5 ? 0 : ((dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) / dist) * Math.min(1, dist / 6);
      }
      if (near > FAR) return;
      gain *= (1 - near / FAR) / (1 + (near / 8) ** 2);
      if (gain < 0.01) return;
    }
    const versions = get(name);
    const source = new AudioBufferSourceNode(ctx, {
      buffer: versions[Math.floor(Math.random() * versions.length)],
      playbackRate: pitch * (1 + (Math.random() * 2 - 1) * spread),
    });
    const volume = new GainNode(ctx, { gain });
    const pan = ctx.createStereoPanner ? new StereoPannerNode(ctx, { pan: side * 0.55 }) : ctx.createGain();
    source.connect(volume).connect(pan).connect(out);
    if (wet) pan.connect(new GainNode(ctx, { gain: wet })).connect(echo);
    playing++;
    source.onended = () => {
      playing--;
      pan.disconnect();
    };
    source.start(ctx.currentTime + delay);
  }

  function play(event) {
    const { type, kind, fighter } = event; // shots and explosions have no fighter
    const weapon = fighter?.kind === 'player' ? fighter.weapon : -1;
    if (type === 'jump') sound('jump', event);
    else if (type === 'hop') sound('jump', event, { pitch: 1.35 });
    else if (type === 'airjump') sound(fighter.gliding ? 'wings' : 'jump', event, { pitch: fighter.gliding ? 1 : 1.25 });
    else if (type === 'bounce') sound('bounce', event);
    else if (type === 'land') sound('land', event, { pitch: kind === 'rock' ? 0.6 : 1 });
    else if (type === 'roll' || type === 'dash' || type === 'throw' || type === 'boom' || type === 'slam' || type === 'burn' || type === 'change' || type === 'call' || type === 'storm' || type === 'blaze' || type === 'singe' || type === 'nova') sound(type, event);
    else if (type === 'roar') {
      sound('growl', event, { gain: 2.2, pitch: event.angry ? 0.55 : 0.65, wet: 0.5 });
      sound('rise', event, { gain: 1.2, pitch: 0.7 });
    }
    else if (type === 'tell') sound('growl', event, { gain: 1.3, pitch: 0.7 });
    else if (type === 'crash') sound('boom', event, { gain: 0.55, pitch: 1.25, spread: 0.15 });
    else if (type === 'ray') sound('storm', event, { gain: 0.4, pitch: 1.2, spread: 0.1 });
    else if (type === 'rush') sound('dash', event, { gain: 1.5, pitch: 0.55 });
    else if (type === 'charge') sound('charge', event, { pitch: event.count === 1 ? 1 : 1.26, spread: 0 });
    else if (type === 'splash') sound('splash', event, { gain: event.size });
    else if (type === 'spring') {
      sound('splash', event, { gain: 1.4, pitch: 0.8 });
      sound('whirl', event, { wet: 0.3 });
    }
    else if (type === 'lift' || type === 'board') sound('burner', event);
    else if (type === 'dock') sound('land', event);
    else if (type === 'swing') sound(weapon === 1 ? 'swingHammer' : 'swingSword', event, { pitch: 1 - fighter.combo * 0.08 });
    else if (type === 'finisher' && weapon === 1) sound('finisher', event);
    else if (type === 'windup' || type === 'taunt') sound('growl', event, { pitch: type === 'taunt' ? 1.15 : 0.95 });
    else if (type === 'shoot') sound(event.shot === 'magic' ? 'magic' : 'sling', event);
    else if (type === 'fizzle') sound(event.shot === 'magic' ? 'hitMagic' : 'hitPebble', event, { gain: 0.4 });
    else if (type === 'hit') {
      sound(kind === 'player' ? 'hitHero' : HITS[event.by.weapon] ?? 'hitHammer', event, { pitch: 1.06 - event.hurts * 0.07 });
      // A deep thump under the heavy ones
      if (kind === 'rock' && event.close && event.hurts > 1) sound('slam', event, { gain: 0.55, pitch: 1.3 });
    }
    else if (type === 'block') sound('dome', event);
    else if (type === 'down') sound(kind === 'rock' ? 'crumble' : 'heroDown', event);
    else if (type === 'return') sound(kind === 'rock' ? 'rise' : 'heroBack', event);
  }

  const feet = new WeakMap(); // fighter -> { x, z, walked, flap, talking }
  function walk(world, dt) {
    for (const f of world.fighters) {
      let foot = feet.get(f);
      if (!foot) feet.set(f, foot = { x: f.x, z: f.z, walked: 0, flap: 0, talking: false });
      const moved = Math.hypot(f.x - foot.x, f.z - foot.z);
      foot.x = f.x;
      foot.z = f.z;
      if (f.kind === 'villager' && Boolean(f.talking) !== foot.talking) {
        foot.talking = !foot.talking;
        if (foot.talking) sound(f.spawn.folk === 'owl' ? 'hoot' : 'talk', f, { pitch: 1.25 - (f.hero % 5) * 0.1 });
      }
      foot.flap = f.gliding ? foot.flap + dt : 0;
      if (foot.flap > 0.8) {
        foot.flap = 0.1;
        sound('flap', f);
      }
      if (!f.grounded || f.down > 0 || f.dash > 0 || moved > 2) continue;
      foot.walked += moved;
      if (foot.walked < STRIDE[f.kind]) continue;
      foot.walked = 0;
      if (f.kind === 'rock') {
        sound('stepMonster', f);
        continue;
      }
      if (f.wading) {
        sound('splash', f, { gain: 0.3, pitch: 1.3, spread: 0.15 });
        continue;
      }
      const { snow, volcano, desert, canyon } = biomes(f.x, f.z);
      const below = buried(f), up = land.aloft(f.x, f.y, f.z);
      const paved = up ? false : below || f.y > land.height(f.x, f.z) + 0.15 || Math.hypot(f.x - land.village.x, f.z - land.village.z) < 13;
      if (desert + canyon > 0.5 && !paved && !up) {
        sound('stepSnow', f, { gain: 0.6, pitch: 0.75, spread: 0.1, wet: 0 });
        continue;
      }
      sound(snow > 0.5 && !below && !up ? 'stepSnow' : (volcano > 0.5 && !up) || paved ? 'stepStone' : 'stepGrass', f, { gain: f.kind === 'villager' ? 0.5 : 1, spread: 0.1, wet: 0 });
    }
  }

  /** slow: how gently it follows, in seconds. */
  function place(name, level, slow = 0.7) {
    if (!loops[name]) {
      if (level < 0.01 || !get(name)) return;
      const source = new AudioBufferSourceNode(ctx, { buffer: get(name)[0], loop: true });
      const volume = new GainNode(ctx, { gain: 0 });
      source.connect(volume).connect(out);
      source.start();
      loops[name] = volume.gain;
    }
    loops[name].setTargetAtTime(level, ctx.currentTime, slow);
  }

  const falls = land.caves ? [...land.caves.mouths.filter((m) => m.look === 'waterfall').map(({ x, z }) => ({ x, z, mouth: true })), ...land.caves.ponds.filter((p) => p.fall).map(({ x, z }) => ({ x, z, under: true }))] : [];
  let bird = 2, bubble = 1, drip = 1, settle = 0;
  function surroundings(dt, here) {
    const below = here.crystal + here.colony + here.icecave + here.shrooms + here.magma + here.goldmine + here.grotto + here.tunnel;
    settle -= dt;
    if (settle <= 0) {
      settle = 0.25;
      let spring = Infinity;
      if (land.ways) for (const f of listeners) if (!buried(f)) spring = Math.min(spring, f.ride?.kind === 'spring' ? 0 : Math.hypot(f.x - land.ways.spring[0].x, f.z - land.ways.spring[0].z));
      place('wind', (0.25 + 0.4 * here.forest + 0.35 * here.sky + 0.3 * here.desert + 0.35 * here.canyon) * (1 - below) + 0.7 * Math.max(0, 1 - spring / 18) ** 1.5, 2);
      place('coldwind', here.snow + 0.3 * here.icecave, 2);
      place('rumble', here.volcano + here.magma * 0.6 + below * 0.3);
      let camp = Infinity;
      for (const c of land.camps) for (const f of listeners) if (Boolean(c.under) === buried(f)) camp = Math.min(camp, Math.hypot(f.x - c.x, f.z - c.z));
      let fall = Infinity;
      for (const c of falls) for (const f of listeners) if (c.under === buried(f) || c.mouth) fall = Math.min(fall, Math.hypot(f.x - c.x, f.z - c.z));
      place('waterfall', 0.9 * Math.max(0, 1 - fall / 22) ** 1.6);
      place('fire', Math.max(0, 1 - camp / 9));
    }
    const calm = 1 - here.snow - here.volcano - 0.8 * here.desert - 0.6 * here.canyon - 0.5 * here.swamp - below;
    drip -= dt * below;
    if (drip < 0) {
      drip = 0.8 + Math.random() * 3;
      const f = listeners[Math.floor(Math.random() * listeners.length)];
      if (buried(f)) sound('drip', { x: f.x + Math.random() * 14 - 7, y: f.y, z: f.z + Math.random() * 14 - 7 }, { spread: 0.25, gain: 0.8 });
    }
    bird -= dt * Math.max(0, calm) * (0.5 + here.forest);
    if (bird < 0) {
      bird = 2 + Math.random() * 6;
      const f = listeners[Math.floor(Math.random() * listeners.length)];
      const a = Math.random() * Math.PI * 2;
      sound('bird', { x: f.x + Math.cos(a) * 9, z: f.z + Math.sin(a) * 9 }, { wet: 0.5, spread: 0.12 });
    }
    bubble -= dt;
    if (bubble < 0) {
      bubble = 0.3 + Math.random() * 1.1;
      const deep = listeners.some(buried), all = deep ? land.caves.lakes : land.pools;
      const wet = here.grotto > 0.4 ? land.caves.ponds : !deep && here.swamp > 0.4 ? land.bogs : all;
      const lava = wet[Math.floor(Math.random() * wet.length)]; // it also bubbles in the swamp
      if (lava) sound('bubble', deep ? { x: lava.x, y: lava.y, z: lava.z } : { x: lava.x, z: lava.z }, { spread: 0.3 });
    }
  }

  // Soft music that makes itself up: a short tune, a pause, another tune. Fights make it step back.
  let battle = false;
  const tune = { wait: 2, left: 0, at: 3, bar: 0, count: 0, phrase: null, again: false, heat: 0 };
  const playNote = (voice, step, gain) => sound(voice, null, { pitch: 2 ** ((step - MUSIC_PITCH[voice]) / 12), gain, spread: 0.001, wet: 0.45 });
  function music(dt, here) {
    tune.heat = Math.max(0, tune.heat - dt / 6);
    tune.wait -= dt;
    if (tune.wait > 0) return;
    const name = battle ? 'battle' : ['sky', 'snow', 'swamp', 'canyon', 'volcano', 'desert', 'forest', 'crystal', 'colony', 'icecave', 'shrooms', 'magma', 'goldmine', 'grotto'].find((b) => here[b] > 0.5) ?? 'village';
    const { notes, bass, beat, voice, rest } = TUNES[name];
    const quiet = 1 - 0.65 * Math.min(1, tune.heat);
    if (tune.left === 0) {
      // Every other tune repeats the last one, so there is something to recognise.
      tune.again = !tune.again && tune.phrase?.name === name;
      if (!tune.again) {
        const steps = [];
        for (let i = 0; i < 16; i++) {
  
          const rests = Math.random() < (i % 4 === 0 ? 0.12 : i % 2 ? 0.62 : 0.4);
          tune.at = Math.max(0, Math.min(notes.length - 1, tune.at + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
          steps.push(rests ? null : tune.at);
        }
        steps[14] = steps[15] = null; // room to breathe at the end
        tune.phrase = { name, steps };
      }
      tune.left = 16;
    }
    if (tune.phrase.name !== name) { // walked into another place in the middle of a tune
      tune.left = 0;
      tune.wait = 1.5;
      return;
    }
    const i = 16 - tune.left;
    const step = tune.phrase.steps[i];
    if (step !== null) playNote(voice, notes[step] + 12, (0.24 + (i % 4 ? 0 : 0.05) + Math.random() * 0.05) * quiet);
    if (i % 4 === 0) playNote('low', bass[i / 4], 0.3 * quiet);
    if (i % 4 === 2) playNote('string', bass[(i - 2) / 4] + 7, 0.1 * quiet);
    tune.left--;
    tune.wait += beat * (i % 2 ? 0.94 : 1.06);
    if (tune.left === 0) tune.wait = rest[0] + Math.random() * (rest[1] - rest[0]);
  }

  return {
    play(event) {
      if (event.type === 'hit') tune.heat = 1.5;
      play(event);
    },
    /** A sound for everyone: talking, gold and the shop. */
    ui(name) {
      if (name) sound(name, null, { spread: 0.01, wet: 0.2 });
    },
    /** On during the fight for the castle. */
    battle(on) { battle = on; },
    /** fighters: the heroes of the players. */
    update(dt, fighters, world) {
      if (!fighters.length) return;
      wake(); // a controller press doesn't tell the page, so keep trying now and then
      listeners = fighters;
      if (ctx.state !== 'running') return;
      walk(world, dt);
      const here = { forest: 0, snow: 0, desert: 0, volcano: 0, crystal: 0, colony: 0, icecave: 0, shrooms: 0, magma: 0, goldmine: 0, grotto: 0, tunnel: 0, sky: 0, swamp: 0, canyon: 0 }; // shares, 0 to 1
      for (const f of fighters) {
        const b = buried(f) ? land.caves.shares(f.x, f.z) : land.aloft(f.x, f.y, f.z) ? { sky: 1 } : biomes(f.x, f.z);
        if (buried(f)) b.tunnel = Math.max(0, 1 - Object.values(b).reduce((sum, s) => sum + s, 0));
        for (const k in here) here[k] += (b[k] ?? 0) / fighters.length;
      }
      surroundings(dt, here);
      music(dt, here);
    },
  };
}
