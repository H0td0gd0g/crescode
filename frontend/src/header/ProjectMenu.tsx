import { Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../i18n';
import { errorCode } from '../lib/api';
import {
  createProject,
  deleteProject,
  refreshProjects,
  renameProject,
  switchProject,
} from '../store/projects';
import { useStore } from '../store/design';
import { Icon } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Menu, MenuItem } from '../ui/Menu';

type Open = 'menu' | 'create' | 'rename' | 'delete' | null;

function NameDialog({ title, confirm, initial, onSave, onClose }: {
  title: string;
  confirm: string;
  initial: string;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  return (
    <Dialog
      title={title}
      confirm={confirm}
      canConfirm={name.trim() !== ''}
      onConfirm={() => onSave(name.trim())}
      onClose={onClose}
    >
      <label className="block text-sub">
        {t('project.name')}
        <input
          autoFocus
          value={name}
          maxLength={200}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setName(event.target.value)}
          className="mt-1 h-8 w-full rounded-sm border border-field-border bg-field px-2 text-text"
        />
      </label>
    </Dialog>
  );
}

export function ProjectMenu() {
  const { t, i18n } = useTranslation();
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<Open>(null);
  const project = useStore((s) => s.project);
  const projects = useStore((s) => s.projects);
  const close = useCallback(() => setOpen(null), []);
  if (!project) return null;

  const pick = async (id: string) => {
    close();
    if (id === project.id) return;
    try {
      await switchProject(id);
    } catch (error) {
      // After a failed save the edits stay on screen and the header explains why.
      if (useStore.getState().save.kind === 'failed') return;
      useStore.setState({ phase: { kind: 'failed', code: errorCode(error) } });
    }
  };

  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open === 'menu'}
        aria-label={`${project.name} – ${t('project.menu')}`}
        onClick={() => {
          if (open === 'menu') return close();
          setOpen('menu');
          void refreshProjects();
        }}
        className="flex h-9 max-w-[480px] min-w-0 items-center gap-2 rounded-sm px-2 transition-colors hover:bg-hover"
      >
        <span className="truncate text-xl font-light">{project.name}</span>
        <Icon of={ChevronDown} />
      </button>

      {open === 'menu' && (
        <Menu label={t('project.menu')} at={{ x: opener.current?.getBoundingClientRect().left ?? 8, y: 46 }} opener={opener.current} onClose={close} className="w-[360px]">
          <div className="max-h-[320px] overflow-y-auto">
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                role="menuitemradio"
                aria-checked={p.id === project.id}
                onClick={() => void pick(p.id)}
                className="flex h-8 w-full items-center gap-2 px-3 text-left hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
              >
                <span className="w-4 text-accent">{p.id === project.id && <Icon of={Check} />}</span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-xs text-sub tabular-nums">
                  {t('project.updated', { date: formatDate(p.updatedAt, i18n.language) })}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-1 border-t border-border pt-1">
            <MenuItem icon={Plus} onSelect={() => setOpen('create')}>{t('project.new')}</MenuItem>
            <MenuItem icon={Pencil} onSelect={() => setOpen('rename')}>{t('project.rename')}</MenuItem>
            <MenuItem icon={Trash2} onSelect={() => setOpen('delete')}>{t('project.delete')}</MenuItem>
          </div>
        </Menu>
      )}
      {open === 'create' && (
        <NameDialog
          title={t('project.new')}
          confirm={t('action.create')}
          initial=""
          onSave={createProject}
          onClose={close}
        />
      )}
      {open === 'rename' && (
        <NameDialog
          title={t('project.rename')}
          confirm={t('action.save')}
          initial={project.name}
          onSave={(name) => renameProject(project.id, name)}
          onClose={close}
        />
      )}
      {open === 'delete' && (
        <Dialog
          title={t('project.deleteTitle', { name: project.name })}
          confirm={t('action.delete')}
          onConfirm={() => deleteProject(project.id)}
          onClose={close}
        >
          <p className="text-sub">{t('project.deleteBody')}</p>
        </Dialog>
      )}
    </>
  );
}
