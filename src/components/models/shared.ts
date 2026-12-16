// Colors and small helpers shared by the figures in the Models articles

/** Text on light fills */
export const INK = '#0f1729';
/** Accent for highlights drawn inside figures */
export const ACCENT = '#0e7c70';

/** One color per detector category, like the overlay a real detector draws on a camera frame */
export const CLASS_COLOR: Record<string, string> = {
  person: '#d92d4a', chair: '#2f5bd3', cup: '#f2a516', bottle: '#18794e', tv: '#7a3fd1', 'dining table': '#0e7490',
};
/** Amber is light, so its tag needs dark text; the others take white */
export const tagInk = (label: string) => (label === 'cup' ? INK : '#ffffff');

/** Colors for labels the figures don't name in advance; all dark enough for white text */
export const LABEL_COLORS = ['#d92d4a', '#2f5bd3', '#b45309', '#18794e', '#7a3fd1', '#0e7490', '#be185d', '#4d7c0f'];

/** The five fingers get their own colors, thumb first */
export const FINGER_COLOR = ['#d92d4a', '#2f5bd3', '#f2a516', '#18794e', '#7a3fd1'];

// Diverging scale for signed numbers: blue below zero, orange above, pale at zero. Blue and orange
// stay distinct for the common kinds of color blindness.
const NEG = [33, 102, 172], MID = [247, 247, 247], POS = [224, 98, 16];
export function signed(v: number, max: number) {
  const t = Math.max(-1, Math.min(1, v / (max || 1)));
  const end = t < 0 ? NEG : POS, k = Math.abs(t);
  const [r, g, b] = MID.map((m, i) => Math.round(m + (end[i] - m) * k));
  return `rgb(${r} ${g} ${b})`;
}
/** Text color that stays readable on top of signed(v, max) */
export const signedInk = (v: number, max: number) => (v < 0 && -v / (max || 1) > 0.8 ? '#ffffff' : INK);
/**
 * Same scale as RGBA bytes, for painting feature maps into ImageData. Maps use a
 * square-root curve so thin, weaker answers stay visible; the numbers are unchanged.
 */
export function signedBytes(v: number, max: number): [number, number, number] {
  const t = Math.max(-1, Math.min(1, v / (max || 1)));
  const end = t < 0 ? NEG : POS, k = Math.sqrt(Math.abs(t));
  return MID.map((m, i) => m + (end[i] - m) * k) as [number, number, number];
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Pointer position in an SVG's own coordinates */
export function svgPoint(svg: SVGSVGElement, e: PointerEvent): [number, number] {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
  return [p.x, p.y];
}

/** Rough width of tag text in SVG units, so the tag background fits the label */
export const textWidth = (s: string, size = 11) => s.length * size * 0.56 + 10;

/** Formats 0.9412 as 0.94 */
export const two = (n: number) => n.toFixed(2);

export interface Box { x: number; y: number; w: number; h: number }

/** The rectangle two boxes share; zero width or height when they do not overlap */
export function intersect(a: Box, b: Box): Box {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
}

/** Intersection over union: shared area divided by the area both boxes cover */
export function iou(a: Box, b: Box) {
  const s = intersect(a, b), shared = s.w * s.h;
  return shared / (a.w * a.h + b.w * b.h - shared);
}

export interface Check {
  q: string;
  options: string[];
  answer: number;
  hint: string;
  why: string;
}
