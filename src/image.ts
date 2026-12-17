// Pixel math shared by the lessons. No Vue here, so it is easy to read and test.
export const W = 320;
export const H = 240;

export type RGB = [number, number, number];

export const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const at = (x: number, y: number) => (y * W + x) * 4;
/** Neighbouring pixel, repeating the border when we step outside the picture */
export const near = (x: number, y: number) =>
  at(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
export const gray = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/** Weighted sum of the 3x3 neighbourhood, of one color channel or of brightness */
export function convolve(d: Uint8ClampedArray, x: number, y: number, k: number[], channel?: number) {
  let sum = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const p = near(x + i, y + j);
      sum += k[(j + 1) * 3 + i + 1] * (channel === undefined ? gray(d, p) : d[p + channel]);
    }
  return sum;
}

export type Channel = 'red' | 'green' | 'blue';

/**
 * A color's hue, its angle on the color wheel (0 red, 120 green, 240 blue), and
 * its colorfulness: the gap between the largest and smallest of red, green and
 * blue, 0 for any gray. The hue of a gray pixel is meaningless, so it is 0.
 */
export function hue(r: number, g: number, b: number) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min;
  const top: Channel = max === r ? 'red' : max === g ? 'green' : 'blue';
  let h = 0;
  if (c) h = top === 'red' ? (60 * (g - b)) / c : top === 'green' ? (60 * (b - r)) / c + 120 : (60 * (r - g)) / c + 240;
  return { h: h < 0 ? h + 360 : h, c, max, min, top };
}

/** How far apart two hues are around the wheel, so 350 and 10 are 20 apart */
export const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

/** A fixed pseudo-random number from 0 to 1 for each pixel, the same on every frame */
export const speck = (x: number, y: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// Salt and pepper: specks of pure white and black, such as a faulty sensor or a
// bad connection leaves, and the two ways of cleaning them up

let speckMap: Float32Array | null = null;
/** speck() for every pixel, worked out once, because the median lesson reads all of them for every camera frame */
function specks() {
  if (!speckMap) {
    speckMap = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) speckMap[y * W + x] = speck(x, y);
  }
  return speckMap;
}

/** Whether a share `amount` of specks covers the pixel: 'white', 'black', or null for none. Half are each. */
export function speckAt(x: number, y: number, amount: number) {
  const s = specks()[y * W + x];
  return s < amount / 2 ? 'white' : s < amount ? 'black' : null;
}

/** One channel of a pixel after the specks are added, repeating the border outside the picture */
export function specked(d: Uint8ClampedArray, x: number, y: number, amount: number, channel: number) {
  x = Math.max(0, Math.min(W - 1, x));
  y = Math.max(0, Math.min(H - 1, y));
  const s = speckAt(x, y, amount);
  return s === 'white' ? 255 : s === 'black' ? 0 : d[at(x, y) + channel];
}

/** One channel of the (2r + 1) × (2r + 1) pixels around (x, y), specks included, row by row, for the readout */
export function around(d: Uint8ClampedArray, x: number, y: number, r: number, amount: number, channel: number) {
  const out: number[] = [];
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) out.push(specked(d, x + i, y + j, amount, channel));
  return out;
}

/** Both filters' answers for every pixel, as RGBA like the picture */
export interface Smoothed { average: Uint8ClampedArray; median: Uint8ClampedArray }

let lastSmoothPicture: Uint8ClampedArray | null = null, lastSmoothKey = '', lastSmooth: Smoothed | null = null;

/**
 * The average and the median of every pixel's (2r + 1) × (2r + 1) neighbors, specks included.
 * Sorting up to 49 numbers again for every pixel is too slow for the camera, so this keeps a
 * count of how many neighbors have each value, 0 to 255, along each row (Huang's method).
 * Stepping one pixel right only swaps one column of the neighborhood for the next, and the
 * median, the value where the count passes the middle, moves by a few steps at most. Like
 * erodeDilate, it is worked out once per picture and settings.
 */
export function smoothed(d: Uint8ClampedArray, amount: number, r: number): Smoothed {
  const key = `${amount} ${r}`;
  if (d === lastSmoothPicture && key === lastSmoothKey && lastSmooth) return lastSmooth;
  const average = new Uint8ClampedArray(W * H * 4), median = new Uint8ClampedArray(W * H * 4);
  const plane = new Uint8Array(W * H), count = new Uint16Array(256), map = specks();
  const side = 2 * r + 1, n = side * side, middle = n >> 1; // the median is the value at place `middle` of the sorted list, counting from 0
  const rows = new Int32Array(side); // where each row of the neighborhood starts in `plane`, repeating the border
  for (let c = 0; c < 3; c++) {
    for (let k = 0; k < W * H; k++) {
      const s = map[k];
      plane[k] = s < amount / 2 ? 255 : s < amount ? 0 : d[k * 4 + c];
    }
    for (let y = 0; y < H; y++) {
      for (let j = 0; j < side; j++) rows[j] = Math.max(0, Math.min(H - 1, y + j - r)) * W;
      count.fill(0);
      // `below` is how many neighbors are smaller than `med`, so med is the median while below ≤ middle < below + count[med]
      let sum = 0, med = 0, below = 0;
      for (let i = -r; i <= r; i++)
        for (let j = 0; j < side; j++) {
          const v = plane[rows[j] + Math.max(0, i)];
          count[v]++;
          sum += v;
        }
      for (let x = 0; x < W; x++) {
        while (below > middle) below -= count[--med];
        while (below + count[med] <= middle) below += count[med++];
        const o = (y * W + x) * 4 + c;
        median[o] = med;
        average[o] = sum / n;
        // One step right: the column leaving on the left out, the one arriving on the right in
        const gone = Math.max(0, x - r), come = Math.min(W - 1, x + r + 1);
        for (let j = 0; j < side; j++) {
          const v = plane[rows[j] + gone], u = plane[rows[j] + come];
          count[v]--;
          count[u]++;
          sum += u - v;
          if (v < med) below--;
          if (u < med) below++;
        }
      }
    }
  }
  for (let i = 3; i < average.length; i += 4) average[i] = median[i] = 255;
  [lastSmoothPicture, lastSmoothKey, lastSmooth] = [d, key, { average, median }];
  return lastSmooth;
}

/** A black and white mask, one number per pixel (1 white, 0 black), at each step of erode then dilate */
export interface Steps { raw: Uint8Array; eroded: Uint8Array; out: Uint8Array }

/** One pass of the 3 × 3 smallest (erode) or largest (dilate): along each row, then down each column, which gives the same answer */
function pass(m: Uint8Array, pick: (a: number, b: number, c: number) => number) {
  const row = new Uint8Array(W * H), out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      row[i] = pick(m[i - (x > 0 ? 1 : 0)], m[i], m[i + (x < W - 1 ? 1 : 0)]);
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      out[i] = pick(row[i - (y > 0 ? W : 0)], row[i], row[i + (y < H - 1 ? W : 0)]);
    }
  return out;
}

let lastPicture: Uint8ClampedArray | null = null, lastKey = '', last: Steps | null = null;

/**
 * Pixels darker than `threshold` become white, a share `specks` of them is
 * flipped to stand in for camera noise, then the mask is eroded `erode` times
 * and dilated `dilate` times. It is worked out once per picture and settings:
 * the first pixel's call does the work, and the rest read the answer.
 */
export function erodeDilate(d: Uint8ClampedArray, threshold: number, specks: number, erode: number, dilate: number): Steps {
  const key = `${threshold} ${specks} ${erode} ${dilate}`;
  if (d === lastPicture && key === lastKey && last) return last;
  const raw = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dark = gray(d, at(x, y)) < threshold ? 1 : 0;
      raw[y * W + x] = speck(x, y) < specks ? 1 - dark : dark;
    }
  let eroded = raw;
  for (let n = 0; n < erode; n++) eroded = pass(eroded, Math.min);
  let out = eroded;
  for (let n = 0; n < dilate; n++) out = pass(out, Math.max);
  [lastPicture, lastKey, last] = [d, key, { raw, eroded, out }];
  return last;
}

/**
 * A still picture so every lesson works without a camera. Given a frame
 * number, a ball also crosses the top, at most 3.75 pixels a frame, for the
 * lesson that needs movement.
 */
export function drawSample(g: CanvasRenderingContext2D, step?: number) {
  g.fillStyle = "#f2f2f2";
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#d7332f';
  g.beginPath(); g.arc(80, 90, 50, 0, 7); g.fill();
  g.fillStyle = '#1f8a4c';
  g.fillRect(170, 40, 100, 90);
  g.fillStyle = '#2255c4';
  g.beginPath(); g.moveTo(70, 220); g.lineTo(130, 140); g.lineTo(190, 220); g.fill();
  g.fillStyle = '#17202a';
  g.font = 'bold 44px system-ui, sans-serif';
  g.fillText('CV', 220, 200);
  if (step === undefined) return;
  g.fillStyle = '#7a3fd1';
  g.beginPath(); g.arc(160 + 125 * Math.sin(step * 0.03), 20, 14, 0, 7); g.fill();
}
