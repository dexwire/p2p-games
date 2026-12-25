// Gold and clothes of each player. They stay on this device between games.
const KEY = 'bonk-buddies-wallets'; // the game's old name, so that nobody loses their gold

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? [];
  } catch {
    return []; // storage is blocked or damaged: start fresh
  }
}

const saved = load();
const wallets = [];

/** index: number of the player. wearing: slot -> item id. */
export function walletOf(index) {
  const old = saved[index] ?? {};
  wallets[index] ??= {
    gold: Number.isFinite(old.gold) ? old.gold : 0,
    owned: new Set(Array.isArray(old.owned) ? old.owned : []),
    wearing: { ...old.wearing },
  };
  return wallets[index];
}

export function saveWallets() {
  const all = saved.slice();
  wallets.forEach((w, i) => { all[i] = { gold: w.gold, owned: [...w.owned], wearing: w.wearing }; });
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Not allowed here. The gold lasts until the page closes.
  }
}

/** Buys an item, or puts an owned one on or off. Returns 'buy', 'wear', 'off' or 'poor'. */
export function choose(wallet, { id, slot, price }) {
  if (wallet.owned.has(id)) {
    if (wallet.wearing[slot] === id) {
      delete wallet.wearing[slot];
      return 'off';
    }
    wallet.wearing[slot] = id;
    return 'wear';
  }
  if (wallet.gold < price) return 'poor';
  wallet.gold -= price;
  wallet.owned.add(id);
  wallet.wearing[slot] = id;
  return 'buy';
}
