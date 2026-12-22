import { NodeResizeControl, type Node, type NodeProps } from '@xyflow/react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { resizeFile } from '../lib/operations';
import { percentText, type Progress } from '../lib/progress';
import type { FileItem } from '../lib/types';
import { useStore } from '../store/design';
import { IconButton } from '../ui/Button';
import { addFunction } from './actions';
import { ItemName } from './ItemName';

export type FileNodeType = Node<
  { file: FileItem; min: { width: number; height: number }; dropTarget: boolean; progress: Progress },
  'file'
>;

export function FileNode({ id, data, selected }: NodeProps<FileNodeType>) {
  const { t } = useTranslation();
  const commit = useStore((s) => s.commit);
  const edge = selected || data.dropTarget ? 'border-accent' : 'border-border';
  return (
    <div className={`h-full rounded-md border bg-frame transition-colors ${edge}`}>
      <div className="flex h-9 items-center gap-2 border-b border-border pr-1 pl-3">
        <ItemName id={id} name={data.file.name} label={t('canvas.fileName')} />
        <span
          title={t('progress.count', { done: data.progress.done, total: data.progress.total })}
          className="font-mono text-xs text-sub"
        >
          {percentText(data.progress)}
        </span>
        <IconButton
          icon={Plus}
          label={t('canvas.addFunction')}
          onCanvas
          className="nodrag"
          onClick={() => addFunction(id)}
          onDoubleClick={(event) => event.stopPropagation()}
        />
      </div>
      <NodeResizeControl
        className="file-resize nodrag"
        position="bottom-right"
        minWidth={data.min.width}
        minHeight={data.min.height}
        onResizeEnd={(_, size) =>
          commit((d) => resizeFile(d, id, Math.round(size.width), Math.round(size.height)))
        }
      />
    </div>
  );
}
