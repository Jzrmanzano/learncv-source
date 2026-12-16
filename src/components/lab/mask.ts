// Turning a segmenter's scores into a picture, for the two segmentation labs.
// A model gives every pixel a score from 0 to 1; these decide what that score
// means for the pixel you see.

/**
 * How much of a pixel to keep, from 0 (replace it with the background) to 1
 * (keep the picture), given the model's score for it.
 *
 * `threshold` is the lowest score that counts, from the first slider (0 to 1).
 * `softness` is the Edge softness slider (0 to 0.25): how wide a band of
 * scores just above the threshold fades in, instead of a hard cut. The band
 * sits above, never below, so a score under the lowest that counts is never
 * kept. It fades in a straight line, and stops at a score of 1.
 */
export function keepAmount(score: number, threshold: number, softness: number): number {
  if (score < threshold) return 0;
  const top = Math.min(1, threshold + softness);
  if (top <= threshold) return 1; // no softness: the hard cut of the Threshold lesson
  return Math.min(1, (score - threshold) / (top - threshold));
}

/** How wide the fading band really is, once it stops at a score of 1 */
export const bandWidth = (threshold: number, softness: number) => Math.max(0, Math.min(1, threshold + softness) - threshold);

/** Squares of light and darker gray, the usual sign that a pixel has been cut away */
export const checker = (x: number, y: number) => (((x >> 4) + (y >> 4)) & 1 ? 226 : 246);

/** Reads `scores`, `mw` × `mh`, at canvas pixel (x, y) of a `w` × `h` canvas, in case the two sizes differ */
export const scoreAt = (scores: Float32Array, mw: number, mh: number, w: number, h: number, x: number, y: number) =>
  scores[Math.min(mh - 1, Math.floor((y * mh) / h)) * mw + Math.min(mw - 1, Math.floor((x * mw) / w))];
