// The room's answer key for segmentation: which category each of its 480 x 320
// pixels belongs to. It is painted from the same shapes RoomScene.vue draws
// (scene.ts), so a mask in a figure lines up with the picture exactly.
import { THINGS, type Shape, type Thing } from './scene';
import { CLASS_COLOR, type Box } from './shared';

export const SW = 480;
export const SH = 320;

/**
 * PASCAL VOC's names for the room's objects, background first. VOC has no cup,
 * so the cup counts as background, as in the Model families figure.
 */
export const CATEGORIES = ['background', 'person', 'chair', 'dining table', 'bottle'] as const;
export const K = CATEGORIES.length;
export const CATEGORY_COLOR = ['#8a94a3', CLASS_COLOR.person, CLASS_COLOR.chair, CLASS_COLOR['dining table'], CLASS_COLOR.bottle];
/** The RoomScene object for each category, to draw its mask with RoomScene */
export const THING_OF: (Thing | null)[] = [null, 'person', 'chair', 'table', 'bottle'];
const CATEGORY_OF: Record<Thing, number> = { table: 3, cup: 0, bottle: 4, chair: 2, person: 1 };

/** The same shape on a canvas. Like RoomScene's mask, it fills every shape and strokes its outline. */
function paint(ctx: CanvasRenderingContext2D, { el, a }: Shape) {
  const n = (key: string) => Number(a[key] ?? 0);
  const p = new Path2D();
  if (el === 'rect') p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'));
  else if (el === 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, 2 * Math.PI);
  else if (el === 'ellipse') p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 2 * Math.PI);
  else p.addPath(new Path2D(String(a.d)));
  ctx.fill(p);
  ctx.lineWidth = Number(a['stroke-width'] ?? 1); // SVG's default stroke width is 1
  ctx.lineCap = (a['stroke-linecap'] as CanvasLineCap | undefined) ?? 'butt';
  ctx.stroke(p);
}

let labels: Uint8Array | null = null;

/** One category per pixel, row by row: labels[y * SW + x] is an index into CATEGORIES */
export function sceneLabels(): Uint8Array {
  if (labels) return labels;
  const c = Object.assign(document.createElement('canvas'), { width: SW, height: SH });
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const out = new Uint8Array(SW * SH);
  // One object at a time, so its edge pixels are decided by its own coverage, not blended with a neighbor's color
  for (const [thing, shapes] of THINGS) {
    ctx.clearRect(0, 0, SW, SH);
    for (const s of shapes) paint(ctx, s);
    const d = ctx.getImageData(0, 0, SW, SH).data, k = CATEGORY_OF[thing];
    for (let i = 0; i < out.length; i++) if (d[i * 4 + 3] >= 128) out[i] = k;
  }
  return (labels = out);
}

/** How many pixels have category k */
export function count(map: Uint8Array, k: number) {
  let n = 0;
  for (const v of map) if (v === k) n++;
  return n;
}

/** The tightest box around every pixel of category k */
export function boxOf(map: Uint8Array, k: number): Box | null {
  let x0 = SW, y0 = SH, x1 = -1, y1 = -1;
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++)
      if (map[y * SW + x] === k) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Intersection over union for one category, counted in pixels: in both maps, divided by in either */
export function maskIou(a: Uint8Array, b: Uint8Array, k: number) {
  let both = 0, either = 0;
  for (let i = 0; i < a.length; i++) {
    const inA = a[i] === k, inB = b[i] === k;
    if (inA && inB) both++;
    if (inA || inB) either++;
  }
  return either ? both / either : 1;
}

export interface Shares {
  cols: number;
  rows: number;
  /** The share of each square's pixels in each category: data[(row * cols + col) * K + k] */
  data: Float32Array;
}

/** Cuts the map into squares of `cell` pixels and works out what each square holds */
export function shares(map: Uint8Array, cell: number): Shares {
  const cols = SW / cell, rows = SH / cell, data = new Float32Array(cols * rows * K);
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++)
      data[(Math.floor(y / cell) * cols + Math.floor(x / cell)) * K + map[y * SW + x]] += 1 / (cell * cell);
  return { cols, rows, data };
}

/**
 * Grows squares back to full size, the way a decoder without skip connections
 * would have to: each pixel blends the four nearest squares, then takes the
 * category with the largest share.
 */
export function grow({ cols, rows, data }: Shares): Uint8Array {
  const cell = SW / cols, out = new Uint8Array(SW * SH), mix = new Float32Array(K);
  const along = (v: number, n: number): [number, number, number] => {
    const g = Math.min(Math.max((v + 0.5) / cell - 0.5, 0), n - 1), i = Math.floor(g);
    return [i, Math.min(i + 1, n - 1), g - i];
  };
  for (let y = 0; y < SH; y++) {
    const [r0, r1, ty] = along(y, rows);
    for (let x = 0; x < SW; x++) {
      const [c0, c1, tx] = along(x, cols);
      let best = 0;
      for (let k = 0; k < K; k++) {
        const at = (r: number, c: number) => data[(r * cols + c) * K + k];
        mix[k] = (at(r0, c0) * (1 - tx) + at(r0, c1) * tx) * (1 - ty) + (at(r1, c0) * (1 - tx) + at(r1, c1) * tx) * ty;
        if (mix[k] > mix[best]) best = k;
      }
      out[y * SW + x] = best;
    }
  }
  return out;
}

/** '#d92d4a' as [217, 45, 74], for painting into ImageData */
export const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
