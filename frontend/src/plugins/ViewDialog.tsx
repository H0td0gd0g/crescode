import { FileOutput } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { useStore } from '../store/design';
import { Button } from '../ui/Button';
import { ListDialog } from '../ui/ListDialog';
import { checkView, type ViewResult } from './results';
import { runPlugin, type Values } from './run';
import { runExport } from './store';
import { pluginText, type Plugin } from './types';
import { readValues, saveValue } from './values';

const DELAY = 150;
const own = (values: Values, key: string) => (Object.hasOwn(values, key) ? values[key] : '');

/** A list made by a plugin. Its lines open, and can hold fields that the app stores for the plugin. */
export function ViewDialog({ plugin, name, onClose }: { plugin: Plugin; name: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const design = useStore((s) => s.design);
  const [projectId] = useState(() => useStore.getState().project!.id);
  const [values, setValues] = useState<Values | null>(null);
  const [view, setView] = useState<ViewResult | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [message, setMessage] = useState<string>();
  const { id, views, exports } = plugin.manifest;
  const label = pluginText(plugin, views.find((v) => v.id === name)!.label, i18n.language);

  useEffect(() => {
    readValues(id, projectId).then(setValues, (reason) => setError(errorCode(reason)));
  }, [id, projectId]);

  useEffect(() => {
    if (!values) return;
    let current = true;
    const run = async () => {
      try {
        const next = checkView(await runPlugin(plugin, 'views', name, undefined, values));
        if (current) setView(next);
      } catch (reason) {
        if (current) setError(errorCode(reason));
      }
    };
    const timer = window.setTimeout(run, view ? DELAY : 0);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // `view` only decides the delay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plugin, name, values, design, i18n.language]);

  const change = (key: string, value: string) => {
    setValues((before) => ({ ...before, [key]: value }));
    saveValue(id, projectId, key, value).then(
      () => setError(null),
      (reason) => setError(errorCode(reason)),
    );
  };
  const save = async (exportId: string) => {
    try {
      setMessage(await runExport(plugin, exportId));
      setError(null);
    } catch (reason) {
      setError(errorCode(reason));
    }
  };

  const items = (view && values ? view.items : []).map((item) => ({
    ...item,
    fields: item.fields.map(({ key, label: text }) => ({
      key,
      label: text,
      value: own(values!, key),
      onChange: (value: string) => change(key, value),
    })),
  }));
  const buttons = exports.map((item) => (
    <Button key={item.id} icon={FileOutput} onClick={() => void save(item.id)}>
      {pluginText(plugin, item.label, i18n.language)}
    </Button>
  ));

  return (
    <ListDialog title={label} actions={buttons} message={view?.message} items={items} onClose={onClose}>
      {message && <p className="border-t border-border px-5 py-3 whitespace-pre-line text-sub">{message}</p>}
      {error && (
        <p role="alert" className="border-t border-border px-5 py-3">
          {t(`error.${error}`)}
        </p>
      )}
    </ListDialog>
  );
}
