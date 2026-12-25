import { useReactFlow, useViewport } from '@xyflow/react';
import { FilePlus2, Maximize, Minus, Package, Plus, Redo2, SquareFunction, Trash2, Undo2, Workflow } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { arrange } from '../lib/layout';
import { MarkSwitches } from '../plugins/MarkSwitches';
import { useStore } from '../store/design';
import { Button, IconButton } from '../ui/Button';
import { addFunction, remove, targetFile } from './actions';
import { LibrariesDialog } from './LibrariesDialog';

export const Divider = () => <span className="mx-1 h-4 w-px bg-border" />;

export function HistoryButtons() {
  const { t } = useTranslation();
  const { past, future, undo, redo } = useStore();
  return (
    <>
      <IconButton icon={Undo2} label={t('canvas.undo')} disabled={past.length === 0} onClick={undo} />
      <IconButton icon={Redo2} label={t('canvas.redo')} disabled={future.length === 0} onClick={redo} />
    </>
  );
}

export function ZoomButtons({ onFit }: { onFit: () => void }) {
  const { t } = useTranslation();
  const flow = useReactFlow();
  const { zoom } = useViewport();
  return (
    <div className="ml-auto flex items-center gap-1">
      <IconButton icon={Maximize} label={t('canvas.fit')} tipEnd onClick={onFit} />
      <Divider />
      <IconButton icon={Minus} label={t('canvas.zoomOut')} tipEnd onClick={() => void flow.zoomOut()} />
      <button
        type="button"
        data-tip={t('canvas.zoomReset')}
        data-tip-end
        aria-label={t('canvas.zoomReset')}
        onClick={() => void flow.zoomTo(1)}
        className="h-7 w-12 rounded-sm text-center font-mono text-xs hover:bg-hover"
      >
        {Math.round(zoom * 100)}%
      </button>
      <IconButton icon={Plus} label={t('canvas.zoomIn')} tipEnd onClick={() => void flow.zoomIn()} />
    </div>
  );
}

export function Toolbar({ onAddFile, onFit }: { onAddFile: () => void; onFit: () => void }) {
  const { t } = useTranslation();
  const { selection, design, commit } = useStore();
  const file = targetFile();
  const [showLibraries, setShowLibraries] = useState(false);

  return (
    <div role="toolbar" aria-label={t('canvas.toolbar')} className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-panel px-2">
      <Button icon={FilePlus2} onClick={onAddFile}>
        {t('canvas.addFile')}
      </Button>
      <span data-tip={file ? undefined : t('canvas.addFunctionHint')}>
        <Button icon={SquareFunction} disabled={!file} onClick={() => file && addFunction(file)}>
          {t('canvas.addFunction')}
        </Button>
      </span>
      <Divider />
      <HistoryButtons />
      <Divider />
      <Button
        icon={Workflow}
        disabled={design.files.length === 0}
        onClick={() => {
          commit(arrange);
          onFit();
        }}
      >
        {t('canvas.arrange')}
      </Button>
      <IconButton icon={Trash2} label={t('canvas.deleteSelected')} disabled={selection.size === 0} onClick={() => remove(selection)} />
      <Divider />
      <Button icon={Package} onClick={() => setShowLibraries(true)}>
        {t('libraries.title')}
      </Button>
      {showLibraries && <LibrariesDialog onClose={() => setShowLibraries(false)} />}
      <MarkSwitches />
      <ZoomButtons onFit={onFit} />
    </div>
  );
}
