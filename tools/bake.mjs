// Makes src/bodies.bin from the sculpting code. Run `npm run bake` after a change to src/sculpt.js or src/heroes.js.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { made, pack } from '../src/bodies.js';
import { createHero, HEROES, sculpt } from '../src/heroes.js';
import { sources } from './sources.mjs';

HEROES.forEach((_, i) => createHero(i));
[0, 1, 2, 3].forEach(sculpt); // the kobolds, owls, goblins and gnomes of the villages
const packed = gzipSync(pack(made, sources()), { level: 9 });
writeFileSync(new URL('../src/bodies.bin', import.meta.url), packed);
for (const [name, g] of Object.entries(made)) console.log(name, g.attributes.position.count, 'points', g.index.count / 3, 'triangles');
console.log(Math.round(packed.length / 1024), 'KB');
