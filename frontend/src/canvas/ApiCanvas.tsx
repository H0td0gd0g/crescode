import { Background, ReactFlow, ReactFlowProvider, useReactFlow, type OnConnectEnd, type OnNodesChange } from '@xyflow/react';
import { ArrowLeft, Pencil, Plus, Trash2, Workflow } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FN_HEIGHT, FN_WIDTH, freeSlot, sizeOf } from '../lib/geometry';
import { layOutFile } from '../lib/layout';
import { asDesign, editSequence } from '../lib/sequence';
import { routeSteps } from '../lib/stepPath';
import type { Design, FunctionItem } from '../lib/types';
import { useStore } from '../store/design';
import { Button, IconButton } from '../ui/Button';
import { Menu, MenuItem } from '../ui/Menu';
import { addApi, closeSequence, connectApis, remove } from './actions';
import { ApiNode, FrameNode, type ApiNodeType, type FrameNodeType } from './ApiNode';
import { ArrowMarkers } from './CallEdge';
import { NEXT } from './FunctionNode';
import { FIT, pointOf, useAria } from './shared';
import { StepEdge, type StepEdgeType } from './StepEdge';
import { Divider, HistoryButtons, ZoomButtons } from './Toolbar';

type SequenceNode = FrameNodeType | ApiNodeType;
type ContextMenu = { x: number; y: number; kind: 'pane' | 'api' | 'step'; id: string };

const nodeTypes = { frame: FrameNode, api: ApiNode };
const edgeTypes = { next: StepEdge };

function buildNodes(fn: FunctionItem, inside: Design, selection: Set<string>, label: (name: string) => string): SequenceNode[] {
  const [frame] = inside.files;
  const { width, height } = fn.sequence.apis.length ? sizeOf(fn) : frame;
  return [
    {
      id: frame.id,
      type: 'frame',
      position: { x: 0, y: 0 },
      width,
      height,
      zIndex: 0,
      draggable: false,
      selectable: false,
      focusable: false,
      data: { name: frame.name },
    },
    ...inside.functions.map(
      (api): ApiNodeType => ({
        id: api.id,
        type: 'api',
        parentId: frame.id,
        position: { x: api.x, y: api.y },
        width: FN_WIDTH,
        height: FN_HEIGHT,
        zIndex: 2,
        selected: selection.has(api.id),
        ariaLabel: label(api.name),
        data: { name: api.name, branches: inside.steps.filter((s) => s.sourceId === api.id).length > 1 },
      }),
    ),
  ];
}

/** The order in which one function calls Win32 APIs. */
function SequenceView({ fn }: { fn: FunctionItem }) {
  const { t } = useTranslation();
  const flow = useReactFlow<SequenceNode, StepEdgeType>();
  const area = useRef<HTMLDivElement>(null);
  const { selection, select, commit, edit } = useStore();
  const fileName = useStore((s) => s.design.files.find((f) => f.id === fn.fileId)?.name);
  const [nodes, setNodes] = useState<SequenceNode[]>([]);
  const [connecting, setConnecting] = useState(false);
  const [menu, setMenu] = useState<ContextMenu | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const inside = useMemo(() => asDesign(fn), [fn]);

  // The store holds finished edits; this local copy also follows a drag in progress.
  const sync = useCallback(() => {
    setNodes((current) => {
      const known = new Map(current.map((n) => [n.id, n]));
      return buildNodes(fn, inside, selection, (name) => t('sequence.aria', { name })).map((node) => {
        const old = known.get(node.id);
        if (!old) return node;
        const drag = old.dragging ? { position: old.position, dragging: true } : {};
        return { ...node, measured: old.measured, ...drag } as SequenceNode;
      });
    });
  }, [fn, inside, selection, t]);
  useLayoutEffect(sync, [sync]);

  const edges = useMemo(() => {
    const { functions: boxes, steps } = inside;
    const names = new Map(boxes.map((a) => [a.id, a.name]));
    const routes = routeSteps(boxes, steps);
    return steps.map(
      (s): StepEdgeType => ({
        id: s.id,
        type: 'next',
        source: s.sourceId,
        sourceHandle: NEXT,
        target: s.targetId,
        zIndex: 1,
        selected: selection.has(s.id),
        ariaLabel: t('canvas.nextAria', { source: names.get(s.sourceId)!, target: names.get(s.targetId)! }),
        data: {
          points: routes.get(s.id)!,
          joins: steps.some((o) => o.id !== s.id && o.targetId === s.targetId),
          boxes,
          steps,
        },
      }),
    );
  }, [inside, selection, t]);

  const onSelect = (changes: { id: string; selected: boolean }[]) => {
    if (changes.length === 0) return;
    const next = new Set(useStore.getState().selection);
    for (const c of changes) {
      if (c.selected) next.add(c.id);
      else next.delete(c.id);
    }
    select(next);
  };
  const onNodesChange: OnNodesChange<SequenceNode> = (changes) => {
    setNodes((current) => changes.applyTo(current));
    onSelect(changes.getByType('select'));
  };

  const fit = useCallback((duration = FIT.duration) => {
    // Waits for the nodes that the same click has just moved.
    requestAnimationFrame(() => requestAnimationFrame(() => void flow.fitView({ ...FIT, duration })));
  }, [flow]);
  useEffect(() => fit(0), [fit]);

  // A new API can land below the visible part.
  const fresh = useStore((s) => s.fresh);
  useEffect(() => {
    const api = inside.functions.find((a) => a.id === fresh);
    if (!api) return;
    const box = area.current!.getBoundingClientRect();
    const start = flow.flowToScreenPosition(api);
    const end = flow.flowToScreenPosition({ x: api.x + FN_WIDTH, y: api.y + FN_HEIGHT * 2 });
    if (start.x < box.left || start.y < box.top || end.x > box.right || end.y > box.bottom) fit();
    // Only when the API is created, not on every later edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);

  const startedAt = useRef({ x: 0, y: 0 });
  const onConnectEnd: OnConnectEnd = (event, state) => {
    setConnecting(false);
    if (!state.fromNode) return;
    const point = pointOf(event);
    const under = document.elementFromPoint(point.x, point.y);
    const target = under?.closest('.react-flow__node-api')?.getAttribute('data-id');
    const from = state.fromNode.id;
    if (target) {
      if (target !== from) connectApis(fn.id, from, target);
      return;
    }
    // Dropped on an empty spot: what is called next does not exist yet. A click or a slip of the mouse is not a drop.
    const isEmpty = under?.closest('.react-flow__pane, .react-flow__node-frame');
    if (isEmpty && Math.hypot(point.x - startedAt.current.x, point.y - startedAt.current.y) > 24) addApi(fn.id, from);
  };

  const openMenu = (event: { clientX: number; clientY: number; preventDefault: () => void }, kind: ContextMenu['kind'], id = '') => {
    event.preventDefault();
    if (id && !selection.has(id)) select([id]);
    setMenu({ x: event.clientX, y: event.clientY, kind, id });
  };
  const choose = (action: () => void) => () => {
    setMenu(null);
    action();
  };
  const addAfterSelected = () => {
    const [only, ...others] = inside.functions.filter((a) => selection.has(a.id));
    addApi(fn.id, others.length ? undefined : only?.id);
  };
  const aria = useAria();
  const isEmpty = inside.functions.length === 0;

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div role="toolbar" aria-label={t('canvas.toolbar')} className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-panel px-2">
        <Button icon={ArrowLeft} onClick={closeSequence}>{t('sequence.back')}</Button>
        <h2 title={`${fileName} / ${fn.name}`} className="max-w-[360px] min-w-0 truncate px-1 font-mono text-xs">
          <span className="text-sub">{fileName} / </span>
          {fn.name}
        </h2>
        <Divider />
        <Button icon={Plus} onClick={addAfterSelected}>{t('sequence.add')}</Button>
        <Divider />
        <HistoryButtons />
        <Divider />
        <Button
          icon={Workflow}
          disabled={isEmpty}
          onClick={() => {
            commit((d) => editSequence(d, fn.id, (all) => layOutFile(all, fn.id)));
            fit();
          }}
        >
          {t('canvas.arrange')}
        </Button>
        <IconButton icon={Trash2} label={t('canvas.deleteSelected')} disabled={selection.size === 0} onClick={() => remove(selection)} />
        <ZoomButtons onFit={() => fit()} />
      </div>
      <div
        ref={area}
        className={`relative min-h-0 flex-1 ${connecting ? 'connecting' : ''}`}
        onDoubleClick={(event) => {
          if ((event.target as HTMLElement).classList.contains('react-flow__pane')) addApi(fn.id);
        }}
      >
        <ArrowMarkers />
        <ReactFlow<SequenceNode, StepEdgeType>
          aria-label={t('sequence.canvas', { name: fn.name })}
          ariaLabelConfig={aria}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={(changes) => onSelect(changes.getByType('select'))}
          onNodeDragStop={(_, __, dragged) => {
            const to = new Map(dragged.map((n) => [n.id, n.position]));
            commit((d) => editSequence(d, fn.id, (all) => moveApis(all, to)));
            sync();
          }}
          onNodeDoubleClick={(_, node) => node.type === 'api' && edit(node.id)}
          onConnectStart={(event) => {
            startedAt.current = pointOf(event);
            setConnecting(true);
          }}
          onConnectEnd={onConnectEnd}
          onPaneContextMenu={(event) => openMenu(event, 'pane')}
          onNodeContextMenu={(event, node) => (node.type === 'api' ? openMenu(event, 'api', node.id) : openMenu(event, 'pane'))}
          onEdgeContextMenu={(event, edge) => openMenu(event, 'step', edge.id)}
          connectOnClick={false}
          deleteKeyCode={null}
          zIndexMode="manual"
          zoomOnDoubleClick={false}
          nodeDragThreshold={3}
          snapToGrid
          snapGrid={[4, 4]}
          minZoom={0.2}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} size={1.5} />
        </ReactFlow>
        <p className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit rounded-sm border border-border bg-panel px-3 py-1.5" hidden={inside.functions.length !== 1}>
          {t('sequence.hint')}
        </p>
        {isEmpty && (
          <div className="pointer-events-none absolute inset-x-0 bottom-1/4 flex flex-col items-center gap-3">
            <p className="text-sub">{t('sequence.empty')}</p>
            <Button variant="primary" icon={Plus} className="pointer-events-auto" onClick={() => addApi(fn.id)}>
              {t('sequence.add')}
            </Button>
          </div>
        )}
      </div>
      {menu && (
        <Menu label={t('canvas.toolbar')} at={menu} onClose={closeMenu}>
          {menu.kind !== 'step' && (
            <MenuItem icon={Plus} onSelect={choose(() => addApi(fn.id, menu.id || undefined))}>
              {t(menu.kind === 'api' ? 'sequence.addNext' : 'sequence.add')}
            </MenuItem>
          )}
          {menu.kind === 'api' && (
            <MenuItem icon={Pencil} onSelect={choose(() => edit(menu.id))}>{t('action.rename')}</MenuItem>
          )}
          {menu.kind !== 'pane' && (
            <MenuItem icon={Trash2} onSelect={choose(() => remove([menu.id]))}>{t('action.delete')}</MenuItem>
          )}
        </Menu>
      )}
    </main>
  );
}

/** Places dragged APIs where they were dropped. The frame grows with them. */
function moveApis(inside: Design, to: Map<string, { x: number; y: number }>): Design {
  let functions = inside.functions;
  for (const [id, wanted] of to) {
    const api = functions.find((a) => a.id === id);
    if (!api) continue;
    const slot = freeSlot(functions.filter((a) => a.id !== id), wanted);
    if (slot.x !== api.x || slot.y !== api.y) functions = functions.map((a) => (a.id === id ? { ...a, ...slot } : a));
  }
  return functions === inside.functions ? inside : { ...inside, functions };
}

export function ApiCanvas({ fn }: { fn: FunctionItem }) {
  return (
    <ReactFlowProvider>
      <SequenceView fn={fn} />
    </ReactFlowProvider>
  );
}
