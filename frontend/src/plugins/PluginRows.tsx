import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { Section } from '../panel/fields';
import { useStore } from '../store/design';
import { checkRows, type PanelRow } from './results';
import { runPlugin } from './run';
import { usePlugins } from './store';
import { pluginText, type Plugin } from './types';

const DELAY = 150;

function Rows({ plugin, functionId }: { plugin: Plugin; functionId: string }) {
  const { t, i18n } = useTranslation();
  const design = useStore((s) => s.design);
  const [rows, setRows] = useState<PanelRow[]>([]);
  const [error, setError] = useState<ErrorCode | null>(null);

  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(async () => {
      try {
        const next = checkRows(await runPlugin(plugin, 'panel', undefined, functionId));
        if (current) setRows(next);
        if (current) setError(null);
      } catch (reason) {
        if (current) setError(errorCode(reason));
      }
    }, DELAY);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [plugin, functionId, design, i18n.language]);

  if (!error && rows.length === 0) return null;
  return (
    <Section label={pluginText(plugin, 'name', i18n.language)}>
      {error ? (
        <p>{t(`error.${error}`)}</p>
      ) : (
        <dl>
          {rows.map((row, index) => (
            <div key={index}>
              {row.label && <dt className="text-sub">{row.label}</dt>}
              <dd className={`whitespace-pre-line [overflow-wrap:anywhere] ${row.label ? 'font-mono' : ''}`}>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}

/** What plugins have to say about one function. */
export function PluginRows({ functionId }: { functionId: string }) {
  const plugins = usePlugins((s) => s.plugins);
  return plugins
    .filter((p) => p.enabled && p.manifest.panel)
    .map((p) => <Rows key={p.manifest.id} plugin={p} functionId={functionId} />);
}
