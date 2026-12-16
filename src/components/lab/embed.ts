// Comparing pictures by their numbers, for the Teach it your own things lesson.
// A picture becomes 1,024 numbers in one of two ways: the features the image
// embedder computes, or the pixels themselves shrunk to 32 × 32 gray. Both are
// scaled to length 1 and compared with the same arithmetic, so the lesson can
// show what the network adds over the raw pixels.

/** Numbers per picture: the embedder's output, and 32 × 32 pixels to match */
export const DIM = 1024;
export const PIXEL_SIDE = 32;

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/** `v` scaled to length 1, so the similarity of two such vectors is just their dot product */
export function unit(v: ArrayLike<number>): Float32Array {
  const out = Float32Array.from(v), len = Math.sqrt(dot(out, out));
  if (len) for (let i = 0; i < out.length; i++) out[i] /= len;
  return out;
}

/**
 * The picture as 1,024 pixel numbers: shrunk to 32 × 32, turned gray, its
 * average brightness taken away, then scaled to length 1. Taking the average
 * away means a picture that is only lighter or darker overall still matches.
 */
export function pixelVector(src: CanvasImageSource, scratch: HTMLCanvasElement): Float32Array {
  [scratch.width, scratch.height] = [PIXEL_SIDE, PIXEL_SIDE];
  const ctx = scratch.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, PIXEL_SIDE, PIXEL_SIDE);
  const d = ctx.getImageData(0, 0, PIXEL_SIDE, PIXEL_SIDE).data, v = new Float32Array(DIM);
  let mean = 0;
  for (let i = 0; i < DIM; i++) mean += (v[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) / DIM;
  for (let i = 0; i < DIM; i++) v[i] -= mean;
  return unit(v);
}

export interface Match {
  /** Which stored example */
  index: number;
  /** Cosine similarity: 1 points the same way, 0 is unrelated */
  similarity: number;
}

/** The `k` examples with the highest similarity in `sims`, most similar first */
export function nearest(sims: ArrayLike<number>, k: number): Match[] {
  const best: Match[] = [];
  for (let index = 0; index < sims.length; index++) {
    const similarity = sims[index];
    if (best.length === k && similarity <= best[k - 1].similarity) continue;
    let at = best.length;
    while (at > 0 && best[at - 1].similarity < similarity) at--;
    best.splice(at, 0, { index, similarity });
    if (best.length > k) best.pop();
  }
  return best;
}

export interface Vote {
  owner: number;
  votes: number;
  /** How many of the nearest were similar enough to vote */
  voters: number;
}

/**
 * The owner most of `matches` share, counting only those at least `floor`
 * similar. A tie goes to the owner whose own best match is more similar, since
 * matches come most similar first. Null when none is similar enough.
 */
export function vote(matches: readonly Match[], owners: readonly number[], floor: number): Vote | null {
  const count = new Map<number, number>();
  for (const m of matches) if (m.similarity >= floor) count.set(owners[m.index], (count.get(owners[m.index]) ?? 0) + 1);
  let best: Vote | null = null, voters = 0;
  for (const [owner, votes] of count) {
    voters += votes;
    if (!best || votes > best.votes) best = { owner, votes, voters: 0 };
  }
  return best && { ...best, voters };
}

/** Two directions through the examples, for drawing 1,024 numbers on a flat map */
export interface FlatMap {
  mean: Float32Array;
  axes: [Float32Array, Float32Array];
  /** The share of the examples' spread the two directions keep, 0 to 1 */
  kept: number;
}

/**
 * The two directions in which the examples spread out most, found by power
 * iteration (principal component analysis). Null with fewer than 3 examples.
 */
export function flatMap(vectors: readonly Float32Array[], rounds = 30): FlatMap | null {
  const n = vectors.length;
  if (n < 3) return null;
  const d = vectors[0].length, mean = new Float32Array(d);
  for (const v of vectors) for (let j = 0; j < d; j++) mean[j] += v[j] / n;
  const centered = vectors.map(v => v.map((x, j) => x - mean[j]));
  const total = centered.reduce((s, c) => s + dot(c, c), 0);
  if (!total) return null;
  const axes: Float32Array[] = [];
  const awayFrom = (v: Float32Array) => {
    for (const a of axes) {
      const s = dot(v, a);
      for (let j = 0; j < d; j++) v[j] -= s * a[j];
    }
  };
  let kept = 0;
  for (let k = 0; k < 2; k++) {
    // A fixed start, so the same examples always give the same map
    let axis = unit(Array.from({ length: d }, (_, j) => Math.sin(j * 12.9898 + k * 78.233)));
    for (let r = 0; r < rounds; r++) {
      const next = new Float32Array(d);
      for (const c of centered) {
        const s = dot(c, axis);
        for (let j = 0; j < d; j++) next[j] += s * c[j];
      }
      awayFrom(next); // at right angles to the direction already found
      if (!dot(next, next)) break;
      axis = unit(next);
    }
    axes.push(axis);
    kept += centered.reduce((s, c) => s + dot(c, axis) ** 2, 0);
  }
  return { mean, axes: [axes[0], axes[1]], kept: kept / total };
}

/** Where `v` lands on the flat map */
export function place(v: ArrayLike<number>, map: FlatMap): [number, number] {
  const [a, b] = map.axes;
  let x = 0, y = 0;
  for (let j = 0; j < v.length; j++) {
    const c = v[j] - map.mean[j];
    x += c * a[j];
    y += c * b[j];
  }
  return [x, y];
}
