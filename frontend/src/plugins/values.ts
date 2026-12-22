import { api } from '../lib/api';

/** Saves run one after another, so the last thing typed is what stays. */
let queue: Promise<unknown> = Promise.resolve();
const waiting = new Map<string, () => Promise<void>>();

export function saveValue(pluginId: string, projectId: string, key: string, value: string): Promise<void> {
  const slot = JSON.stringify([pluginId, projectId, key]);
  waiting.set(slot, () => api.plugins.setValue(pluginId, projectId, key, value));
  const turn = queue.then(async () => {
    const send = waiting.get(slot); // the newest value; earlier ones are skipped
    waiting.delete(slot);
    await send?.();
  });
  queue = turn.catch(() => {});
  return turn;
}

export async function readValues(pluginId: string, projectId: string) {
  await queue;
  return api.plugins.values(pluginId, projectId);
}
