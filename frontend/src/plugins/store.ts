import { create } from 'zustand';
import { api, ApiError } from '../lib/api';
import { download, downloadText } from '../lib/download';
import { zip } from '../lib/zip';
import { validSteps } from '../lib/operations';
import type { Design } from '../lib/types';
import { useStore } from '../store/design';
import { checkExport, checkMarks, dateChanges } from './results';
import { runPlugin } from './run';
import type { Plugin } from './types';
import { readValues } from './values';

const HIDDEN = 'crescode.hiddenMarks';
const MARKS_DELAY = 150;

function storedHidden(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(HIDDEN) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

interface State {
  plugins: Plugin[];
  /** Marks the user switched off, as "plugin/mark". */
  hidden: string[];
  /** Marked function ids by "plugin/mark"; null when the plugin failed. */
  marks: Record<string, Set<string> | null>;
}
export const usePlugins = create<State>()(() => ({ plugins: [], hidden: storedHidden(), marks: {} }));

const byId = (a: Plugin, b: Plugin) => (a.manifest.id < b.manifest.id ? -1 : 1);
const others = (id: string) => usePlugins.getState().plugins.filter((p) => p.manifest.id !== id);
const put = (plugin: Plugin) =>
  usePlugins.setState({ plugins: [...others(plugin.manifest.id), plugin].sort(byId) });

export async function loadPlugins() {
  try {
    usePlugins.setState({ plugins: await api.plugins.list() });
  } catch {
    // The app works without plugins, and its own loading reports a server that is down.
  }
}
export const installPlugin = async (file: Blob) => put(await api.plugins.install(file));
export const setPluginEnabled = async (id: string, enabled: boolean) =>
  put(await api.plugins.setEnabled(id, enabled));
export async function removePlugin(id: string) {
  await api.plugins.remove(id);
  usePlugins.setState({ plugins: others(id) });
}

export function toggleMark(key: string) {
  const { hidden } = usePlugins.getState();
  const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
  usePlugins.setState({ hidden: next });
  try {
    localStorage.setItem(HIDDEN, JSON.stringify(next));
  } catch {
    // Storage can be blocked; the choice then lasts until reload.
  }
}

/** Downloads what the plugin made. Resolves to a message for the user, if it has one. */
export async function runExport(plugin: Plugin, name: string): Promise<string | undefined> {
  const { project } = useStore.getState();
  const projectName = project?.name ?? '';
  const values = project && plugin.manifest.views.length ? await readValues(plugin.manifest.id, project.id) : {};
  const { files, message } = checkExport(await runPlugin(plugin, 'exports', name, undefined, values));
  if (files.length === 1) downloadText(files[0].path.split('/').at(-1)!, files[0].content);
  if (files.length > 1) download(projectName, 'zip', zip(files));
  return message;
}

/** Applies a design made by the plugin, as one step that undo takes back. */
export async function runCommand(plugin: Plugin, name: string) {
  const { design: before, project } = useStore.getState();
  const made = await runPlugin(plugin, 'commands', name);
  const checked = await api.checkDesign(made).catch((error) => {
    throw error instanceof ApiError && error.code === 'VALIDATION_FAILED' ? new ApiError('PLUGIN_FAILED') : error;
  });
  // Plugins written before steps or sequences existed leave them out. That must not delete them.
  const knowsSteps = 'steps' in (made as object);
  const answered = new Map((made as Design).functions.map((f) => [f.id, 'sequence' in f]));
  const sequences = new Map(before.functions.map((f) => [f.id, f.sequence]));
  const after = {
    ...checked,
    functions: checked.functions.map((f) => (answered.get(f.id) ? f : { ...f, sequence: sequences.get(f.id) ?? f.sequence })),
    steps: knowsSteps ? checked.steps : validSteps(before.steps, checked.functions),
  };
  const now = useStore.getState();
  // The answer describes the design as it was, so it must not overwrite a newer edit.
  if (now.design !== before || now.project?.id !== project?.id) throw new ApiError('DESIGN_CHANGED');
  now.commit(() => dateChanges(before, after));
}

async function refreshMarks(isCurrent: () => boolean) {
  const { plugins, hidden } = usePlugins.getState();
  const { design } = useStore.getState();
  const shown = plugins
    .filter((p) => p.enabled)
    .flatMap((plugin) => plugin.manifest.marks.map(({ id }) => ({ plugin, id, key: `${plugin.manifest.id}/${id}` })))
    .filter(({ key }) => !hidden.includes(key));
  const entries = await Promise.all(
    shown.map(async ({ plugin, id, key }) => {
      const ids = await runPlugin(plugin, 'marks', id).then((r) => checkMarks(r, design)).catch(() => null);
      return [key, ids] as const;
    }),
  );
  if (isCurrent()) usePlugins.setState({ marks: Object.fromEntries(entries) });
}

/** Keeps the marks in step with the design. */
export function startMarks() {
  let timer: number | undefined;
  let latest = 0;
  const schedule = () => {
    const turn = ++latest;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void refreshMarks(() => turn === latest), MARKS_DELAY);
  };
  useStore.subscribe((state, previous) => {
    if (state.design !== previous.design) schedule();
  });
  usePlugins.subscribe((state, previous) => {
    if (state.plugins !== previous.plugins || state.hidden !== previous.hidden) schedule();
  });
}
