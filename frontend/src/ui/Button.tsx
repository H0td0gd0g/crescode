import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

export function Icon({ of: Glyph }: { of: LucideIcon }) {
  return <Glyph size={16} strokeWidth={1.5} aria-hidden className="shrink-0" />;
}

type ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'plain'; icon?: LucideIcon };

const base =
  'inline-flex h-7 items-center justify-center gap-1.5 rounded-sm px-2.5 whitespace-nowrap transition-colors disabled:opacity-50';

export function Button({ variant = 'plain', icon, className = '', children, ...rest }: ButtonProps) {
  const look =
    variant === 'primary'
      ? 'bg-button font-semibold text-on-button enabled:hover:bg-button-hover'
      : 'enabled:hover:bg-hover disabled:text-sub';
  return (
    <button type="button" className={`${base} ${look} ${className}`} {...rest}>
      {icon && <Icon of={icon} />}
      {children}
    </button>
  );
}

type IconButtonProps = Omit<ComponentProps<'button'>, 'aria-label'> & {
  icon: LucideIcon;
  label: string;
  /** Shorter tooltip, when the label has to name its target. */
  tip?: string;
  tipEnd?: boolean;
  /** Inside the canvas, where the next box would cover our own tooltip. */
  onCanvas?: boolean;
};

export function IconButton({ icon, label, tip = label, tipEnd, onCanvas, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={onCanvas ? undefined : tip}
      title={onCanvas ? tip : undefined}
      data-tip-end={tipEnd || undefined}
      className={`${base} w-7 !px-0 enabled:hover:bg-hover disabled:text-sub ${className}`}
      {...rest}
    >
      <Icon of={icon} />
    </button>
  );
}
