// The menus: the title, the pause menu of a player, the pictures of the controls, and "are you sure?".
// Works with any controller, the keyboard, a mouse or a finger.
import { rings, stick } from './buttons.js';

const CONTROLS = [
  ['walk', stick('all'), 'Walk'],
  ['jump', rings('jump'), 'Jump or roll'],
  ['attack', rings('attack'), 'Attack, talk'],
  ['special', rings('block'), 'Special move'],
  ['swap', rings('swap'), 'Change hero'],
  ['menu', '<span class="start-button" role="img" aria-label="start button"><i></i></span>', 'Menu'],
];

// Each page: a heading, and buttons as [icon, words, what it does]. back: what B does.
const PAGES = {
  title: { buttons: [['▶️', 'Start', 'start'], ['🎮', 'Controls', 'controls'], ['🚪', 'Quit', 'askQuit']] },
  pause: { buttons: [['▶️', 'Keep playing', 'resume'], ['👋', 'Leave the game', 'leave'], ['🏠', 'Menu', 'askMenu']], back: 'resume' },
  controls: { buttons: [['👍', 'Got it', 'back']], back: 'back' },
  quit: { heading: 'Are you sure?', buttons: [['🚪', 'Yes, quit', 'quit'], ['💚', 'No, stay', 'back']], at: 1, back: 'back' },
  menu: { heading: 'Stop the game for everyone?', buttons: [['🏠', 'Yes, stop', 'menu'], ['💚', 'No, keep playing', 'back']], at: 1, back: 'back' },
  bye: { heading: 'Bye bye! 👋', buttons: [['▶️', 'Play again', 'title']], back: 'title' },
};

/**
 * element: gets the pages. act: what to do for 'start', 'resume', 'leave', 'menu' and 'quit', each called with
 * the device that chose it (undefined for a mouse or finger).
 */
export function createMenu(element, act, sound) {
  let page = null, home = 'title', at = 0;
  let owner = null; // in the pause menu: whose it is
  let options = [];
  const held = new Map(); // device -> what was pushed a moment ago: { lean, wait, back }

  const point = (i) => {
    at = i;
    options.forEach((b, k) => b.classList.toggle('on', k === at));
  };
  function open(name) {
    const old = page;
    page = name;
    if (name === 'title' || name === 'pause') home = name;
    element.hidden = !name;
    document.body.dataset.menu = name ?? '';
    if (!name) return;
    const { heading, buttons, at: first = 0 } = PAGES[name];
    const parts = [];
    if (name === 'title') parts.push('<h1>Adventure Valley</h1>');
    if (name === 'pause') parts.push(`<h2><b style="background:${owner.color}">${owner.name}</b></h2>`);
    if (heading) parts.push(`<h2>${heading}</h2>`);
    if (name === 'controls') parts.push(`<div class="cards">${CONTROLS.map(([picture, button, words]) => `<figure><img src="./pictures/${picture}.webp" alt="" width="360" height="225"><figcaption>${button}<span>${words}</span></figcaption></figure>`).join('')}</div>`);
    parts.push(`<nav>${buttons.map(([icon, words]) => `<button type="button" tabindex="-1"><i>${icon}</i> ${words}</button>`).join('')}</nav>`);
    element.innerHTML = parts.join('');
    element.className = `menu ${name}`;
    options = [...element.querySelectorAll('nav button')];
    options.forEach((button, i) => {
      button.addEventListener('pointerenter', () => point(i));
      button.addEventListener('pointerdown', (e) => e.preventDefault()); // keeps the keyboard with the game
      button.addEventListener('click', () => choose(buttons[i][2]));
    });
    // Coming back from a page, its own button is still the chosen one.
    point(Math.max(first, buttons.findIndex(([, , what]) => what.toLowerCase() === old || what === `ask${old?.[0].toUpperCase()}${old?.slice(1)}`)));
  }

  function choose(what, device) {
    sound(what === 'back' || what === 'resume' ? 'close' : 'open');
    if (what === 'controls') open('controls');
    else if (what === 'askQuit') open('quit');
    else if (what === 'askMenu') open('menu');
    else if (what === 'back') open(home);
    else if (what === 'title') open('title');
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
      const only = owner && inputs.has(owner.device) ? owner.device : null;
      for (const [device, state] of inputs) {
        const was = held.get(device) ?? { lean: 0, wait: 0, back: false };
        const push = Math.abs(state.y) > 0.5 ? Math.sign(state.y) : Math.abs(state.x) > 0.5 ? Math.sign(state.x) : 0;
        const wait = push ? was.wait - dt : 0;
        const moves = push !== 0 && (was.lean === 0 || wait <= 0);
        held.set(device, { lean: push, wait: moves ? (was.lean === 0 ? 0.45 : 0.22) : wait, back: state.block });
        if (only && device !== only) continue;
        const { buttons, back } = PAGES[page];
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
