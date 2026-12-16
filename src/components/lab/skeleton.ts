// A hand's points and bones, drawn over the picture in the hand tracking lessons
import { BONES } from '../models/hand';
import { FINGER_COLOR, INK } from '../models/shared';

type Point = readonly number[];

/** The palm's bones, which belong to no finger */
export const PALM_COLOR = '#8a94a3';

export function line(ctx: CanvasRenderingContext2D, a: Point, b: Point, width: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function dot(ctx: CanvasRenderingContext2D, p: Point, r: number, fill: string, stroke: string, width: number) {
  ctx.beginPath();
  ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

/** Bones in finger colors, then a dot on each of the 21 points */
export function drawSkeleton(ctx: CanvasRenderingContext2D, pts: readonly Point[]) {
  ctx.lineCap = 'round';
  // A white edge under each bone keeps the colors readable on any background
  for (const [a, b] of BONES) line(ctx, pts[a], pts[b], 7, 'rgb(255 255 255 / 0.85)');
  for (const [a, b, f] of BONES) line(ctx, pts[a], pts[b], 3.5, f < 0 ? PALM_COLOR : FINGER_COLOR[f]);
  pts.forEach(p => dot(ctx, p, 4, '#ffffff', INK, 1.5));
}
