// Nearest neighbours over hand shapes, for the sign language letters lesson. It has no imports, so the
// script that builds the letter examples (scripts/asl-letters.mjs) runs this
// same code, and its accuracy figures are for exactly what the page does.

/** Points in a hand */
export const POINTS = 21;
/** Numbers in a hand shape: x and y for each point */
export const SIZE = POINTS * 2;

/**
 * Turns the 21 points into a shape that is the same wherever the hand is and
 * however big it looks: the wrist moves to 0, 0, and everything is scaled so
 * the points' typical distance from the wrist (root mean square) is 1.
 *
 * The hand is not turned upright, because turning changes the letter: H is U
 * held sideways. The points must be in square units such as pixels, not
 * fractions of the picture's width and height.
 */
export function toShape(pts: readonly (readonly number[])[]): Float32Array {
  const [x0, y0] = pts[0];
  let sum = 0;
  for (const [x, y] of pts) sum += (x - x0) ** 2 + (y - y0) ** 2;
  const s = Math.sqrt(sum / pts.length) || 1;
  const shape = new Float32Array(SIZE);
  pts.forEach(([x, y], i) => {
    shape[2 * i] = (x - x0) / s;
    shape[2 * i + 1] = (y - y0) / s;
  });
  return shape;
}

/** The shape seen in a mirror, which turns a left hand into a right one */
export const mirror = (shape: Float32Array) => shape.map((v, i) => (i % 2 ? v : -v));

export interface Neighbour {
  /** Which stored example */
  index: number;
  /**
   * How far a point is from its partner in the example, typically (root mean
   * square), in hand sizes: 0.06 means 6% of the hand's size
   */
  distance: number;
  /** True when the example matched the shape's mirror image better */
  mirrored: boolean;
}

/**
 * The `k` stored examples nearest to `shape`, nearest first. `bank` holds the
 * examples one after another, SIZE numbers each. Each is compared with the
 * shape and with its mirror image, so either hand matches; the closer one counts.
 * `skip` leaves one example out, to test the rest on it.
 */
export function nearest(bank: Float32Array, shape: Float32Array, k: number, skip = -1): Neighbour[] {
  const flipped = mirror(shape), best: Neighbour[] = [];
  for (let i = 0, o = 0; o < bank.length; i++, o += SIZE) {
    if (i === skip) continue;
    let d = 0, dm = 0;
    for (let j = 0; j < SIZE; j++) {
      const v = bank[o + j];
      d += (v - shape[j]) ** 2;
      dm += (v - flipped[j]) ** 2;
    }
    const mirrored = dm < d, distance = Math.sqrt((mirrored ? dm : d) / POINTS);
    if (best.length === k && distance >= best[k - 1].distance) continue;
    let at = best.length;
    while (at > 0 && best[at - 1].distance > distance) at--;
    best.splice(at, 0, { index: i, distance, mirrored });
    if (best.length > k) best.pop();
  }
  return best;
}

export interface Vote {
  label: string;
  votes: number;
  /** How many neighbours were near enough to vote */
  voters: number;
}

/**
 * The label most neighbours share, counting only those within `limit`. A tie
 * goes to the label whose own nearest example is nearer. Null when none is
 * close enough.
 */
export function vote(neighbours: readonly Neighbour[], labels: readonly string[], limit: number): Vote | null {
  const count = new Map<string, number>();
  for (const n of neighbours) if (n.distance <= limit) count.set(labels[n.index], (count.get(labels[n.index]) ?? 0) + 1);
  // The map keeps the order labels first appeared in, nearest first, and only a
  // strictly larger count takes over, so a tie stays with the nearer label
  let best: Vote | null = null, voters = 0;
  for (const [label, votes] of count) {
    voters += votes;
    if (!best || votes > best.votes) best = { label, votes, voters: 0 };
  }
  return best && { ...best, voters };
}

/** The example nearest to all the others, as a picture of what the group looks like */
export function typical(bank: Float32Array, members: readonly number[]): number {
  let best = members[0], bestSum = Infinity;
  for (const i of members) {
    const shape = bank.subarray(i * SIZE, (i + 1) * SIZE);
    let sum = 0;
    for (const j of members) if (j !== i) sum += nearest(bank.subarray(j * SIZE, (j + 1) * SIZE), shape, 1)[0].distance;
    if (sum < bestSum) [best, bestSum] = [i, sum];
  }
  return best;
}
