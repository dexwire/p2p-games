// The shop panel of one player. The hero tries on whatever is selected.
import { ITEMS } from './cosmetics.js';
import { rings, stick } from './buttons.js';
import { choose, saveWallets } from './wallet.js';

/** element: the player's view. dress(wearing) changes what the hero wears. */
export function createShop(element, wallet, dress, sound) {
  const panel = document.createElement('div');
  panel.className = 'shop';
  panel.hidden = true;
  panel.innerHTML = `<div class="goods">${ITEMS.map((item) => `<span><i>${item.icon}</i><small></small></span>`).join('')}</div><p>${stick('sides')} ${rings('jump')} <span class="deal"></span> ${rings('block')} 👋</p>`;
  element.append(panel);
  const cells = [...panel.querySelectorAll('.goods span')];
  const deal = panel.querySelector('.deal');
  let at = 0;
  let leaning = 0; // which way the stick points
  let held = 0; // seconds until it moves again

  const show = () => {
    cells.forEach((cell, i) => {
      const { id, slot, price } = ITEMS[i];
      const owned = wallet.owned.has(id);
      cell.className = `${i === at ? 'on' : ''} ${owned || wallet.gold >= price ? '' : 'poor'}`;
      cell.lastChild.textContent = wallet.wearing[slot] === id ? '✅' : owned ? '👜' : `💰${price}`;
    });
    const row = panel.firstChild;
    row.scrollLeft = cells[at].offsetLeft - row.clientWidth / 2 + cells[at].offsetWidth / 2;
    const { id, slot, price } = ITEMS[at];
    deal.textContent = wallet.wearing[slot] === id ? '❌' : wallet.owned.has(id) ? '👕' : `💰${price}`;
    dress({ ...wallet.wearing, [slot]: id });
  };
  const close = () => {
    panel.hidden = true;
    dress(wallet.wearing);
    sound('close');
  };

  return {
    get open() { return !panel.hidden; },
    enter() {
      panel.hidden = false;
      leaning = 1; // ignore a stick that is still pushed from walking
      held = 0.5;
      show();
      sound('open');
    },
    close,
    /** input: the player's buttons. back: true on the press of B. */
    update(input, back, dt) {
      const lean = Math.abs(input.x) > 0.5 ? Math.sign(input.x) : 0;
      held = lean === 0 ? 0 : held - dt;
      if (lean !== 0 && (leaning === 0 || held <= 0)) {
        held = leaning === 0 ? 0.4 : 0.16;
        at = (at + lean + ITEMS.length) % ITEMS.length;
        sound('tick');
        show();
      }
      leaning = lean;
      if (input.jump) {
        const result = choose(wallet, ITEMS[at]);
        sound(result);
        if (result === 'poor') {
          cells[at].classList.remove('no');
          void cells[at].offsetWidth; // restarts the shake
          cells[at].classList.add('no');
          return;
        }
        saveWallets();
        show();
        if (result === 'off') dress(wallet.wearing);
      }
      if (back) close();
    },
  };
}
