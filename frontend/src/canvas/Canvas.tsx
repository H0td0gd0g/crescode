import {
  Background,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useOnViewportChange,
  useReactFlow,
  type AriaLabelConfig,
  type OnConnectEnd,
  type OnNodesChange,
} from '@xyflow/react';
import { FilePlus2, Pencil, SquareFunction, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fileRect, FN_HEIGHT, FN_WIDTH, FILE_WIDTH, minFileSize } from '../lib/geometry';
import { dropFile, move, updateFunction } from '../lib/operations';
import { progress } from '../lib/progress';
import type { Design } from '../lib/types';
import { PANEL_WIDTH } from '../panel/Panel';
import { soleSelection, useStore } from '../store/design';
import { Button } from '../ui/Button';
import { Menu, MenuItem, StatusChoices } from '../ui/Menu';
import { addFile, addFunction, connect, remove } from './actions';
import { ArrowMarkers, CallEdge, type CallEdgeType } from './CallEdge';
import { FileNode, type FileNodeType } from './FileNode';
import { BoxMenuContext, FunctionNode, libraries, LinkedContext, type FunctionNodeType } from './FunctionNode';
import { Toolbar } from './Toolbar';

type CanvasNode = FileNodeType | FunctionNodeType;
type ContextMenu = { x: number; y: number; kind: 'pane' | 'file' | 'function' | 'call' | 'status' | 'libraries'; id: string };

const nodeTypes = { file: FileNode, function: FunctionNode };
const edgeTypes = { call: CallEdge };
const FIT = { padding: 0.12, maxZoom: 1, duration: 150 };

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
      data: { fn },
    }),
  );
  return [...files, ...functions];
}

function CanvasView() {
  const { t } = useTranslation();
  const flow = useReactFlow<CanvasNode, CallEdgeType>();
  const area = useRef<HTMLDivElement>(null);
  const { design, selection, select, commit, edit } = useStore();
  const projectId = useStore((s) => s.project?.id);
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

  // Selecting or pointing at a function or an arrow brings out what is connected to it.
  const active = useMemo(() => {
    const touching = (ids: Set<string>) =>
      design.calls.filter((c) => ids.has(c.id) || ids.has(c.sourceId) || ids.has(c.targetId));
    const chosen = touching(selection);
    return chosen.length || !hovered ? chosen : touching(new Set([hovered]));
  }, [design, selection, hovered]);
  const linked = useMemo(() => new Set(active.flatMap((c) => [c.sourceId, c.targetId])), [active]);

  const edges = useMemo(() => {
    const activeIds = new Set(active.map((c) => c.id));
    const functions = new Map(design.functions.map((f) => [f.id, f]));
    const frames = design.files.map((f) => ({ id: f.id, ...fileRect(f, design) }));
    const pairs = new Set(design.calls.map((c) => c.sourceId + c.targetId));
    return design.calls.map((c, index): CallEdgeType => {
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
          active: activeIds.has(c.id),
          dimmed: activeIds.size > 0 && !activeIds.has(c.id),
        },
      };
    });
  }, [design, selection, active, t]);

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

  const onConnectEnd: OnConnectEnd = (event, state) => {
    setConnecting(false);
    if (state.isValid || !state.fromNode) return;
    // Dropping anywhere on a box counts, not only on its port.
    const point = 'changedTouches' in event ? event.changedTouches[0] : event;
    const target = document
      .elementFromPoint(point.clientX, point.clientY)
      ?.closest('.react-flow__node-function')
      ?.getAttribute('data-id');
    const from = state.fromNode.id;
    if (!target || target === from) return;
    if (state.fromHandle?.type === 'target') connect(target, from);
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

  const aria = useMemo<Partial<AriaLabelConfig>>(
    () => ({
      'node.a11yDescription.default': t('canvas.nodeHelp'),
      'node.a11yDescription.keyboardDisabled': t('canvas.nodeHelp'),
      'edge.a11yDescription.default': t('canvas.edgeHelp'),
      'minimap.ariaLabel': t('canvas.minimap'),
    }),
    [t],
  );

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
        <LinkedContext value={linked}>
        <ReactFlow<CanvasNode, CallEdgeType>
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
          onConnectStart={() => setConnecting(true)}
          onConnect={({ source, target }) => connect(source, target)}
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
        {design.functions.length > 1 && design.calls.length === 0 && (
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
  return (
    <ReactFlowProvider>
      <CanvasView />
    </ReactFlowProvider>
  );
}
