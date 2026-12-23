import { api, errorCode } from '../lib/api';
import { applyStatuses, statusChanges, type StatusChange } from '../lib/merge';
import type { Design, Project } from '../lib/types';
import { useStore } from './design';

const DELAY = 600;
const CHECK_EVERY = 2000;
/** Browsers cap the body of a request that outlives its page at 64 KiB. */
const KEEPALIVE_LIMIT = 60_000;

let timer: number | undefined;
let running: Promise<void> | null = null;
let saved: Design | null = null;

const isDirty = () => useStore.getState().project !== null && useStore.getState().design !== saved;

/** Tells autosave that this design is what the server holds. */
export function markSaved(design: Design) {
  window.clearTimeout(timer);
  saved = design;
}

function keepRevision(project: Project) {
  useStore.setState((s) => ({
    project: s.project?.id === project.id ? { ...project, name: s.project.name } : s.project,
    projects: s.projects.map((p) => (p.id === project.id ? { ...p, ...project, name: p.name } : p)),
  }));
}

/** Takes over statuses set elsewhere, such as in an editor. Undo steps get them too, so undo keeps them. */
function absorb(project: Project, changes: StatusChange[]) {
  const clean = !isDirty();
  useStore.setState((s) => {
    const design = applyStatuses(s.design, changes);
    if (clean) saved = design;
    return {
      design,
      past: s.past.map((d) => applyStatuses(d, changes)),
      future: s.future.map((d) => applyStatuses(d, changes)),
    };
  });
  keepRevision(project);
}

/** After a conflict: true if the other change was only to statuses, so saving can go on. */
async function resolveConflict(id: string): Promise<boolean> {
  const { project, design } = await api.get(id);
  const changes = saved && statusChanges(saved, design);
  if (!changes) return false;
  saved = design;
  absorb(project, changes);
  return true;
}

async function saveOnce(keepalive: boolean) {
  const { project, design } = useStore.getState();
  if (!project) return;
  useStore.setState({ save: { kind: 'saving' } });
  try {
    keepRevision(await api.save(project.id, project.revision, design, keepalive));
    saved = design;
    if (!isDirty()) useStore.setState({ save: { kind: 'saved' } });
  } catch (error) {
    const code = errorCode(error);
    const resolved = code === 'REVISION_CONFLICT' && (await resolveConflict(project.id).catch(() => false));
    if (!resolved) useStore.setState({ save: { kind: 'failed', code } });
  }
}

/** Saves until nothing is left. Resolves to false if the server refused. */
export async function flush(keepalive = false): Promise<boolean> {
  window.clearTimeout(timer);
  while (running || isDirty()) {
    running ??= saveOnce(keepalive).finally(() => (running = null));
    await running;
    if (useStore.getState().save.kind === 'failed') return false;
  }
  return true;
}

/** Shows changes made elsewhere: in an editor or in another tab. */
async function checkForChanges() {
  const isIdle = () => {
    const { phase, save, editing } = useStore.getState();
    return phase.kind === 'ready' && save.kind === 'saved' && !editing && !running && !isDirty();
  };
  const { project } = useStore.getState();
  if (!project || !isIdle()) return;
  if ((await api.info(project.id)).revision === project.revision) return;
  const latest = await api.get(project.id);
  // The user may have gone on working; a save then sorts it out.
  if (!isIdle() || useStore.getState().project?.revision !== project.revision) return;
  if (useStore.getState().project?.id !== project.id) return;
  const changes = saved && statusChanges(saved, latest.design);
  if (changes) return absorb(latest.project, changes);
  const { panel, selection } = useStore.getState();
  saved = latest.design;
  useStore.getState().open(latest.project, latest.design);
  const ids = new Set([...latest.design.files, ...latest.design.functions, ...latest.design.calls, ...latest.design.steps].map((i) => i.id));
  useStore.setState({ panel, selection: new Set([...selection].filter((id) => ids.has(id))) });
}

export function startChecking() {
  let busy = false;
  const check = async () => {
    if (busy || document.visibilityState !== 'visible') return;
    busy = true;
    await checkForChanges().catch(() => {}); // the next save reports a server that is down
    busy = false;
  };
  window.setInterval(() => void check(), CHECK_EVERY);
  document.addEventListener('visibilitychange', () => void check());
}

/** These need a reload: sending the same design again can never succeed. */
export function needsReload(code: string) {
  return code === 'REVISION_CONFLICT' || code === 'PROJECT_NOT_FOUND';
}

export function startAutosave() {
  useStore.subscribe((state, previous) => {
    if (state.design === previous.design || !isDirty()) return;
    if (state.save.kind === 'failed' && needsReload(state.save.code)) return;
    if (state.save.kind === 'saved') useStore.setState({ save: { kind: 'saving' } });
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), DELAY);
  });

  const isSmall = () => JSON.stringify(useStore.getState().design).length * 3 < KEEPALIVE_LIMIT;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && isDirty()) void flush(isSmall());
  });
  window.addEventListener('beforeunload', (event) => {
    if (!isDirty()) return;
    const failed = useStore.getState().save.kind === 'failed';
    if (failed || !isSmall()) event.preventDefault();
    else void flush(true);
  });
}
