// The 21 hand landmarks in MediaPipe's numbering, plus a small model that
// bends the fingers so the figures can show real poses.
export type P = [number, number];

export const FINGERS = ['thumb', 'index finger', 'middle finger', 'ring finger', 'pinky'];
// Each finger has four points counted from the hand outward
const PARTS = ['knuckle', 'middle joint', 'end joint', 'tip'];
export const NAMES = ['wrist', ...FINGERS.flatMap(f => PARTS.map(p => `${f} ${p}`))];

// A hand-drawn open palm in a 300 x 340 box, so the diagram is easy to read
export const REST: P[] = [
  [150, 300],
  [112, 272], [82, 240], [62, 208], [46, 180],
  [112, 196], [104, 148], [100, 116], [97, 88],
  [146, 186], [146, 132], [146, 98], [146, 66],
  [180, 194], [188, 146], [192, 114], [195, 88],
  [210, 214], [226, 178], [236, 154], [244, 130],
];

/** Bones as [from, to, finger]; finger -1 is the palm */
export const BONES: [number, number, number][] = [
  [0, 1, 0], [1, 2, 0], [2, 3, 0], [3, 4, 0],
  [5, 6, 1], [6, 7, 1], [7, 8, 1],
  [9, 10, 2], [10, 11, 2], [11, 12, 2],
  [13, 14, 3], [14, 15, 3], [15, 16, 3],
  [17, 18, 4], [18, 19, 4], [19, 20, 4],
  [0, 5, -1], [5, 9, -1], [9, 13, -1], [13, 17, -1], [0, 17, -1],
];
export const TIPS = [4, 8, 12, 16, 20];
export const PALM = [0, 1, 5, 9, 13, 17];

export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** How bent each of the four fingers is (0 straight, 1 curled) and where the thumb tip is */
export interface HandState {
  curl: [number, number, number, number];
  thumb: P;
}

const THUMB_LENGTH = dist(REST[1], REST[2]) + dist(REST[2], REST[3]) + dist(REST[3], REST[4]);
const DEG = Math.PI / 180;

/**
 * Landmark positions for a hand state, plus a depth for each point (bigger is
 * closer to the camera). A finger curls toward the camera and back over the
 * palm, so seen from the front it gets shorter and its tip ends up on the palm.
 */
export function handPoints(s: HandState): { pts: P[]; z: number[] } {
  const pts = REST.map(p => [...p] as P);
  const z = REST.map(() => 0);
  for (let f = 0; f < 4; f++) {
    const k = 5 + f * 4;
    const len = dist(REST[k], REST[k + 3]);
    const axis: P = [(REST[k + 3][0] - REST[k][0]) / len, (REST[k + 3][1] - REST[k][1]) / len];
    let angle = 0, along = 0, depth = 0;
    [70, 100, 60].forEach((bend, j) => {
      angle += bend * s.curl[f] * DEG;
      const bone = dist(REST[k + j], REST[k + j + 1]);
      along += bone * Math.cos(angle);
      depth += bone * Math.sin(angle);
      pts[k + j + 1] = [REST[k][0] + axis[0] * along, REST[k][1] + axis[1] * along];
      z[k + j + 1] = depth;
    });
  }
  // The thumb follows a curve from its base to the tip, bulging outward more
  // the closer the tip is pulled in, the way a real thumb folds.
  const base = REST[1], tip = s.thumb;
  const span = Math.max(1, dist(base, tip));
  const out: P = [(tip[1] - base[1]) / span, -(tip[0] - base[0]) / span];
  const bulge = span * 0.22 + Math.max(0, THUMB_LENGTH - span) * 0.9;
  const mid = mix(base, tip, 0.5);
  const c: P = [mid[0] + out[0] * bulge, mid[1] + out[1] * bulge];
  const curve = (t: number): P => [
    (1 - t) ** 2 * base[0] + 2 * t * (1 - t) * c[0] + t * t * tip[0],
    (1 - t) ** 2 * base[1] + 2 * t * (1 - t) * c[1] + t * t * tip[1],
  ];
  pts[2] = curve(0.36);
  pts[3] = curve(0.7);
  pts[4] = [...tip];
  const fold = Math.max(0, THUMB_LENGTH - span) * 0.5;
  z[2] = fold * 0.4; z[3] = fold * 0.7; z[4] = fold;
  return { pts, z };
}

/** Keeps a dragged thumb tip within reach of the thumb's base */
export function reachThumb(p: P): P {
  const base = REST[1], d = dist(base, p);
  const r = Math.max(40, Math.min(THUMB_LENGTH, d));
  return d < 1 ? [base[0], base[1] - r] : mix(base, p, r / d);
}

/** The curl that puts a finger's tip closest to a point, for dragging a fingertip */
export function curlToward(finger: number, p: P, s: HandState) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i <= 40; i++) {
    const curl = [...s.curl] as HandState['curl'];
    curl[finger] = i / 40;
    const d = dist(handPoints({ ...s, curl }).pts[8 + finger * 4], p);
    if (d < bestD) [best, bestD] = [i / 40, d];
  }
  return best;
}

const indexTip = (curl: number) => handPoints({ curl: [curl, 0, 0, 0], thumb: REST[4] }).pts[8];

export const POSES: Record<string, HandState> = {
  'Open palm': { curl: [0, 0, 0, 0], thumb: REST[4] },
  'Fist': { curl: [1, 1, 1, 1], thumb: [138, 198] },
  'Point': { curl: [0, 1, 1, 1], thumb: [142, 202] },
  'Peace sign': { curl: [0, 0, 1, 1], thumb: [170, 208] },
  'Pinch': { curl: [0.5, 0.15, 0.15, 0.15], thumb: ((t: P): P => [t[0] + 2, t[1] + 4])(indexTip(0.5)) },
};

export const lerpState = (a: HandState, b: HandState, t: number): HandState => ({
  curl: a.curl.map((c, i) => c + (b.curl[i] - c) * t) as HandState['curl'],
  thumb: mix(a.thumb, b.thumb, t),
});

/**
 * The finger rules from the article. A finger is up when its tip is farther
 * from the wrist than its middle joint. The thumb bends sideways, so it is
 * compared with the pinky knuckle instead.
 */
export function readHand(pts: P[]) {
  const palm = dist(pts[0], pts[9]);
  const fingers = FINGERS.map((name, f) => {
    const tip = TIPS[f], joint = f === 0 ? 3 : tip - 2, from = f === 0 ? 17 : 0;
    const tipD = dist(pts[tip], pts[from]) / palm, jointD = dist(pts[joint], pts[from]) / palm;
    return { name, tipD, jointD, up: tipD > jointD };
  });
  const pinchRatio = dist(pts[4], pts[8]) / palm;
  const pinch = pinchRatio < 0.25;
  const up = fingers.map(f => f.up);
  const count = up.filter(Boolean).length;
  const pattern = up.slice(1).map(Number).join('');
  let gesture = `${count} ${count === 1 ? 'finger' : 'fingers'} up`;
  if (pinch) gesture = 'Pinch';
  else if (count === 5) gesture = 'Open palm';
  else if (count === 0) gesture = 'Fist';
  else if (pattern === '1000') gesture = 'Pointing';
  else if (pattern === '1100') gesture = 'Peace sign';
  return { fingers, pinchRatio, pinch, count, gesture };
}
