/** The unfinished functions that a function calls. */
function finder(design) {
  const functions = new Map(design.functions.map((f) => [f.id, f]));
  const callees = new Map(design.functions.map((f) => [f.id, []]));
  for (const c of design.calls) callees.get(c.sourceId).push(c.targetId);

  const known = new Map();
  const reach = (start) => {
    if (known.has(start)) return known.get(start);
    const seen = new Set();
    const queue = [...callees.get(start)];
    while (queue.length) {
      const id = queue.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(...callees.get(id));
    }
    known.set(start, seen);
    return seen;
  };
  // Functions that call each other would wait forever, so those calls do not count.
  return (fn) =>
    callees
      .get(fn.id)
      .map((id) => functions.get(id))
      .filter((f) => f.status !== 'done' && !reach(f.id).has(fn.id));
}

crescode.register({
  marks: {
    next({ design }) {
      const waitsFor = finder(design);
      return design.functions.filter((f) => f.status === 'todo' && waitsFor(f).length === 0).map((f) => f.id);
    },
  },
  panel({ design }, functionId) {
    const fn = design.functions.find((f) => f.id === functionId);
    if (!fn || fn.status === 'done') return [];
    const waiting = finder(design)(fn);
    if (waiting.length) return [{ label: crescode.t('waiting'), value: waiting.map((f) => f.name).join('\n').slice(0, 5000) }];
    return fn.status === 'todo' ? [{ value: crescode.t('ready') }] : [];
  },
});
