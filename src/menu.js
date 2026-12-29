// The menus: the title, the pause menu of a player, the pictures of the controls, and "are you sure?".
// Works with any controller, the keyboard, a mouse or a finger.
import { rings, startButton, stick } from './buttons.js';

const CONTROLS = [
  ['walk', stick('all'), 'Walk'],
  ['jump', rings('jump'), 'Jump, roll or hop'],
  ['attack', rings('attack'), 'Attack, talk'],
  ['special', rings('block'), 'Special move'],
  ['swap', rings('swap'), 'Change hero'],
  ['menu', startButton, 'Menu'],
];

// Each page: a heading, and buttons as [icon, words, what it does]. back: what B does.
export const PAGES = {
  title: {
    buttons: ({ begun, done }) => [...(begun ? [['▶️', 'Continue adventure', 'carryOn'], ['🗺️', 'New adventure', 'askNew']] : [['🗺️', 'Adventure', 'adventure']]), done ? ['🌈', 'Free play', 'start'] : ['🔒', 'Free play', 'locked'], ['🎮', 'Controls', 'controls'], ['🚪', 'Quit', 'askQuit']],
    at: ({ begun, done }) => (done && !begun ? 1 : 0), // the first time, the adventure
  },
  new: { heading: 'Start the adventure over?', buttons: [['🗺️', 'Yes, start over', 'adventure'], ['💚', 'No, keep it', 'back']], at: 1, back: 'back' },
  // Only after the adventure has been finished once
  pick: { heading: 'All together, or as one hero?', buttons: ({ heroes }) => [['🌈', 'All together', 'together'], ...heroes.map(({ name, heart, won }, i) => [heart, `Only ${name}${won ? ' 🏆' : ''}`, `lead${i}`])], back: 'title' },
  pause: { buttons: [['▶️', 'Keep playing', 'resume'], ['👋', 'Leave the game', 'leave'], ['🏠', 'Menu', 'askMenu']], back: 'resume' },
  controls: { buttons: [['👍', 'Got it', 'back']], back: 'back' },
  quit: { heading: 'Are you sure?', buttons: [['🚪', 'Yes, quit', 'quit'], ['💚', 'No, stay', 'back']], at: 1, back: 'back' },
  menu: { heading: 'Stop the game for everyone?', buttons: [['🏠', 'Yes, stop', 'menu'], ['💚', 'No, keep playing', 'back']], at: 1, back: 'back' },
  chapter: { buttons: [['▶️', 'Go!', 'go']], calm: true },
  bye: { heading: 'Bye bye! 👋', buttons: [['▶️', 'Play again', 'title']], back: 'title' },
};

/**
 * element: gets the pages. state(): { begun, done: about the adventure, heroes: [{ name, heart, won }], trophies: HTML }.
 * act: what to do for 'adventure', 'together', 'carryOn', 'lead' (with the number of a hero), 'start' (free play, only once the adventure is done), 'go' (from a chapter card), 'resume', 'leave', 'menu' and 'quit', each called with
 * the device that chose it (undefined for a mouse or finger).
 */
export function createMenu(element, act, sound, state) {
  let page = null, home = 'title', at = 0;
  let owner = null; // in the pause menu: whose it is
  let options = [], buttons = [];
  let wait = 0; // seconds until a page that comes up in the middle of the game listens to buttons
  const held = new Map(); // device -> what was pushed a moment ago: { lean, wait, back }

  const point = (i) => {
    at = i;
    options.forEach((b, k) => b.classList.toggle('on', k === at));
  };
  /** card: { heading, body } of a chapter, as HTML. */
  function open(name, card) {
    const old = page;
    page = name;
    if (name === 'title' || name === 'pause') home = name;
    element.hidden = !name;
    document.body.dataset.menu = name ?? '';
    if (!name) return;
    const now = state(), { heading = card?.heading, calm } = PAGES[name], of = (value) => (typeof value === 'function' ? value(now) : value);
    buttons = of(PAGES[name].buttons);
    const first = of(PAGES[name].at) ?? 0;
    wait = calm ? 0.9 : 0;
    const parts = [];
    if (name === 'title') parts.push('<h1>Adventure Valley</h1>');
    if (name === 'pause') parts.push(`<h2><b style="background:${owner.color}">${owner.name}</b></h2>`);
    if (heading) parts.push(`<h2>${heading}</h2>`);
    if (card) parts.push(card.body);
    if (name === 'title' && now.done) parts.push(now.trophies);
    if (name === 'controls') parts.push(`<div class="cards">${CONTROLS.map(([picture, button, words]) => `<figure><img src="./pictures/${picture}.webp" alt="" width="360" height="225"><figcaption>${button}<span>${words}</span></figcaption></figure>`).join('')}</div>`);
    parts.push(`<nav>${buttons.map(([icon, words, what]) => `<button type="button" tabindex="-1"${what === 'locked' ? ' class="locked"' : ''}><i>${icon}</i> ${words}</button>`).join('')}</nav>`);
    element.innerHTML = parts.join('');
    element.className = `menu ${name}`;
    options = [...element.querySelectorAll('nav button')];
    options.forEach((button, i) => {
      button.addEventListener('pointerenter', () => point(i));
      button.addEventListener('pointerdown', (e) => e.preventDefault()); // keeps the keyboard with the game
      button.addEventListener('click', () => choose(buttons[i][2]));
    });
    // Coming back from a page, its own button is still the chosen one.
    const from = buttons.findIndex(([, , what]) => what.toLowerCase() === old || what === `ask${old?.[0].toUpperCase()}${old?.slice(1)}`);
    point(from < 0 ? first : from);
  }

  function choose(what, device) {
    if (what === 'locked') {
      // Free play opens once the adventure has been finished.
      sound('poor');
      options[at].classList.remove('no');
      void options[at].offsetWidth; // restarts the shake
      options[at].classList.add('no');
      return;
    }
    sound(what === 'back' || what === 'resume' ? 'close' : 'open');
    if (what === 'controls') open('controls');
    else if (what === 'askQuit') open('quit');
    else if (what === 'askMenu') open('menu');
    else if (what === 'askNew') open('new');
    else if (what === 'back') open(home);
    else if (what === 'title') open('title');
    else if (what.startsWith('lead')) act.lead(device, Number(what.slice(4)));
    else act[what](device, owner);
  }

  return {
    get page() { return page; },
    get owner() { return owner; },
    open,
    /** who: { device, name, color } of the player who pressed start. */
    pause(who, inputs) {
      owner = who;
      // Whatever is pushed right now only counts once it is let go.
      for (const [device, state] of inputs) held.set(device, { lean: 1, wait: 0.5, back: state.block });
      sound('open');
      open('pause');
    },
    close() {
      owner = null;
      open(null);
    },
    /** inputs: from pollInputs. */
    update(inputs, dt) {
      // The one who opened the pause menu works it, unless their controller is gone.
      wait = Math.max(0, wait - dt);
      const only = owner && inputs.has(owner.device) ? owner.device : null;
      for (const [device, state] of inputs) {
        const was = held.get(device) ?? { lean: 0, wait: 0, back: false };
        const push = Math.abs(state.y) > 0.5 ? Math.sign(state.y) : Math.abs(state.x) > 0.5 ? Math.sign(state.x) : 0;
        const wait = push ? was.wait - dt : 0;
        const moves = push !== 0 && (was.lean === 0 || wait <= 0);
        held.set(device, { lean: push, wait: moves ? (was.lean === 0 ? 0.45 : 0.22) : wait, back: state.block });
        if (wait > 0 || (only && device !== only)) continue;
        const { back } = PAGES[page];
        if (moves && buttons.length > 1) {
          point((at + push + buttons.length) % buttons.length);
          sound('tick');
        }
        if (state.jump || (state.start && page === 'title')) return choose(buttons[at][2], device);
        if (back && ((state.block && !was.back) || state.start)) return choose(back, device);
      }
    },
  };
}
