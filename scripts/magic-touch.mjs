// Prepares MediaPipe's interactive segmenter (MagicTouch, version 2) for the Lab's
// "Cutting out what you tap" lesson.
//
// Input: interactive_segmentation.task, unchanged from Google (Apache License 2.0):
// https://storage.googleapis.com/mediapipe-models/interactive_segmenter_v2/magic_touch/int8/1/interactive_segmentation.task
//
// The file is 30.5 MB, over the 25 MiB Cloudflare serves, so this splits it into
// parts that src/vision.ts joins in the browser. Joined, the parts are the
// original file byte for byte; nothing inside it changes.
//
// Usage, from the project folder: node scripts/magic-touch.mjs <path to interactive_segmentation.task>
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE_SHA256 = '38431bc66b883404e8397f74c3579404315b9b52b04a46c6346fe906a7309b03';
const FILE = 'interactive_segmentation.task';
const OUT = 'public/models/magic-touch';
const PART_SIZE = 24 * 1024 * 1024;

const sha256 = data => createHash('sha256').update(data).digest('hex');
const src = readFileSync(process.argv[2] ?? '');
if (sha256(src) !== SOURCE_SHA256) throw new Error(`This is not the expected ${FILE} (its SHA-256 differs).`);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const parts = [];
for (let i = 0; i * PART_SIZE < src.length; i++) {
  const name = `${FILE}.part-${i + 1}`;
  writeFileSync(join(OUT, name), src.subarray(i * PART_SIZE, (i + 1) * PART_SIZE));
  parts.push(name);
}
writeFileSync(join(OUT, `${FILE}.parts.json`), `${JSON.stringify({ file: FILE, size: src.length, sha256: SOURCE_SHA256, parts }, null, 2)}\n`);
console.log(`${FILE}: ${src.length.toLocaleString('en')} bytes in ${parts.length} parts, in ${OUT}`);
