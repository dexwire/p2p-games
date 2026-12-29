// Reads gamepads (standard layout), two keyboard stand-ins for testing, and the touch screen (see touch.js).

const BUTTON = { A: 0, B: 1, X: 2, Y: 3, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DEADZONE = 0.22;

const KEYBOARDS = {
  'keys-1': { name: 'WASD', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', attack: 'KeyF', block: 'KeyG', swap: 'KeyE', start: 'Escape' },
  'keys-2': { name: 'Arrows', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', jump: 'Enter', attack: 'Period', block: 'Slash', swap: 'Comma', start: 'Backspace' },
};

const GAME_KEYS = new Set(Object.values(KEYBOARDS).flatMap(({ name, ...keys }) => Object.values(keys)));
const held = new Set();
const tapped = new Set(); // keeps a tap that starts and ends between two frames

addEventListener('keydown', (e) => {
  if (!GAME_KEYS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
  // Leave Enter and Space alone on a focused button.
  if (e.target instanceof HTMLButtonElement) return;
  e.preventDefault();
  held.add(e.code);
  tapped.add(e.code);
});
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => held.clear());

// Each axis has its own deadzone, so a slightly crooked push still goes straight.
export function axis(value) {
  const size = Math.abs(value ?? 0);
  if (size < DEADZONE) return 0;
  return Math.sign(value) * Math.min(1, (size - DEADZONE) / (1 - DEADZONE));
}

function readPad(pad) {
  const down = (i) => Boolean(pad.buttons[i]?.pressed);
  const dpadX = down(BUTTON.RIGHT) - down(BUTTON.LEFT);
  const dpadY = down(BUTTON.DOWN) - down(BUTTON.UP);
  return {
    name: `Controller ${pad.index + 1}`,
    x: dpadX || axis(pad.axes[0]),
    y: dpadY || axis(pad.axes[1]),
    jump: down(BUTTON.A),
    attack: down(BUTTON.X),
    block: down(BUTTON.B),
    swap: down(BUTTON.Y),
    start: down(BUTTON.START),
  };
}

function readKeyboard(k) {
  const down = (code) => held.has(code) || tapped.has(code);
  return {
    name: `Keyboard ${k.name}`,
    x: down(k.right) - down(k.left),
    y: down(k.down) - down(k.up),
    jump: down(k.jump),
    attack: down(k.attack),
    block: down(k.block),
    swap: down(k.swap),
    start: down(k.start),
  };
}

let previous = new Map();
const others = new Map();

/** Adds a device that is not read here. read(): its state, with the stick as it is, or null while it is not there. */
export const addDevice = (id, read) => others.set(id, read);

/** Returns a Map of device id -> state. jump, attack, swap and start are true only on the frame they are pressed. jumpHeld stays true. */
export function pollInputs() {
  const raw = new Map();
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (pad?.connected) raw.set(`pad-${pad.index}`, readPad(pad));
  }
  for (const id in KEYBOARDS) raw.set(id, readKeyboard(KEYBOARDS[id]));
  for (const [id, read] of others) {
    const now = read();
    if (now) raw.set(id, { ...now, x: axis(now.x), y: axis(now.y) });
  }
  tapped.clear();

  const result = new Map();
  for (const [id, now] of raw) {
    const before = previous.get(id);
    result.set(id, {
      ...now,
      jump: now.jump && !before?.jump,
      jumpHeld: now.jump,
      attack: now.attack && !before?.attack,
      swap: now.swap && !before?.swap,
      start: now.start && !before?.start,
    });
  }
  previous = raw;
  return result;
}
