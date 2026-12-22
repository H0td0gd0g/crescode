import { Ellipsis, FileBraces, FileText, Upload } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { download } from '../lib/download';
import { toJson } from '../lib/exportJson';
import { toMarkdown } from '../lib/exportMarkdown';
import { useStore } from '../store/design';
import { IconButton } from '../ui/Button';
import { Menu, MenuItem } from '../ui/Menu';
import { useImport } from '../ui/useImport';

export function TransferMenu() {
  const { t } = useTranslation();
  const opener = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const { choose, element } = useImport();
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
      {open && box && (
        <Menu label={t('transfer.menu')} at={{ x: box.left, y: 46 }} opener={opener.current} onClose={close}>
          <MenuItem icon={FileBraces} onSelect={() => save('json')}>{t('transfer.exportJson')}</MenuItem>
          <MenuItem icon={FileText} onSelect={() => save('md')}>{t('transfer.exportMarkdown')}</MenuItem>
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
        </Menu>
      )}
    </>
  );
}
