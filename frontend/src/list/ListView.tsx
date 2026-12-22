import { ArrowDown, ArrowUp, ChevronDown, Redo2, Search, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../i18n';
import { isFiltering, listRows, NO_FILTERS, type SortKey } from '../lib/listRows';
import { updateFunction } from '../lib/operations';
import { countByStatus } from '../lib/progress';
import { STATUSES, type Status } from '../lib/types';
import { inputLook } from '../panel/fields';
import { soleSelection, useStore } from '../store/design';
import { Button, Icon, IconButton } from '../ui/Button';
import { Menu, StatusChoices } from '../ui/Menu';
import { statusColor, StatusIcon } from '../ui/StatusIcon';

const COLUMNS: { key: SortKey; label: 'status.label' | 'list.function' | 'list.file' | 'list.updated'; width?: number }[] = [
  { key: 'status', label: 'status.label', width: 148 },
  { key: 'function', label: 'list.function' },
  { key: 'file', label: 'list.file' },
  { key: 'updated', label: 'list.updated', width: 192 },
];

export function ListView() {
  const { t, i18n } = useTranslation();
  const { design, selection, select, commit, past, future, undo, redo } = useStore();
  const soleId = useStore((s) => soleSelection(s)?.id);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'file', descending: false });
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  useEffect(() => useStore.setState({ panel: soleId !== undefined }), [soleId]);

  // A file filter must not outlive its file.
  const fileId = design.files.some((f) => f.id === filters.fileId) ? filters.fileId : '';
  const rows = useMemo(
    () => listRows(design, { ...filters, fileId }, sort, i18n.language),
    [design, filters, fileId, sort, i18n.language],
  );
  const counts = countByStatus(design.functions);
  const total = design.functions.length;
  const menuFunction = menu && design.functions.find((f) => f.id === menu.id);

  const toggleStatus = (status: Status) => {
    const statuses = new Set(filters.statuses);
    if (!statuses.delete(status)) statuses.add(status);
    setFilters({ ...filters, statuses });
  };

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div role="toolbar" aria-label={t('list.toolbar')} className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-panel px-2">
        <div className="relative w-56 shrink-0 text-sub">
          <span className="pointer-events-none absolute top-1.5 left-2">
            <Icon of={Search} />
          </span>
          <input
            type="search"
            aria-label={t('list.search')}
            placeholder={t('list.search')}
            value={filters.query}
            onChange={(event) => setFilters({ ...filters, query: event.target.value })}
            className={`${inputLook} h-7 pl-7`}
          />
        </div>
        <div role="group" aria-label={t('list.statusFilter')} className="flex shrink-0 gap-1">
          {STATUSES.map((status) => {
            const on = filters.statuses.has(status);
            return (
              <button
                key={status}
                type="button"
                aria-pressed={on}
                onClick={() => toggleStatus(status)}
                className={`flex h-7 items-center gap-1.5 rounded-sm border px-2 whitespace-nowrap transition-colors ${
                  on ? 'border-accent' : 'border-border hover:border-field-border'
                }`}
              >
                <StatusIcon status={status} />
                {t(`status.${status}`)}
                <span className="font-mono text-xs text-sub">{counts[status]}</span>
              </button>
            );
          })}
        </div>
        <div className="relative w-44 shrink-0">
          <select
            aria-label={t('list.fileFilter')}
            value={fileId}
            onChange={(event) => setFilters({ ...filters, fileId: event.target.value })}
            className={`${inputLook} h-7 appearance-none truncate pr-7`}
          >
            <option value="">{t('list.allFiles')}</option>
            {design.files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute top-1.5 right-2 text-sub">
            <Icon of={ChevronDown} />
          </span>
        </div>
        {isFiltering({ ...filters, fileId }) && (
          <Button onClick={() => setFilters(NO_FILTERS)}>{t('list.clear')}</Button>
        )}
        <span role="status" className="ml-auto font-mono text-xs whitespace-nowrap text-sub">
          {t('list.shown', { shown: rows.length, total })}
        </span>
        <IconButton icon={Undo2} label={t('canvas.undo')} tipEnd disabled={past.length === 0} onClick={undo} />
        <IconButton icon={Redo2} label={t('canvas.redo')} tipEnd disabled={future.length === 0} onClick={redo} />
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <p className="text-sub">{t(total === 0 ? 'list.noFunctions' : 'list.noMatch')}</p>
          {total === 0 ? (
            <Button variant="primary" onClick={() => useStore.setState({ view: 'canvas' })}>
              {t('list.openCanvas')}
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setFilters(NO_FILTERS)}>
              {t('list.clear')}
            </Button>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <table className="w-full table-fixed border-separate border-spacing-0 text-left">
            <colgroup>
              {COLUMNS.map((c) => (
                <col key={c.key} style={{ width: c.width }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {COLUMNS.map(({ key, label }) => {
                  const active = sort.key === key;
                  return (
                    <th
                      key={key}
                      scope="col"
                      aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}
                      className="sticky top-0 z-10 border-b border-border bg-bg p-0 font-normal"
                    >
                      <button
                        type="button"
                        onClick={() => setSort({ key, descending: active && !sort.descending })}
                        className={`flex h-8 w-full items-center gap-1 px-4 text-xs hover:text-text ${active ? 'text-text' : 'text-sub'}`}
                      >
                        {t(label)}
                        {active && <Icon of={sort.descending ? ArrowDown : ArrowUp} />}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ fn, file }) => {
                const selected = selection.has(fn.id);
                const cell = `h-8 border-b px-4 ${selected ? 'border-accent bg-panel' : 'border-border group-hover:bg-panel'}`;
                return (
                  <tr key={fn.id} aria-selected={selected} onClick={() => select([fn.id])} className="group cursor-pointer">
                    <td className={`${cell} !px-2`}>
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-label={t('status.change', { status: t(`status.${fn.status}`) })}
                        onClick={(event) => {
                          event.stopPropagation();
                          const box = event.currentTarget.getBoundingClientRect();
                          setMenu({ x: box.left, y: box.bottom + 4, id: fn.id });
                        }}
                        className={`flex h-6 items-center gap-2 rounded-sm border border-transparent px-2 whitespace-nowrap hover:border-field-border ${statusColor(fn.status)}`}
                      >
                        <StatusIcon status={fn.status} />
                        {t(`status.${fn.status}`)}
                      </button>
                    </td>
                    <td className={cell}>
                      <button type="button" title={fn.name} className="block max-w-full truncate font-mono">
                        {fn.name}
                      </button>
                    </td>
                    <td className={cell}>
                      <span title={file.name} className="block truncate font-mono text-sub">
                        {file.name}
                      </span>
                    </td>
                    <td className={`${cell} font-mono text-xs whitespace-nowrap text-sub`}>
                      {formatDate(fn.updatedAt, i18n.language)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {menu && menuFunction && (
        <Menu label={t('status.label')} at={menu} onClose={closeMenu}>
          <StatusChoices
            current={menuFunction.status}
            onSelect={(status) => {
              closeMenu();
              commit((d) => updateFunction(d, menu.id, { status }));
            }}
          />
        </Menu>
      )}
    </main>
  );
}
