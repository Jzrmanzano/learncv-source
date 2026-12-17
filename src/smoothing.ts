/** A landmark: x and y in canvas pixels, z in the model's depth units */
export type P3 = [number, number, number];

/**
 * How far a point must move in one frame, in palm lengths, to count as a
 * deliberate move rather than jitter. At this speed or faster it is not
 * smoothed at all. Jitter is around 0.01 to 0.02; a quick wave is 0.2 or more.
 */
const FAST = 0.25;

/** `keep` of the old value plus the rest of the new one */
const mix = (old: number, now: number, keep: number) => old * keep + now * (1 - keep);

/**
 * Steadies the 21 hand points between camera frames.
 *
 * The model looks at every frame on its own, so even a hand held still comes
 * back a pixel or two off each time and the dots shake. Mixing in where each
 * point was a frame ago calms that down, at a price: the more of the past you
 * keep, the further the dots trail behind a moving hand.
 *
 * So the mix depends on speed, the idea behind the One Euro filter. A point that
 * barely moved keeps `amount` of its past and settles. A point moving fast keeps
 * almost none, so it follows the hand without lag. Speed is measured in palm
 * lengths, so a hand far from the camera is treated the same as a near one.
 *
 * @param prev   The smoothed points from the previous frame, or null when this
 *               hand has just appeared (there is no past to mix in yet).
 * @param next   The 21 points the model returned for this frame.
 * @param amount How much to steady them, from 0 (use `next` as it is) to 0.9.
 *               It comes from the Smoothing slider divided by 10.
 * @param size   The length speed is measured in. Left out, it is the palm,
 *               for the 21 hand points; the body lesson passes the width of
 *               the shoulders.
 * @returns The 21 points to draw and to read the gesture from.
 */
export function smoothPoints(prev: P3[] | null, next: P3[], amount: number, size?: number): P3[] {
  if (!prev || amount <= 0) return next;
  // Wrist to middle-finger knuckle, the same palm length the finger rules use
  const palm = size || Math.hypot(next[9][0] - next[0][0], next[9][1] - next[0][1]) || 1;
  return next.map((p, i): P3 => {
    const q = prev[i];
    const moved = Math.hypot(p[0] - q[0], p[1] - q[1]) / palm;
    const keep = amount * Math.max(0, 1 - moved / FAST);
    // Depth is the model's shakiest guess and nothing here needs it quickly,
    // so it always gets the full amount
    return [mix(q[0], p[0], keep), mix(q[1], p[1], keep), mix(q[2], p[2], amount)];
  });
}
