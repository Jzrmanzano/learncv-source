// The room the detection figures look at: a person, a table with a cup and a
// bottle, a chair and a framed picture, in a 480 x 320 box. RoomScene.vue draws it.
import type { Box } from './shared';

export interface Candidate extends Box { id: number; label: string; score: number }

export const SCENE_LABEL = 'A room with a person, a table with a cup and a bottle, a chair and a framed picture.';

export type Thing = 'table' | 'cup' | 'bottle' | 'chair' | 'person';
/** One SVG shape, by element name and attributes. RoomScene.vue draws it; segment.ts paints the same shape into a label map. */
export interface Shape { el: 'rect' | 'circle' | 'ellipse' | 'path'; a: Record<string, string | number> }

/** The room's objects, each made of shapes, in drawing order: a later one covers an earlier one */
export const THINGS: [Thing, Shape[]][] = [
  ['table', [
    { el: 'rect', a: { x: 188, y: 206, width: 8, height: 96, fill: '#7b5a43' } },
    { el: 'rect', a: { x: 316, y: 206, width: 8, height: 96, fill: '#7b5a43' } },
    { el: 'rect', a: { x: 180, y: 198, width: 152, height: 10, rx: 2, fill: '#94704f' } },
  ]],
  ['cup', [
    { el: 'path', a: { d: 'M246 180 q11 1 0 13', fill: 'none', stroke: '#9aa3ad', 'stroke-width': 3 } },
    { el: 'rect', a: { x: 220, y: 174, width: 26, height: 24, rx: 3, fill: '#ffffff', stroke: '#9aa3ad', 'stroke-width': 1.5 } },
  ]],
  ['bottle', [
    { el: 'rect', a: { x: 274, y: 128, width: 12, height: 6, rx: 1, fill: '#1d4f42' } },
    { el: 'rect', a: { x: 275, y: 133, width: 10, height: 20, fill: '#2f8a70' } },
    { el: 'rect', a: { x: 270, y: 150, width: 20, height: 48, rx: 5, fill: '#2f8a70' } },
    { el: 'rect', a: { x: 273, y: 160, width: 4, height: 30, rx: 2, fill: '#ffffff', opacity: 0.25 } },
  ]],
  ['chair', [
    { el: 'rect', a: { x: 412, y: 148, width: 9, height: 154, rx: 2, fill: '#7b5a43' } },
    { el: 'rect', a: { x: 358, y: 232, width: 63, height: 10, rx: 2, fill: '#94704f' } },
    { el: 'rect', a: { x: 361, y: 242, width: 8, height: 60, fill: '#7b5a43' } },
    { el: 'rect', a: { x: 404, y: 160, width: 10, height: 56, rx: 2, fill: '#94704f' } },
  ]],
  ['person', [
    { el: 'path', a: { d: 'M91 207 L149 207 L146 298 L125 298 L120 238 L115 298 L94 298 Z', fill: '#2a3145' } },
    { el: 'ellipse', a: { cx: 104, cy: 300, rx: 12, ry: 5, fill: '#151a26' } },
    { el: 'ellipse', a: { cx: 136, cy: 300, rx: 12, ry: 5, fill: '#151a26' } },
    { el: 'path', a: { d: 'M93 128 L84 198 M147 128 L157 196', stroke: '#3f8f9c', 'stroke-width': 14, 'stroke-linecap': 'round' } },
    { el: 'circle', a: { cx: 84, cy: 202, r: 7, fill: '#c99a7c' } },
    { el: 'circle', a: { cx: 157, cy: 200, r: 7, fill: '#c99a7c' } },
    { el: 'path', a: { d: 'M92 126 Q120 116 148 126 L152 210 L88 210 Z', fill: '#4aa3b0' } },
    { el: 'rect', a: { x: 113, y: 106, width: 14, height: 14, fill: '#c99a7c' } },
    { el: 'circle', a: { cx: 120, cy: 90, r: 22, fill: '#c99a7c' } },
    { el: 'path', a: { d: 'M98 88 Q100 64 122 66 Q144 68 142 88 Q132 76 112 80 Z', fill: '#2a211f' } },
  ]],
];

// What a detector's prediction head proposed for the scene. A real model makes thousands; these ten
// include the usual trouble: repeated boxes, a box on part of a person, and a false alarm.
export const CANDIDATES: Candidate[] = [
  { id: 1, label: 'person', score: 0.94, x: 80, y: 64, w: 80, h: 240 },
  { id: 2, label: 'person', score: 0.81, x: 72, y: 76, w: 92, h: 222 },
  { id: 3, label: 'person', score: 0.46, x: 92, y: 60, w: 62, h: 120 },
  { id: 4, label: 'chair', score: 0.78, x: 356, y: 146, w: 68, h: 156 },
  { id: 5, label: 'chair', score: 0.55, x: 348, y: 160, w: 82, h: 140 },
  { id: 6, label: 'cup', score: 0.71, x: 216, y: 170, w: 38, h: 30 },
  { id: 7, label: 'cup', score: 0.34, x: 208, y: 160, w: 56, h: 46 },
  { id: 8, label: 'bottle', score: 0.66, x: 266, y: 126, w: 28, h: 74 },
  { id: 9, label: 'bottle', score: 0.27, x: 258, y: 112, w: 44, h: 96 },
  { id: 10, label: 'tv', score: 0.23, x: 300, y: 40, w: 92, h: 66 },
];

/** The boxes left after a 0.5 threshold and non-max suppression, as in the Object detection figure */
export const FINAL_BOXES = CANDIDATES.filter(c => [1, 4, 6, 8].includes(c.id));

/**
 * The person's 17 body points in COCO's order. "Left" is the person's own
 * left, which is on the viewer's right because they face the camera.
 */
export const POSE: [string, number, number][] = [
  ['nose', 120, 96], ['left eye', 128, 88], ['right eye', 112, 88], ['left ear', 141, 92], ['right ear', 99, 92],
  ['left shoulder', 146, 130], ['right shoulder', 94, 130], ['left elbow', 152, 163], ['right elbow', 88, 164],
  ['left wrist', 157, 198], ['right wrist', 84, 200], ['left hip', 139, 212], ['right hip', 101, 212],
  ['left knee', 136, 255], ['right knee', 104, 255], ['left ankle', 136, 294], ['right ankle', 104, 294],
];
/** Limbs as [from, to, side]: 1 the person's left, -1 their right, 0 the middle */
export const LIMBS: [number, number, number][] = [
  [0, 1, 1], [1, 3, 1], [0, 2, -1], [2, 4, -1],
  [5, 7, 1], [7, 9, 1], [6, 8, -1], [8, 10, -1],
  [5, 6, 0], [5, 11, 1], [6, 12, -1], [11, 12, 0],
  [11, 13, 1], [13, 15, 1], [12, 14, -1], [14, 16, -1],
];
