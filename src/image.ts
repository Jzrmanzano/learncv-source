// Pixel math shared by the lessons. No Vue here, so it is easy to read and test.
export const W = 320;
export const H = 240;

export type RGB = [number, number, number];

export const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const at = (x: number, y: number) => (y * W + x) * 4;
/** Neighbouring pixel, repeating the border when we step outside the picture */
export const near = (x: number, y: number) =>
  at(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
export const gray = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/** Weighted sum of the 3x3 neighbourhood, of one color channel or of brightness */
export function convolve(d: Uint8ClampedArray, x: number, y: number, k: number[], channel?: number) {
  let sum = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const p = near(x + i, y + j);
      sum += k[(j + 1) * 3 + i + 1] * (channel === undefined ? gray(d, p) : d[p + channel]);
    }
  return sum;
}

/** A still picture so every lesson works without a camera */
export function drawSample(g: CanvasRenderingContext2D) {
  g.fillStyle = "#f2f2f2";
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#d7332f';
  g.beginPath(); g.arc(80, 90, 50, 0, 7); g.fill();
  g.fillStyle = '#1f8a4c';
  g.fillRect(170, 40, 100, 90);
  g.fillStyle = '#2255c4';
  g.beginPath(); g.moveTo(70, 220); g.lineTo(130, 140); g.lineTo(190, 220); g.fill();
  g.fillStyle = '#17202a';
  g.font = 'bold 44px system-ui, sans-serif';
  g.fillText('CV', 220, 200);
}
