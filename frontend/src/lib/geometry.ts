import { routeSteps } from './stepPath';
import type { Design, FileItem, FunctionItem, Sequence } from './types';

export const FN_WIDTH = 208;
export const FN_HEIGHT = 36;
export const FILE_HEADER = 36;
export const PAD = 12;
export const GAP = 8;
export const FILE_WIDTH = FN_WIDTH + PAD * 2;
export const FILE_HEIGHT = FILE_HEADER + PAD * 2 + FN_HEIGHT;
/** From the bottom of a function to the middle of the mark that says the flow branches there. */
export const BRANCH_DROP = 26;
export const FN_TOP = FILE_HEADER + PAD;

interface Point {
  x: number;
  y: number;
}
interface Rect extends Point {
  width: number;
  height: number;
}

interface Size {
  width: number;
  height: number;
}
const PLAIN: Size = { width: FN_WIDTH, height: FN_HEIGHT };
const sizes = new WeakMap<Sequence, Size>();

/** A function that calls APIs shows them, so its box is as large as they and their arrows need. */
export function sizeOf({ sequence }: { sequence?: Sequence }): Size {
  if (!sequence?.apis.length) return PLAIN;
  const known = sizes.get(sequence);
  if (known) return known;
  const turns = [...routeSteps(sequence.apis, sequence.steps).values()].flat();
  const size = {
    width: Math.max(FILE_WIDTH, ...sequence.apis.map((a) => a.x + FN_WIDTH + PAD), ...turns.map((p) => p.x + PAD)),
    height: Math.max(...sequence.apis.map((a) => a.y + FN_HEIGHT + PAD), ...turns.map((p) => p.y + PAD)),
  };
  sizes.set(sequence, size);
  return size;
}

/** The smallest frame that still contains its functions. */
export function minFileSize(functions: FunctionItem[]) {
  return {
    width: Math.max(FILE_WIDTH, ...functions.map((f) => f.x + sizeOf(f).width + PAD)),
    height: Math.max(FILE_HEIGHT, ...functions.map((f) => f.y + sizeOf(f).height + PAD)),
  };
}

export function fileRect(file: FileItem, design: Design): Rect {
  const min = minFileSize(design.functions.filter((f) => f.fileId === file.id));
  return {
    x: file.x,
    y: file.y,
    width: Math.max(file.width, min.width),
    height: Math.max(file.height, min.height),
  };
}

/** Keeps a function below the frame header and pushes it down past any it would cover. */
export function freeSlot(others: FunctionItem[], wanted: Point, size = PLAIN): Point {
  const x = Math.max(PAD, wanted.x);
  let y = Math.max(FN_TOP, wanted.y);
  const column = others
    .filter((o) => o.x < x + size.width && x < o.x + sizeOf(o).width)
    .sort((a, b) => a.y - b.y);
  for (const o of column) {
    const bottom = o.y + sizeOf(o).height;
    if (y < bottom && o.y < y + size.height) y = bottom + GAP;
  }
  return { x, y };
}

/** Moves a new frame right until it covers no existing one. */
export function freeFilePosition(design: Design, wanted: Point): Point {
  const rects = design.files.map((f) => fileRect(f, design));
  let { x } = wanted;
  for (let moved = true; moved; ) {
    moved = false;
    for (const r of rects) {
      if (
        x < r.x + r.width + PAD &&
        r.x < x + FILE_WIDTH + PAD &&
        wanted.y < r.y + r.height + PAD &&
        r.y < wanted.y + FILE_HEIGHT + PAD
      ) {
        x = r.x + r.width + PAD * 4;
        moved = true;
      }
    }
  }
  return { x, y: wanted.y };
}

/** The file under a point. Later files are drawn on top, so they win. */
export function fileAt(design: Design, point: Point): FileItem | undefined {
  return design.files.findLast((f) => {
    const r = fileRect(f, design);
    return (
      point.x >= r.x && point.x <= r.x + r.width && point.y >= r.y && point.y <= r.y + r.height
    );
  });
}

/** Top to bottom, then left to right. */
export function byPosition(a: Point, b: Point) {
  return a.y - b.y || a.x - b.x;
}
