import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project } from '../lib/types';
import { createProject, deleteProject, renameProject } from '../store/projects';
import { Dialog } from './Dialog';

export type ProjectAction = 'create' | 'rename' | 'delete';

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

export function ProjectDialog({ action, project, onClose }: { action: ProjectAction; project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  if (action === 'delete') {
    return (
      <Dialog
        title={t('project.deleteTitle', { name: project.name })}
        confirm={t('action.delete')}
        onConfirm={() => deleteProject(project.id)}
        onClose={onClose}
      >
        <p className="text-sub">{t('project.deleteBody')}</p>
      </Dialog>
    );
  }
  const create = action === 'create';
  return (
    <NameDialog
      title={t(create ? 'project.new' : 'project.rename')}
      confirm={t(create ? 'action.create' : 'action.save')}
      initial={create ? '' : project.name}
      onSave={(name) => (create ? createProject(name) : renameProject(project.id, name))}
      onClose={onClose}
    />
  );
}
