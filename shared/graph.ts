import type { BranchCase, Issue, NodeRun, WFEdge, WFNode, Workflow } from './types.ts';
import { STAGES, stageDef, upgradeStage } from './stages.ts';

export const isFlow = (n: WFNode) => n.type !== 'note';
export const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function walk(start: string, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const todo = next(start);
  while (todo.length) {
    const id = todo.pop()!;
    if (!seen.has(id)) { seen.add(id); todo.push(...next(id)); }
  }
  return seen;
}
export const descendants = (edges: WFEdge[], id: string) => walk(id, (x) => edges.filter((e) => e.source === x).map((e) => e.target));
export const ancestors = (edges: WFEdge[], id: string) => walk(id, (x) => edges.filter((e) => e.target === x).map((e) => e.source));

/** The nearest stage upstream that writes the new code, where a failed verification goes back to. */
export function builderBefore(wf: Pick<Workflow, 'nodes' | 'edges'>, id: string): WFNode | undefined {
  const seen = new Set([id]);
  for (let level = [id]; level.length;) {
    level = [...new Set(wf.edges.filter((e) => level.includes(e.target)).map((e) => e.source))].filter((x) => !seen.has(x));
    level.forEach((x) => seen.add(x));
    const hit = wf.nodes.find((n) => level.includes(n.id) && !n.data.skip && ['codegen', 'secfix'].includes(n.data.stageType ?? ''));
    if (hit) return hit;
  }
}

export function wouldCycle(edges: WFEdge[], source: string, target: string) {
  return source === target || descendants(edges, target).has(source);
}

/** Longest-path layers; nodes on a cycle keep layer 0. */
function layers(nodes: WFNode[], edges: WFEdge[]): WFNode[][] {
  const depth = new Map(nodes.map((n) => [n.id, 0]));
  const degree = new Map(nodes.map((n) => [n.id, edges.filter((e) => e.target === n.id).length]));
  const queue = nodes.filter((n) => !degree.get(n.id)).map((n) => n.id);
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of edges.filter((x) => x.source === id)) {
      depth.set(e.target, Math.max(depth.get(e.target)!, depth.get(id)! + 1));
      degree.set(e.target, degree.get(e.target)! - 1);
      if (!degree.get(e.target)) queue.push(e.target);
    }
  }
  const out: WFNode[][] = [];
  for (const n of nodes) (out[depth.get(n.id)!] ??= []).push(n);
  return out.filter(Boolean);
}

const COL = 300, ROW = 170, PER_ROW = 4;

/** A straight chain snakes across rows so every stage stays readable; anything with branches is layered left to right. */
export function arrange(nodes: WFNode[], edges: WFEdge[]): WFNode[] {
  const flow = nodes.filter(isFlow);
  const ids = new Set(flow.map((n) => n.id));
  const live = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  const ls = layers(flow, live);
  const placed = new Map<string, Pick<WFNode, 'position'> & { flip: boolean }>();
  if (ls.every((l) => l.length === 1)) {
    ls.forEach(([n], i) => {
      const row = Math.floor(i / PER_ROW), flip = row % 2 === 1, col = i % PER_ROW;
      placed.set(n.id, { position: { x: (flip ? PER_ROW - 1 - col : col) * COL, y: row * ROW }, flip });
    });
  } else {
    ls.forEach((l, i) => l.forEach((n, j) => placed.set(n.id, { position: { x: i * COL, y: (j - (l.length - 1) / 2) * ROW }, flip: false })));
  }
  return nodes.map((n) => {
    const p = placed.get(n.id);
    return p ? { ...n, position: p.position, data: { ...n.data, flip: p.flip } } : n;
  });
}

/** Remove nodes and join each one's predecessors to its successors, so the chain stays connected. */
export function removeNodes(nodes: WFNode[], edges: WFEdge[], ids: string[]) {
  let es = edges;
  for (const id of ids) {
    const incoming = es.filter((e) => e.target === id);
    const outgoing = es.filter((e) => e.source === id);
    es = es.filter((e) => e.source !== id && e.target !== id);
    for (const i of incoming) for (const o of outgoing)
      if (!es.some((e) => e.source === i.source && e.target === o.target && e.sourceHandle === i.sourceHandle))
        es = [...es, { id: `${i.id}-${o.id}`, source: i.source, sourceHandle: i.sourceHandle, target: o.target, targetHandle: 'in' }];
  }
  return { nodes: nodes.filter((n) => !ids.includes(n.id)), edges: es };
}

export function pickBranch(cases: BranchCase[], read: (c: BranchCase) => string): string {
  for (const c of cases) {
    const text = read(c).trim().toLowerCase(), v = c.value.trim().toLowerCase();
    if (!v) continue;
    if (c.op === 'contains' ? text.includes(v) : c.op === 'equals' ? text === v : !text.includes(v)) return c.id;
  }
  return 'else';
}

export const resolved = (r?: NodeRun) => !!r && ['done', 'skipped', 'bypassed'].includes(r.status);
export function edgeTaken(e: WFEdge, wf: Workflow, runs: Record<string, NodeRun>) {
  const r = runs[e.source];
  if (r?.status !== 'done' && r?.status !== 'skipped') return false;
  const src = wf.nodes.find((n) => n.id === e.source);
  return src?.type !== 'branch' || (e.sourceHandle ?? 'else') === r.chosen;
}

/** Stage fields plus project fields, as used in commands and prompts. */
export function nodeValues(wf: Workflow, n: WFNode): Record<string, string> {
  const { name, source, currentStack, targetStack } = wf.project;
  return { ...n.data.values, name, source, currentStack, targetStack };
}
export function missingFields(wf: Workflow, n: WFNode): string[] {
  const v = nodeValues(wf, n);
  const out = (stageDef(n.data.stageType)?.fields ?? []).filter((f) => f.required && !v[f.key]?.trim()).map((f) => f.label);
  if (!n.data.command?.trim()) out.push('Task for the agent');
  return out;
}

/** What the agent writes at the end of a build phase. */
export const phaseReport = (name: string, n: number) => `analysis/${name}/build/PHASE_${n}.md`;

export function fill(text: string, v: Record<string, string>) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
}
/** Values that land in a slash command must stay one line and must not break its quoting. */
export function fillCommand(text: string, v: Record<string, string>) {
  const safe = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.replace(/["\r\n]+/g, ' ').trim()]));
  return fill(text, safe).replace(/ ""/g, '').trim();
}

export function validate(wf: Workflow): Issue[] {
  const issues: Issue[] = [];
  const flow = wf.nodes.filter(isFlow);
  const starts = flow.filter((n) => n.type === 'start');
  if (starts.length !== 1) issues.push({ level: 'error', message: `The workflow needs exactly one Start (it has ${starts.length}).` });
  if (!flow.some((n) => n.type === 'end')) issues.push({ level: 'warning', message: 'There is no End.' });
  if (flow.some((n) => descendants(wf.edges, n.id).has(n.id))) issues.push({ level: 'error', message: 'Stages form a loop. Use "Run from here" to repeat a stage instead.' });
  const reach = starts[0] ? descendants(wf.edges, starts[0].id) : new Set<string>();
  for (const n of flow) {
    if (n.type !== 'start' && !reach.has(n.id)) issues.push({ level: 'warning', nodeId: n.id, message: `${n.data.title} is not connected to Start and will not run.` });
    if (n.type === 'branch') for (const c of n.data.cases ?? [])
      if (!c.value.trim()) issues.push({ level: 'warning', nodeId: n.id, message: `${n.data.title}: "${c.label}" has no value and never matches.` });
    if (n.type !== 'agent' || n.data.skip || !reach.has(n.id)) continue;
    const up = ancestors(wf.edges, n.id);
    const have = new Set(flow.filter((x) => up.has(x.id) && !x.data.skip).map((x) => x.data.stageType));
    const lacking = (stageDef(n.data.stageType)?.needs ?? []).filter((t) => !have.has(t));
    if (lacking.length) issues.push({ level: 'warning', nodeId: n.id, message: `${n.data.title} normally uses results from ${lacking.map((t) => STAGES.find((s) => s.type === t)!.title).join(', ')}.` });
  }
  return issues;
}

/** Accept only the shape we know from imported or posted JSON. */
export function normalize(raw: unknown): Workflow {
  const w = raw as Partial<Workflow> | null;
  if (!w || typeof w !== 'object' || !Array.isArray(w.nodes) || !Array.isArray(w.edges)) throw new Error('This is not a workflow file.');
  const str = (x: unknown) => (typeof x === 'string' ? x : '');
  const nodes = w.nodes.map((n) => {
    if (!n || !/^[\w-]+$/.test(str(n.id)) || !['start', 'agent', 'branch', 'note', 'end'].includes(n.type) || !Number.isFinite(n.position?.x) || !Number.isFinite(n.position?.y) || typeof n.data !== 'object' || !n.data)
      throw new Error('The workflow contains a stage that cannot be read.');
    const d = n.data;
    const data = { ...d, title: str(d.title), description: str(d.description) };
    if (n.type === 'agent') Object.assign(data, {
      command: str(d.command), instructions: str(d.instructions), model: str(d.model), effort: str(d.effort), maxBudgetUsd: str(d.maxBudgetUsd),
      permissionMode: d.permissionMode === 'acceptEdits' ? 'acceptEdits' : 'auto', approval: d.approval === true, skip: d.skip === true,
      outputs: Array.isArray(d.outputs) ? d.outputs.filter((o) => typeof o === 'string') : [],
      values: Object.fromEntries(Object.entries(d.values ?? {}).filter(([, v]) => typeof v === 'string')),
    });
    if (n.type === 'agent') upgradeStage(data as WFNode['data']);
    if (n.type === 'branch') data.cases = (Array.isArray(d.cases) ? d.cases : []).map((c) => ({
      id: str(c.id), label: str(c.label), source: c.source === 'file' ? 'file' : 'output', path: str(c.path), value: str(c.value),
      op: c.op === 'equals' || c.op === 'not_contains' ? c.op : 'contains',
    }));
    return { id: n.id, type: n.type, position: { x: n.position.x, y: n.position.y }, data } as WFNode;
  });
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length) throw new Error('Two stages share the same id.');
  const edges = w.edges.filter((e) => ids.has(e?.source) && ids.has(e?.target))
    .map((e) => ({ id: str(e.id), source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? 'out', targetHandle: 'in' }));
  const p = (w.project ?? {}) as Partial<Workflow['project']>;
  return {
    id: str(w.id), name: str(w.name) || 'Untitled', autoArrange: w.autoArrange !== false, updatedAt: str(w.updatedAt), nodes, edges,
    project: { name: str(p.name), source: str(p.source), currentStack: str(p.currentStack), targetStack: str(p.targetStack), sanitized: p.sanitized === true },
  };
}
