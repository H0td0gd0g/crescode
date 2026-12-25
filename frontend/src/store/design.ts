import { create } from 'zustand';
import type { ErrorCode } from '../lib/api';
import { EMPTY_DESIGN, type Design, type FileItem, type FunctionItem, type Project, type ProjectSummary } from '../lib/types';
import * as history from './history';

export type SaveState = { kind: 'saved' | 'saving' } | { kind: 'failed'; code: ErrorCode };
export type Phase = { kind: 'loading' | 'ready' } | { kind: 'failed'; code: ErrorCode };

interface State {
  phase: Phase;
  projects: ProjectSummary[];
  project: Project | null;
  design: Design;
  past: Design[];
  future: Design[];
  selection: Set<string>;
  /** The file or function whose name is being typed. */
  editing: string | null;
  /** Just created: naming it belongs to the same undo step. */
  fresh: string | null;
  save: SaveState;
  view: 'home' | 'canvas' | 'list';
  /** The function whose API calls the canvas shows instead of the files. */
  inside: string | null;
  /** Whether the details panel may show. It still needs a single selected item. */
  panel: boolean;
  /** Names the field being typed in, so one burst of typing is one undo step. */
  typing: string | null;

  open: (project: Project, design: Design) => void;
  commit: (edit: (design: Design) => Design, typing?: string) => void;
  create: (id: string, edit: (design: Design) => Design) => void;
  finishNaming: (edit?: (design: Design) => Design) => void;
  undo: () => void;
  redo: () => void;
  select: (ids: Iterable<string>) => void;
  edit: (id: string) => void;
}

/** The file or function to show in the panel. */
export function soleSelection({ selection, design }: State): FileItem | FunctionItem | undefined {
  if (selection.size !== 1) return undefined;
  const [id] = selection;
  return design.functions.find((f) => f.id === id) ?? design.files.find((f) => f.id === id);
}

export function existing(selection: Set<string>, design: Design) {
  const sequences = design.functions.flatMap(({ sequence }) => [...sequence.apis, ...sequence.steps]);
  const ids = new Set([...design.files, ...design.functions, ...design.calls, ...design.steps, ...sequences].map((i) => i.id));
  return new Set([...selection].filter((id) => ids.has(id)));
}

export const useStore = create<State>()((set) => ({
  phase: { kind: 'loading' },
  projects: [],
  project: null,
  design: EMPTY_DESIGN,
  past: [],
  future: [],
  selection: new Set(),
  editing: null,
  fresh: null,
  save: { kind: 'saved' },
  view: 'canvas',
  inside: null,
  panel: false,
  typing: null,

  open: (project, design) =>
    set({
      project,
      design,
      past: [],
      future: [],
      selection: new Set(),
      editing: null,
      fresh: null,
      typing: null,
      panel: false,
      inside: null,
      save: { kind: 'saved' },
      phase: { kind: 'ready' },
    }),

  commit: (edit, typing) =>
    set((s) => {
      const design = edit(s.design);
      if (design === s.design) return s;
      if (typing && typing === s.typing) return { design };
      return {
        ...history.push(s, design),
        selection: existing(s.selection, design),
        fresh: null,
        typing: typing ?? null,
      };
    }),

  create: (id, edit) =>
    set((s) => ({
      ...history.push(s, edit(s.design)),
      selection: new Set([id]),
      editing: id,
      fresh: id,
      typing: null,
    })),

  finishNaming: (edit) =>
    set((s) => {
      const design = edit ? edit(s.design) : s.design;
      const done = { editing: null, fresh: null, typing: null };
      if (design === s.design) return done;
      return s.fresh === s.editing ? { ...done, design } : { ...done, ...history.push(s, design) };
    }),

  undo: () =>
    set((s) => {
      const next = history.undo(s);
      return next ? { ...next, selection: existing(s.selection, next.design), editing: null, typing: null } : s;
    }),
  redo: () =>
    set((s) => {
      const next = history.redo(s);
      return next ? { ...next, selection: existing(s.selection, next.design), editing: null, typing: null } : s;
    }),

  select: (ids) => set({ selection: new Set(ids), typing: null }),
  edit: (id) => set({ editing: id, fresh: null, selection: new Set([id]) }),
}));
