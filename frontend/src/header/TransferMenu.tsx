import { Blocks, Ellipsis, FileBraces, FileOutput, FileText, List, Upload, WandSparkles } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { download } from '../lib/download';
import { toJson } from '../lib/exportJson';
import { errorCode } from '../lib/api';
import { toMarkdown } from '../lib/exportMarkdown';
import { PluginsDialog } from '../plugins/PluginsDialog';
import { runCommand, runExport, usePlugins } from '../plugins/store';
import { pluginText, type Plugin } from '../plugins/types';
import { ViewDialog } from '../plugins/ViewDialog';
import { useStore } from '../store/design';
import { IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Menu, MenuItem } from '../ui/Menu';
import { useImport } from '../ui/useImport';

export function TransferMenu() {
  const { t, i18n } = useTranslation();
  const opener = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const { choose, element } = useImport();
  const [managing, setManaging] = useState(false);
  const [view, setView] = useState<{ plugin: Plugin; name: string } | null>(null);
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
  const plugins = usePlugins((s) => s.plugins).filter((p) => p.enabled);
  const close = useCallback(() => setOpen(false), []);
  const ready = useStore((s) => s.phase.kind === 'ready');
  if (!ready) return null;

  const save = (extension: 'json' | 'md') => {
    close();
    const { project, design } = useStore.getState();
    if (!project) return;
    const content =
      extension === 'json' ? toJson(project.name, design, project.kind) : toMarkdown(project.name, design, t);
    download(project.name, extension, content);
  };

  const run = async (plugin: Plugin, action: () => Promise<string | void>) => {
    close();
    const name = pluginText(plugin, 'name', i18n.language);
    try {
      const message = await action();
      if (message) setNotice({ title: name, body: message });
    } catch (error) {
      setNotice({ title: t('plugins.runFailed', { name }), body: t(`error.${errorCode(error)}`) });
    }
  };

  const box = opener.current?.getBoundingClientRect();
  return (
    <>
      <span ref={opener}>
        <IconButton
          icon={Ellipsis}
          label={t('transfer.menu')}
          tipEnd
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
      </span>
      {element}
      {managing && <PluginsDialog onClose={() => setManaging(false)} />}
      {view && <ViewDialog {...view} onClose={() => setView(null)} />}
      {notice && (
        <Dialog notice title={notice.title} confirm={t('action.close')} onConfirm={async () => {}} onClose={() => setNotice(null)}>
          <p className="max-h-60 overflow-y-auto whitespace-pre-line text-sub [overflow-wrap:anywhere]">{notice.body}</p>
        </Dialog>
      )}
      {open && box && (
        <Menu label={t('transfer.menu')} at={{ x: box.left, y: 46 }} opener={opener.current} onClose={close}>
          <MenuItem icon={FileBraces} onSelect={() => save('json')}>{t('transfer.exportJson')}</MenuItem>
          <MenuItem icon={FileText} onSelect={() => save('md')}>{t('transfer.exportMarkdown')}</MenuItem>
          {plugins.flatMap((plugin) =>
            plugin.manifest.exports.map(({ id, label }) => (
              <MenuItem key={`${plugin.manifest.id}/${id}`} icon={FileOutput} onSelect={() => void run(plugin, () => runExport(plugin, id))}>
                {pluginText(plugin, label, i18n.language)}
              </MenuItem>
            )),
          )}
          <div className="my-1 border-t border-border" />
          <MenuItem
            icon={Upload}
            onSelect={() => {
              close();
              choose();
            }}
          >
            {t('transfer.importJson')}
          </MenuItem>
          <div className="my-1 border-t border-border" />
          {plugins.flatMap((plugin) =>
            plugin.manifest.views.map(({ id, label }) => (
              <MenuItem
                key={`${plugin.manifest.id}/${id}`}
                icon={List}
                onSelect={() => {
                  close();
                  setView({ plugin, name: id });
                }}
              >
                {pluginText(plugin, label, i18n.language)}
              </MenuItem>
            )),
          )}
          {plugins.flatMap((plugin) =>
            plugin.manifest.commands.map(({ id, label }) => (
              <MenuItem key={`${plugin.manifest.id}/${id}`} icon={WandSparkles} onSelect={() => void run(plugin, () => runCommand(plugin, id))}>
                {pluginText(plugin, label, i18n.language)}
              </MenuItem>
            )),
          )}
          <MenuItem
            icon={Blocks}
            onSelect={() => {
              close();
              setManaging(true);
            }}
          >
            {t('plugins.title')}
          </MenuItem>
        </Menu>
      )}
    </>
  );
}
