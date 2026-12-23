import * as ops from '../lib/operations';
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

export function remove(ids: Iterable<string>) {
  getState().commit((d) => ops.remove(d, new Set(ids)));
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
