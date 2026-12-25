import { Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../i18n';
import { countByStatus, progressOf } from '../lib/progress';
import type { Project } from '../lib/types';
import { useStore } from '../store/design';
import { openProject } from '../store/projects';
import { Button, IconButton } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { ProjectDialog, type ProjectAction } from '../ui/ProjectDialog';
import { StatusIcon } from '../ui/StatusIcon';
import { useImport } from '../ui/useImport';

const WAITING = ['in_progress', 'on_hold'] as const;

export function Home() {
  const { t, i18n } = useTranslation();
  const projects = useStore((s) => s.projects);
  const current = useStore((s) => s.project)!;
  const functions = useStore((s) => s.design.functions);
  const [dialog, setDialog] = useState<{ action: ProjectAction; project: Project } | null>(null);
  const { choose, element } = useImport();
  const head = 'sticky top-0 z-10 h-8 border-b border-border bg-bg px-4 text-xs font-normal whitespace-nowrap text-sub';
  const cell = 'h-11 border-b border-border px-4 group-hover:bg-panel';

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-panel pr-2 pl-4">
        <h1>{t('home.title')}</h1>
        <span className="font-mono text-xs text-sub">{projects.length}</span>
        <Button icon={Upload} className="ml-auto" onClick={choose}>
          {t('transfer.importJson')}
        </Button>
        <Button icon={Plus} variant="primary" onClick={() => setDialog({ action: 'create', project: current })}>
          {t('project.new')}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed border-separate border-spacing-0 text-left">
          <colgroup>
            <col />
            <col style={{ width: 260 }} />
            <col style={{ width: 128 }} />
            <col style={{ width: 128 }} />
            <col style={{ width: 200 }} />
            <col style={{ width: 96 }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className={head}>{t('home.name')}</th>
              <th scope="col" className={head}>{t('progress.label')}</th>
              {WAITING.map((status) => (
                <th key={status} scope="col" className={head}>
                  <span className="flex items-center gap-1.5">
                    <StatusIcon status={status} />
                    {t(`status.${status}`)}
                  </span>
                </th>
              ))}
              <th scope="col" className={head}>{t('list.updated')}</th>
              <th className={head} />
            </tr>
          </thead>
          <tbody>
            {projects.map((project) => {
              const isOpen = project.id === current.id;
              // The open project may have edits that are not in the list yet.
              const counts = isOpen ? countByStatus(functions) : project.counts;
              return (
                <tr key={project.id} onClick={() => void openProject(project.id)} className="group cursor-pointer">
                  <td className={cell}>
                    <button
                      type="button"
                      title={isOpen ? `${project.name} (${t('home.current')})` : project.name}
                      className={`max-w-full truncate align-middle text-[15px] ${isOpen ? 'text-accent' : ''}`}
                    >
                      {project.name}
                    </button>
                    {project.kind === 'win32' && <span className="block text-xs text-sub">{t('project.kind.win32')}</span>}
                  </td>
                  <td className={cell}>
                    <ProgressBar value={progressOf(counts)} />
                  </td>
                  {WAITING.map((status) => (
                    <td key={status} className={`${cell} font-mono text-xs ${counts[status] ? '' : 'text-sub'}`}>
                      {counts[status]}
                    </td>
                  ))}
                  <td className={`${cell} font-mono text-xs whitespace-nowrap text-sub`}>
                    {formatDate(project.updatedAt, i18n.language)}
                  </td>
                  <td className={`${cell} !px-2`} onClick={(event) => event.stopPropagation()}>
                    <div className="flex justify-end gap-1 text-sub">
                      <IconButton
                        icon={Pencil}
                        label={t('home.rename', { name: project.name })}
                        tip={t('action.rename')}
                        tipEnd
                        onClick={() => setDialog({ action: 'rename', project })}
                      />
                      <IconButton
                        icon={Trash2}
                        label={t('home.delete', { name: project.name })}
                        tip={t('action.delete')}
                        tipEnd
                        onClick={() => setDialog({ action: 'delete', project })}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {element}
      {dialog && <ProjectDialog {...dialog} onClose={() => setDialog(null)} />}
    </main>
  );
}
