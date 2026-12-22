import { ChevronRight, FileOutput, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { TextInput } from '../panel/fields';
import { useStore } from '../store/design';
import { Button, Icon, IconButton } from '../ui/Button';
import { checkView, type ViewItem, type ViewResult } from './results';
import { runPlugin, type Values } from './run';
import { runExport } from './store';
import { pluginText, type Plugin } from './types';
import { readValues, saveValue } from './values';

const DELAY = 150;
const own = (values: Values, key: string) => (Object.hasOwn(values, key) ? values[key] : '');

function Item({ item, values, onChange }: { item: ViewItem; values: Values; onChange: (key: string, value: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-9 w-full items-center gap-2 py-1.5 pr-5 pl-4 text-left transition-colors hover:bg-hover"
      >
        <span className={`transition-transform ${open ? 'rotate-90' : ''}`}>
          <Icon of={ChevronRight} />
        </span>
        <span className="min-w-0 flex-1 font-mono [overflow-wrap:anywhere]">{item.title}</span>
        {item.note && <span className="max-w-1/2 font-mono text-xs text-sub [overflow-wrap:anywhere]">{item.note}</span>}
      </button>
      {open && (
        <div className="space-y-2 pt-1 pr-5 pb-3 pl-10">
          {item.fields.map(({ key, label }) => (
            <label key={key} className="block">
              <span className="mb-1 block text-xs text-sub">{label}</span>
              <TextInput mono value={own(values, key)} onChange={(value) => onChange(key, value)} />
            </label>
          ))}
          {item.rows.map((row, index) => (
            <div key={index}>
              {row.label && <p className="text-xs text-sub">{row.label}</p>}
              <p className="font-mono text-xs whitespace-pre-line [overflow-wrap:anywhere]">{row.value}</p>
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

/** A list made by a plugin. Its lines open, and can hold fields that the app stores for the plugin. */
export function ViewDialog({ plugin, name, onClose }: { plugin: Plugin; name: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const design = useStore((s) => s.design);
  const [projectId] = useState(() => useStore.getState().project!.id);
  const [values, setValues] = useState<Values | null>(null);
  const [view, setView] = useState<ViewResult | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [message, setMessage] = useState<string>();
  const { id, views, exports } = plugin.manifest;
  const label = pluginText(plugin, views.find((v) => v.id === name)!.label, i18n.language);

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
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

  return (
    <dialog
      ref={dialog}
      aria-labelledby="view-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto w-[560px] rounded-md border border-field-border bg-panel p-0 text-text backdrop:bg-scrim"
    >
      <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-border py-2 pr-3 pl-5">
        <h2 id="view-title" className="mr-auto text-[15px] font-semibold [overflow-wrap:anywhere]">
          {label}
        </h2>
        {exports.map((item) => (
          <Button key={item.id} icon={FileOutput} onClick={() => void save(item.id)}>
            {pluginText(plugin, item.label, i18n.language)}
          </Button>
        ))}
        <IconButton icon={X} label={t('action.close')} tipEnd onClick={onClose} />
      </div>
      {view?.message && <p className="px-5 py-3 whitespace-pre-line text-sub">{view.message}</p>}
      {view && values && view.items.length > 0 && (
        <ul className="max-h-[60vh] overflow-y-auto">
          {view.items.map((item) => (
            <Item key={item.id} item={item} values={values} onChange={change} />
          ))}
        </ul>
      )}
      {message && <p className="border-t border-border px-5 py-3 whitespace-pre-line text-sub">{message}</p>}
      {error && (
        <p role="alert" className="border-t border-border px-5 py-3">
          {t(`error.${error}`)}
        </p>
      )}
    </dialog>
  );
}
