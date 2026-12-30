import type { api as RealApi } from '../src/api.ts';
import type { LogEntry, RunState } from '../shared/types.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Engine } from '../server/engine.ts';
import { rulesSheet, stageView } from '../server/results.ts';
import { Store } from '../server/store.ts';
import { normalize, validate } from '../shared/graph.ts';
import { fromTemplate, uid } from '../shared/stages.ts';
import { demoDryRunner, PAGES, simulatedRunner, type Sample, type StageSample } from './runner.ts';
import { addSignedSheet, prefill, seedLanding, SOURCE } from './seed.ts';
import { withTool } from '../server/results.ts';
import stages from './sample/stages.json';

/** Takes the place of src/api.ts: the same functions, answered by the real engine running in this page. */
const docs = import.meta.glob<string>(['./sample/*', '!./sample/stages.json'], { query: '?raw', import: 'default', eager: true });
const sample: Sample = { docs: Object.fromEntries(Object.entries(docs).map(([k, v]) => [k.split('/').at(-1)!, v])), stages: stages as Record<string, StageSample> };

const store = new Store('/tool');
fs.mkdirSync(SOURCE, { recursive: true });
const engine = new Engine(store, { live: withTool(store, simulatedRunner(store, sample)), dry: demoDryRunner() });
seedLanding(store, sample);

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const find = (id: string) => { const wf = store.get(id); if (!wf) throw new Error('This workflow no longer exists.'); return wf; };
const stage = (id: string, node: string) => { const wf = find(id), n = wf.nodes.find((x) => x.id === node); if (!n) throw new Error('This stage no longer exists.'); return { wf, n }; };
function add(wf: ReturnType<typeof normalize>) {
  wf.id = uid('wf');
  wf.updatedAt = new Date().toISOString();
  store.save(prefill(wf));
  addSignedSheet(store, wf, sample);
  return copy(wf);
}

const urls = new Map<string, string>();
/** One address per version of a file. The "#" keeps a "?v=" that is added later out of the address itself. */
function blobUrl(key: string, make: () => BlobPart, type: string) {
  let u = urls.get(key);
  if (!u) { u = `${URL.createObjectURL(new Blob([make()], { type }))}#`; urls.set(key, u); }
  return u;
}
const page = (p: string) => PAGES.find((x) => p.startsWith('analysis/') && p.endsWith(`/${x}`));

export const api: typeof RealApi = {
  list: async () => {
    if (!store.list().length) { const wf = fromTemplate('full'); wf.project.sanitized = true; add(wf); }
    return store.list().map(({ id, name }) => ({ id, name }));
  },
  load: async (id) => copy({ workflow: find(id), run: engine.run(id) }),
  create: async ({ template, name, workflow }) => {
    const wf = workflow ? normalize(workflow) : fromTemplate(template ?? 'blank', name);
    wf.project.sanitized = !workflow;
    return add(wf);
  },
  save: async (next) => {
    const old = find(next.id), wf = normalize(copy(next));
    wf.id = old.id;
    wf.updatedAt = new Date().toISOString();
    store.save(wf);
    engine.onSaved(wf);
    return { issues: validate(wf) };
  },
  remove: async (id) => {
    if (engine.busy(id)) throw new Error('Stop the run before deleting this workflow.');
    store.remove(id);
    engine.forget(id);
    return {};
  },
  act: async (id, a) => {
    const { source } = find(id).project;
    // No folder is ever read here, so any path a visitor types counts as existing.
    if (path.isAbsolute(source)) fs.mkdirSync(source, { recursive: true });
    return copy(engine.act(id, a));
  },
  log: async (id, node) => store.readLog(id, node),
  artifacts: async (id, node) => {
    const { wf, n } = stage(id, node);
    return Promise.all(store.artifacts(wf, n).map(async (a) => ({ ...a, size: page(a.path) ? __PAGE_SIZES__[page(a.path)!] : a.size })));
  },
  upload: async (id, f) => {
    if (!f.size) throw new Error('Choose a file that is not empty.');
    const rel = `inputs/${Date.now()}-${f.name.replace(/[^\w.-]+/g, '_').replace(/^\.+/, '')}`;
    fs.writeFileSync(path.join(store.workspace(id), rel), new Uint8Array(await f.arrayBuffer()));
    return { path: rel };
  },
  checkSource: async () => ({ ok: true, warnings: ['The demo reads no folders. It always uses the DayTrader 7 sample.'] }),
  view: async (id, node, sheet) => { const { wf, n } = stage(id, node); return copy(await stageView(store, wf, n, sheet || undefined)); },
  terminal: async () => { throw new Error('The demo cannot open a terminal. In the real tool, a window opens that follows the agent.'); },
  tools: async () => ({ docker: true, java: 'demo', maven: 'demo' }),
  sheetUrl: (id, format) => {
    try {
      const data = rulesSheet(store, find(id), format);
      return blobUrl(`sheet/${id}/${format}/${data.length}`, () => data as Uint8Array<ArrayBuffer>, format === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch { return '#'; }
  },
  text: async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('This file could not be opened.'); return r.text(); },
  events: (id, on) => {
    const run = (r: RunState) => { if (r.workflowId === id) on.run(copy(r)); };
    const log = (w: string, node: string, e: LogEntry) => { if (w === id) on.log(node, e); };
    const cleared = (w: string) => { if (w === id) on.cleared(); };
    engine.on('run', run).on('log', log).on('cleared', cleared);
    return () => { engine.off('run', run).off('log', log).off('cleared', cleared); };
  },
  health: async () => ({ claude: true, plugin: true }),
  fileUrl: (id, rel) => {
    const big = page(rel);
    if (big) return `files/${big}`;
    const f = store.resolve(id, rel);
    if (!f) return '#';
    const html = /\.html?$/i.test(rel) && rel.startsWith('analysis/');
    return blobUrl(`${f}/${fs.statSync(f).mtimeMs}`, () => fs.readFileSync(f) as unknown as Uint8Array<ArrayBuffer>, html ? 'text/html' : /\.xlsx$/i.test(rel) ? 'application/octet-stream' : 'text/plain;charset=utf-8');
  },
};
