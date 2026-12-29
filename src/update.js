// Keeps the game up to date. Every start loads the newest version anyway: see sw.js. But a phone or tablet mostly does not start
// the game again when it is reopened, it only shows the page that was still there. So whenever the game comes back into view,
// this looks for a newer version, and loads it.
const LONG = 10 * 60 * 1000; // milliseconds away, after which a game that was going on may be replaced too
const PROMPT = 4000; // milliseconds that the answer may take for that. Later, someone would be in the middle of playing
const TRIED = 'adventure-valley-update';

/**
 * What to do now that the game is back in view. running, newest: when each version was put online, in milliseconds. running is null
 * if the game was started offline, and newest is null if there is no answer. playing: somebody is in the game.
 * Returns 'no', 'load', or 'later': as soon as nobody is playing.
 */
export function decide({ running, newest, tried, playing, away, took }) {
  if (!newest || newest === tried || (running !== null && newest <= running)) return 'no';
  return !playing || (away >= LONG && took <= PROMPT) ? 'load' : 'later';
}

/** The web server puts the same date on all files whenever a version goes online. The service worker leaves HEAD requests alone. */
async function online() {
  try {
    const response = await fetch('./index.html', { method: 'HEAD', cache: 'no-store' });
    return response.ok ? Date.parse(response.headers.get('last-modified')) || null : null;
  } catch {
    return null; // offline
  }
}

const remembered = () => { try { return Number(sessionStorage.getItem(TRIED)) || null; } catch { return null; } };

let playing = () => false; // also if the game broke on the way in: then a newer version may well be the cure
let next = null; // a newer version that waits until nobody is playing

function load(version) {
  // Never twice for the same version, or else a mix-up could reload the game again and again.
  try { sessionStorage.setItem(TRIED, version); } catch { return; }
  location.reload();
}

/** busy(): whether somebody is in the game. */
export function updateUnless(busy) {
  playing = busy;
}

/** Nobody is playing any more: the moment for a version that had to wait. */
export function updateIfWaiting() {
  if (next) load(next);
}

if (typeof document !== 'undefined') {
  const started = online();
  let left = null; // when the game went out of view
  const leave = () => { left ??= Date.now(); };
  const back = async () => {
    if (document.hidden || left === null) return;
    const asked = Date.now(), away = asked - left;
    left = null;
    const [running, newest] = await Promise.all([started, online()]);
    if (document.hidden) return; // gone again. The next time will do
    const what = decide({ running, newest, tried: remembered(), playing: playing(), away, took: Date.now() - asked });
    if (what === 'load') load(newest);
    else if (what === 'later') next = newest;
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : back()));
  addEventListener('pagehide', leave);
  addEventListener('pageshow', back);
}
