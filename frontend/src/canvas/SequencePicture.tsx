import { useTranslation } from 'react-i18next';
import { BRANCH_DROP, FILE_HEADER, FN_HEIGHT, FN_WIDTH, sizeOf } from '../lib/geometry';
import { routeSteps, stepPath } from '../lib/stepPath';
import type { FunctionItem } from '../lib/types';
import { openSequence } from './actions';

/** The APIs a function calls, in order, inside its box. They are edited after opening it. */
export function SequencePicture({ fn, faded }: { fn: FunctionItem; faded: boolean }) {
  const { t } = useTranslation();
  const { apis, steps } = fn.sequence;
  const { width, height } = sizeOf(fn);
  const routes = routeSteps(apis, steps);
  return (
    <div
      data-sequence
      title={t('sequence.openTip')}
      className="absolute inset-x-0 bottom-0 rounded-b-sm border-t border-border bg-frame"
      style={{ top: FILE_HEADER - 1 }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        openSequence(fn.id);
      }}
    >
      {/* Places are relative to the whole box, whose border is one pixel wide. */}
      <div className="absolute left-[-1px]" style={{ top: -FILE_HEADER - 1, width, height }}>
        <svg aria-hidden width={width} height={height} className={`absolute inset-0 fill-none stroke-text ${faded ? 'opacity-25' : ''}`} strokeWidth={2}>
          {steps.map((s) => (
            <path
              key={s.id}
              d={stepPath(routes.get(s.id)!, steps.some((o) => o.id !== s.id && o.targetId === s.targetId))}
              markerEnd="url(#arrow-next)"
            />
          ))}
        </svg>
        {apis.map((api) => (
          <div
            key={api.id}
            title={api.name}
            className="absolute flex items-center rounded-sm border border-border bg-panel px-3"
            style={{ left: api.x, top: api.y, width: FN_WIDTH, height: FN_HEIGHT }}
          >
            <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{api.name}</span>
            {steps.filter((s) => s.sourceId === api.id).length > 1 && (
              <div aria-hidden className={`branch-mark ${faded ? 'opacity-25' : ''}`} style={{ top: FN_HEIGHT - 1 + BRANCH_DROP }}>
                <span>{t('canvas.branch')}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
