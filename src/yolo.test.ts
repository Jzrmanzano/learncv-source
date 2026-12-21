import type { Tensor } from 'onnxruntime-web/webgpu';
import { describe, expect, it } from 'vitest';
import { hitsOf, maskScores, pointsOf, YOLO, type Hit } from './yolo';

/** A model output: only the numbers and their shape matter to the decoding */
const tensor = (data: number[] | Float32Array, dims: number[]) => ({ data: Float32Array.from(data), dims }) as unknown as Tensor;

// A 1280 × 960 picture in the 640 square: shrunk by half to 640 × 480, with 80 gray rows above and below
const picture = { w: 1280, h: 960 }, fit = { scale: 0.5, dx: 0, dy: 80 };

describe('boxes from the NMS-free head', () => {
  // Each row: x1, y1, x2, y2 in the square, score, class
  const out = tensor([
    100, 130, 300, 330, 0.9, 3,
    0, 0, 10, 10, 0.1, 0,
    320, 60, 700, 300, 0.95, 16, // reaches into the padding and past the right edge
  ], [1, 3, 6]);

  it('keeps rows at or above the floor, best first', () => {
    const hits = hitsOf(out, fit, 0.25, picture.w, picture.h);
    expect(hits.map(h => [h.row, h.cls])).toEqual([[2, 16], [0, 3]]);
  });

  it('takes the letterbox back off, into picture pixels', () => {
    const hit = hitsOf(out, fit, 0.25, picture.w, picture.h).find(h => h.row === 0)!;
    expect(hit).toMatchObject({ x: 200, y: 100, w: 400, h: 400, score: expect.closeTo(0.9, 5) });
  });

  it('cuts a box to the picture where it runs into the padding', () => {
    const hit = hitsOf(out, fit, 0.25, picture.w, picture.h)[0];
    expect([hit.x, hit.y, hit.x + hit.w, hit.y + hit.h]).toEqual([640, 0, 1280, 440]);
  });
});

describe('body points', () => {
  it('maps each of the 17 points back to the picture, with its confidence', () => {
    const row = [10, 10, 20, 20, 0.8, 0];
    for (let k = 0; k < 17; k++) row.push(k * 10, 80 + k * 5, k / 16); // in the square
    const points = pointsOf(tensor(row, [1, 1, 57]), 0, fit);
    expect(points).toHaveLength(17);
    expect(points[0]).toEqual([0, 0, 0]);
    expect(points[16][0]).toBeCloseTo(320);
    expect(points[16][1]).toBeCloseTo(160);
    expect(points[16][2]).toBeCloseTo(1);
  });
});

describe('masks', () => {
  // The segmenter's mask patterns are 160 × 160 for the 640 square; one flat pattern is enough here
  const side = (160 * YOLO.segment.input) / 640;
  const patterns = tensor(new Float32Array(side * side).fill(1), [1, 1, side, side]);
  const square = { scale: 1, dx: 0, dy: 0 };
  const sigmoid = (v: number) => 1 / (1 + Math.exp(-v));
  // Rows: the box (unused here), score, class, then one mask weight; the weight × the flat pattern is the score's logit
  const out = tensor([0, 0, 0, 0, 0.9, 0, 2, 0, 0, 0, 0, 0.8, 0, 6], [1, 2, 7]);
  const box = (row: number, x: number, y: number): Hit => ({ x, y, w: 50, h: 50, score: 0.9, cls: 0, row });

  it('scores the pixels inside the box and gives none outside it', () => {
    const s = maskScores(out, patterns, [box(0, 100, 100)], square, 640, 640);
    expect(s[120 * 640 + 120]).toBeCloseTo(sigmoid(2));
    expect(s[100 * 640 + 149]).toBeCloseTo(sigmoid(2)); // the box's last column
    expect(s[100 * 640 + 150]).toBeNaN();
    expect(s[10]).toBeNaN();
  });

  it('lets the higher score win where two people overlap, whichever comes first', () => {
    for (const hits of [[box(0, 100, 100), box(1, 120, 120)], [box(1, 120, 120), box(0, 100, 100)]]) {
      const s = maskScores(out, patterns, hits, square, 640, 640);
      expect(s[130 * 640 + 130]).toBeCloseTo(sigmoid(6));
      expect(s[105 * 640 + 105]).toBeCloseTo(sigmoid(2));
    }
  });
});
