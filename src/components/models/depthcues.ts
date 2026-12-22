// The geometry behind the Depth reading's figures: two cameras side by side, one
// pinhole camera, and a camera above a flat floor. No Vue, so the tests can check it.

/**
 * The figures' camera: a picture 640 × 480 pixels with a focal length of 500
 * pixels, about 65° across, like a phone's main camera. Distances are measured
 * straight ahead, along the way the camera looks, as depth maps measure them.
 */
export const FOCAL = 500;
export const PICTURE_W = 640;
export const PICTURE_H = 480;

/** Pixels a point straight ahead, `z` meters away, shifts between two cameras `baseline` meters apart */
export const disparity = (z: number, baseline: number, f = FOCAL) => (f * baseline) / z;

/** The distance a shift of `d` pixels means: the same formula turned around */
export const distanceOf = (d: number, baseline: number, f = FOCAL) => (f * baseline) / d;

/**
 * Where the answer lands if the two views are matched one pixel wrong, either way.
 * Once the shift is a pixel or less, one pixel less is no shift at all, so the far end has no limit.
 */
export function oneOff(z: number, baseline: number, f = FOCAL) {
  const d = disparity(z, baseline, f);
  return { near: distanceOf(d + 1, baseline, f), far: d > 1 ? distanceOf(d - 1, baseline, f) : Infinity };
}

/** Pixels tall that a thing `height` meters tall is in the picture, `z` meters away */
export const pixelsTall = (height: number, z: number, f = FOCAL) => (f * height) / z;

/** How far away a thing `height` meters tall has to be to fill `pixels` rows of the picture */
export const distanceForSize = (height: number, pixels: number, f = FOCAL) => (f * height) / pixels;

/** Distance to a point on a flat floor that shows `below` rows under the horizon, seen from `height` meters up, looking level */
export const floorDistance = (below: number, height: number, f = FOCAL) => (f * height) / below;

/** Rows under the horizon where the floor `z` meters ahead shows, seen from `height` meters up */
export const floorRow = (z: number, height: number, f = FOCAL) => (f * height) / z;

/** A value from 0 to 1 spread evenly over `lo` to `hi` on a log scale, as the figures' distance sliders move */
export const logStep = (t: number, lo: number, hi: number) => lo * (hi / lo) ** t;
/** Where `v` sits from 0 to 1 between `lo` and `hi` on a log scale */
export const logPlace = (v: number, lo: number, hi: number) => Math.log(v / lo) / Math.log(hi / lo);
