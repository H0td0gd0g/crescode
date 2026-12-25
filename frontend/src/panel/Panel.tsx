import { ListOrdered, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { openSequence } from '../canvas/actions';
import { adoptVersion, libraryOf, setVersion } from '../lib/libraries';
import { updateFunction } from '../lib/operations';
import { inOrder } from '../lib/sequence';
import { countByStatus, percentText, progress } from '../lib/progress';
import { STATUSES, type FileItem, type FunctionItem } from '../lib/types';
import { PluginRows } from '../plugins/PluginRows';
import { soleSelection, useStore } from '../store/design';
import { Button, IconButton } from '../ui/Button';
import { statusColor, StatusIcon } from '../ui/StatusIcon';
import { Links } from './Links';
import { NameInput, Rows, Section, TextArea, TextInput } from './fields';

export const PANEL_WIDTH = 340;

function FunctionDetails({ fn }: { fn: FunctionItem }) {
  const { t } = useTranslation();
  const commit = useStore((s) => s.commit);
  const update = (patch: Partial<FunctionItem>, field?: string) =>
    commit((d) => updateFunction(d, fn.id, patch), field && `${fn.id}:${field}`);
  const win32 = useStore((s) => s.project?.kind === 'win32');
  const checked = fn.checklist.filter((c) => c.done).length;

  return (
    <>
      <Section label={t('status.label')}>
        <div role="radiogroup" aria-label={t('status.label')} className="grid grid-cols-2 gap-1">
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              role="radio"
              aria-checked={fn.status === status}
              onClick={() => update({ status })}
              className={`flex h-7 items-center gap-2 rounded-sm border px-2 transition-colors ${statusColor(status)} ${
                fn.status === status ? 'border-accent font-semibold' : 'border-border hover:border-field-border'
              }`}
            >
              <StatusIcon status={status} />
              {t(`status.${status}`)}
            </button>
          ))}
        </div>
      </Section>
      {(win32 || fn.sequence.apis.length > 0) && (
        <Section label={t('sequence.label')}>
          {fn.sequence.apis.length > 0 && (
            <ol className="mb-2 font-mono">
              {inOrder(fn.sequence).rows.map(({ api }) => (
                <li key={api.id} title={api.name} className="truncate py-0.5">{api.name}</li>
              ))}
            </ol>
          )}
          <Button icon={ListOrdered} className="border border-border" onClick={() => openSequence(fn.id)}>
            {t('sequence.open')}
          </Button>
        </Section>
      )}
      <Links fn={fn} direction="next" />
      <Links fn={fn} direction="calls" />
      <Links fn={fn} direction="calledBy" />
      <TextArea label={t('panel.role')} value={fn.role} onChange={(role) => update({ role }, 'role')} />
      <Rows
        label={t('panel.params')}
        addLabel={t('panel.add')}
        removeLabel={t('panel.removeParam')}
        items={fn.params}
        onChange={(params, field) => update({ params }, field)}
        blank={() => ({ id: crypto.randomUUID(), name: '', type: '', description: '' })}
      >
        {(param, set) => (
          <div className="grid grid-cols-2 gap-1">
            <TextInput mono aria-label={t('panel.paramName')} placeholder={t('panel.paramName')} value={param.name} onChange={(name) => set({ name }, 'name')} />
            <TextInput mono aria-label={t('panel.paramType')} placeholder={t('panel.paramType')} value={param.type} onChange={(type) => set({ type }, 'type')} />
            <TextInput aria-label={t('panel.paramDescription')} placeholder={t('panel.paramDescription')} value={param.description} onChange={(description) => set({ description }, 'description')} className="col-span-2" />
          </div>
        )}
      </Rows>
      <Section label={t('panel.returns')}>
        <TextInput mono aria-label={t('panel.returns')} value={fn.returns} onChange={(returns) => update({ returns }, 'returns')} />
      </Section>
      <Rows
        label={t('panel.apis')}
        addLabel={t('panel.add')}
        removeLabel={t('panel.removeApi')}
        items={fn.apis}
        onChange={(apis, field) => update({ apis }, field)}
        blank={() => ({ id: crypto.randomUUID(), name: '', version: '' })}
      >
        {(api, set) => (
          <div className="grid grid-cols-[1fr_88px] gap-1">
            <TextInput
              mono
              aria-label={t('panel.apiName')}
              placeholder={t('panel.apiName')}
              value={api.name}
              onChange={(name) => set({ name }, 'name')}
              onBlur={() => commit((d) => adoptVersion(d, api.id), `${fn.id}:${api.id}:name`)}
            />
            <TextInput
              mono
              aria-label={t('libraries.version')}
              placeholder={t('libraries.version')}
              title={api.version || undefined}
              value={api.version}
              onChange={(version) => {
                const library = libraryOf(api.name);
                if (library) commit((d) => setVersion(d, library, version), `${fn.id}:${api.id}:version`);
                else set({ version }, 'version');
              }}
            />
          </div>
        )}
      </Rows>
      <Rows
        label={t('panel.checklist')}
        addLabel={t('panel.add')}
        removeLabel={t('panel.removeTask')}
        items={fn.checklist}
        onChange={(checklist, field) => update({ checklist }, field)}
        blank={() => ({ id: crypto.randomUUID(), text: '', done: false })}
        aside={
          fn.checklist.length > 0 && (
            <span className="font-mono text-xs text-sub">
              {checked}/{fn.checklist.length}
            </span>
          )
        }
      >
        {(task, set) => (
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label={task.text || t('panel.task')}
              checked={task.done}
              onChange={(event) => set({ done: event.target.checked })}
              className="check size-4 shrink-0"
            />
            <TextInput aria-label={t('panel.task')} placeholder={t('panel.task')} value={task.text} onChange={(text) => set({ text }, 'text')} className={task.done ? '!text-sub' : ''} />
          </div>
        )}
      </Rows>
      <TextArea label={t('panel.notes')} value={fn.notes} onChange={(notes) => update({ notes }, 'notes')} />
      <PluginRows functionId={fn.id} />
    </>
  );
}

function FileDetails({ file }: { file: FileItem }) {
  const { t } = useTranslation();
  const all = useStore((s) => s.design.functions);
  const functions = all.filter((f) => f.fileId === file.id);
  const total = progress(functions);
  const counts = countByStatus(functions);
  return (
    <Section label={t('progress.label')}>
      <p className="font-mono">
        {total.done}/{total.total} <span className="ml-2">{percentText(total)}</span>
      </p>
      <dl className="mt-2">
        {STATUSES.map((status) => (
          <div key={status} className="flex h-7 items-center gap-2">
            <StatusIcon status={status} />
            <dt className={statusColor(status)}>{t(`status.${status}`)}</dt>
            <dd className="ml-auto font-mono">{counts[status]}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

export function Panel() {
  const { t } = useTranslation();
  const open = useStore((s) => s.panel);
  const item = useStore(soleSelection);
  const fileName = useStore(
    (s) => item && 'fileId' in item && s.design.files.find((f) => f.id === item.fileId)?.name,
  );
  const select = useStore((s) => s.select);
  if (!open || !item) return null;
  const isFunction = 'fileId' in item;

  return (
    <aside
      data-panel
      onBlur={() => useStore.setState({ typing: null })} // the next visit to a field is a new undo step
      aria-label={t(isFunction ? 'panel.functionDetails' : 'panel.fileDetails')}
      style={{ width: PANEL_WIDTH }}
      className="flex shrink-0 flex-col border-l border-border bg-panel"
    >
      <div className="border-b border-border py-2 pr-2 pl-4">
        <div className="mb-1 flex h-7 items-center gap-2">
          <h2 className={`min-w-0 flex-1 truncate text-xs text-sub ${isFunction ? 'font-mono' : ''}`} title={fileName || undefined}>
            {fileName || t('panel.file')}
          </h2>
          <IconButton icon={X} label={t('panel.close')} tipEnd onClick={() => select([])} />
        </div>
        <div className="mb-1 pr-2">
          <NameInput key={item.id} id={item.id} name={item.name} label={t(isFunction ? 'canvas.functionName' : 'canvas.fileName')} />
        </div>
      </div>
      <div key={item.id} className="min-h-0 flex-1 overflow-y-auto">
        {isFunction ? <FunctionDetails fn={item} /> : <FileDetails file={item} />}
      </div>
    </aside>
  );
}
