import { create } from 'zustand';
import { api, errorCode, whenSignedOut, type AuthState } from '../lib/api';
import { loadPlugins } from '../plugins/store';
import { flush } from './autosave';
import { useStore } from './design';
import { start } from './projects';

/** null until the server has answered. */
export const useAuth = create<{ state: AuthState | null }>()(() => ({ state: null }));
export const isInside = (state: AuthState | null) => state === 'signedIn' || state === 'off';

// Work that is not saved yet stays in memory behind the login screen.
whenSignedOut(() => useAuth.setState({ state: 'signedOut' }));

async function load() {
  void loadPlugins();
  if (useStore.getState().phase.kind === 'ready') await flush();
  else await start();
}

/** Opens the app, or shows the login screen. */
export async function enter() {
  useStore.setState({ phase: { kind: 'loading' } });
  try {
    const { state } = await api.auth.state();
    useAuth.setState({ state });
    if (isInside(state)) await load();
  } catch (error) {
    useStore.setState({ phase: { kind: 'failed', code: errorCode(error) } });
  }
}

export async function login(password: string) {
  useAuth.setState(await api.auth.login(password));
  void load();
}

export async function enablePassword(password: string) {
  const wasInside = isInside(useAuth.getState().state);
  useAuth.setState(await api.auth.enable(password));
  if (!wasInside) void load();
}

/** The first choice was to use no password. */
export async function skipPassword() {
  useAuth.setState(await api.auth.skip());
  void load();
}

export const changePassword = async (current: string, password: string) =>
  useAuth.setState(await api.auth.change(current, password));
export const disablePassword = async (current: string) => useAuth.setState(await api.auth.disable(current));

/** Reloading also clears the design from memory. Work that cannot be saved keeps the user here. */
export async function logout() {
  if (!(await flush())) return;
  await api.auth.logout().catch(() => {});
  window.location.reload();
}
