import type { Design } from '../lib/types';

export const LIMIT = 100;

export interface Timeline {
  past: Design[];
  design: Design;
  future: Design[];
}

export function push({ past, design }: Timeline, next: Design): Timeline {
  return { past: [...past, design].slice(-LIMIT), design: next, future: [] };
}

export function undo({ past, design, future }: Timeline): Timeline | null {
  const previous = past.at(-1);
  return previous
    ? { past: past.slice(0, -1), design: previous, future: [design, ...future] }
    : null;
}

export function redo({ past, design, future }: Timeline): Timeline | null {
  const next = future[0];
  return next ? { past: [...past, design], design: next, future: future.slice(1) } : null;
}
