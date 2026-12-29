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
  // Whoever bought a creature before movement was a choice of its own has its movement too.
  const owned = Array.isArray(old.owned) ? old.owned.flatMap((id) => (/^creature:[0-3]$/.test(id) ? [id, id.replace('creature', 'move')] : [id])) : [];
  wallets[index] ??= {
    gold: Number.isFinite(old.gold) ? old.gold : 0,
    owned: new Set(owned),
    wearing: { ...old.wearing },
  };
  return wallets[index];
}

/** Whether any player of this device has something, also one who is not here now. */
export const isOwned = (id) => Array.from({ length: Math.max(saved.length, wallets.length) }, (_, i) => walletOf(i)).some((w) => w.owned.has(id));

export function saveWallets() {
  const all = saved.slice();
  wallets.forEach((w, i) => { all[i] = { gold: w.gold, owned: [...w.owned], wearing: w.wearing }; });
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Not allowed here. The gold lasts until the page closes.
  }
}

/** Buys an item, or puts an owned one on or off. open: whether a quest has unlocked it. Returns 'buy', 'wear', 'off', 'poor' or 'locked'. */
export function choose(wallet, { id, slot, price }, open = true) {
  if (wallet.owned.has(id)) {
    if (wallet.wearing[slot] === id) {
      delete wallet.wearing[slot];
      return 'off';
    }
    wallet.wearing[slot] = id;
    return 'wear';
  }
  const result = buy(wallet, { id, price }, open);
  if (result === 'buy') wallet.wearing[slot] = id;
  return result;
}

/** Pays for something. brings: what comes with it. Returns 'buy', 'poor' or 'locked'. */
export function buy(wallet, { id, price, brings = [] }, open) {
  if (!open) return 'locked';
  if (wallet.gold < price) return 'poor';
  wallet.gold -= price;
  for (const got of [id, ...brings]) wallet.owned.add(got);
  return 'buy';
}
