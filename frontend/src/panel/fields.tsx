import { Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { rename } from '../lib/operations';
import { useStore } from '../store/design';
import { Button, IconButton } from '../ui/Button';

export const inputLook =
  'w-full min-w-0 rounded-sm border border-field-border bg-field px-2 text-text placeholder:text-sub';

type InputProps = Omit<ComponentProps<'input'>, 'onChange' | 'value'> & {
  value: string;
  onChange: (value: string) => void;
  mono?: boolean;
};

export function TextInput({ onChange, mono, className = '', ...rest }: InputProps) {
  return (
    <input
      maxLength={2000}
      spellCheck={!mono}
      onChange={(event) => onChange(event.target.value)}
      className={`${inputLook} h-7 ${mono ? 'font-mono text-xs' : ''} ${className}`}
      {...rest}
    />
  );
}

export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="border-b border-border px-4 py-3">
      <h3 className="mb-1.5 text-xs text-sub">{label}</h3>
      {children}
    </section>
  );
}

export function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="border-b border-border px-4 py-3">
      <label htmlFor={id} className="mb-1.5 block text-xs text-sub">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={20000}
        rows={2}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputLook} block max-h-64 min-h-[54px] resize-y py-1 field-sizing-content`}
      />
    </div>
  );
}

/** Names cannot be blank, so they are applied when the field is left. */
export function NameInput({ id, name, label }: { id: string; name: string; label: string }) {
  const commit = useStore((s) => s.commit);
  const [draft, setDraft] = useState(name);
  const cancelled = useRef(false);
  useEffect(() => setDraft(name), [id, name]);
  return (
    <TextInput
      mono
      aria-label={label}
      value={draft}
      maxLength={200}
      onChange={setDraft}
      onFocus={() => (cancelled.current = false)}
      onBlur={() => {
        if (cancelled.current || !draft.trim()) setDraft(name);
        else {
          commit((d) => rename(d, id, draft));
          setDraft(draft.trim());
        }
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') cancelled.current = true;
        if (event.key === 'Escape' || event.key === 'Enter') event.currentTarget.blur();
      }}
      className="!text-[13px]"
    />
  );
}

interface RowsProps<T extends { id: string }> {
  label: string;
  addLabel: string;
  removeLabel: string;
  items: T[];
  /** Typing within one row is one undo step, identified by `field`. */
  onChange: (items: T[], field?: string) => void;
  blank: () => T;
  aside?: ReactNode;
  children: (item: T, update: (patch: Partial<T>, field?: string) => void) => ReactNode;
}

/** An ordered list of small rows: parameters, APIs, checklist. */
export function Rows<T extends { id: string }>({ label, addLabel, removeLabel, items, onChange, blank, aside, children }: RowsProps<T>) {
  const list = useRef<HTMLUListElement>(null);
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    if (!added) return;
    list.current?.querySelector<HTMLElement>(`[data-row="${added}"] input:not([type=checkbox])`)?.focus();
    setAdded(null);
  }, [added]);

  const add = () => {
    const item = blank();
    onChange([...items, item]);
    setAdded(item.id);
  };

  return (
    <section aria-label={label} className="border-b border-border py-2">
      <div className="flex h-7 items-center gap-2 pr-2 pl-4">
        <h3 className="text-xs text-sub">{label}</h3>
        {aside}
        <Button icon={Plus} onClick={add} className="ml-auto !px-2 text-xs">
          {addLabel}
        </Button>
      </div>
      {items.length > 0 && (
        <ul ref={list} className="mt-1">
          {items.map((item) => (
            <li
              key={item.id}
              data-row={item.id}
              className="flex items-start gap-1 py-1 pr-2 pl-4"
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                if ((event.target as HTMLElement).matches('input:not([type=checkbox])')) add();
              }}
            >
              <div className="min-w-0 flex-1">
                {children(item, (patch, field) =>
                  onChange(
                    items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)),
                    field && `${item.id}:${field}`,
                  ),
                )}
              </div>
              <IconButton
                icon={X}
                label={removeLabel}
                tipEnd
                className="text-sub"
                onClick={() => onChange(items.filter((i) => i.id !== item.id))}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
