// The shop panel of one player, with the goods of the seller they talk to. The hero tries on whatever is selected.
import { ITEMS } from './cosmetics.js';
import { rings, stick } from './buttons.js';
import { hintOf, isUnlocked } from './unlocks.js';
import { choose, saveWallets } from './wallet.js';

/** element: the player's view. dress(wearing) changes what the hero wears. villagers: see land.js. bought(): called after something new was paid for. */
export function createShop(element, wallet, dress, sound, villagers, bought) {
  const panel = document.createElement('div');
  panel.className = 'shop';
  panel.hidden = true;
  panel.innerHTML = `<div class="goods"></div><p>${stick('sides')} <button type="button" class="do" tabindex="-1">${rings('jump')} <span class="deal"></span></button> <button type="button" class="out" tabindex="-1">${rings('block')} 👋</button></p>`;
  element.append(panel);
  const row = panel.querySelector('.goods');
  let goods = [], cells = [];
  const deal = panel.querySelector('.deal');
  let at = 0;
  let leaning = 0; // which way the stick points
  let held = 0; // seconds until it moves again

  const show = () => {
    cells.forEach((cell, i) => {
      const { id, slot, price } = goods[i];
      const owned = wallet.owned.has(id);
      const open = isUnlocked(id);
      cell.className = `${i === at ? 'on' : ''} ${owned || (open && wallet.gold >= price) ? '' : 'poor'}`;
      cell.lastChild.textContent = wallet.wearing[slot] === id ? '✅' : owned ? '👜' : open ? `💰${price}` : '🔒';
    });
    row.scrollLeft = cells[at].offsetLeft - row.clientWidth / 2 + cells[at].offsetWidth / 2;
    const { id, slot, price } = goods[at];
    deal.innerHTML = wallet.wearing[slot] === id ? '❌' : wallet.owned.has(id) ? '👕' : isUnlocked(id) ? `💰${price}` : `🔒 👉 ${hintOf(id, villagers)}`;
    dress({ ...wallet.wearing, [slot]: id });
  };
  const close = () => {
    panel.hidden = true;
    dress(wallet.wearing);
    sound('close');
  };

  /** Buys what is chosen, puts it on or takes it off. */
  const press = () => {
    const result = choose(wallet, goods[at], isUnlocked(goods[at].id));
    sound(result === 'locked' ? 'poor' : result);
    if (result === 'poor' || result === 'locked') {
      cells[at].classList.remove('no');
      void cells[at].offsetWidth; // restarts the shake
      cells[at].classList.add('no');
      return;
    }
    saveWallets();
    show();
    if (result === 'buy') bought();
    if (result === 'off') dress(wallet.wearing);
  };

  // With a finger or a mouse
  panel.addEventListener('pointerdown', (e) => e.preventDefault()); // keeps the keyboard with the game
  panel.querySelector('.do').addEventListener('click', press);
  panel.querySelector('.out').addEventListener('click', close);
  row.addEventListener('click', (e) => {
    const i = cells.findIndex((cell) => cell.contains(e.target));
    if (i < 0 || i === at) return;
    at = i;
    sound('tick');
    show();
  });

  return {
    get open() { return !panel.hidden; },
    /** slots: the kinds of items this seller has. */
    enter(slots) {
      goods = ITEMS.filter((item) => slots.includes(item.slot)).sort((a, b) => slots.indexOf(a.slot) - slots.indexOf(b.slot) || a.price - b.price);
      row.innerHTML = goods.map((item) => `<span><i>${item.icon}</i><small></small></span>`).join('');
      cells = [...row.children];
      at = 0;
      panel.hidden = false;
      leaning = 1; // ignore a stick that is still pushed from walking
      held = 0.5;
      show();
      sound('open');
    },
    close,
    /** New gold came in while the panel is open: shows what the player can pay now. */
    refresh() { if (!panel.hidden) show(); },
    /** input: the player's buttons. back: true on the press of B. */
    update(input, back, dt) {
      const lean = Math.abs(input.x) > 0.5 ? Math.sign(input.x) : 0;
      held = lean === 0 ? 0 : held - dt;
      if (lean !== 0 && (leaning === 0 || held <= 0)) {
        held = leaning === 0 ? 0.4 : 0.16;
        at = (at + lean + goods.length) % goods.length;
        sound('tick');
        show();
      }
      leaning = lean;
      if (input.jump) press();
      if (back) close();
    },
  };
}
