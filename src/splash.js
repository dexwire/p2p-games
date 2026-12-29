// The loading screen. It is part of index.html, so that it is there before any script is.
// Building the valley keeps the page busy for a while. That is why only things that move without it do so: see style.css.
const LEAST = 1800; // milliseconds that it can be seen, also on a fast device
const element = document.querySelector('#splash');

/** Faults on the way in are shown too, or else it would look as if the game loaded forever. */
addEventListener('error', ({ message, filename, lineno }) => {
  const note = document.querySelector('#fault');
  if (!note.hidden || !message) return;
  note.textContent = `Something broke. Reload to play on. (${message}, ${filename?.split('/').pop()}:${lineno})`;
  note.hidden = false;
});

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const painted = () => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });

let since = 0;
/** Until the hat is on the screen, but never for long: a page in the background does not paint. */
export async function splashShown() {
  await Promise.race([element.querySelector('img').decode().catch(() => {}).then(painted), wait(1000)]);
  since = performance.now();
}

let frames = 0;
export const splash = {
  /** While it is, nobody can press anything in the menu behind it. */
  up: true,
  /** After each frame of the game. The first ones take long, so it waits for those. */
  drawn(now) {
    if (!this.up || ++frames < 3 || now - since < LEAST) return;
    this.up = false;
    element.classList.add('gone');
    setTimeout(() => element.remove(), 700);
  },
};
