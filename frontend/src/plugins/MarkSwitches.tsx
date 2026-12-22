import { Frame, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../ui/Button';
import { toggleMark, usePlugins } from './store';
import { pluginText } from './types';

export function useIsMarked(id: string) {
  return usePlugins((s) => Object.values(s.marks).some((ids) => ids?.has(id)));
}

/** One switch for each kind of mark, with the number of functions marked. */
export function MarkSwitches() {
  const { t, i18n } = useTranslation();
  const { plugins, hidden, marks } = usePlugins();
  const items = plugins
    .filter((p) => p.enabled)
    .flatMap((plugin) =>
      plugin.manifest.marks.map(({ id, label }) => ({
        key: `${plugin.manifest.id}/${id}`,
        name: pluginText(plugin, label, i18n.language),
      })),
    );
  if (items.length === 0) return null;
  return (
    <>
      <span className="mx-1 h-4 w-px bg-border" />
      {items.map(({ key, name }) => {
        const on = !hidden.includes(key);
        const failed = on && marks[key] === null;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            data-tip={failed ? t('plugins.markFailed', { name }) : undefined}
            onClick={() => toggleMark(key)}
            className={`inline-flex h-7 items-center gap-1.5 rounded-sm border px-2.5 whitespace-nowrap transition-colors hover:bg-hover ${
              on ? 'border-text' : 'border-transparent text-sub'
            }`}
          >
            <Icon of={failed ? TriangleAlert : Frame} />
            {name}
            {on && marks[key] && <span className="font-mono text-xs">{marks[key].size}</span>}
          </button>
        );
      })}
    </>
  );
}
