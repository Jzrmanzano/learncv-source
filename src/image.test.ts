import { describe, expect, it } from 'vitest';
import { at, clamp, convolve, erodeDilate, gray, H, hue, hueGap, near, smoothed, speckAt, specked, W } from './image';

/** The same random numbers on every run (mulberry32), so a failure can be repeated */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A W × H RGBA picture with every pixel given by `color` */
function picture(color: (x: number, y: number) => [number, number, number]) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      d.set(color(x, y), at(x, y));
      d[at(x, y) + 3] = 255;
    }
  return d;
}

const noise = (seed: number) => {
  const r = random(seed);
  return picture(() => [r() * 256, r() * 256, r() * 256]);
};

describe('pixel basics', () => {
  it('rounds and clamps to a byte', () => {
    expect([clamp(-5), clamp(12.5), clamp(300)]).toEqual([0, 13, 255]);
  });

  it('weighs green most in brightness, as the grayscale lesson says', () => {
    const d = new Uint8ClampedArray([255, 255, 255, 255, 255, 0, 0, 255, 0, 255, 0, 255]);
    expect(gray(d, 0)).toBeCloseTo(255);
    expect(gray(d, 4)).toBeCloseTo(76.245);
    expect(gray(d, 8)).toBeCloseTo(149.685);
  });

  it('repeats the border outside the picture', () => {
    expect(near(-1, -1)).toBe(at(0, 0));
    expect(near(W + 3, H)).toBe(at(W - 1, H - 1));
    expect(near(5, 7)).toBe(at(5, 7));
  });
});

describe('convolve', () => {
  const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];

  it('gives back the pixel with the identity kernel', () => {
    const d = noise(1);
    for (const [x, y] of [[0, 0], [17, 99], [W - 1, H - 1]]) {
      expect(convolve(d, x, y, [0, 0, 0, 0, 1, 0, 0, 0, 0])).toBeCloseTo(gray(d, at(x, y)));
      expect(convolve(d, x, y, [0, 0, 0, 0, 1, 0, 0, 0, 0], 2)).toBe(d[at(x, y) + 2]);
    }
  });

  it('finds no edge in a flat picture, even at the border', () => {
    const d = picture(() => [90, 140, 200]);
    for (const [x, y] of [[0, 0], [W / 2, H / 2], [W - 1, 0]]) expect(convolve(d, x, y, sobelX)).toBeCloseTo(0);
  });

  it('answers 4 × 255 beside a black-to-white edge, and 0 away from it', () => {
    const d = picture(x => (x < W / 2 ? [0, 0, 0] : [255, 255, 255]));
    expect(convolve(d, W / 2 - 1, 50, sobelX)).toBeCloseTo(1020);
    expect(convolve(d, W / 2, 50, sobelX)).toBeCloseTo(1020);
    expect(convolve(d, 10, 50, sobelX)).toBeCloseTo(0);
  });
});

describe('hue', () => {
  it('puts the primaries and their mixes at their angles', () => {
    expect(hue(255, 0, 0)).toMatchObject({ h: 0, top: 'red', c: 255 });
    expect(hue(0, 255, 0).h).toBe(120);
    expect(hue(0, 0, 255).h).toBe(240);
    expect(hue(255, 255, 0).h).toBe(60);
    expect(hue(255, 0, 255).h).toBe(300); // below 0 before it wraps around
  });

  it('gives gray no colorfulness and hue 0', () => {
    expect(hue(128, 128, 128)).toMatchObject({ h: 0, c: 0 });
  });

  it('measures the gap between hues the short way around', () => {
    expect([hueGap(350, 10), hueGap(10, 350), hueGap(0, 180), hueGap(720, 0)]).toEqual([20, 20, 180, 0]);
  });
});

describe('salt and pepper', () => {
  it('specks the share asked for, half white and half black', () => {
    let white = 0, black = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const s = speckAt(x, y, 0.2);
        if (s === 'white') white++;
        else if (s === 'black') black++;
      }
    expect(white / (W * H)).toBeCloseTo(0.1, 2);
    expect(black / (W * H)).toBeCloseTo(0.1, 2);
  });

  it('adds no specks at 0', () => {
    for (let k = 0; k < 500; k++) expect(speckAt(k % W, (k * 7) % H, 0)).toBeNull();
  });

  // smoothed() keeps running counts instead of sorting each neighborhood, so it is checked against plain sorting
  it.each([1, 3])('matches a plain sort for the median and a plain sum for the average, radius %i', r => {
    const d = noise(2), amount = 0.15, { average, median } = smoothed(d, amount, r);
    const side = 2 * r + 1, n = side * side, values: number[] = [], mean = new Uint8ClampedArray(1);
    let wrongMedian = 0, wrongAverage = 0;
    for (let c = 0; c < 3; c++)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          values.length = 0;
          for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) values.push(specked(d, x + i, y + j, amount, c));
          values.sort((a, b) => a - b);
          mean[0] = values.reduce((a, b) => a + b, 0) / n; // rounded as the picture's bytes round
          if (median[at(x, y) + c] !== values[n >> 1]) wrongMedian++;
          if (average[at(x, y) + c] !== mean[0]) wrongAverage++;
        }
    expect({ wrongMedian, wrongAverage }).toEqual({ wrongMedian: 0, wrongAverage: 0 });
  });

  it('wipes out a lone speck with the median but only smears it with the average', () => {
    // A white speck whose 8 neighbors have none, on a flat gray picture
    const amount = 0.01, lone = (x: number, y: number) =>
      speckAt(x, y, amount) === 'white' && [-1, 0, 1].every(j => [-1, 0, 1].every(i => (!i && !j) || !speckAt(x + i, y + j, amount)));
    let p: [number, number] | null = null;
    for (let y = 1; y < H - 1 && !p; y++) for (let x = 1; x < W - 1 && !p; x++) if (lone(x, y)) p = [x, y];
    expect(p).not.toBeNull();
    const [x, y] = p!, { average, median } = smoothed(picture(() => [100, 100, 100]), amount, 1);
    expect(median[at(x, y)]).toBe(100);
    expect(average[at(x, y)]).toBe(Math.round((8 * 100 + 255) / 9)); // 117
  });
});

describe('erode and dilate', () => {
  /** The mask erodeDilate starts from, worked out plainly: dark pixels white (1) */
  const plain = (m: Uint8Array, steps: number, pick: (...v: number[]) => number) => {
    for (let s = 0; s < steps; s++) {
      const next = new Uint8Array(W * H);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const v: number[] = [];
          for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++)
              v.push(m[Math.max(0, Math.min(H - 1, y + j)) * W + Math.max(0, Math.min(W - 1, x + i))]);
          next[y * W + x] = pick(...v);
        }
      m = next;
    }
    return m;
  };

  // erodeDilate takes the 3 × 3 smallest in two passes, along rows then columns; it must equal the 3 × 3 at once
  it('matches the plain 3 × 3 smallest and largest', () => {
    const { raw, eroded, out } = erodeDilate(noise(3), 128, 0.05, 2, 3);
    const e = plain(raw, 2, Math.min);
    expect(eroded).toEqual(e);
    expect(out).toEqual(plain(e, 3, Math.max));
  });

  it('erases a lone white pixel with one erode', () => {
    const d = picture((x, y) => (x === 40 && y === 30 ? [0, 0, 0] : [255, 255, 255]));
    const { raw, eroded } = erodeDilate(d, 128, 0, 1, 0);
    expect(raw.reduce((a, b) => a + b, 0)).toBe(1);
    expect(eroded.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('gives a square back unchanged after one erode and one dilate', () => {
    const d = picture((x, y) => (x >= 100 && x < 110 && y >= 50 && y < 60 ? [0, 0, 0] : [255, 255, 255]));
    const { raw, eroded, out } = erodeDilate(d, 128, 0, 1, 1);
    expect(eroded.reduce((a, b) => a + b, 0)).toBe(64); // 8 × 8 left after the border goes
    expect(out).toEqual(raw);
  });
});
