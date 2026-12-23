import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { connect, connectNext, remove } from '../canvas/actions';
import type { FunctionItem } from '../lib/types';
import { useStore } from '../store/design';
import { IconButton } from '../ui/Button';
import { StatusIcon } from '../ui/StatusIcon';
import { inputLook } from './fields';

/** What a function calls, what calls it, or what runs after it in the same file. Each row leads to the other function. */
export function Links({ fn, direction }: { fn: FunctionItem; direction: 'calls' | 'calledBy' | 'next' }) {
  const { t } = useTranslation();
  const design = useStore((s) => s.design);
  const select = useStore((s) => s.select);
  const next = direction === 'next';
  const out = direction !== 'calledBy';
  const label = t(`panel.${direction}`);
  const fileName = (id: string) => design.files.find((f) => f.id === id)?.name ?? '';
  const links = (next ? design.steps : design.calls)
    .filter((c) => (out ? c.sourceId : c.targetId) === fn.id)
    .map((c) => ({ call: c.id, other: design.functions.find((f) => f.id === (out ? c.targetId : c.sourceId))! }));
  const linked = new Set(links.map((l) => l.other.id));
  const free = design.functions.filter((f) => !linked.has(f.id) && (!next || (f.fileId === fn.fileId && f.id !== fn.id)));
  if (next && !links.length && !free.length) return null;

  return (
    <section aria-label={label} className="border-b border-border py-3">
      <h3 className="mb-1.5 flex gap-2 px-4 text-xs text-sub">
        {label}
        <span className="font-mono">{links.length}</span>
        {next && links.length > 1 && <span>{t('canvas.branch')}</span>}
      </h3>
      <ul>
        {links.map(({ call, other }) => (
          <li key={call} className="flex items-center gap-1 pr-2 pl-2">
            <button
              type="button"
              onClick={() => select([other.id])}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-sm px-2 py-0.5 text-left transition-colors hover:bg-hover"
            >
              <StatusIcon status={other.status} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono" title={other.name}>{other.name}</span>
                <span className="block truncate font-mono text-xs text-sub" title={fileName(other.fileId)}>
                  {fileName(other.fileId)}
                </span>
              </span>
            </button>
            <IconButton icon={X} label={t('panel.unlink', { name: other.name })} tip={t('panel.unlinkTip')} tipEnd className="text-sub" onClick={() => remove([call])} />
          </li>
        ))}
      </ul>
      {free.length > 0 && (
        <div className="mt-1 px-4">
          <select
            aria-label={t(`panel.${direction}Add`)}
            value=""
            onChange={({ target }) => (next ? connectNext(fn.id, target.value) : out ? connect(fn.id, target.value) : connect(target.value, fn.id))}
            className={`${inputLook} h-7 truncate`}
          >
            <option value="" disabled>{t(`panel.${direction}Add`)}</option>
            {design.files.map((file) => {
              const inside = free.filter((f) => f.fileId === file.id);
              return inside.length > 0 && (
                <optgroup key={file.id} label={file.name}>
                  {inside.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </optgroup>
              );
            })}
          </select>
        </div>
      )}
    </section>
  );
}
