import {
  Background,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useOnViewportChange,
  useReactFlow,
  type OnConnectEnd,
  type OnNodesChange,
} from '@xyflow/react';
import { FilePlus2, ListOrdered, Pencil, SquareFunction, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { findChain } from '../lib/chain';
import { fileRect, FN_HEIGHT, FN_WIDTH, FILE_WIDTH, minFileSize } from '../lib/geometry';
import { dropFile, move, updateFunction } from '../lib/operations';
import { progress } from '../lib/progress';
import { routeSteps } from '../lib/stepPath';
import type { Design } from '../lib/types';
import { PANEL_WIDTH } from '../panel/Panel';
import { soleSelection, useStore } from '../store/design';
import { Button } from '../ui/Button';
import { Menu, MenuItem, StatusChoices } from '../ui/Menu';
import { addFile, addFunction, addNext, connect, connectNext, openSequence, remove } from './actions';
import { ApiCanvas } from './ApiCanvas';
import { ArrowMarkers, CallEdge, type CallEdgeType } from './CallEdge';
import { StepEdge, type StepEdgeType } from './StepEdge';
import { FileNode, type FileNodeType } from './FileNode';
import { BoxMenuContext, FunctionNode, libraries, LinkedContext, NEXT, type FunctionNodeType } from './FunctionNode';
import { FIT, pointOf, useAria } from './shared';
import { Toolbar } from './Toolbar';

type CanvasNode = FileNodeType | FunctionNodeType;
type CanvasEdge = CallEdgeType | StepEdgeType;
type ContextMenu = { x: number; y: number; kind: 'pane' | 'file' | 'function' | 'call' | 'status' | 'libraries'; id: string };

const nodeTypes = { file: FileNode, function: FunctionNode };
const edgeTypes = { call: CallEdge, next: StepEdge };

function buildNodes(design: Design, selection: Set<string>, t: ReturnType<typeof useTranslation>['t']): CanvasNode[] {
  const files = design.files.map((file): FileNodeType => {
    const { x, y, width, height } = fileRect(file, design);
    const functions = design.functions.filter((f) => f.fileId === file.id);
    return {
      id: file.id,
      type: 'file',
      position: { x, y },
      width,
      height,
      zIndex: 0,
      selected: selection.has(file.id),
      ariaLabel: t('canvas.fileAria', { name: file.name }),
      data: {
        file,
        min: minFileSize(functions),
        progress: progress(functions),
        dropTarget: false,
      },
    };
  });
  const functions = design.functions.map(
    (fn): FunctionNodeType => ({
      id: fn.id,
      type: 'function',
      parentId: fn.fileId,
      position: { x: fn.x, y: fn.y },
      width: FN_WIDTH,
      height: FN_HEIGHT,
      zIndex: 2,
      selected: selection.has(fn.id),
      ariaLabel: t('canvas.functionAria', { name: fn.name }),
      data: { fn, nextCount: design.steps.filter((s) => s.sourceId === fn.id).length },
    }),
  );
  return [...files, ...functions];
}

function CanvasView() {
  const { t } = useTranslation();
  const flow = useReactFlow<CanvasNode, CanvasEdge>();
  const area = useRef<HTMLDivElement>(null);
  const { design, selection, select, commit, edit } = useStore();
  const projectId = useStore((s) => s.project?.id);
  const win32 = useStore((s) => s.project?.kind === 'win32');
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [connecting, setConnecting] = useState(false);
  const [menu, setMenu] = useState<ContextMenu | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  // The store holds finished edits; this local copy also follows a drag in progress.
  const sync = useCallback(() => {
    setNodes((current) => {
      const known = new Map(current.map((n) => [n.id, n]));
      return buildNodes(design, selection, t).map((node) => {
        const old = known.get(node.id);
        if (!old) return node;
        const drag = old.dragging ? { position: old.position, dragging: true } : {};
        return { ...node, measured: old.measured, ...drag } as CanvasNode;
      });
    });
  }, [design, selection, t]);
  useLayoutEffect(sync, [sync]);

  // Selecting or pointing at a function or an arrow brings out everything connected to it, however far.
  const chain = useMemo(() => {
    // Calls and steps are followed apart: what a later step calls is not part of this function's calls.
    const find = (ids: Set<string>) => {
      const [calls, steps] = [design.calls, design.steps].map((arrows) => findChain(arrows, ids));
      return {
        direct: new Set([...calls.direct, ...steps.direct]),
        further: new Set([...calls.further, ...steps.further]),
        functions: new Set([...calls.functions, ...steps.functions]),
      };
    };
    const chosen = find(selection);
    return chosen.direct.size || !hovered ? chosen : find(new Set([hovered]));
  }, [design.calls, design.steps, selection, hovered]);

  const edges = useMemo(() => {
    const functions = new Map(design.functions.map((f) => [f.id, f]));
    const frames = design.files.map((f) => ({ id: f.id, ...fileRect(f, design) }));
    const pairs = new Set(design.calls.map((c) => c.sourceId + c.targetId));
    const strength = (id: string) =>
      chain.direct.has(id) ? 'direct' : chain.further.has(id) ? 'further' : chain.direct.size ? 'dimmed' : undefined;
    const flows = new Map(
      design.files.map((file) => {
        const boxes = design.functions.filter((f) => f.fileId === file.id);
        const inside = design.steps.filter((s) => functions.get(s.sourceId)?.fileId === file.id);
        return [file.id, { boxes, steps: inside, routes: routeSteps(boxes, inside) }];
      }),
    );
    const steps = design.steps.map((s): StepEdgeType => {
      const source = functions.get(s.sourceId)!;
      const flow = flows.get(source.fileId)!;
      return {
        id: s.id,
        type: 'next',
        source: s.sourceId,
        sourceHandle: NEXT,
        target: s.targetId,
        zIndex: 1,
        selected: selection.has(s.id),
        ariaLabel: t('canvas.nextAria', { source: source.name, target: functions.get(s.targetId)!.name }),
        data: {
          points: flow.routes.get(s.id)!,
          joins: flow.steps.some((o) => o.id !== s.id && o.targetId === s.targetId),
          boxes: flow.boxes,
          steps: flow.steps,
          strength: strength(s.id),
        },
      };
    });
    const calls = design.calls.map((c, index): CallEdgeType => {
      const source = functions.get(c.sourceId)!;
      const target = functions.get(c.targetId)!;
      const mutual = c.sourceId !== c.targetId && pairs.has(c.targetId + c.sourceId);
      return {
        id: c.id,
        type: 'call',
        source: c.sourceId,
        target: c.targetId,
        zIndex: 1,
        selected: selection.has(c.id),
        ariaLabel: t('canvas.callAria', {
          source: source.name,
          target: target.name,
        }),
        data: {
          shift: mutual ? (c.sourceId < c.targetId ? 6 : -6) : 0,
          lane: index % 5,
          obstacles: frames.filter((f) => f.id !== source.fileId && f.id !== target.fileId),
          strength: strength(c.id),
        },
      };
    });
    return [...calls, ...steps];
  }, [design, selection, chain, t]);

  const onSelect = (changes: { id: string; selected: boolean }[]) => {
    if (changes.length === 0) return;
    const next = new Set(useStore.getState().selection);
    for (const c of changes) {
      if (c.selected) next.add(c.id);
      else next.delete(c.id);
    }
    select(next);
  };
  const onNodesChange: OnNodesChange<CanvasNode> = (changes) => {
    setNodes((current) => changes.applyTo(current));
    onSelect(changes.getByType('select'));
  };

  const fit = useCallback((duration = FIT.duration) => {
    // Waits for the nodes that the same click has just moved.
    requestAnimationFrame(() => requestAnimationFrame(() => void flow.fitView({ ...FIT, duration })));
  }, [flow]);
  useEffect(() => {
    if (useStore.getState().design.files.length) fit(0);
    else void flow.setViewport({ x: 0, y: 0, zoom: 1 });
  }, [projectId, fit, flow]);

  const addFileAtCenter = useCallback(() => {
    const box = area.current!.getBoundingClientRect();
    const center = flow.screenToFlowPosition({
      x: box.left + box.width / 2,
      y: box.top + box.height / 3,
    });
    addFile({ x: center.x - FILE_WIDTH / 2, y: center.y });
  }, [flow]);

  // A new file can land outside the view when the center is taken.
  const fresh = useStore((s) => s.fresh);
  useEffect(() => {
    const file = design.files.find((f) => f.id === fresh);
    if (!file) return;
    const box = area.current!.getBoundingClientRect();
    const rect = fileRect(file, design);
    const start = flow.flowToScreenPosition(rect);
    const end = flow.flowToScreenPosition({ x: rect.x + rect.width, y: rect.y + rect.height });
    if (start.x < box.left || start.y < box.top || end.x > box.right || end.y > box.bottom) fit();
    // Only when the file is created, not on every later edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);

  // The panel takes space from the canvas, so it must not slide under a drag or a double click.
  const soleId = useStore((s) => soleSelection(s)?.id);
  const dragging = nodes.some((n) => n.dragging);
  useEffect(() => {
    if (!soleId) {
      useStore.setState({ panel: false });
      return;
    }
    if (dragging) return;
    // Following a link in the panel can lead to a function outside the view.
    const { design: now } = useStore.getState();
    const chosen = now.functions.find((f) => f.id === soleId);
    const home = now.files.find((f) => f.id === chosen?.fileId);
    if (chosen && home) {
      const x = home.x + chosen.x + FN_WIDTH / 2;
      const y = home.y + chosen.y + FN_HEIGHT / 2;
      const at = flow.flowToScreenPosition({ x, y });
      const view = area.current!.getBoundingClientRect();
      if (at.x < view.left || at.x > view.right || at.y < view.top || at.y > view.bottom) {
        void flow.setCenter(x, y, { zoom: flow.getZoom(), duration: 0 });
      }
    }
    // Read from the store each time: a finished drag commits its position after this effect runs.
    const right = () => {
      const { design: latest } = useStore.getState();
      const fn = latest.functions.find((f) => f.id === soleId);
      const parent = latest.files.find((f) => f.id === (fn?.fileId ?? soleId));
      if (!parent) return 0;
      const x = fn ? parent.x + fn.x + FN_WIDTH : parent.x + fileRect(parent, latest).width;
      return flow.flowToScreenPosition({ x, y: 0 }).x + 16;
    };
    const wasOpen = useStore.getState().panel;
    const edge = area.current!.getBoundingClientRect().right - (wasOpen ? 0 : PANEL_WIDTH);
    const covered = right() > edge;
    const timer = window.setTimeout(
      () => {
        useStore.setState({ panel: true });
        const hidden = right() - edge;
        const { x, y, zoom } = flow.getViewport();
        if (hidden > 0) void flow.setViewport({ x: x - hidden, y, zoom }, { duration: 150 });
      },
      covered ? 300 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [soleId, dragging, flow]);

  const boxMenuAt = useRef({ x: 0, y: 0 });
  const openBoxMenu = useCallback(
    (kind: 'status' | 'libraries', id: string, anchor: DOMRect) => {
      const at = { x: anchor.left, y: anchor.bottom + 4 };
      boxMenuAt.current = flow.screenToFlowPosition(at, { snapToGrid: false });
      setMenu({ ...at, kind, id });
      if (kind === 'libraries') select([id]); // the panel is where they are edited
    },
    [flow, select],
  );
  // Opening the panel can move the canvas. The menu then stays below its box.
  useOnViewportChange({
    onChange: ({ x, y, zoom }) => {
      const at = boxMenuAt.current;
      const view = area.current!.getBoundingClientRect();
      setMenu((open) =>
        open?.kind === 'status' || open?.kind === 'libraries'
          ? { ...open, x: view.left + at.x * zoom + x, y: view.top + at.y * zoom + y }
          : open,
      );
    },
  });
  const panel = useStore((s) => s.panel);
  const showsLibraries = menu?.kind === 'libraries' && menu.id;
  useEffect(() => {
    if (!panel || !showsLibraries) return;
    document.querySelector(`[data-panel] section[aria-label="${t('panel.apis')}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [panel, showsLibraries, t]);
  const menuFunction = menu && design.functions.find((f) => f.id === menu.id);

  const setDropTarget = (id?: string) =>
    setNodes((current) =>
      current.map((n) =>
        n.type === 'file' && n.data.dropTarget !== (n.id === id)
          ? { ...n, data: { ...n.data, dropTarget: n.id === id } }
          : n,
      ),
    );

  const startedAt = useRef<{ handle: string | null; x: number; y: number } | null>(null);
  const onConnectEnd: OnConnectEnd = (event, state) => {
    setConnecting(false);
    if (state.isValid || !state.fromNode) return;
    // Dropping anywhere on a box counts, not only on its port.
    const point = pointOf(event);
    const under = document.elementFromPoint(point.x, point.y);
    const target = under?.closest('.react-flow__node-function')?.getAttribute('data-id');
    const from = state.fromNode.id;
    if (!target && state.fromHandle?.id === NEXT) {
      // Dropped on an empty spot: what runs next does not exist yet. A click or a slip of the mouse is not a drop.
      const start = startedAt.current!;
      const file = under?.closest('.react-flow__node-file')?.getAttribute('data-id');
      const isEmpty = under?.closest('.react-flow__pane') || file === design.functions.find((f) => f.id === from)?.fileId;
      if (isEmpty && Math.hypot(point.x - start.x, point.y - start.y) > 24) addNext(from);
      return;
    }
    if (!target || target === from) return;
    if (state.fromHandle?.id === NEXT) connectNext(from, target);
    else if (state.fromHandle?.type === 'target') connect(target, from);
    else connect(from, target);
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

  const aria = useAria();

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Toolbar onAddFile={addFileAtCenter} onFit={() => fit()} />
      <div
        ref={area}
        className={`relative min-h-0 flex-1 ${connecting ? 'connecting' : ''}`}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).classList.contains('react-flow__pane')) return;
          addFile(flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }));
        }}
      >
        <ArrowMarkers />
        <BoxMenuContext value={openBoxMenu}>
        <LinkedContext value={chain.functions}>
        <ReactFlow<CanvasNode, CanvasEdge>
          aria-label={t('canvas.label')}
          ariaLabelConfig={aria}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={(changes) => onSelect(changes.getByType('select'))}
          onNodeDrag={(_, node) => {
            if (node.type !== 'function') return;
            const fn = design.functions.find((f) => f.id === node.id);
            setDropTarget(fn && dropFile(design, fn, node.position)?.id);
          }}
          onNodeDragStop={(_, __, dragged) => {
            commit((d) => move(d, new Map(dragged.map((n) => [n.id, n.position]))));
            sync(); // puts back anything that was dropped outside a file
          }}
          onNodeMouseEnter={(_, node) => setHovered(node.type === 'function' ? node.id : null)}
          onNodeMouseLeave={() => setHovered(null)}
          onEdgeMouseEnter={(_, edge) => setHovered(edge.id)}
          onEdgeMouseLeave={() => setHovered(null)}
          onNodeDoubleClick={(_, node) => edit(node.id)}
          onConnectStart={(event, { handleId }) => {
            startedAt.current = { handle: handleId, ...pointOf(event) };
            setConnecting(true);
          }}
          onConnect={({ source, target }) => (startedAt.current?.handle === NEXT ? connectNext : connect)(source, target)}
          onConnectEnd={onConnectEnd}
          onPaneContextMenu={(event) => openMenu(event, 'pane')}
          onNodeContextMenu={(event, node) => openMenu(event, node.type, node.id)}
          onEdgeContextMenu={(event, edge) => openMenu(event, 'call', edge.id)}
          connectionRadius={24}
          connectOnClick={false}
          deleteKeyCode={null}
          disableKeyboardA11y={false}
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
          <MiniMap<CanvasNode>
            pannable
            zoomable
            nodeBorderRadius={0}
            nodeClassName={(node) => node.type === 'file' ? 'minimap-file' : `minimap-${node.data.fn.status}`}
            style={{ width: 176, height: 120 }}
          />
        </ReactFlow>
        </LinkedContext>
        </BoxMenuContext>
        {design.functions.length > 1 && design.calls.length === 0 && design.steps.length === 0 && (
          <p className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit rounded-sm border border-border bg-panel px-3 py-1.5">
            {t('canvas.connectHint')}
          </p>
        )}
        {design.files.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3">
            <p className="text-sub">{t('canvas.empty')}</p>
            <Button variant="primary" icon={FilePlus2} className="pointer-events-auto" onClick={addFileAtCenter}>
              {t('canvas.addFile')}
            </Button>
          </div>
        )}
      </div>

      {menu?.kind === 'libraries' && menuFunction && (
        <Menu role="dialog" label={t('canvas.libraries', { name: menuFunction.name })} at={menu} onClose={closeMenu} className="max-w-80">
          <p className="px-3 text-xs text-sub">{t('panel.apis')}</p>
          <ul className="max-h-60 overflow-y-auto px-3 py-1 font-mono [overflow-wrap:anywhere]">
            {libraries(menuFunction).map((api) => (
              <li key={api.id} className="py-0.5">
                {api.name} {api.version && <span className="ml-1 text-xs text-sub">{api.version}</span>}
              </li>
            ))}
          </ul>
        </Menu>
      )}
      {menu && menu.kind !== 'libraries' && (
        <Menu label={t(menu.kind === 'status' ? 'status.label' : 'canvas.toolbar')} at={menu} onClose={closeMenu}>
          {(menu.kind === 'status' || menu.kind === 'function') &&
            menuFunction && (
            <StatusChoices
              current={menuFunction.status}
              onSelect={(status) => {
                setMenu(null);
                commit((d) => updateFunction(d, menu.id, { status }));
              }}
            />
          )}
          {menu.kind === 'function' && <div className="my-1 border-t border-border" />}
          {menu.kind === 'pane' && (
            <MenuItem icon={FilePlus2} onSelect={choose(() => addFile(flow.screenToFlowPosition(menu)))}>
              {t('canvas.addFile')}
            </MenuItem>
          )}
          {menu.kind === 'file' && (
            <MenuItem icon={SquareFunction} onSelect={choose(() => addFunction(menu.id))}>
              {t('canvas.addFunction')}
            </MenuItem>
          )}
          {menu.kind === 'function' && win32 && (
            <MenuItem icon={ListOrdered} onSelect={choose(() => openSequence(menu.id))}>
              {t('sequence.open')}
            </MenuItem>
          )}
          {(menu.kind === 'file' || menu.kind === 'function') && (
            <MenuItem icon={Pencil} onSelect={choose(() => edit(menu.id))}>
              {t('action.rename')}
            </MenuItem>
          )}
          {menu.kind !== 'pane' && menu.kind !== 'status' && (
            <MenuItem icon={Trash2} onSelect={choose(() => remove([menu.id]))}>
              {t('action.delete')}
            </MenuItem>
          )}
        </Menu>
      )}
    </main>
  );
}

export function Canvas() {
  // Undo can take away the function that is open.
  const fn = useStore((s) => s.design.functions.find((f) => f.id === s.inside));
  if (fn) return <ApiCanvas key={fn.id} fn={fn} />;
  return (
    <ReactFlowProvider>
      <CanvasView />
    </ReactFlowProvider>
  );
}
