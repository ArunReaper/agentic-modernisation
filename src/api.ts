import type { Artifact, Issue, LogEntry, RunState, StageView, ToolHealth, Workflow } from '../shared/types.ts';
import type { Action } from '../server/engine.ts';

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const raw = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch { throw new Error('The tool\'s server is not reachable. Is it still running?'); }
  const data = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
  if (!res.ok) throw new Error(data.error);
  return data;
}
const w = (id: string) => `/api/workflows/${id}`;

export const api = {
  list: () => call<{ id: string; name: string }[]>('GET', '/api/workflows'),
  load: (id: string) => call<{ workflow: Workflow; run: RunState }>('GET', w(id)),
  create: (body: { template?: string; name?: string; workflow?: unknown }) => call<Workflow>('POST', '/api/workflows', body),
  save: (wf: Workflow) => call<{ issues: Issue[] }>('PUT', w(wf.id), wf),
  remove: (id: string) => call('DELETE', w(id)),
  act: (id: string, a: Action) => call<RunState>('POST', `${w(id)}/action`, a),
  log: (id: string, node: string) => call<LogEntry[]>('GET', `${w(id)}/nodes/${node}/log`),
  artifacts: (id: string, node: string) => call<Artifact[]>('GET', `${w(id)}/nodes/${node}/artifacts`),
  upload: (id: string, f: File) => call<{ path: string }>('POST', `${w(id)}/upload?name=${encodeURIComponent(f.name)}`, new Blob([f])),
  checkSource: (source: string) => call<{ ok: boolean; warnings: string[] }>('POST', '/api/check-source', { source }),
  view: (id: string, node: string, sheet = '') => call<StageView>('GET', `${w(id)}/nodes/${node}/view${sheet && `?sheet=${encodeURIComponent(sheet)}`}`),
  terminal: (id: string, node: string) => call<{ opened: boolean; command: string }>('POST', `${w(id)}/nodes/${node}/terminal`),
  tools: () => call<ToolHealth>('GET', '/api/tools'),
  sheetUrl: (id: string, format: string) => `${w(id)}/rules-sheet.${format}`,
  text: async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error('This file could not be opened.'); return r.text(); },
  /** Follows a workflow live; returns a function that stops it. */
  events: (id: string, on: { run: (r: RunState) => void; cleared: () => void; log: (nodeId: string, entry: LogEntry) => void }) => {
    const es = new EventSource(`${w(id)}/events`);
    es.addEventListener('run', (e) => on.run(JSON.parse(e.data)));
    es.addEventListener('cleared', on.cleared);
    es.addEventListener('log', (e) => { const { nodeId, entry } = JSON.parse(e.data); on.log(nodeId, entry); });
    return () => es.close();
  },
  health: () => call<{ claude: boolean; plugin: boolean | null }>('GET', '/api/health'),
  fileUrl: (id: string, path: string) => `/files/${id}/${path.split('/').map(encodeURIComponent).join('/')}`,
};
