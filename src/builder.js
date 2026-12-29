// The panel of the magic mirror in the castle, for one player: pick a creature, how it moves, a colour, a weapon, a special move and a size.
// The hero changes with every choice, also for what they do not have yet. That has to be unlocked by a quest, and then bought.
import { COLORS, PARTS, partOf, turned } from './builds.js';
import { rings, stick } from './buttons.js';
import { hintOf, isUnlocked } from './unlocks.js';
import { buy, saveWallets } from './wallet.js';

/** What a choice looks like: a sign or a dab of colour. */
function sign(part, choices, at) {
  if (part === 'color') return COLORS[at] ? `<i class="dab" style="background:${COLORS[at]}"></i>` : '<i>🎨</i>';
  return `<i>${choices[at]}</i>`;
}

/** element: the player's view. change(build): turns the hero into it. villagers: see land.js. bought(): called after something was paid for. */
export function createBuilder(element, wallet, change, sound, villagers, bought) {
  const panel = document.createElement('div');
  panel.className = 'builder';
  panel.hidden = true;
  panel.innerHTML = `${PARTS.map(({ name }) => `<div class="part" role="img" aria-label="${name}"><b></b><span></span><b></b></div>`).join('')}<p><span class="hint"></span>${stick('all')} <button type="button" class="do" tabindex="-1">${rings('jump')} <span class="deal"></span></button> <button type="button" class="out" tabindex="-1">${rings('block')} ↩️</button></p>`;
  element.append(panel);
  const rows = [...panel.querySelectorAll('.part')];
  const deal = panel.querySelector('.deal');
  const hint = panel.querySelector('.hint');
  let build = null;
  let done = null; // what to do in the end
  let row = 0;
  let leaning = null; // which way the stick points. null: nobody looked yet
  let held = 0; // seconds until it moves again

  const chosen = (i) => partOf(PARTS[i].part, build[PARTS[i].part]);
  const has = ({ id, free }) => free || wallet.owned.has(id);
  const show = () => {
    rows.forEach((cell, i) => {
      const { part, choices } = PARTS[i], it = chosen(i);
      cell.classList.toggle('on', i === row);
      cell.classList.toggle('missing', !has(it));
      cell.children[1].innerHTML = sign(part, choices, build[part]) + (has(it) ? '' : `<small>${isUnlocked(it.id) ? '💰' : '🔒'}</small>`);
    });
    // What the bottom button does: buy, go to what is still missing, or be done. Above it the price, or the quest that opens something locked.
    const it = chosen(row), open = isUnlocked(it.id);
    deal.textContent = has(it) ? (rows.every((_, i) => has(chosen(i))) ? '✅' : '🔎') : open ? '🛍️' : '🔒';
    hint.innerHTML = has(it) ? '' : open ? `💰 ${it.price}` : `👉 ${hintOf(it.id, villagers)}`;
  };
  /** Buys what is chosen in this line. With that settled, goes on to the next thing that is missing, or finishes. */
  const press = () => {
    const it = chosen(row);
    if (has(it)) {
      const missing = rows.findIndex((_, i) => !has(chosen(i)));
      if (missing < 0) return finish(build);
      row = missing;
      sound('tick');
      return show();
    }
    const result = buy(wallet, it, isUnlocked(it.id));
    sound(result === 'buy' ? 'buy' : 'poor');
    if (result === 'buy') {
      saveWallets();
      bought();
    } else {
      rows[row].classList.remove('no');
      void rows[row].offsetWidth; // restarts the shake
      rows[row].classList.add('no');
    }
    show();
  };
  const finish = (result) => {
    panel.hidden = true;
    sound(result ? 'wear' : 'close');
    done(result);
  };

  /** by: 1 for the next choice in the line, -1 for the one before. */
  const turn = (by) => {
    build = turned(build, PARTS[row], by);
    change(build);
  };

  // With a finger or a mouse: the left half of a line goes back, the right half on.
  panel.addEventListener('pointerdown', (e) => e.preventDefault()); // keeps the keyboard with the game
  panel.querySelector('.do').addEventListener('click', press);
  panel.querySelector('.out').addEventListener('click', () => finish(null));
  rows.forEach((cell, i) => cell.addEventListener('click', (e) => {
    const { left, width } = cell.getBoundingClientRect();
    row = i;
    turn(e.clientX < left + width / 2 ? -1 : 1);
    sound('tick');
    show();
  }));

  return {
    get open() { return !panel.hidden; },
    /** start: the build to begin with. then(build): called at the end, with null when the player changed their mind. */
    enter(start, then) {
      build = start;
      done = then;
      row = 0;
      leaning = null;
      panel.hidden = false;
      show();
      sound('open');
    },
    /** Leaves everything as it was before. */
    close() { finish(null); },
    /** input: the player's buttons. back: true on the press of B. */
    update(input, back, dt) {
      const sideways = Math.abs(input.x) >= Math.abs(input.y);
      const push = sideways ? input.x : input.y, by = Math.sign(push);
      const lean = Math.abs(push) < 0.5 ? '' : `${sideways ? 'x' : 'y'}${by}`;
      let moves = false;
      held -= dt;
      if (leaning === null) held = 0.6; // still pushed from walking up to the mirror
      else if (lean && lean !== leaning) [moves, held] = [true, 0.4];
      else if (lean && held <= 0) [moves, held] = [true, 0.2];
      leaning = lean;
      if (moves) {
        if (sideways) turn(by);
        else row = (row + by + PARTS.length) % PARTS.length;
        sound('tick');
        show();
      }
      if (input.jump) press();
      else if (back) finish(null);
    },
  };
}
