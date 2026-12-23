import { BaseEdge, useInternalNode, type Edge, type EdgeProps } from '@xyflow/react';
import { routeSteps, stepPath, type Point } from '../lib/stepPath';
import type { Call, FunctionItem } from '../lib/types';
import type { Strength } from './CallEdge';

/** `points`, `boxes` and `steps` belong to the file; places are relative to it. */
export type StepEdgeType = Edge<
  { points: Point[]; joins: boolean; boxes: FunctionItem[]; steps: Call[]; strength?: Strength },
  'next'
>;

export function StepEdge({ id, source, target, selected, data }: EdgeProps<StepEdgeType>) {
  const from = useInternalNode(source);
  const to = useInternalNode(target);
  if (!from || !to || !data) return null;
  const at = from.internals.positionAbsolute;
  const frame = { x: at.x - from.position.x, y: at.y - from.position.y };
  // The ends follow a drag in progress; the design still has their old places.
  const live = new Map([[source, from.position], [target, to.position]]);
  const moved = data.boxes.some((b) => live.has(b.id) && (live.get(b.id)!.x !== b.x || live.get(b.id)!.y !== b.y));
  const points = moved
    ? routeSteps(data.boxes.map((b) => ({ ...b, ...live.get(b.id) })), data.steps).get(id)!
    : data.points;
  const lit = data.strength === 'direct' || data.strength === 'further';
  return (
    <BaseEdge
      id={id}
      path={stepPath(points.map((p) => ({ x: p.x + frame.x, y: p.y + frame.y })), data.joins)}
      markerEnd={`url(#${selected || lit ? 'arrow-selected' : 'arrow-next'})`}
      className={data.strength && `${data.strength}-call`}
      interactionWidth={16}
    />
  );
}
