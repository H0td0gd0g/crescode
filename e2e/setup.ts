import { request } from '@playwright/test';

/** Most tests are not about the password, so it is switched off. auth.spec.ts switches it on. */
export default async function setup() {
  const api = await request.newContext({ baseURL: process.env.CRESCODE_URL ?? 'http://127.0.0.1:8091' });
  const { state } = await (await api.get('/api/auth')).json();
  if (state !== 'setup') return;
  const off = await api.post('/api/auth/skip');
  if (!off.ok()) throw new Error('could not switch the password off');
}
