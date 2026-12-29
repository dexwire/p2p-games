// The small round map: the land seen from above, with the face of every player's creature in a ring of their colour.
import { CREATURES, faceOf } from './builds.js';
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
  // The caves show through the hills. deep: the lairs of the bosses, which are only on the map while they are open.
  const px = (v) => ((v + radius) / (2 * radius)) * size;
  const wide = (v) => (v / radius) * size * 0.5;
  ctx.lineCap = ctx.lineJoin = 'round';
  const lairs = new Set(caves.rooms.filter((c) => c.lair).map((c) => c.name));
  function drawCaves(deep) {
    for (const [color, more] of [['#fbf4e2cc', 2], ['#4a3a66', 0]]) {
      ctx.strokeStyle = color;
      for (const { points, r, to } of caves.roads) {
        if (lairs.has(to) !== deep) continue;
        ctx.lineWidth = Math.max(1.6, wide(r * 1.6)) + more;
        ctx.beginPath();
        for (const p of points) ctx.lineTo(px(p.x), px(p.z));
        ctx.stroke();
      }
    }
    for (const { kind, lair = false, x, z, r } of caves.rooms) {
      if (lair !== deep) continue;
      ctx.beginPath();
      ctx.arc(px(x), px(z), wide(r), 0, Math.PI * 2);
      ctx.fillStyle = { crystal: '#8a5cf0', colony: '#c87a3c', icecave: '#5cc4f0', shrooms: '#e05a9a', magma: '#ff6a2c', goldmine: '#f0b82c', grotto: '#2fb8a8' }[kind];
      ctx.fill();
      ctx.lineWidth = lair ? 2 : 1;
      ctx.strokeStyle = lair ? '#4a1a2c' : '#fbf4e2cc';
      ctx.stroke();
    }
  }
  drawCaves(false);
  // What is still closed lies in the dark.
  const plain = document.createElement('canvas');
  plain.width = plain.height = size;
  plain.getContext('2d').drawImage(canvas, 0, 0);
  const dots = [];
  const at = (v) => `${(50 + (v / radius) * 50).toFixed(1)}%`;
  const marks = [];
  return {
    /** gates: which sections are open, see zones.js. */
    shade(gates) {
      ctx.drawImage(plain, 0, 0);
      if (caves.rooms.every((c) => !c.lair || gates.has(c.zone))) drawCaves(true);
      if (!gates.locked) return;
      const step = 2, at = (i) => ((i + step / 2) / size) * 2 * radius - radius;
      ctx.fillStyle = '#1c1a33d9';
      for (let j = 0; j < size; j += step) {
        for (let i = 0; i < size; i += step) if (!gates.isOpenOutside(at(i), at(j))) ctx.fillRect(i, j, step, step);
      }
    },
    /** marks: [{ x, z, sign, main }], emoji for quests and the shop. main: belongs to the adventure. */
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
        marks[i].className = mark.main ? 'main' : '';
        marks[i].style.left = at(mark.x);
        marks[i].style.top = at(mark.z);
      }
      for (let i = players.length; i < dots.length; i++) dots[i].hidden = true;
      players.forEach(({ fighter: f, slot }, i) => {
        if (!dots[i]) {
          dots[i] = document.createElement('i');
          element.append(dots[i]);
        }
        const face = faceOf(CREATURES[f.hero]);
        if (dots[i].dataset.face !== face) [dots[i].dataset.face, dots[i].innerHTML] = [face, face];
        dots[i].hidden = false;
        dots[i].style.setProperty('--player', PLAYER_COLORS[slot]);
        dots[i].style.left = at(f.x);
        dots[i].style.top = at(f.z);
        dots[i].style.setProperty('--turn', `${(-f.yaw).toFixed(2)}rad`); // the little tip shows where they look
      });
    },
  };
}
