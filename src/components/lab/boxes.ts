/** One box from the detector, in canvas pixels: x and y are its top-left corner */
export interface Found {
  label: string;
  score: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How much larger than the smallest box a box can be and still count as the same size */
const SAME_SIZE = 1.25;

export const centerOf = (b: Found): [number, number] => [b.x + b.w / 2, b.y + b.h / 2];

/**
 * Which box a tap at (x, y) means. Boxes often overlap: a cup sits inside the
 * dining table's box, and a person's box may cover the chair they sit on. In
 * Finding what you type every dashed duplicate sits on the better box it was
 * merged into. That lesson and Finding objects both use this.
 *
 * The smallest box under the tap wins, because a box inside another is the
 * more specific answer: tapping the cup picks the cup, and tapping the table
 * around it picks the table. Boxes up to SAME_SIZE times the smallest count as
 * the same size, and then the higher score wins, so a dashed duplicate of
 * about the same size does not take the place of the box it was merged into.
 *
 * @param boxes The boxes on screen, highest score first.
 * @returns The box to follow, or null to go back to following the top box.
 */
export function boxAt<T extends Found>(x: number, y: number, boxes: T[]): T | null {
  const under = boxes.filter(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (!under.length) return null;
  const area = (b: T) => b.w * b.h, smallest = Math.min(...under.map(area));
  return under.find(b => area(b) <= smallest * SAME_SIZE) ?? null;
}
