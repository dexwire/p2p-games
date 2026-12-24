// The small round map: the land seen from above, with an arrow for every player.
import { PLAYER_COLORS } from './heroes.js';

export function createMinimap(element, survey, radius) {
  const { colors, n, half } = survey;
  const canvas = element.querySelector('canvas');
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const show = (v) => Math.min(255, Math.sqrt(v) * 262); // the colours are stored as linear light
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = Math.round((i / size) * 2 * radius - radius + half), z = Math.round((j / size) * 2 * radius - radius + half);
      const k = (z * n + x) * 3;
      image.data.set([show(colors[k]), show(colors[k + 1]), show(colors[k + 2]), 255], (j * size + i) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  const dots = [];
  return {
    update(players) {
      players.forEach(({ fighter: f }, i) => {
        if (!dots[i]) {
          dots[i] = document.createElement('i');
          element.append(dots[i]);
        }
        dots[i].style.background = PLAYER_COLORS[i];
        const at = (v) => `${(50 + (v / radius) * 50).toFixed(1)}%`;
        dots[i].style.left = at(f.x);
        dots[i].style.top = at(f.z);
        dots[i].style.transform = `translate(-50%, -50%) rotate(${(-f.yaw).toFixed(2)}rad)`;
      });
    },
  };
}
