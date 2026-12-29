// The controls on a touch screen, for one player: a stick on the left, three buttons at the bottom right,
// the next hero at the top right, and the menu at the top left.
import { startButton } from './buttons.js';

const REACH = 46; // pixels from the middle to a full push
const ROOM = 70; // the stick keeps this far from the edges
const PLAIN = { jump: '⏫', attack: '⚔️', block: '🔥' }; // before there is a hero

/** How far the stick is pushed, from -1 to 1 each way, but never further than 1 altogether. */
export function lean(dx, dy, reach = REACH) {
  const far = Math.max(reach, Math.hypot(dx, dy));
  return { x: dx / far, y: dy / far };
}

/** For a finger on the screen, the last thing that touched it. */
export function createTouch(element) {
  element.innerHTML = `<div class="ground"><div class="base"><i></i></div></div>${['attack', 'block', 'jump', 'swap', 'start'].map((name) => `<button type="button" class="${name}" data-button="${name}" tabindex="-1" aria-label="${{ attack: 'Attack or talk', block: 'Special move', jump: 'Jump', swap: 'Change hero', start: 'Menu' }[name]}">${name === 'start' ? startButton : ''}</button>`).join('')}`;
  const ground = element.querySelector('.ground'), base = element.querySelector('.base'), knob = base.firstChild;
  const buttons = Object.fromEntries([...element.querySelectorAll('button')].map((b) => [b.dataset.button, b]));
  let finger = matchMedia('(pointer: coarse)').matches; // whether the last one to point at something was a finger
  let used = false;
  const held = new Map(); // finger -> the button it is on
  const tapped = new Set(); // keeps a tap that starts and ends between two frames
  let thumb = null; // the finger on the stick: { id, x, y: the middle }
  let push = { x: 0, y: 0 };

  addEventListener('pointerdown', (e) => {
    finger = e.pointerType !== 'mouse';
    used ||= finger;
  }, true);

  const show = () => { for (const name in buttons) buttons[name].classList.toggle('down', [...held.values()].includes(name)); };
  const drop = () => {
    thumb = null;
    push = { x: 0, y: 0 };
    base.removeAttribute('style');
    knob.removeAttribute('style');
    base.classList.remove('down');
  };
  function release() {
    if (!thumb && !held.size && !tapped.size) return;
    held.clear();
    tapped.clear();
    drop();
    show();
  }

  const follow = (e) => {
    push = lean(e.clientX - thumb.x, e.clientY - thumb.y);
    knob.style.translate = `${push.x * REACH}px ${push.y * REACH}px`;
  };
  ground.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (thumb) return;
    // The stick comes to the thumb, as nobody looks at it while playing.
    const area = ground.getBoundingClientRect();
    const x = Math.max(area.left + ROOM, Math.min(area.right, e.clientX)), y = Math.max(area.top, Math.min(area.bottom - ROOM, e.clientY));
    thumb = { id: e.pointerId, x, y };
    Object.assign(base.style, { left: `${x - area.left}px`, top: `${y - area.top}px`, bottom: 'auto' });
    base.classList.add('down');
    ground.setPointerCapture(e.pointerId);
    follow(e);
  });
  ground.addEventListener('pointermove', (e) => { if (thumb?.id === e.pointerId) follow(e); });
  for (const name in buttons) {
    buttons[name].addEventListener('pointerdown', (e) => {
      e.preventDefault(); // keeps the keyboard with the game
      buttons[name].setPointerCapture(e.pointerId);
      held.set(e.pointerId, name);
      tapped.add(name);
      show();
    });
  }
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (e) => {
      if (thumb?.id === e.pointerId) drop();
      if (held.delete(e.pointerId)) show();
    });
  }
  addEventListener('blur', release);
  // Or else lifting the finger would click on the shop or the menu that has just opened below it.
  element.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  element.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press

  const written = new Map();
  const write = (key, value, change) => {
    if (written.get(key) === value) return;
    written.set(key, value);
    change(value);
  };

  return {
    get finger() { return finger; },
    /** For pollInputs. Null on a device that nobody has touched. */
    read() {
      if (!used) return null;
      const on = new Set([...held.values(), ...tapped]);
      tapped.clear();
      return { name: 'Touch', ...push, jump: on.has('jump'), attack: on.has('attack'), block: on.has('block'), swap: on.has('swap'), start: on.has('start') };
    },
    /**
     * fingers: whether pictures of buttons are those on the screen. playing: whether the controls are there.
     * panel: the shop or the mirror is open, which have buttons of their own. moves: a sign for each of the three buttons.
     * next: the hero that the button at the top changes to, in HTML. sign: what the left button does here, or null. lesson: the button to learn, or null.
     */
    update({ fingers, playing = false, panel = false, moves = Object.values(PLAIN), next = '', sign = null, lesson = null }) {
      write('fingers', fingers, (on) => document.body.toggleAttribute('data-touch', on));
      if (!playing || panel) release();
      write('playing', playing, (on) => { element.hidden = !on; });
      write('panel', panel, (on) => element.classList.toggle('panel', on));
      ['jump', 'attack', 'block'].forEach((name, i) => {
        write(`--${name}`, moves[i], (move) => document.body.style.setProperty(`--${name}`, `"${move}"`));
        write(name, (name === 'attack' && sign) || moves[i], (move) => { buttons[name].textContent = move; });
      });
      write('sign', sign !== null, (on) => buttons.attack.classList.toggle('talks', on));
      write('swap', next, (html) => { buttons.swap.innerHTML = html; });
      write('lesson', lesson, (which) => {
        for (const name in buttons) buttons[name].classList.toggle('learn', name === which);
        base.classList.toggle('learn', which === 'stick');
      });
    },
  };
}
