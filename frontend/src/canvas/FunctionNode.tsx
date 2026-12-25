import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { ListOrdered, Package } from 'lucide-react';
import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { BRANCH_DROP, FN_HEIGHT, sizeOf } from '../lib/geometry';
import type { FunctionItem } from '../lib/types';
import { useIsMarked } from '../plugins/MarkSwitches';
import { useStore } from '../store/design';
import { IconButton } from '../ui/Button';
import { StatusIcon } from '../ui/StatusIcon';
import { openSequence } from './actions';
import { ItemName } from './ItemName';
import { SequencePicture } from './SequencePicture';

/** Opens the status menu or the list of libraries below the clicked icon. */
export const BoxMenuContext = createContext<(kind: 'status' | 'libraries', id: string, anchor: DOMRect) => void>(() => {});

/** Rows that were added but left blank do not count. */
export const libraries = (fn: FunctionItem) => fn.apis.filter((api) => api.name.trim());

/** Functions along the highlighted arrows. Empty when nothing is highlighted. */
export const LinkedContext = createContext<ReadonlySet<string>>(new Set());

/** The port at the bottom, for what runs next. */
export const NEXT = 'next';

export type FunctionNodeType = Node<{ fn: FunctionItem; nextCount: number }, 'function'>;

export function FunctionNode({ id, data, selected }: NodeProps<FunctionNodeType>) {
  const { t } = useTranslation();
  const openMenu = useContext(BoxMenuContext);
  const marked = useIsMarked(id);
  const win32 = useStore((s) => s.project?.kind === 'win32');
  const chain = useContext(LinkedContext);
  const linked = chain.has(id);
  const unrelated = chain.size > 0 && !linked && !selected;
  const calls = data.fn.sequence.apis.length > 0;
  const branches = data.nextCount > 1;
  const status = t(`status.${data.fn.status}`);
  return (
    <div
      data-marked={marked || undefined}
      data-linked={linked || undefined}
      className={`function-box relative h-full rounded-sm border bg-panel transition-colors ${selected ? 'border-accent outline outline-accent' : linked ? 'border-accent' : marked ? 'border-text' : 'border-border'} ${unrelated ? 'text-sub' : ''}`}
    >
      <Handle type="target" position={Position.Left} className="port" style={{ top: FN_HEIGHT / 2 - 1 }} aria-label={t('canvas.portIn')} title={t('canvas.portIn')} />
      <div className="flex items-center gap-1 pr-3 pl-2.5" style={{ height: FN_HEIGHT - 2 }}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-label={t('status.change', { status })}
        title={t('status.change', { status })}
        className="nodrag flex size-6 items-center justify-center rounded-sm hover:bg-hover"
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          openMenu('status', id, event.currentTarget.getBoundingClientRect());
        }}
      >
        <StatusIcon status={data.fn.status} />
      </button>
      <ItemName id={id} name={data.fn.name} label={t('canvas.functionName')} />
      {libraries(data.fn).length > 0 && (
        <IconButton
          icon={Package}
          label={t('canvas.libraries', { name: data.fn.name })}
          tip={t('panel.apis')}
          onCanvas
          aria-haspopup="dialog"
          className="nodrag text-sub"
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            openMenu('libraries', id, event.currentTarget.getBoundingClientRect());
          }}
        />
      )}
      {(win32 || calls) && (
        <IconButton
          icon={ListOrdered}
          label={t('sequence.openOf', { name: data.fn.name })}
          tip={t('sequence.open')}
          onCanvas
          className={`nodrag ${calls ? '' : 'text-sub'}`}
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            openSequence(id);
          }}
        />
      )}
      </div>
      {calls && <SequencePicture fn={data.fn} faded={unrelated} />}
      <Handle type="source" position={Position.Right} className="port" style={{ top: FN_HEIGHT / 2 - 1 }} aria-label={t('canvas.portOut')} title={t('canvas.portOut')} />
      {branches && (
        <div aria-hidden className={`branch-mark ${unrelated ? 'opacity-25' : ''} ${linked || selected ? 'text-accent' : ''}`} style={{ top: sizeOf(data.fn).height - 1 + BRANCH_DROP }}>
          <span>{t('canvas.branch')}</span>
        </div>
      )}
      <Handle id={NEXT} type="source" position={Position.Bottom} className="port next-port" aria-label={t('canvas.portNext')} title={t('canvas.portNext')} />
    </div>
  );
}
