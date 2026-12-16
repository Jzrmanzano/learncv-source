// Prepares the ASL letter examples for the Lab's "Reading sign language letters" lesson.
//
// Input: the ASLNow! fingerspelling dataset by Sidney Trzepacz (MIT License) at
// revision 9b3c96ae0adb7744a2c9fc72692842e6b3e25e33:
//   git clone https://huggingface.co/datasets/sid220/asl-now-fingerspelling
//   git -C asl-now-fingerspelling checkout 9b3c96ae0adb7744a2c9fc72692842e6b3e25e33
// It holds 2,122 hands, each a JSON file of the 21 points MediaPipe's Hand
// Landmarker placed on someone signing a letter, in a folder named for the letter.
//
// What it changes: each hand becomes the shape the sign letters lesson compares (see
// src/components/lab/nearest.ts), stored as one byte per number. The dataset
// gives x and y as fractions of the picture's width and height, and does not
// say how wide the pictures were; its bone lengths fit 16:9 best, so x is
// stretched by 16/9 first. Depth (z) is left out: it made no difference here.
//
// It then tests the result the way the lesson uses it, hiding each example and
// asking the others, and records the share named right for each k.
//
// Usage, from the project folder (Node 22.18 or later, which reads TypeScript):
//   node scripts/asl-letters.mjs <path to asl-now-fingerspelling>
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nearest, POINTS, SIZE, toShape, typical, vote } from '../src/components/lab/nearest.ts';

const REVISION = '9b3c96ae0adb7744a2c9fc72692842e6b3e25e33';
/**
 * SHA-256 of every hand file's path and numbers, in order, so a different copy
 * is refused. The numbers are hashed as parsed, so line endings don't matter.
 */
const SOURCE_SHA256 = '8e3893de80709d78b99f6c50061323ac9a075adea1e6fabf74c26c74e832d444';
const ASPECT = 16 / 9;
const MAX_K = 15;
/** Shape numbers fall between about -2.5 and 2.5; a byte holds -127 to 127 steps of this */
const STEP = 1 / 40;
const OUT = 'public/models/asl-letters';

const root = process.argv[2] ?? '';
const letters = readdirSync(root).filter(d => /^[A-Z]$/.test(d)).sort();
const files = letters.flatMap(L => readdirSync(join(root, L)).filter(f => f.endsWith('.json')).sort().map(f => `${L}/${f}`));

const hands = files.map(f => JSON.parse(readFileSync(join(root, f), 'utf8')));
const hash = createHash('sha256');
files.forEach((f, i) => hash.update(`${f}\n${JSON.stringify(hands[i])}\n`));
const digest = hash.digest('hex');
if (digest !== SOURCE_SHA256) throw new Error(`This is not the expected copy of the dataset (its checksum is ${digest}).`);

const labels = [], bytes = new Int8Array(files.length * SIZE);
let clipped = 0;
files.forEach((f, i) => {
  const pts = hands[i];
  if (pts.length !== POINTS) throw new Error(`${f} has ${pts.length} points`);
  const shape = toShape(pts.map(p => [p.x * ASPECT, p.y]));
  shape.forEach((v, j) => {
    const b = Math.round(v / STEP);
    if (Math.abs(b) > 127) clipped++;
    bytes[i * SIZE + j] = Math.max(-127, Math.min(127, b));
  });
  labels.push(f[0]);
});

// Test what the page will load: the bytes turned back into numbers
const bank = Float32Array.from(bytes, b => b * STEP);
const right = new Array(MAX_K + 1).fill(0);
for (let i = 0; i < files.length; i++) {
  const near = nearest(bank, bank.subarray(i * SIZE, (i + 1) * SIZE), MAX_K, i);
  for (let k = 1; k <= MAX_K; k++) if (vote(near.slice(0, k), labels, Infinity)?.label === labels[i]) right[k]++;
}
const accuracy = right.map(r => Math.round((r / files.length) * 10000) / 10000);
accuracy[0] = 0;

const counts = letters.map(L => labels.filter(l => l === L).length);
const starts = counts.map((_, n) => counts.slice(0, n).reduce((a, b) => a + b, 0));
const typicalOf = letters.map((_, n) => typical(bank, Array.from({ length: counts[n] }, (_, j) => starts[n] + j)));

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'letters.bin'), bytes);
const manifest = {
  source: 'https://huggingface.co/datasets/sid220/asl-now-fingerspelling',
  revision: REVISION,
  license: 'MIT, Copyright 2024 Sidney Trzepacz',
  aspect: '16:9',
  // letters.bin holds counts[n] hands of letters[n], in this order, SIZE bytes
  // each; a byte times `step` gives the shape's number back
  step: STEP,
  letters,
  counts,
  // The most typical hand of each letter, by its place in letters.bin
  typical: typicalOf,
  // accuracy[k]: the share of hands that k neighbours name right, each hand hidden in turn
  accuracy,
};
writeFileSync(join(OUT, 'letters.json'), `{\n${Object.entries(manifest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);

console.log(`${files.length} hands, ${letters.length} letters, ${clipped} numbers clipped`);
console.log(`checksum ${digest}`);
console.log(`left-out accuracy by k: ${accuracy.slice(1).map((a, k) => `${k + 1}: ${(a * 100).toFixed(1)}%`).join(', ')}`);
