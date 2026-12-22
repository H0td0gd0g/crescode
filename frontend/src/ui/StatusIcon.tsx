import { Circle, CircleCheck, CirclePause, Contrast, type LucideIcon } from 'lucide-react';
import type { Status } from '../lib/types';
import { Icon } from './Button';

const LOOK: Record<Status, { icon: LucideIcon; color: string }> = {
  todo: { icon: Circle, color: 'text-todo' },
  in_progress: { icon: Contrast, color: 'text-in-progress' },
  done: { icon: CircleCheck, color: 'text-done' },
  on_hold: { icon: CirclePause, color: 'text-on-hold' },
};

export const statusColor = (status: Status) => LOOK[status].color;

export function StatusIcon({ status }: { status: Status }) {
  return (
    <span className={`shrink-0 ${LOOK[status].color}`}>
      <Icon of={LOOK[status].icon} />
    </span>
  );
}
