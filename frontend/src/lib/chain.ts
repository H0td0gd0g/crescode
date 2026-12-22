import type { Call } from './types';

export interface Chain {
  /** Arrows that touch what was chosen. */
  direct: Set<string>;
  /** Arrows further along, in the same direction. */
  further: Set<string>;
  /** Every function on the way, including the chosen ones. */
  functions: Set<string>;
}

/**
 * Follows the arrows from the chosen functions or arrows to the end, once forwards to everything
 * they lead to and once backwards to everything that leads to them. Other branches of a caller are
 * left out: they have nothing to do with what was chosen.
 */
export function findChain(calls: Call[], chosen: ReadonlySet<string>): Chain {
  const direct = new Set(
    calls.filter((c) => chosen.has(c.id) || chosen.has(c.sourceId) || chosen.has(c.targetId)).map((c) => c.id),
  );
  const further = new Set<string>();
  const functions = new Set<string>();

  const follow = (from: 'sourceId' | 'targetId', to: 'sourceId' | 'targetId') => {
    const leaving = new Map<string, Call[]>();
    for (const call of calls) leaving.set(call[from], [...(leaving.get(call[from]) ?? []), call]);
    const seen = new Set<string>();
    const queue: string[] = [];
    const reach = (id: string) => {
      if (seen.has(id)) return; // also ends the walk when functions call each other
      seen.add(id);
      functions.add(id);
      queue.push(id);
    };
    for (const call of calls) {
      if (chosen.has(call[from])) reach(call[from]);
      if (chosen.has(call.id)) reach(call[to]);
    }
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const call of leaving.get(id) ?? []) {
        if (!direct.has(call.id)) further.add(call.id);
        reach(call[to]);
      }
    }
  };
  follow('sourceId', 'targetId');
  follow('targetId', 'sourceId');
  return { direct, further, functions };
}
