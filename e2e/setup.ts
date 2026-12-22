import { request } from '@playwright/test';

/** Most tests are not about the password, so it is switched off. auth.spec.ts switches it on. */
export default async function setup() {
  const api = await request.newContext({ baseURL: process.env.CRESCODE_URL ?? 'http://127.0.0.1:8091' });
  const { state } = await (await api.get('/api/auth')).json();
  if (state !== 'setup') return;
  const password = crypto.randomUUID();
  await api.post('/api/auth/enable', { data: { password } });
  const off = await api.post('/api/auth/disable', { data: { current: password } });
  if (!off.ok()) throw new Error('could not switch the password off');
}
