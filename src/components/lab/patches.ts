// Turns OWL-ViT's raw answer (a score per patch and phrase, and a box per
// patch) into the boxes the "Finding what you type" lesson draws. The model
// stops at the raw numbers; everything here happens in the page, so the
// sliders apply at once without asking the model again.
import { GRID, PATCHES, sigmoid, type Search } from '../../finder';
import { iou } from '../models/shared';
import type { Found } from './boxes';

/**
 * kept: a box on the picture. duplicate: overlaps a better box for the same
 * words. below: under the threshold. outvoted: the patch matched another
 * phrase better, and a patch only votes once.
 */
export type Status = 'kept' | 'duplicate' | 'below' | 'outvoted';

/** One patch's box, scored against one phrase, in canvas pixels */
export interface PatchBox extends Found {
  patch: number;
  /** Which phrase, by its place in the list */
  q: number;
  /** The raw score before the sigmoid */
  logit: number;
  /** The model's own numbers: center and size as fractions of the picture */
  cx: number;
  cy: number;
  fw: number;
  fh: number;
}

export interface Judged extends PatchBox {
  status: Status;
  /** For a duplicate: the kept box it overlaps, and by how much (IoU) */
  by?: PatchBox;
  overlap?: number;
}

export const rowCol = (patch: number) => [Math.floor(patch / GRID), patch % GRID] as const;

export function patchBox(s: Search, patch: number, q: number, width: number, height: number): PatchBox {
  const logit = s.logits[patch * s.phrases.length + q];
  const [cx, cy, fw, fh] = s.boxes.subarray(patch * 4, patch * 4 + 4);
  // Corners in pixels, kept inside the picture: a box near an edge can reach past it
  const x0 = Math.max(0, (cx - fw / 2) * width), y0 = Math.max(0, (cy - fh / 2) * height);
  const x1 = Math.min(width, (cx + fw / 2) * width), y1 = Math.min(height, (cy + fh / 2) * height);
  return { label: s.phrases[q], score: sigmoid(logit), logit, patch, q, cx, cy, fw, fh, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The phrase a patch scores highest. As in OWL-ViT's own code, each patch votes for that one only. */
export function bestPhrase(s: Search, patch: number) {
  const n = s.phrases.length, row = s.logits.subarray(patch * n, patch * n + n);
  let best = 0;
  for (let q = 1; q < n; q++) if (row[q] > row[best]) best = q;
  return best;
}

/** The patch that scores highest for phrase `q` anywhere in the picture */
export function topPatch(s: Search, q: number) {
  const n = s.phrases.length;
  let best = 0;
  for (let p = 1; p < PATCHES; p++) if (s.logits[p * n + q] > s.logits[best * n + q]) best = p;
  return best;
}

/**
 * Every patch that clears the threshold for its best phrase, highest score
 * first. Then non-max suppression, phrase by phrase: a box that overlaps a
 * better box for the same words by more than `overlap` (IoU) is a duplicate.
 */
export function judge(s: Search, width: number, height: number, threshold: number, overlap: number): Judged[] {
  const over: Judged[] = [];
  for (let p = 0; p < PATCHES; p++) {
    const b = patchBox(s, p, bestPhrase(s, p), width, height);
    if (b.score >= threshold) over.push({ ...b, status: 'kept' });
  }
  over.sort((a, b) => b.score - a.score);
  const kept: Judged[] = [];
  for (const b of over) {
    let worst = 0, by: Judged | undefined;
    for (const k of kept) {
      if (k.q !== b.q) continue;
      const o = iou(k, b);
      if (o > worst) [worst, by] = [o, k];
    }
    if (by && worst > overlap) Object.assign(b, { status: 'duplicate', by, overlap: worst });
    else kept.push(b);
  }
  return over;
}

/** The box for any patch and phrase, with what happened to it */
export function explain(s: Search, judged: Judged[], patch: number, q: number, width: number, height: number): Judged {
  const found = judged.find(b => b.patch === patch && b.q === q);
  if (found) return found;
  const b = patchBox(s, patch, q, width, height);
  return { ...b, status: bestPhrase(s, patch) !== q ? 'outvoted' : 'below' };
}
