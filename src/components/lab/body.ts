// The 33 points MediaPipe's pose model places on a body, how they join up, and
// the angle at a joint, for the body pose lesson. The order is the model's own.

export const BODY_NAMES = [
  'nose', 'left eye, inner', 'left eye', 'left eye, outer', 'right eye, inner', 'right eye', 'right eye, outer',
  'left ear', 'right ear', 'mouth, left', 'mouth, right', 'left shoulder', 'right shoulder', 'left elbow',
  'right elbow', 'left wrist', 'right wrist', 'left pinky', 'right pinky', 'left index finger', 'right index finger',
  'left thumb', 'right thumb', 'left hip', 'right hip', 'left knee', 'right knee', 'left ankle', 'right ankle',
  'left heel', 'right heel', 'left toes', 'right toes',
];

export type Side = 'left' | 'right' | 'middle';

/** Orange for the left side and blue for the right, a pair that stays apart for the common kinds of color blindness */
export const SIDE_COLOR: Record<Side, string> = { left: '#b45309', right: '#2f5bd3', middle: '#8a94a3' };

/** The lines between points: from, to, and which side of the body they are on */
export const BODY_BONES: [number, number, Side][] = [
  // Face
  [0, 1, 'left'], [1, 2, 'left'], [2, 3, 'left'], [3, 7, 'left'],
  [0, 4, 'right'], [4, 5, 'right'], [5, 6, 'right'], [6, 8, 'right'], [9, 10, 'middle'],
  // Body
  [11, 12, 'middle'], [11, 23, 'left'], [12, 24, 'right'], [23, 24, 'middle'],
  // Arms and hands
  [11, 13, 'left'], [13, 15, 'left'], [15, 17, 'left'], [15, 19, 'left'], [15, 21, 'left'], [17, 19, 'left'],
  [12, 14, 'right'], [14, 16, 'right'], [16, 18, 'right'], [16, 20, 'right'], [16, 22, 'right'], [18, 20, 'right'],
  // Legs and feet
  [23, 25, 'left'], [25, 27, 'left'], [27, 29, 'left'], [29, 31, 'left'], [27, 31, 'left'],
  [24, 26, 'right'], [26, 28, 'right'], [28, 30, 'right'], [30, 32, 'right'], [28, 32, 'right'],
];

/**
 * Each point's partner on the other side of the body; the nose is its own. The
 * camera view is mirrored before the model sees it, so the model calls your
 * left arm your right; reading the points through this list swaps them back.
 */
export const MIRROR = [0, 4, 5, 6, 1, 2, 3, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15, 18, 17, 20, 19, 22, 21, 24, 23, 26, 25, 28, 27, 30, 29, 32, 31];

export interface Joint {
  id: string;
  name: string;
  /** Three points: one end, the joint where the angle is, the other end */
  at: [number, number, number];
}

export const JOINTS: Joint[] = [
  { id: 'left-elbow', name: 'Left elbow', at: [11, 13, 15] },
  { id: 'right-elbow', name: 'Right elbow', at: [12, 14, 16] },
  { id: 'left-shoulder', name: 'Left shoulder', at: [13, 11, 23] },
  { id: 'right-shoulder', name: 'Right shoulder', at: [14, 12, 24] },
  { id: 'left-hip', name: 'Left hip', at: [11, 23, 25] },
  { id: 'right-hip', name: 'Right hip', at: [12, 24, 26] },
  { id: 'left-knee', name: 'Left knee', at: [23, 25, 27] },
  { id: 'right-knee', name: 'Right knee', at: [24, 26, 28] },
];

export type V3 = readonly [number, number, number];

/**
 * The angle at `b` between the lines to `a` and to `c`, with every step kept
 * for the readout: the two arrows from the joint, their dot product, their
 * lengths, the cosine and the angle. `flat` leaves depth out, which is the
 * angle as it looks in the picture.
 */
export function angleAt(a: V3, b: V3, c: V3, flat = false) {
  const z = flat ? 0 : 1;
  const u = [a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * z] as const;
  const v = [c[0] - b[0], c[1] - b[1], (c[2] - b[2]) * z] as const;
  const products = [u[0] * v[0], u[1] * v[1], u[2] * v[2]] as const;
  const dot = products[0] + products[1] + products[2];
  const lu = Math.hypot(...u), lv = Math.hypot(...v);
  const cos = Math.max(-1, Math.min(1, dot / (lu * lv || 1)));
  return { u, v, products, dot, lu, lv, cos, degrees: (Math.acos(cos) * 180) / Math.PI };
}

/**
 * Where YOLO26n-pose's 17 points, COCO's, sit in BlazePose's numbering: nose,
 * eyes, ears, shoulders, elbows, wrists, hips, knees and ankles. COCO's point k
 * is BlazePose's point COCO_IN_BLAZE[k], so the same joints work for both.
 */
export const COCO_IN_BLAZE: readonly number[] = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

/** The bones between COCO's points: the face's own, then BlazePose's body bones whose two ends COCO has */
export const COCO_BONES: [number, number, Side][] = [
  [0, 2, 'left'], [2, 7, 'left'], [0, 5, 'right'], [5, 8, 'right'],
  ...BODY_BONES.filter(([i, j]) => i > 10 && COCO_IN_BLAZE.includes(i) && COCO_IN_BLAZE.includes(j)),
];
