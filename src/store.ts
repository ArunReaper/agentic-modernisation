import { create } from 'zustand';
import type { LogEntry, NodeData, NodeKind, Project, RunState, WFEdge, WFNode, Workflow } from '../shared/types.ts';
import type { Action } from '../server/engine.ts';
import { arrange, isFlow, removeNodes, wouldCycle } from '../shared/graph.ts';
import { makeNode, uid } from '../shared/stages.ts';
import { api } from './api.ts';

type Graph = Pick<Workflow, 'nodes' | 'edges' | 'autoArrange' | 'name' | 'project'>;
interface State {
  list: { id: string; name: string }[];
  wf?: Workflow;
  run?: RunState;
  logs: Record<string, LogEntry[]>;
  selected: string[];
  past: Graph[];
  future: Graph[];
  saving: 'saved' | 'saving' | 'error';
  toast?: { text: string; bad: boolean };
  clipboard: { nodes: WFNode[]; edges: WFEdge[] };
}
export const useStore = create<State>()(() => ({ list: [], logs: {}, selected: [], past: [], future: [], saving: 'saved', clipboard: { nodes: [], edges: [] } }));
const { getState: get, setState: set } = useStore;

let toastTimer: ReturnType<typeof setTimeout>;
export function toast(text: string, bad = false) {
  clearTimeout(toastTimer);
  set({ toast: { text, bad } });
  toastTimer = setTimeout(() => set({ toast: undefined }), bad ? 8000 : 3000);
}
export const attempt = async (f: () => Promise<unknown>) => { try { await f(); return true; } catch (e) { toast((e as Error).message, true); return false; } };

// ---- saving -------------------------------------------------------------
let timer: ReturnType<typeof setTimeout> | undefined;
let queue: Promise<unknown> = Promise.resolve();
let dirty = false;
function schedule() { dirty = true; set({ saving: 'saving' }); clearTimeout(timer); timer = setTimeout(() => { void flush().catch(() => {}); }, 500); }
/** Write pending edits; runs before every action so the server acts on what is on screen. */
export function flush(): Promise<unknown> {
  clearTimeout(timer);
  if (!dirty) return queue;
  dirty = false;
  const wf = get().wf!;
  queue = queue.catch(() => {}).then(() => api.save(wf)).then(
    () => { if (!dirty) set({ saving: 'saved' }); },
    (e) => { dirty = true; set({ saving: 'error' }); toast(`Not saved: ${e.message}`, true); throw e; },
  );
  return queue;
}
window.addEventListener('beforeunload', (e) => { if (dirty) { void flush().catch(() => {}); e.preventDefault(); } });

// ---- loading ------------------------------------------------------------
let events: EventSource | undefined;
export async function open(id: string) {
  if (get().wf) await flush();
  const { workflow, run } = await api.load(id);
  events?.close();
  set({ wf: workflow, run, logs: {}, selected: [], past: [], future: [], saving: 'saved' });
  localStorage.setItem('workflow', id);
  events = new EventSource(`/api/workflows/${id}/events`);
  events.addEventListener('run', (e) => set({ run: JSON.parse(e.data) }));
  events.addEventListener('cleared', () => set({ logs: {} }));
  events.addEventListener('log', (e) => {
    const { nodeId, entry } = JSON.parse(e.data);
    const logs = get().logs;
    if (logs[nodeId]) set({ logs: { ...logs, [nodeId]: [...logs[nodeId], entry].slice(-2000) } });
  });
}
export async function boot() {
  const list = await api.list();
  set({ list });
  const last = localStorage.getItem('workflow');
  await open(list.find((x) => x.id === last)?.id ?? list[0].id);
}
export async function loadLog(node: string) {
  const id = get().wf!.id;
  const log = await api.log(id, node);
  if (get().wf?.id === id) set({ logs: { ...get().logs, [node]: log } });
}
export const createWorkflow = (body: Parameters<typeof api.create>[0]) => attempt(async () => {
  const wf = await api.create(body);
  await open(wf.id);
  set({ list: await api.list() });
});
export const deleteWorkflow = () => attempt(async () => {
  const id = get().wf!.id;
  await flush();
  await api.remove(id);
  const list = await api.list();
  set({ list, wf: undefined });
  await open(list[0].id);
});
export const act = (a: Action) => attempt(async () => { await flush(); const id = get().wf!.id; const run = await api.act(id, a); if (get().wf?.id === id) set({ run }); });

/** Runs a stage from its beginning. For a build that has finished phases this repeats them, so ask first. */
export function runStage(id: string, type: 'runOnly' | 'runFrom') {
  const built = get().run?.nodes[id]?.phases?.filter((p) => p.commit).length;
  if (built && !confirm(`This plans the build again and starts at its first phase, although ${built} ${built === 1 ? 'phase is' : 'phases are'} already built. The files stay. To go on instead, use the buttons above the progress list. Start from the beginning?`)) return;
  void act({ type, nodeId: id, mode: 'live' });
}

// ---- editing with undo ----------------------------------------------------
const snap = (w: Workflow): Graph => ({ nodes: w.nodes, edges: w.edges, autoArrange: w.autoArrange, name: w.name, project: w.project });
/** Undo and redo can take away a selected stage. */
const stillThere = (nodes: WFNode[]) => get().selected.filter((id) => nodes.some((n) => n.id === id));
let lastTag = '', lastAt = 0;
/** Apply an edit. Edits sharing a `tag` within a second (typing) become one undo step. */
function commit(change: Partial<Graph>, tag = '') {
  const wf = get().wf!;
  const merge = tag !== '' && tag === lastTag && Date.now() - lastAt < 1000;
  lastTag = tag; lastAt = Date.now();
  set({ wf: { ...wf, ...change }, past: merge ? get().past : [...get().past.slice(-99), snap(wf)], future: [] });
  schedule();
}
/** Structural edit: tidy up afterwards while auto-arrange is on. */
function restructure(nodes: WFNode[], edges: WFEdge[]) {
  commit({ nodes: get().wf!.autoArrange ? arrange(nodes, edges) : nodes, edges });
}
export function undo() {
  const { past, future, wf } = get();
  if (!past.length) return;
  set({ selected: stillThere(past.at(-1)!.nodes), wf: { ...wf!, ...past.at(-1)! }, past: past.slice(0, -1), future: [snap(wf!), ...future] });
  lastTag = ''; schedule();
}
export function redo() {
  const { past, future, wf } = get();
  if (!future.length) return;
  set({ selected: stillThere(future[0].nodes), wf: { ...wf!, ...future[0] }, future: future.slice(1), past: [...past, snap(wf!)] });
  lastTag = ''; schedule();
}

export const select = (ids: string[]) => set({ selected: ids });
export const rename = (name: string) => { commit({ name }, 'name'); set({ list: get().list.map((l) => (l.id === get().wf!.id ? { ...l, name } : l)) }); };
export function patchProject(p: Partial<Project>) {
  const old = get().wf!.project;
  // Different code means the sanitization check has to be made again.
  const reset = p.source !== undefined && p.source !== old.source ? { sanitized: false } : {};
  commit({ project: { ...old, ...reset, ...p } }, `project:${Object.keys(p)}`);
}
export const patch = (id: string, d: Partial<NodeData>) =>
  commit({ nodes: get().wf!.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...d } } : n)) }, `${id}:${Object.keys(d)}`);

/** Positions during a drag are applied without history; `moveStart` records the step. */
export function moveStart() { const wf = get().wf!; lastTag = ''; set({ past: [...get().past.slice(-99), snap(wf)], future: [] }); }
export function move(pos: Map<string, { x: number; y: number }>) {
  const wf = get().wf!;
  const flow = wf.nodes.some((n) => pos.has(n.id) && isFlow(n));
  set({ wf: { ...wf, autoArrange: wf.autoArrange && !flow, nodes: wf.nodes.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n)) } });
  schedule();
}
export const tidy = () => { const w = get().wf!; commit({ nodes: arrange(w.nodes, w.edges), autoArrange: true }); };

export const newEdge = (source: string, target: string, sourceHandle: string | null = 'out'): WFEdge => ({ id: uid('e'), source, target, sourceHandle: sourceHandle ?? 'out', targetHandle: 'in' });

/** Add a stage: on an edge, at a dropped position, or at the end of the chain. */
export function addNode(kind: NodeKind, stageType?: string, at?: { edge?: string; position?: { x: number; y: number } }) {
  const wf = get().wf!;
  const n = makeNode(kind, at?.position, stageType);
  let edge = wf.edges.find((e) => e.id === at?.edge);
  if (kind === 'note') {
    if (!at?.position) n.position = { x: 0, y: Math.min(0, ...wf.nodes.map((x) => x.position.y)) - 170 };
    commit({ nodes: [...wf.nodes, n] });
  } else if (kind === 'start' && wf.nodes.some((x) => x.type === 'start')) { toast('A workflow has only one Start.', true); return;
  } else if (at?.position) commit({ nodes: [...wf.nodes, n], autoArrange: false });
  else {
    const end = wf.nodes.find((x) => x.type === 'end');
    const sel = get().selected.length === 1 ? wf.nodes.find((x) => x.id === get().selected[0]) : undefined;
    // After the selected stage when there is one, otherwise right before End.
    if (!edge && kind !== 'end') edge = (sel && isFlow(sel) && wf.edges.find((e) => e.source === sel.id)) || (end && wf.edges.find((e) => e.target === end.id));
    if (edge && kind !== 'end' && kind !== 'start') {
      const out = kind === 'branch' ? n.data.cases![0].id : 'out';
      const extra = [{ ...newEdge(edge.source, n.id, edge.sourceHandle) }, newEdge(n.id, edge.target, out)];
      if (kind === 'branch') extra.push(newEdge(n.id, edge.target, 'else'));
      if (!wf.autoArrange) {
        const a = wf.nodes.find((x) => x.id === edge!.source)!.position, b = wf.nodes.find((x) => x.id === edge!.target)!.position;
        n.position = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 110 };
      }
      restructure([...wf.nodes, n], [...wf.edges.filter((e) => e.id !== edge!.id), ...extra]);
    } else {
      const flow = wf.nodes.filter(isFlow);
      const tail = kind === 'start' ? undefined : (sel && isFlow(sel) && sel.type !== 'end' ? sel : flow.filter((x) => x.type !== 'end' && !wf.edges.some((e) => e.source === x.id)).at(-1));
      n.position = { x: Math.max(0, ...flow.map((x) => x.position.x)) + 300, y: tail?.position.y ?? 0 };
      restructure([...wf.nodes, n], tail ? [...wf.edges, newEdge(tail.id, n.id, tail.type === 'branch' ? 'else' : 'out')] : wf.edges);
    }
  }
  set({ selected: [n.id] });
}
export function remove(ids: string[]) {
  const { wf, run } = get();
  const live = ids.filter((i) => run?.nodes[i]?.status === 'running');
  if (live.length) { toast('Stop this stage before deleting it.', true); return; }
  const gone = ids.filter((i) => wf!.nodes.some((n) => n.id === i));
  if (!gone.length) return;
  const r = removeNodes(wf!.nodes, wf!.edges, gone);
  restructure(r.nodes, r.edges);
  set({ selected: [] });
}
export function connect(source: string, target: string, sourceHandle: string | null) {
  const wf = get().wf!;
  if (wf.edges.some((e) => e.source === source && e.target === target && (e.sourceHandle ?? 'out') === (sourceHandle ?? 'out'))) return;
  if (wouldCycle(wf.edges, source, target)) { toast('That would form a loop. Use "Run from here" to repeat a stage.', true); return; }
  commit({ edges: [...wf.edges, newEdge(source, target, sourceHandle)] });
}
export function reconnect(id: string, source: string, target: string, sourceHandle: string | null) {
  const edges = get().wf!.edges.filter((e) => e.id !== id);
  if (wouldCycle(edges, source, target)) { toast('That would form a loop.', true); return; }
  commit({ edges: [...edges, newEdge(source, target, sourceHandle)] });
}
export const disconnect = (ids: string[]) => commit({ edges: get().wf!.edges.filter((e) => !ids.includes(e.id)) });
export function toggleSkip(id: string) {
  const n = get().wf!.nodes.find((x) => x.id === id)!;
  if (get().run?.nodes[id]?.status === 'running') { toast('Stop this stage before skipping it.', true); return; }
  patch(id, { skip: !n.data.skip });
}
export function copy() {
  const { wf, selected } = get();
  const nodes = wf!.nodes.filter((n) => selected.includes(n.id) && n.type !== 'start');
  if (nodes.length) set({ clipboard: { nodes, edges: wf!.edges.filter((e) => nodes.some((n) => n.id === e.source) && nodes.some((n) => n.id === e.target)) } });
}
export function paste() {
  const { clipboard, wf } = get();
  if (!clipboard.nodes.length) return;
  const ids = new Map(clipboard.nodes.map((n) => [n.id, uid()]));
  const nodes = clipboard.nodes.map((n) => ({ ...n, id: ids.get(n.id)!, position: { x: n.position.x + 40, y: n.position.y + 110 }, data: structuredClone(n.data) }));
  commit({ nodes: [...wf!.nodes, ...nodes], edges: [...wf!.edges, ...clipboard.edges.map((e) => newEdge(ids.get(e.source)!, ids.get(e.target)!, e.sourceHandle ?? 'out'))], autoArrange: false });
  set({ selected: nodes.map((n) => n.id) });
}
/** A copy of one stage, placed right after it in the chain. */
export function duplicate(id: string) {
  const wf = get().wf!;
  const src = wf.nodes.find((n) => n.id === id)!;
  if (src.type === 'start') return;
  const n: WFNode = { ...src, id: uid(), position: { x: src.position.x + 40, y: src.position.y + 110 }, data: { ...structuredClone(src.data), title: `${src.data.title} copy` } };
  if (src.type !== 'agent') commit({ nodes: [...wf.nodes, n] });
  else restructure([...wf.nodes, n], [...wf.edges.map((e) => (e.source === id ? { ...e, source: n.id } : e)), newEdge(id, n.id)]);
  set({ selected: [n.id] });
}
