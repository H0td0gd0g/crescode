import i18n from '../i18n';
import { api, ApiError, errorCode } from '../lib/api';
import { parseExport } from '../lib/exportJson';
import { EMPTY_DESIGN, type Kind, type Project } from '../lib/types';
import { countByStatus } from '../lib/progress';
import { flush, markSaved } from './autosave';
import { useStore } from './design';

const LAST = 'crescode.project';

function lastOpened() {
  try {
    return localStorage.getItem(LAST);
  } catch {
    return null;
  }
}

function show(project: Project, design = EMPTY_DESIGN) {
  markSaved(design);
  useStore.getState().open(project, design);
  try {
    localStorage.setItem(LAST, project.id);
  } catch {
    // Only the "reopen last project" convenience is lost.
  }
}

/** From the project list, opening something leads to its canvas. */
function leaveHome() {
  useStore.setState((s) => (s.view === 'home' ? { view: 'canvas' } : s));
}

async function openLatest() {
  let projects = await api.list();
  if (projects.length === 0) {
    await api.create(i18n.t('project.untitled'), 'functions');
    projects = await api.list();
  }
  const wanted = projects.find((p) => p.id === lastOpened()) ?? projects[0];
  const { project, design } = await api.get(wanted.id);
  useStore.setState({ projects });
  show(project, design);
}

/** Loads the app, or reloads it after a conflict. Unsaved local edits are dropped. */
export async function start() {
  useStore.setState({ phase: { kind: 'loading' } });
  try {
    await openLatest();
  } catch (error) {
    useStore.setState({ phase: { kind: 'failed', code: errorCode(error) } });
  }
}

export async function refreshProjects() {
  try {
    useStore.setState({ projects: await api.list() });
  } catch {
    // The menu keeps showing the last known list.
  }
}

/** Leaving a project that could not be saved would lose edits, so this refuses. */
async function leaveCurrent() {
  if (await flush()) return;
  const { save } = useStore.getState();
  throw new ApiError(save.kind === 'failed' ? save.code : 'REQUEST_FAILED');
}

export async function openProject(id: string) {
  if (id === useStore.getState().project?.id) return leaveHome();
  try {
    await leaveCurrent();
    const { project, design } = await api.get(id);
    show(project, design);
    leaveHome();
  } catch (error) {
    // After a failed save the edits stay on screen and the header explains why.
    if (useStore.getState().save.kind === 'failed') return;
    useStore.setState({ phase: { kind: 'failed', code: errorCode(error) } });
  }
}

export async function showHome() {
  useStore.setState({ view: 'home', selection: new Set(), panel: false, inside: null });
  await flush(); // so the list shows this project's latest totals
  await refreshProjects();
}

export async function createProject(name: string, kind: Kind) {
  await leaveCurrent();
  const project = await api.create(name, kind);
  useStore.setState((s) => ({
    projects: [{ ...project, counts: countByStatus([]) }, ...s.projects],
  }));
  show(project);
  leaveHome();
}

/** Always adds a new project; nothing existing is overwritten. */
export async function importProject(text: string) {
  const { name, kind, design: data } = parseExport(text);
  await leaveCurrent();
  const { project, design } = await api.import(name, kind, data).catch((error) => {
    throw errorCode(error) === 'VALIDATION_FAILED' ? new ApiError('IMPORT_INVALID') : error;
  });
  useStore.setState((s) => ({
    projects: [{ ...project, counts: countByStatus(design.functions) }, ...s.projects],
  }));
  show(project, design);
  leaveHome();
}

export async function changeProject(id: string, name: string, kind: Kind) {
  const stored = await api.change(id, name, kind);
  const changed = { name: stored.name, kind: stored.kind };
  useStore.setState((s) => ({
    project: s.project?.id === id ? { ...s.project, ...changed } : s.project,
    projects: s.projects.map((p) => (p.id === id ? { ...p, ...changed } : p)),
  }));
}

export async function deleteProject(id: string) {
  if (id !== useStore.getState().project?.id) {
    await api.remove(id);
    useStore.setState((s) => ({ projects: s.projects.filter((p) => p.id !== id) }));
    return;
  }
  await flush(); // lets a save in flight finish; its result no longer matters
  await api.remove(id);
  await start();
}
