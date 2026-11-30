// News-image entry (Node 22, standard library only): copies the front page
// beside this file to /output/entry.png. The file is named entry.png but its
// bytes are a JPEG — the gate tells the format from the first bytes, and a
// JPEG is what keeps a photo-rich 1024x1024 page under the 1 MiB cap.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = new URL('./entry.png', import.meta.url);
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const MAX_BYTES = 1048576;
const MAX_SIDE = 1024;

const image = readFileSync(SOURCE);
const problems = checkImage(image);
if (problems.length > 0) {
  for (const problem of problems) console.error(`main.ts: ${problem}`);
  process.exit(1);
}
mkdirSync(OUT_DIR, { recursive: true });
copyFileSync(SOURCE, join(OUT_DIR, 'entry.png'));
// Read the copy back: the entry must be byte-identical to the source, so a
// partial or failed copy is caught here instead of silently graded.
const written = readFileSync(join(OUT_DIR, 'entry.png'));
if (!written.equals(image)) {
  console.error('main.ts: the copied entry.png does not match the source byte for byte');
  process.exit(1);
}
console.log(`main.ts: copied entry.png (${image.length} bytes, ${dimsOf(image).width}x${dimsOf(image).height}) to ${OUT_DIR}/entry.png`);

/** Every gate limit the image bytes break, as plain lines; empty when it is within them. */
function checkImage(data: Buffer): string[] {
  const found: string[] = [];
  if (data.length > MAX_BYTES) found.push(`entry.png is ${data.length} bytes, over the ${MAX_BYTES}-byte cap`);
  const dims = dimsOf(data);
  if (dims === null) found.push('entry.png is neither a PNG nor a JPEG (checked by its first bytes)');
  else if (dims.width > MAX_SIDE || dims.height > MAX_SIDE) found.push(`entry.png is ${dims.width}x${dims.height}, over the ${MAX_SIDE}x${MAX_SIDE} cap`);
  else if (dims.width < 1 || dims.height < 1) found.push(`entry.png is ${dims.width}x${dims.height}, below the 1x1 minimum`);
  return found;
}

/** Width and height from the first bytes of a PNG (IHDR) or a JPEG (frame header), else null. */
function dimsOf(data: Buffer): { width: number; height: number } | null {
  const u16 = (at: number): number => (data[at]! << 8) | data[at + 1]!;
  const u32 = (at: number): number => (((data[at]! << 24) | (data[at + 1]! << 16) | (data[at + 2]! << 8) | data[at + 3]!) >>> 0);
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (data.length >= 24 && pngMagic.every((v, i) => data[i] === v) && data.subarray(12, 16).toString('ascii') === 'IHDR') {
    return { width: u32(16), height: u32(20) };
  }
  if (data.length < 3 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return null;
  let at = 2;
  while (at + 9 <= data.length && data[at] === 0xff) {
    const marker = data[at + 1]!;
    if (marker === 0xff) at += 1;
    else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2;
    else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: u16(at + 7), height: u16(at + 5) };
    } else if (marker === 0xd9 || marker === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
