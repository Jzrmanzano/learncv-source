/** One box from the detector, in canvas pixels: x and y are its top-left corner */
export interface Found {
  label: string;
  score: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const centerOf = (b: Found): [number, number] => [b.x + b.w / 2, b.y + b.h / 2];

/**
 * Which box a tap at (x, y) means. Boxes often overlap: a cup sits inside the
 * dining table's box, and a person's box may cover the chair they sit on. In
 * Finding what you type every dashed duplicate sits on the better box it was
 * merged into. That lesson and Finding objects both use this.
 *
 * @param boxes The boxes on screen, highest score first.
 * @returns The box to follow, or null to go back to following the top box.
 */
export function boxAt<T extends Found>(x: number, y: number, boxes: T[]): T | null {
  const under = boxes.filter(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  // TODO(human): choose among `under` when the tap lands inside several boxes.
  // Until then the highest-scoring one wins, so a cup on a table can't be picked.
  return under[0] ?? null;
}
