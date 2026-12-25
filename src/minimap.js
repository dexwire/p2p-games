// The small round map: the land seen from above, with an arrow for every player.
import { PLAYER_COLORS } from './heroes.js';

export function createMinimap(element, survey, caves, radius) {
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
  // The caves show through the hills.
  const px = (v) => ((v + radius) / (2 * radius)) * size;
  const wide = (v) => (v / radius) * size * 0.5;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [color, more] of [['#fbf4e2cc', 2], ['#4a3a66', 0]]) {
    ctx.strokeStyle = color;
    for (const { points, r } of caves.roads) {
      ctx.lineWidth = Math.max(1.6, wide(r * 1.6)) + more;
      ctx.beginPath();
      for (const p of points) ctx.lineTo(px(p.x), px(p.z));
      ctx.stroke();
    }
  }
  for (const { name, x, z, r } of caves.rooms) {
    ctx.beginPath();
    ctx.arc(px(x), px(z), wide(r), 0, Math.PI * 2);
    ctx.fillStyle = name === 'crystal' ? '#8a5cf0' : '#c87a3c';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#fbf4e2cc';
    ctx.stroke();
  }
  const dots = [];
  const at = (v) => `${(50 + (v / radius) * 50).toFixed(1)}%`;
  const marks = [];
  return {
    /** marks: [{ x, z, sign }], emoji for quests and the shop. */
    update(players, wanted) {
      for (let i = 0; i < Math.max(wanted.length, marks.length); i++) {
        if (!marks[i]) {
          marks[i] = document.createElement('b');
          element.append(marks[i]);
        }
        const mark = wanted[i];
        marks[i].hidden = !mark;
        if (!mark) continue;
        if (marks[i].textContent !== mark.sign) marks[i].textContent = mark.sign;
        marks[i].style.left = at(mark.x);
        marks[i].style.top = at(mark.z);
      }
      for (let i = players.length; i < dots.length; i++) dots[i].hidden = true;
      players.forEach(({ fighter: f, slot }, i) => {
        if (!dots[i]) {
          dots[i] = document.createElement('i');
          element.append(dots[i]);
        }
        dots[i].hidden = false;
        dots[i].style.background = PLAYER_COLORS[slot];
        dots[i].style.left = at(f.x);
        dots[i].style.top = at(f.z);
        dots[i].style.transform = `translate(-50%, -50%) rotate(${(-f.yaw).toFixed(2)}rad)`;
      });
    },
  };
}
