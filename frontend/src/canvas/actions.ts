import * as ops from '../lib/operations';
import * as sequence from '../lib/sequence';
import type { Design } from '../lib/types';
import { useStore } from '../store/design';

const { getState } = useStore;

export function addFile(at: { x: number; y: number }) {
  const id = crypto.randomUUID();
  getState().create(id, (d) => ops.addFile(d, id, { x: Math.round(at.x), y: Math.round(at.y) }));
}

export function addFunction(fileId: string) {
  const id = crypto.randomUUID();
  getState().create(id, (d) => ops.addFunction(d, id, fileId));
}

export function addNext(sourceId: string) {
  const id = crypto.randomUUID();
  getState().create(id, (d) => ops.addNext(d, id, crypto.randomUUID(), sourceId));
}

export function connect(sourceId: string, targetId: string) {
  getState().commit((d) => ops.addCall(d, crypto.randomUUID(), sourceId, targetId));
}

export function connectNext(sourceId: string, targetId: string) {
  getState().commit((d) => ops.addStep(d, crypto.randomUUID(), sourceId, targetId));
}

/** Applies an edit to the APIs of a function if one of these is among them, and to the design otherwise. */
function where(design: Design, ids: ReadonlySet<string>, edit: (design: Design) => Design): Design {
  const owner = sequence.ownerOf(design, ids);
  return owner ? sequence.editSequence(design, owner, edit) : edit(design);
}

export function remove(chosen: Iterable<string>) {
  const ids = new Set(chosen);
  getState().commit((d) => where(d, ids, (all) => ops.remove(all, ids)));
}

export function rename(design: Design, id: string, name: string): Design {
  return where(design, new Set([id]), (all) => ops.rename(all, id, name));
}

/** Shows the order in which a function calls APIs. */
export function openSequence(functionId: string) {
  useStore.setState({ view: 'canvas', inside: functionId, selection: new Set(), panel: false, editing: null, typing: null });
}

export function closeSequence() {
  useStore.setState((s) => ({ inside: null, selection: new Set(s.inside ? [s.inside] : []), editing: null }));
}

export function addApi(functionId: string, after?: string) {
  const id = crypto.randomUUID();
  getState().create(id, (d) => sequence.addApi(d, id, crypto.randomUUID(), functionId, after));
}

export function connectApis(functionId: string, sourceId: string, targetId: string) {
  getState().commit((d) => sequence.editSequence(d, functionId, (all) => ops.addStep(all, crypto.randomUUID(), sourceId, targetId)));
}

/** Where the toolbar's "Add function" puts a new function: the selected file, or the only one. */
export function targetFile(): string | undefined {
  const { design, selection } = getState();
  const ids = new Set(
    [...selection].flatMap((id) => {
      if (design.files.some((f) => f.id === id)) return [id];
      return design.functions.find((f) => f.id === id)?.fileId ?? [];
    }),
  );
  if (ids.size === 1) return [...ids][0];
  return ids.size === 0 && design.files.length === 1 ? design.files[0].id : undefined;
}
