import { ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from '../panel/fields';
import { Icon, IconButton } from './Button';
import { useOutsideClick } from './useOutsideClick';

export interface ListItem {
  id: string;
  title: string;
  note?: string;
  fields: { key: string; label: string; value: string; onChange: (value: string) => void }[];
  rows: { label?: string; value: string }[];
}

function Item({ item }: { item: ListItem }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-9 w-full items-center gap-2 py-1.5 pr-5 pl-4 text-left transition-colors hover:bg-hover"
      >
        <span className={`transition-transform ${open ? 'rotate-90' : ''}`}>
          <Icon of={ChevronRight} />
        </span>
        <span className="min-w-0 flex-1 font-mono [overflow-wrap:anywhere]">{item.title}</span>
        {item.note && <span className="max-w-1/2 font-mono text-xs text-sub [overflow-wrap:anywhere]">{item.note}</span>}
      </button>
      {open && (
        <div className="space-y-2 pt-1 pr-5 pb-3 pl-10">
          {item.fields.map(({ key, label, value, onChange }) => (
            <label key={key} className="block">
              <span className="mb-1 block text-xs text-sub">{label}</span>
              <TextInput mono value={value} onChange={onChange} />
            </label>
          ))}
          {item.rows.map((row, index) => (
            <div key={index}>
              {row.label && <p className="text-xs text-sub">{row.label}</p>}
              <p className="font-mono text-xs whitespace-pre-line [overflow-wrap:anywhere]">{row.value}</p>
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

interface ListDialogProps {
  title: string;
  /** Buttons beside the title. */
  actions?: ReactNode;
  message?: string;
  items: ListItem[];
  onClose: () => void;
  onBlur?: () => void;
  /** Shown below the list. */
  children?: ReactNode;
}

/** A dialog with a list whose lines open. Its top stays in place, so opening a line moves nothing above it. */
export function ListDialog({ title, actions, message, items, onClose, onBlur, children }: ListDialogProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const outside = useOutsideClick(onClose);
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="list-title"
      {...outside}
      onBlur={onBlur}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => event.stopPropagation()}
      className="mx-auto mt-[12vh] mb-auto w-[560px] rounded-md border border-field-border bg-panel p-0 text-text backdrop:bg-scrim"
    >
      <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-border py-2 pr-3 pl-5">
        <h2 id="list-title" className="mr-auto text-[15px] font-semibold [overflow-wrap:anywhere]">
          {title}
        </h2>
        {actions}
        <IconButton icon={X} label={t('action.close')} tipEnd onClick={onClose} />
      </div>
      {message && <p className="px-5 py-3 whitespace-pre-line text-sub">{message}</p>}
      {items.length > 0 && (
        <ul className="max-h-[60vh] overflow-y-auto [scrollbar-gutter:stable]">
          {items.map((item) => (
            <Item key={item.id} item={item} />
          ))}
        </ul>
      )}
      {children}
    </dialog>
  );
}
