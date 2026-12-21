// The depth lesson's arithmetic: the colors, the color scale and the legend's
// marks, as Ultralytics draws its depth maps. No Vue and no canvas, so it is easy
// to read and test.

/**
 * OpenCV's JET colors, the ones Ultralytics' depth plots use: 256 steps, three
 * bytes each, from dark blue (0) through cyan, green and yellow to dark red (255).
 */
export const JET = (() => {
  const lut = new Uint8ClampedArray(256 * 3);
  const ramp = (x: number, peak: number) => 255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * x - peak)));
  for (let i = 0; i < 256; i++) lut.set([ramp(i / 255, 3), ramp(i / 255, 2), ramp(i / 255, 1)], i * 3);
  return lut;
})();

/** Round distances, in meters, that the legend may mark between its two ends */
export const NICE = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 7, 10, 15, 20, 30, 50, 100];

/**
 * The calibration inside this model file: meters = e^(L − 0.194), where L is
 * the network's own answer, the logarithm of the distance. The exported file
 * applies it already; the readout undoes it to show the step.
 */
export const CALIBRATION = 0.19384765625;

/** A color scale in 1 ÷ meters: `lo` is the blue end, the farthest, and `hi` the red end, the nearest */
export interface Scale { lo: number; hi: number }

/**
 * Ultralytics' color scale for a depth map: 1 ÷ distance, from its 2nd to its
 * 98th percentile, so a few stray pixels can't squash the colors of the rest.
 * Pixels with no distance (0 or less) take no part.
 */
export function scaleOf(d: Float32Array): Scale | null {
  const inv = new Float32Array(Math.ceil(d.length / 7));
  let k = 0;
  for (let i = 0; i < d.length; i += 7) if (d[i] > 0) inv[k++] = 1 / d[i]; // every 7th pixel is plenty
  if (!k) return null;
  const sorted = inv.subarray(0, k).sort(), at = (q: number) => sorted[Math.floor(q * (k - 1))];
  const lo = at(0.02);
  return { lo, hi: Math.max(at(0.98), lo + 1e-6) }; // a flat picture still gets a scale
}

/** Where a distance in meters sits on the color scale: 0 is blue, the far end, and 1 red, the near end */
export const onScale = (m: number, s: Scale) => (1 / m - s.lo) / (s.hi - s.lo);

/** The JET step, 0 to 255, that colors a distance; past either end of the scale, that end's */
export const jetStep = (m: number, s: Scale) => Math.floor(Math.min(1, Math.max(0, onScale(m, s))) * 255);

/**
 * The legend's marks between its two ends: round distances, placed where they
 * fall on the 1 ÷ distance scale, so they crowd toward the far end. `left` runs
 * from 0, the near end at the left, to 1.
 */
export function ticksOf(s: Scale) {
  const marks: { m: number; left: number }[] = [];
  for (const m of NICE) {
    const left = 1 - onScale(m, s);
    if (left > 0.15 && left < 0.85 && marks.every(t => left - t.left > 0.12)) marks.push({ m, left }); // clear of the end labels and each other
  }
  return marks;
}

/**
 * The distance at pixel (x, y) of a w × h picture, from a depth map of n × n
 * meters, blended from the four nearest of its pixels. Pixel centers line up:
 * picture pixel x sits at (x + 0.5) × n ÷ w − 0.5 on the map.
 */
export function depthAt(d: Float32Array, n: number, x: number, y: number, w: number, h: number) {
  const clamp = (v: number) => Math.min(n - 1, Math.max(0, v));
  const u = clamp(((x + 0.5) * n) / w - 0.5), v = clamp(((y + 0.5) * n) / h - 0.5);
  const u0 = Math.floor(u), v0 = Math.floor(v), u1 = Math.min(n - 1, u0 + 1), v1 = Math.min(n - 1, v0 + 1), tu = u - u0, tv = v - v0;
  return (d[v0 * n + u0] * (1 - tu) + d[v0 * n + u1] * tu) * (1 - tv) + (d[v1 * n + u0] * (1 - tu) + d[v1 * n + u1] * tu) * tv;
}

/** A distance as a student would say it: no more digits than an estimate deserves */
export const meters = (d: number) => `${d < 10 ? d.toFixed(1) : Math.round(d)} m`;

/** A legend number: meters without the unit, the heading gives it, and enough digits to sit apart from the round marks */
export const num = (d: number) => (d < 1 ? d.toFixed(2) : d < 10 ? d.toFixed(1) : String(Math.round(d)));
