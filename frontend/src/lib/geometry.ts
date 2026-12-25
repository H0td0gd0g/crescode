import type { Design, FileItem, FunctionItem } from './types';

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

/** The smallest frame that still contains its functions. */
export function minFileSize(functions: FunctionItem[]) {
  return {
    width: Math.max(FILE_WIDTH, ...functions.map((f) => f.x + FN_WIDTH + PAD)),
    height: Math.max(FILE_HEIGHT, ...functions.map((f) => f.y + FN_HEIGHT + PAD)),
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
export function freeSlot(others: FunctionItem[], wanted: Point): Point {
  const x = Math.max(PAD, wanted.x);
  let y = Math.max(FN_TOP, wanted.y);
  const column = others
    .filter((o) => Math.abs(o.x - x) < FN_WIDTH)
    .sort((a, b) => a.y - b.y);
  for (const o of column) {
    if (y < o.y + FN_HEIGHT && o.y < y + FN_HEIGHT) y = o.y + FN_HEIGHT + GAP;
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
