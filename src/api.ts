import type { Artifact, Issue, LogEntry, RunState, Workflow } from '../shared/types.ts';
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
  health: () => call<{ claude: boolean; plugin: boolean | null }>('GET', '/api/health'),
  fileUrl: (id: string, path: string) => `/files/${id}/${path.split('/').map(encodeURIComponent).join('/')}`,
};
