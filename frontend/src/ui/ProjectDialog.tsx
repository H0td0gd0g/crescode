import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KINDS, type Kind, type Project } from '../lib/types';
import { createProject, deleteProject, changeProject } from '../store/projects';
import { Dialog } from './Dialog';

export type ProjectAction = 'create' | 'rename' | 'delete';

function KindChoice({ value, onChange }: { value: Kind; onChange: (kind: Kind) => void }) {
  const { t } = useTranslation();
  return (
    <fieldset className="mt-3">
      <legend className="mb-1 text-sub">{t('project.kind.label')}</legend>
      <div className="flex flex-col gap-1">
        {KINDS.map((kind) => (
          <label
            key={kind}
            className={`flex cursor-pointer items-start gap-2 rounded-sm border px-2 py-1.5 transition-colors ${value === kind ? 'border-accent' : 'border-border hover:border-field-border'}`}
          >
            <input type="radio" name="kind" checked={value === kind} onChange={() => onChange(kind)} className="mt-1 accent-[var(--accent)]" />
            <span>
              {t(`project.kind.${kind}`)}
              <span className="block text-xs text-sub">{t(`project.kind.${kind}Hint`)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NameDialog({ title, confirm, initial, initialKind, onSave, onClose }: {
  title: string;
  confirm: string;
  initial: string;
  initialKind: Kind;
  onSave: (name: string, kind: Kind) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const [kind, setKind] = useState<Kind>(initialKind);
  return (
    <Dialog
      title={title}
      confirm={confirm}
      canConfirm={name.trim() !== ''}
      onConfirm={() => onSave(name.trim(), kind)}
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
      <KindChoice value={kind} onChange={setKind} />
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
      initialKind={create ? 'functions' : project.kind}
      onSave={(name, kind) => (create ? createProject(name, kind) : changeProject(project.id, name, kind))}
      onClose={onClose}
    />
  );
}
