// The gray square the Classify lesson hides part of a picture with, and the map
// made by moving it over every place in turn and reading the picture again.

/**
 * The cover's gray. Before it reads a picture, the model takes 127 from every
 * number and divides by 128, so 127 becomes 0: the square hides what was there
 * without adding anything of its own.
 */
export const COVER_GRAY = 'rgb(127 127 127)';

/** Places across the map; the rows follow the picture's shape */
export const MAP_COLUMNS = 8;

export interface Place { x: number; y: number }

/** The cover's square, `size` wide and centered on `p` */
export const coverRect = (p: Place, size: number) => ({ x: p.x - size / 2, y: p.y - size / 2, w: size, h: size });

export function paintCover(g: CanvasRenderingContext2D, p: Place, size: number) {
  const r = coverRect(p, size);
  g.fillStyle = COVER_GRAY;
  g.fillRect(r.x, r.y, r.w, r.h);
}

/** The center of every place the map covers, row by row, for a picture `w` × `h` */
export function mapPlaces(w: number, h: number) {
  const cols = MAP_COLUMNS, rows = Math.max(1, Math.round((cols * h) / w));
  const places: Place[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) places.push({ x: ((c + 0.5) * w) / cols, y: ((r + 0.5) * h) / rows });
  return { cols, rows, places };
}

/**
 * How much covering one place mattered, which the map paints. `base` is the
 * mapped category's score for the bare picture, and `covered` its score with
 * the gray square on this place, both from 0 to 1.
 *
 * Above 0 paints orange: the model used this place. Below 0 paints blue: this
 * place was in the way. 0 leaves the picture as it is. The map scales its
 * colors so the largest result, either way, is the strongest color, so only
 * how the results compare with each other shows, not their size.
 *
 * It is the plain fall in score, the change the readout shows for the cover
 * with its sign turned round, so any place on the map can be checked against
 * those numbers. A ratio would make a fall from 0.002 to 0.001 look as big as
 * one from 0.6 to 0.3, and it breaks when the covered score is 0.
 */
export function mattered(base: number, covered: number): number {
  return base - covered;
}
