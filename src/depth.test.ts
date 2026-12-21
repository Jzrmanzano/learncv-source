import { describe, expect, it } from 'vitest';
import { depthAt, JET, jetStep, meters, num, onScale, scaleOf, ticksOf } from './depth';

const rgb = (i: number) => Array.from(JET.subarray(i * 3, i * 3 + 3));

describe('JET colors', () => {
  it('runs from dark blue through green to dark red, as OpenCV draws it', () => {
    expect(rgb(0)).toEqual([0, 0, 128]);
    expect(rgb(128)[1]).toBe(255);
    expect(rgb(255)).toEqual([128, 0, 0]);
  });
});

/** A depth map whose sampled pixels (every 7th) hold the distances given, and the pixels between them nothing */
const sampled = (meters: number[]) => {
  const d = new Float32Array(meters.length * 7);
  meters.forEach((m, i) => (d[i * 7] = m));
  return d;
};

describe('color scale', () => {
  // 1 ÷ distance from 0.001 to 1 in even steps, so the 2nd and 98th percentiles are 0.02 and 0.98
  const even = Array.from({ length: 1000 }, (_, i) => 1000 / (i + 1));

  it('spans the 2nd to the 98th percentile of 1 ÷ distance', () => {
    const s = scaleOf(sampled(even))!;
    expect(s.lo).toBeCloseTo(0.02, 5);
    expect(s.hi).toBeCloseTo(0.98, 5);
  });

  it('ignores a few wild pixels', () => {
    const wild = [...even];
    wild[0] = 0.001; // 1 mm away
    wild[1] = 1e6;
    const s = scaleOf(sampled(wild))!;
    expect(s.lo).toBeCloseTo(0.02, 2);
    expect(s.hi).toBeCloseTo(0.98, 2);
  });

  it('leaves out pixels with no distance', () => {
    const s = scaleOf(sampled(even.flatMap(m => [m, 0, -1, NaN])))!;
    expect(s.lo).toBeCloseTo(0.02, 2);
    expect(s.hi).toBeCloseTo(0.98, 2);
  });

  it('has no scale when no pixel has a distance', () => {
    expect(scaleOf(new Float32Array(700))).toBeNull();
  });

  it('still gives a flat picture a scale with two ends', () => {
    const s = scaleOf(sampled(Array(100).fill(2)))!;
    expect(s.lo).toBe(0.5);
    expect(s.hi).toBeGreaterThan(s.lo);
  });

  it('puts the nearest end at 1, red, and the farthest at 0, blue', () => {
    const s = { lo: 1 / 4, hi: 1 / 0.5 };
    expect(onScale(0.5, s)).toBeCloseTo(1);
    expect(onScale(4, s)).toBeCloseTo(0);
    expect([jetStep(0.5, s), jetStep(4, s)]).toEqual([255, 0]);
  });

  it('colors anything past an end with that end\'s color', () => {
    const s = { lo: 1 / 4, hi: 1 / 0.5 };
    expect([jetStep(0.1, s), jetStep(40, s)]).toEqual([255, 0]);
  });
});

describe('legend marks', () => {
  it('keeps round distances clear of the end labels and of each other', () => {
    for (const s of [{ lo: 1 / 3, hi: 1 / 0.7 }, { lo: 1 / 60, hi: 1 / 0.4 }, { lo: 1 / 2.6, hi: 1 / 0.84 }]) {
      const marks = ticksOf(s);
      expect(marks.length).toBeGreaterThan(0);
      for (const [k, t] of marks.entries()) {
        expect(t.left).toBeGreaterThan(0.15);
        expect(t.left).toBeLessThan(0.85);
        if (k) expect(t.left - marks[k - 1].left).toBeGreaterThan(0.12);
      }
    }
  });

  it('leaves out 0.75 m when the red end is 0.7 m, so the two labels don\'t touch', () => {
    expect(ticksOf({ lo: 1 / 3, hi: 1 / 0.7 }).map(t => t.m)).toEqual([1, 1.5, 2]);
  });
});

describe('distance at a pixel', () => {
  const map = new Float32Array([1, 2, 3, 4]); // 2 × 2: 1 2 on top, 3 4 below

  it('reads the map pixel under a picture pixel of the same size', () => {
    expect([depthAt(map, 2, 0, 0, 2, 2), depthAt(map, 2, 1, 1, 2, 2)]).toEqual([1, 4]);
  });

  it('blends the four nearest map pixels for a bigger picture', () => {
    // pixel (1, 0) of 4 × 4 sits a quarter of the way from 1 to 2, on the top row
    expect(depthAt(map, 2, 1, 0, 4, 4)).toBeCloseTo(1.25);
    expect(depthAt(map, 2, 3, 3, 4, 4)).toBeCloseTo(4); // past the last center: the edge repeats
  });
});

describe('numbers as shown', () => {
  it('gives an estimate no more digits than it deserves', () => {
    expect([meters(0.84), meters(3.26), meters(12.4)]).toEqual(['0.8 m', '3.3 m', '12 m']);
  });

  it('gives legend ends enough digits to sit apart from the round marks', () => {
    expect([num(0.84), num(2.6), num(26.4)]).toEqual(['0.84', '2.6', '26']);
  });
});
