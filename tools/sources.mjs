import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** A fingerprint of the code that shapes the bodies, to notice when bodies.bin is out of date. */
export function sources() {
  const hash = createHash('sha256');
  for (const file of ['sculpt.js', 'heroes.js']) hash.update(readFileSync(new URL(`../src/${file}`, import.meta.url)));
  return hash.digest('hex');
}
