import i18n from '../i18n';
import { api, ApiError, errorCode } from '../lib/api';
import { parseExport } from '../lib/exportJson';
import { EMPTY_DESIGN, type Project } from '../lib/types';
import { flush, markSaved } from './autosave';
import { useStore } from './design';

const LAST = 'mona.project';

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

async function openLatest() {
  let projects = await api.list();
  if (projects.length === 0) projects = [await api.create(i18n.t('project.untitled'))];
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

export async function switchProject(id: string) {
  await leaveCurrent();
  const { project, design } = await api.get(id);
  show(project, design);
}

export async function createProject(name: string) {
  await leaveCurrent();
  const project = await api.create(name);
  useStore.setState((s) => ({ projects: [project, ...s.projects] }));
  show(project);
}

/** Always adds a new project; nothing existing is overwritten. */
export async function importProject(text: string) {
  const { name, design: data } = parseExport(text);
  await leaveCurrent();
  const { project, design } = await api.import(name, data).catch((error) => {
    throw errorCode(error) === 'VALIDATION_FAILED' ? new ApiError('IMPORT_INVALID') : error;
  });
  useStore.setState((s) => ({ projects: [project, ...s.projects] }));
  show(project, design);
}

export async function renameProject(id: string, name: string) {
  const { name: stored } = await api.rename(id, name);
  useStore.setState((s) => ({
    project: s.project?.id === id ? { ...s.project, name: stored } : s.project,
    projects: s.projects.map((p) => (p.id === id ? { ...p, name: stored } : p)),
  }));
}

export async function deleteProject(id: string) {
  await flush(); // lets a save in flight finish; its result no longer matters
  await api.remove(id);
  await start();
}
