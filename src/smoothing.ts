/** A landmark: x and y in canvas pixels, z in the model's depth units */
export type P3 = [number, number, number];

/**
 * Steadies the 21 hand points between camera frames.
 *
 * The model looks at every frame on its own, so even a hand held still comes
 * back a pixel or two off each time and the dots shake. Mixing in where each
 * point was a frame ago calms that down, at a price: the more of the past you
 * keep, the further the dots trail behind a moving hand.
 *
 * @param prev   The smoothed points from the previous frame, or null when this
 *               hand has just appeared (there is no past to mix in yet).
 * @param next   The 21 points the model returned for this frame.
 * @param amount How much to steady them, from 0 (use `next` as it is) to 0.9.
 *               It comes from the Smoothing slider divided by 10.
 * @returns The 21 points to draw and to read the gesture from.
 */
export function smoothPoints(prev: P3[] | null, next: P3[], amount: number): P3[] {
  // TODO(human): blend prev and next using amount. Until then the points pass through unchanged.
  return next;
}
