import i18n from '../i18n';
import { ApiError } from '../lib/api';
import { useStore } from '../store/design';
import type { Plugin } from './types';

type Kind = 'exports' | 'commands' | 'marks' | 'panel' | 'views';
export type Values = Record<string, string>;

let frame: Promise<Window> | undefined;
let lastId = 0;

/** The hidden page that runs plugins, apart from the app. Made when the first plugin runs. */
function hostWindow(): Promise<Window> {
  frame ??= new Promise((resolve) => {
    const element = document.createElement('iframe');
    element.setAttribute('sandbox', 'allow-scripts');
    element.hidden = true;
    element.title = 'plugins';
    element.src = '/plugin-host.html';
    element.onload = () => resolve(element.contentWindow!);
    document.body.append(element);
  });
  return frame;
}

/** The answer is whatever the plugin returned: check it before use. */
export async function runPlugin(plugin: Plugin, kind: Kind, name?: string, target?: string, values: Values = {}): Promise<unknown> {
  const { project, design } = useStore.getState();
  const language = i18n.language === 'ja' ? 'ja' : 'en';
  const host = await hostWindow();
  const id = ++lastId;
  const answer = await new Promise<{ result?: unknown; error?: 'PLUGIN_FAILED' | 'PLUGIN_TIMEOUT' }>((resolve) => {
    const listen = (event: MessageEvent) => {
      if (event.source !== host || event.data?.id !== id) return;
      window.removeEventListener('message', listen);
      resolve(event.data.answer ?? { error: 'PLUGIN_FAILED' });
    };
    window.addEventListener('message', listen);
    const input = { project: { name: project?.name ?? '' }, design, language, values };
    const call = { kind, name, target, input, words: plugin.locales[language] };
    // The sandboxed page has no origin of its own to name here.
    host.postMessage({ id, code: plugin.code, call }, '*');
  });
  if (answer.error) throw new ApiError(answer.error === 'PLUGIN_TIMEOUT' ? 'PLUGIN_TIMEOUT' : 'PLUGIN_FAILED');
  return answer.result;
}
