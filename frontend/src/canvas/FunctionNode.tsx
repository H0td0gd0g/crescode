import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import type { FunctionItem } from '../lib/types';
import { useIsMarked } from '../plugins/MarkSwitches';
import { StatusIcon } from '../ui/StatusIcon';
import { ItemName } from './ItemName';

/** Opens the status menu below the clicked icon. */
export const StatusMenuContext = createContext<(id: string, anchor: DOMRect) => void>(() => {});

/** Functions at the other end of the highlighted arrows. */
export const LinkedContext = createContext<ReadonlySet<string>>(new Set());

export type FunctionNodeType = Node<{ fn: FunctionItem }, 'function'>;

export function FunctionNode({ id, data, selected }: NodeProps<FunctionNodeType>) {
  const { t } = useTranslation();
  const openStatusMenu = useContext(StatusMenuContext);
  const marked = useIsMarked(id);
  const linked = useContext(LinkedContext).has(id);
  const status = t(`status.${data.fn.status}`);
  return (
    <div
      data-marked={marked || undefined}
      data-linked={linked || undefined}
      className={`function-box flex h-full items-center gap-1 rounded-sm border bg-panel pr-3 pl-2.5 transition-colors ${selected ? 'border-accent outline outline-accent' : linked ? 'border-accent' : marked ? 'border-text' : 'border-border'}`}
    >
      <Handle type="target" position={Position.Left} className="port" aria-label={t('canvas.portIn')} title={t('canvas.portIn')} />
      <button
        type="button"
        aria-haspopup="menu"
        aria-label={t('status.change', { status })}
        title={t('status.change', { status })}
        className="nodrag flex size-6 items-center justify-center rounded-sm hover:bg-hover"
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          openStatusMenu(id, event.currentTarget.getBoundingClientRect());
        }}
      >
        <StatusIcon status={data.fn.status} />
      </button>
      <ItemName id={id} name={data.fn.name} label={t('canvas.functionName')} />
      <Handle type="source" position={Position.Right} className="port" aria-label={t('canvas.portOut')} title={t('canvas.portOut')} />
    </div>
  );
}
