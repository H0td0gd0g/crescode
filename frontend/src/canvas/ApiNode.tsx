import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BRANCH_DROP, FN_HEIGHT } from '../lib/geometry';
import { IconButton } from '../ui/Button';
import { addApi } from './actions';
import { NEXT } from './FunctionNode';
import { ItemName } from './ItemName';

export type FrameNodeType = Node<{ name: string }, 'frame'>;
export type ApiNodeType = Node<{ name: string; branches: boolean }, 'api'>;

/** The function that calls the APIs inside it. */
export function FrameNode({ id, data }: NodeProps<FrameNodeType>) {
  const { t } = useTranslation();
  return (
    <div className="h-full rounded-md border border-border bg-frame">
      <div className="flex h-9 items-center gap-2 border-b border-border pr-1 pl-3">
        <span title={data.name} className="min-w-0 flex-1 truncate font-mono text-[13px]">{data.name}</span>
        <IconButton icon={Plus} label={t('sequence.add')} onCanvas className="pointer-events-auto" onClick={() => addApi(id)} />
      </div>
    </div>
  );
}

export function ApiNode({ id, data, selected }: NodeProps<ApiNodeType>) {
  const { t } = useTranslation();
  return (
    <div className={`function-box relative flex h-full items-center rounded-sm border bg-panel px-3 transition-colors ${selected ? 'border-accent outline outline-accent' : 'border-border'}`}>
      {/* Arrows need an end here, but they are only drawn from the port below. */}
      <Handle type="target" position={Position.Top} isConnectable={false} className="invisible" />
      <ItemName id={id} name={data.name} label={t('sequence.name')} />
      {data.branches && (
        <div aria-hidden className={`branch-mark ${selected ? 'text-accent' : ''}`} style={{ top: FN_HEIGHT - 1 + BRANCH_DROP }}>
          <span>{t('canvas.branch')}</span>
        </div>
      )}
      <Handle id={NEXT} type="source" position={Position.Bottom} className="port next-port" aria-label={t('sequence.port')} title={t('sequence.port')} />
    </div>
  );
}
