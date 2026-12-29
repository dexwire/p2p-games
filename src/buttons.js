// Pictures of the four round buttons on the right of every controller, with the one to press lit up.
// Where a button sits is the same on all controllers. Its letter and colour are not.
// On a touch screen, style.css shows the sign of the button on the screen instead.

const PLACES = ['top', 'left', 'right', 'bottom'];

/** which: 'jump', 'attack', 'block' or 'swap', as in input.js. */
export function rings(which) {
  const lit = { jump: 'bottom', attack: 'left', block: 'right', swap: 'top' }[which];
  return `<span class="rings ${which}" role="img" aria-label="${lit} button">${PLACES.map((p) => `<i class="${p}${p === lit ? ' lit' : ''}"></i>`).join('')}</span>`;
}

/** The start button. */
export const startButton = '<span class="start-button" role="img" aria-label="start button"><i></i></span>';

/** The stick, with arrows to the sides it is pushed to: 'all' or 'sides'. */
export const stick = (ways) => `<span class="stick ${ways}" role="img" aria-label="stick"><i></i></span>`;
