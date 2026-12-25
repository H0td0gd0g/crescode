import { BaseEdge, useInternalNode, type Edge, type EdgeProps } from '@xyflow/react';
import { callPath, type Rect } from '../lib/callPath';
import { FN_HEIGHT, FN_WIDTH } from '../lib/geometry';

export type Strength = 'direct' | 'further' | 'dimmed';

export type CallEdgeType = Edge<
  { shift: number; lane: number; obstacles: Rect[]; strength?: Strength },
  'call'
>;

export function CallEdge({ id, source, target, selected, data }: EdgeProps<CallEdgeType>) {
  const from = useInternalNode(source);
  const to = useInternalNode(target);
  if (!from || !to || !data) return null;
  const lit = data.strength === 'direct' || data.strength === 'further';
  const rect = (node: typeof from) => ({
    ...node.internals.positionAbsolute,
    width: node.measured.width ?? FN_WIDTH,
    height: FN_HEIGHT, // arrows end at the name, above the APIs
  });
  return (
    <BaseEdge
      id={id}
      path={callPath(rect(from), rect(to), { self: source === target, ...data })}
      markerEnd={`url(#${selected || lit ? 'arrow-selected' : 'arrow'})`}
      className={data.strength && `${data.strength}-call`}
      interactionWidth={16}
    />
  );
}

export function ArrowMarkers() {
  return (
    <svg aria-hidden className="absolute size-0">
      <defs>
        {(['arrow', 'arrow-next', 'arrow-selected'] as const).map((id) => (
          <marker key={id} id={id} viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M0 0 8 4 0 8z" className={{ arrow: 'fill-(--arrow)', 'arrow-next': 'fill-text', 'arrow-selected': 'fill-accent' }[id]} />
          </marker>
        ))}
      </defs>
    </svg>
  );
}
