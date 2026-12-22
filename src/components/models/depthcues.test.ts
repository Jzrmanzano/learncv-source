import { describe, expect, test } from 'vitest';
import { disparity, distanceForSize, distanceOf, floorDistance, floorRow, logPlace, logStep, oneOff, pixelsTall } from './depthcues';

describe('two cameras', () => {
  test('eyes 6.3 cm apart see a point 1 m away shift 31.5 pixels', () => {
    expect(disparity(1, 0.063)).toBeCloseTo(31.5);
  });

  test('twice as far gives half the shift, and twice the gap twice the shift', () => {
    expect(disparity(4, 0.063)).toBeCloseTo(disparity(2, 0.063) / 2);
    expect(disparity(2, 0.126)).toBeCloseTo(disparity(2, 0.063) * 2);
  });

  test('distanceOf undoes disparity', () => {
    for (const z of [0.3, 1, 7.5, 40]) expect(distanceOf(disparity(z, 0.54), 0.54)).toBeCloseTo(z);
  });

  test('one pixel off brackets the true distance, far more widely far away', () => {
    const near = oneOff(1, 0.063), far = oneOff(10, 0.063);
    expect(near.near).toBeLessThan(1);
    expect(near.far).toBeGreaterThan(1);
    expect(far.far - far.near).toBeGreaterThan(50 * (near.far - near.near));
  });

  test('once the shift is a pixel or less, any distance beyond fits', () => {
    expect(disparity(40, 0.063)).toBeLessThan(1);
    expect(oneOff(40, 0.063).far).toBe(Infinity);
    expect(oneOff(40, 0.54).far).toBeLessThan(Infinity); // the wider pair still measures it
  });
});

describe('one camera', () => {
  test('a 1:25 toy car 40 cm away fills the same rows as the real car 10 m away', () => {
    expect(pixelsTall(0.06, 0.4)).toBeCloseTo(pixelsTall(1.5, 10));
  });

  test('distanceForSize undoes pixelsTall', () => {
    expect(distanceForSize(1.5, pixelsTall(1.5, 10))).toBeCloseTo(10);
  });
});

describe('a camera above a flat floor', () => {
  test('floorRow and floorDistance undo each other', () => {
    for (const z of [3.2, 5, 12]) expect(floorDistance(floorRow(z, 1.5), 1.5)).toBeCloseTo(z);
  });

  test('the same row seen from a lower camera is nearer, by the ratio of the heights', () => {
    expect(floorDistance(100, 1) / floorDistance(100, 1.5)).toBeCloseTo(2 / 3);
  });
});

test('logStep and logPlace undo each other and keep the ends', () => {
  expect(logStep(0, 0.25, 64)).toBeCloseTo(0.25);
  expect(logStep(1, 0.25, 64)).toBeCloseTo(64);
  expect(logStep(0.5, 0.25, 64)).toBeCloseTo(4); // the middle of a log scale is the geometric mean
  expect(logPlace(logStep(0.3, 0.25, 64), 0.25, 64)).toBeCloseTo(0.3);
});
