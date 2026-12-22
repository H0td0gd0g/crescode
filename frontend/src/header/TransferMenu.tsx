import { Ellipsis, FileBraces, FileText, Upload } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, type ErrorCode } from '../lib/api';
import { download } from '../lib/download';
import { toJson } from '../lib/exportJson';
import { toMarkdown } from '../lib/exportMarkdown';
import { useStore } from '../store/design';
import { importProject } from '../store/projects';
import { IconButton } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Menu, MenuItem } from '../ui/Menu';

export function TransferMenu() {
  const { t } = useTranslation();
  const opener = useRef<HTMLSpanElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const ready = useStore((s) => s.phase.kind === 'ready');
  if (!ready) return null;

  const save = (extension: 'json' | 'md') => {
    close();
    const { project, design } = useStore.getState();
    if (!project) return;
    const content =
      extension === 'json' ? toJson(project.name, design) : toMarkdown(project.name, design, t);
    download(project.name, extension, content);
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    try {
      await importProject(await file.text());
    } catch (reason) {
      setError(errorCode(reason));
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
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ''; // so the same file can be chosen again
          void load(file);
        }}
      />
      {open && box && (
        <Menu label={t('transfer.menu')} at={{ x: box.left, y: 46 }} opener={opener.current} onClose={close}>
          <MenuItem icon={FileBraces} onSelect={() => save('json')}>{t('transfer.exportJson')}</MenuItem>
          <MenuItem icon={FileText} onSelect={() => save('md')}>{t('transfer.exportMarkdown')}</MenuItem>
          <div className="my-1 border-t border-border" />
          <MenuItem
            icon={Upload}
            onSelect={() => {
              close();
              picker.current?.click();
            }}
          >
            {t('transfer.importJson')}
          </MenuItem>
        </Menu>
      )}
      {error && (
        <Dialog
          title={t('transfer.failed')}
          confirm={t('transfer.chooseAnother')}
          onConfirm={async () => picker.current?.click()}
          onClose={() => setError(null)}
        >
          <p className="text-sub">{t(`error.${error}`)}</p>
        </Dialog>
      )}
    </>
  );
}
