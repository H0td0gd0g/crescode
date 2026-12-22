import { Check, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { STATUSES, type Status } from '../lib/types';
import { Icon } from './Button';
import { statusColor, StatusIcon } from './StatusIcon';

interface MenuProps {
  label: string;
  at: { x: number; y: number };
  onClose: () => void;
  /** Clicks on the opener toggle the menu themselves. */
  opener?: HTMLElement | null;
  /** "dialog" is for something to read instead of choices. */
  role?: 'menu' | 'dialog';
  className?: string;
  children: ReactNode;
}

export function Menu({ label, at, onClose, opener, role = 'menu', className = '', children }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(at);

  useLayoutEffect(() => {
    const { offsetWidth, offsetHeight } = ref.current!;
    setPosition({
      x: Math.max(4, Math.min(at.x, window.innerWidth - offsetWidth - 4)),
      y: Math.max(4, Math.min(at.y, window.innerHeight - offsetHeight - 4)),
    });
    const first = ref.current!.querySelector<HTMLElement>('[role^=menuitem]') ?? ref.current!;
    first.focus({ preventScroll: true });
  }, [at.x, at.y]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !opener?.contains(target)) onClose();
    };
    // Capture: the canvas stops these events from bubbling.
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [onClose, opener]);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      onClose();
      opener?.focus();
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = [...ref.current!.querySelectorAll<HTMLElement>('[role^=menuitem]')];
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const index = items.indexOf(document.activeElement as HTMLElement) + step;
      items.at(index % items.length)?.focus();
    }
  };

  return (
    <div
      ref={ref}
      role={role}
      tabIndex={-1}
      aria-label={label}
      onKeyDown={onKeyDown}
      style={{ left: position.x, top: position.y }}
      className={`fixed z-30 min-w-44 rounded-md border border-field-border bg-panel py-1 focus-visible:outline-none ${className}`}
    >
      {children}
    </div>
  );
}

export function StatusChoices({ current, onSelect }: { current: Status; onSelect: (status: Status) => void }) {
  const { t } = useTranslation();
  return STATUSES.map((status) => (
    <button
      key={status}
      type="button"
      role="menuitemradio"
      aria-checked={status === current}
      onClick={() => onSelect(status)}
      className="group flex h-8 w-full items-center gap-2 px-3 text-left whitespace-nowrap focus-visible:outline-none"
    >
      <StatusIcon status={status} />
      {/* No hover background: status text keeps its contrast only on the panel color. */}
      <span className={`${statusColor(status)} group-hover:underline group-focus-visible:underline`}>
        {t(`status.${status}`)}
      </span>
      <span className="ml-auto w-4 text-accent">{status === current && <Icon of={Check} />}</span>
    </button>
  ));
}

export function MenuItem({ icon, onSelect, children }: { icon: LucideIcon; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className="flex h-8 w-full items-center gap-2 px-3 text-left whitespace-nowrap hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
    >
      <Icon of={icon} />
      {children}
    </button>
  );
}
