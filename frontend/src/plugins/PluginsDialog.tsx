import { FilePlus2, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, errorCode, type ErrorCode } from '../lib/api';
import { Button, IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { useOutsideClick } from '../ui/useOutsideClick';
import { installPlugin, loadPlugins, removePlugin, setPluginEnabled, usePlugins } from './store';
import { pluginText, type Plugin, type PluginFile } from './types';

function InstallDialog({ file, found, onClose }: { file: Blob; found: PluginFile; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { id, version, permissions } = found.manifest;
  // Kept from when the dialog opened: installing changes the list behind it.
  const [installed] = useState(() => usePlugins.getState().plugins.find((p) => p.manifest.id === id));
  const name = pluginText(found, 'name', i18n.language);
  return (
    <Dialog
      title={t(installed ? 'plugins.updateTitle' : 'plugins.installTitle', { name })}
      confirm={t(installed ? 'plugins.update' : 'plugins.install')}
      onConfirm={() => installPlugin(file)}
      onClose={onClose}
    >
      <p className="[overflow-wrap:anywhere]">{pluginText(found, 'description', i18n.language)}</p>
      <p className="mt-1 text-sub">
        {installed
          ? t('plugins.replaces', { from: installed.manifest.version, to: version })
          : t('plugins.version', { version })}
      </p>
      <h3 className="mt-3 text-xs text-sub">{t('plugins.can')}</h3>
      <ul className="list-disc pl-5">
        <li>{t('plugins.read')}</li>
        {permissions.includes('edit-design') && <li className="font-semibold">{t('plugins.edit')}</li>}
      </ul>
      <p className="mt-3 text-sub">{t('plugins.cannot')}</p>
    </Dialog>
  );
}

type Step =
  | { kind: 'install'; file: Blob; found: PluginFile }
  | { kind: 'remove'; plugin: Plugin }
  | { kind: 'failed'; code: ErrorCode };

export function PluginsDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const plugins = usePlugins((s) => s.plugins);
  const dialog = useRef<HTMLDialogElement>(null);
  const outside = useOutsideClick(onClose);
  const picker = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const done = () => setStep(null);

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
    void loadPlugins();
  }, []);

  const read = async (file: File | undefined) => {
    if (!file) return;
    try {
      setStep({ kind: 'install', file, found: await api.plugins.inspect(file) });
    } catch (reason) {
      setStep({ kind: 'failed', code: errorCode(reason) });
    }
  };
  const enable = (plugin: Plugin, on: boolean) => {
    setError(null);
    setPluginEnabled(plugin.manifest.id, on).catch((reason) => setError(errorCode(reason)));
  };

  return (
    <>
      <dialog
        ref={dialog}
        {...outside}
        aria-labelledby="plugins-title"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onKeyDown={(event) => event.stopPropagation()}
        className="m-auto w-[560px] rounded-md border border-field-border bg-panel p-0 text-text backdrop:bg-scrim"
      >
        <div className="flex h-12 items-center gap-2 border-b border-border pr-3 pl-5">
          <h2 id="plugins-title" className="mr-auto text-[15px] font-semibold">
            {t('plugins.title')}
          </h2>
          <Button icon={FilePlus2} variant="primary" onClick={() => picker.current?.click()}>
            {t('plugins.add')}
          </Button>
          <IconButton icon={X} label={t('action.close')} tipEnd onClick={onClose} />
        </div>
        {plugins.length === 0 && <p className="px-5 py-8 text-center text-sub">{t('plugins.none')}</p>}
        <ul className="max-h-[60vh] overflow-y-auto">
          {plugins.map((plugin) => {
            const { id, version } = plugin.manifest;
            const name = pluginText(plugin, 'name', i18n.language);
            return (
              <li key={id} className="flex items-start gap-3 border-b border-border py-3 pr-3 pl-5 last:border-b-0">
                <input
                  type="checkbox"
                  aria-label={t('plugins.enabled', { name })}
                  checked={plugin.enabled}
                  onChange={(event) => enable(plugin, event.target.checked)}
                  className="check mt-0.5 size-4 shrink-0 cursor-pointer"
                />
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <p>
                    {name} <span className="ml-1 font-mono text-xs text-sub">{version}</span>
                  </p>
                  <p className="text-sub">{pluginText(plugin, 'description', i18n.language)}</p>
                </div>
                <IconButton
                  icon={Trash2}
                  label={t('plugins.remove', { name })}
                  tip={t('action.delete')}
                  tipEnd
                  className="shrink-0 text-sub"
                  onClick={() => setStep({ kind: 'remove', plugin })}
                />
              </li>
            );
          })}
        </ul>
        {error && (
          <p role="alert" className="border-t border-border px-5 py-3">
            {t(`error.${error}`)}
          </p>
        )}
        <input
          ref={picker}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = ''; // so the same file can be chosen again
            void read(file);
          }}
        />
      </dialog>
      {step?.kind === 'install' && <InstallDialog file={step.file} found={step.found} onClose={done} />}
      {step?.kind === 'remove' && (
        <Dialog
          title={t('plugins.removeTitle', { name: pluginText(step.plugin, 'name', i18n.language) })}
          confirm={t('action.delete')}
          onConfirm={() => removePlugin(step.plugin.manifest.id)}
          onClose={done}
        >
          <p className="text-sub">{t('plugins.removeBody')}</p>
        </Dialog>
      )}
      {step?.kind === 'failed' && (
        <Dialog notice title={t('plugins.addFailed')} confirm={t('action.close')} onConfirm={async () => {}} onClose={done}>
          <p className="text-sub">{t(`error.${step.code}`)}</p>
        </Dialog>
      )}
    </>
  );
}
