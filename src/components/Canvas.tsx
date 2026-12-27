import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background, BackgroundVariant, BaseEdge, Controls, EdgeLabelRenderer, getBezierPath, getSmoothStepPath, Handle, MarkerType, MiniMap,
  Position, ReactFlow, useNodesInitialized, useReactFlow, useUpdateNodeInternals, type Edge, type EdgeProps, type Node, type NodeProps,
} from '@xyflow/react';
import { Copy, FastForward, Plus, Trash2, X } from 'lucide-react';
import type { NodeData, NodeKind, NodeRun } from '../../shared/types.ts';
import { edgeTaken } from '../../shared/graph.ts';
import { STAGES } from '../../shared/stages.ts';
import { addNode, connect, disconnect, duplicate, move, moveStart, patch, reconnect, remove, select, toggleSkip, useStore } from '../store.ts';
import { openStage } from '../stages/StageScreen.tsx';
import { iconOf, StageIcon } from './icons.tsx';

type RFNode = Node<NodeData>;
const WAIT = { input: 'needs input', question: 'needs reply', approval: 'needs approval', phase: 'needs approval' };
export function statusOf(run?: NodeRun, skip?: boolean): { cls: string; label: string } {
  const s = run?.status ?? 'idle';
  if (skip && (s === 'idle' || s === 'skipped')) return { cls: 'skipped', label: 'skipped' };
  return { cls: s, label: s === 'waiting' ? WAIT[run!.waitReason!] : s === 'bypassed' ? 'not taken' : s };
}
export function Pill({ run, skip }: { run?: NodeRun; skip?: boolean }) {
  const s = statusOf(run, skip);
  return <span className={`pill ${s.cls}`}>{s.label}</span>;
}

const StageNode = memo(({ id, type, data, selected }: NodeProps<RFNode>) => {
  const run = useStore((s) => s.run?.nodes[id]);
  const update = useUpdateNodeInternals();
  const { flip, cases } = data;
  const handles = `${flip}${cases?.map((c) => c.id)}`;
  useEffect(() => update(id), [handles, id, update]);
  const kind = type as NodeKind;
  if (kind === 'note') return (
    <div className={`note ${selected ? 'selected' : ''}`}>
      <strong>{data.title}</strong><p>{data.description}</p>
    </div>
  );
  const stop = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); f(); };
  return (
    <div className={`node ${kind} ${statusOf(run, data.skip).cls} ${selected ? 'selected' : ''}`}>
      {kind !== 'start' && <Handle id="in" type="target" position={flip ? Position.Right : Position.Left} />}
      <div className="node-head">
        <StageIcon name={iconOf({ type: kind, data })} />
        <span className="node-title" title={data.title}>{data.title}</span>
        <Pill run={run} skip={data.skip} />
      </div>
      {kind === 'agent' && <div className="node-sub" title={data.description}>{data.description}</div>}
      {kind === 'branch' && (
        <div className="cases">
          {[...(cases ?? []), { id: 'else', label: 'Else' }].map((c) => (
            <div key={c.id} className={`case ${run?.chosen === c.id ? 'chosen' : ''}`}>{c.label}<Handle id={c.id} type="source" position={Position.Right} /></div>
          ))}
        </div>
      )}
      {(kind === 'start' || kind === 'agent') && <Handle id="out" type="source" position={flip ? Position.Left : Position.Right} />}
      {kind !== 'start' && (
        <div className="node-tools nodrag">
          {kind === 'agent' && <button title={data.skip ? 'Do not skip' : 'Skip this stage'} aria-label={data.skip ? 'Do not skip' : 'Skip this stage'} aria-pressed={!!data.skip} onClick={stop(() => toggleSkip(id))}><FastForward size={13} /></button>}
          {kind !== 'end' && <button title="Duplicate" aria-label="Duplicate" onClick={stop(() => duplicate(id))}><Copy size={13} /></button>}
          <button title="Delete" aria-label="Delete" onClick={stop(() => remove([id]))}><Trash2 size={13} /></button>
        </div>
      )}
    </div>
  );
});

function StageEdge(p: EdgeProps) {
  const [menu, setMenu] = useState(false);
  const turn = p.sourcePosition === p.targetPosition;
  const [path, x, y] = turn ? getSmoothStepPath({ ...p, borderRadius: 24, offset: 32 }) : getBezierPath(p);
  return (
    <>
      <BaseEdge id={p.id} path={path} markerEnd={p.markerEnd} interactionWidth={24} />
      <EdgeLabelRenderer>
        <div className={`edge-tools nodrag nopan ${menu || p.selected ? 'open' : ''}`} style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`, zIndex: menu ? 1000 : undefined }}>
          <button title="Add a stage here" aria-label="Add a stage here" aria-expanded={menu} onClick={() => setMenu(!menu)}><Plus size={13} /></button>
          {p.selected && <button title="Remove connection" aria-label="Remove connection" onClick={() => disconnect([p.id])}><X size={13} /></button>}
          {menu && <InsertMenu edge={p.id} close={() => setMenu(false)} />}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
function InsertMenu({ edge, close }: { edge: string; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: PointerEvent) => { if (!ref.current?.parentElement?.contains(e.target as globalThis.Node)) close(); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('pointerdown', f, true); window.addEventListener('keydown', k);
    return () => { window.removeEventListener('pointerdown', f, true); window.removeEventListener('keydown', k); };
  }, [close]);
  const add = (k: NodeKind, t?: string) => { close(); addNode(k, t, { edge }); };
  return (
    <div className="menu nowheel" ref={ref}>
      <button onClick={() => add('agent')}><StageIcon />Custom agent</button>
      <button onClick={() => add('branch')}><StageIcon name="branch" />If / Else</button>
      <hr />
      {STAGES.map((s) => <button key={s.type} onClick={() => add('agent', s.type)}><StageIcon name={s.icon} />{s.title}</button>)}
    </div>
  );
}

const nodeTypes = { start: StageNode, agent: StageNode, branch: StageNode, note: StageNode, end: StageNode };
const edgeTypes = { stage: StageEdge };
export const DND = 'application/x-stage';

export function Canvas() {
  const wf = useStore((s) => s.wf)!;
  const run = useStore((s) => s.run);
  const selected = useStore((s) => s.selected);
  const [edgeSel, setEdgeSel] = useState<string[]>([]);
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const rf = useReactFlow();

  const nodes = useMemo<RFNode[]>(() => wf.nodes.map((n) => ({
    ...n, selected: selected.includes(n.id), measured: sizes[n.id], deletable: n.type !== 'start', zIndex: n.type === 'note' ? -1 : 0,
  })), [wf.nodes, selected, sizes]);
  const edges = useMemo<Edge[]>(() => wf.edges.map((e) => {
    const taken = !!run && edgeTaken(e, wf, run.nodes);
    const color = taken ? 'var(--done)' : 'var(--line-strong)';
    return { ...e, type: 'stage', selected: edgeSel.includes(e.id), className: taken ? 'taken' : '', animated: run?.nodes[e.target]?.status === 'running', markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 } };
  }), [wf, run, edgeSel]);

  // Keep the whole flow in view when another workflow opens or the layout is recomputed.
  const ready = useNodesInitialized();
  const shape = wf.autoArrange ? wf.nodes.length : -1;
  useEffect(() => { if (!ready) return; const t = setTimeout(() => void rf.fitView({ padding: '36px', duration: 250, maxZoom: 1.1 }), 60); return () => clearTimeout(t); }, [wf.id, shape, ready, rf]);

  const onDrop = useCallback((e: React.DragEvent) => {
    const raw = e.dataTransfer.getData(DND);
    if (!raw) return;
    e.preventDefault();
    const { kind, stageType } = JSON.parse(raw);
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    addNode(kind, stageType, { position: { x: p.x - 110, y: p.y - 30 } });
  }, [rf]);

  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      onNodesChange={(changes) => {
        const pos = new Map<string, { x: number; y: number }>();
        const dims: typeof sizes = {};
        let sel: Set<string> | undefined;
        for (const c of changes) {
          if (c.type === 'position' && c.position) pos.set(c.id, c.position);
          if (c.type === 'dimensions' && c.dimensions) dims[c.id] = c.dimensions;
          if (c.type === 'select') { sel ??= new Set(useStore.getState().selected); if (c.selected) sel.add(c.id); else sel.delete(c.id); }
        }
        if (pos.size) move(pos);
        if (Object.keys(dims).length) setSizes((s) => ({ ...s, ...dims }));
        if (sel) select([...sel]);
      }}
      onEdgesChange={(changes) => {
        const sel = new Set(edgeSel);
        for (const c of changes) if (c.type === 'select') { if (c.selected) sel.add(c.id); else sel.delete(c.id); }
        setEdgeSel([...sel]);
      }}
      onNodeDragStart={moveStart} onSelectionDragStart={moveStart}
      onConnect={(c) => connect(c.source, c.target, c.sourceHandle)}
      onReconnect={(old, c) => reconnect(old.id, c.source, c.target, c.sourceHandle)}
      onNodeDoubleClick={(_, n) => { if (n.type === 'agent') openStage(n.id); else if (n.type === 'note') { const t = prompt('Note', String(n.data.description)); if (t !== null) patch(n.id, { description: t }); } }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(DND)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
      onDrop={onDrop}
      onBeforeDelete={async ({ nodes: ns, edges: es }) => {
        // Deletion goes through the store so neighbours are re-joined and it can be undone.
        if (ns.length) remove(ns.map((n) => n.id)); else if (es.length) disconnect(es.map((e) => e.id));
        return false;
      }}
      deleteKeyCode={['Backspace', 'Delete']} multiSelectionKeyCode={['Meta', 'Shift']} minZoom={0.15} maxZoom={2} zoomOnDoubleClick={false}
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1.4} color="#d5dae1" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap pannable zoomable position="bottom-right" style={{ width: 150, height: 96 }} nodeColor={(n) => (n.type === 'note' ? '#f3e7b3' : `var(--${statusOf(run?.nodes[n.id], !!n.data.skip).cls}, #cbd2dc)`)} />
    </ReactFlow>
  );
}
