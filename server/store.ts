import fs from 'node:fs';
import path from 'node:path';
import type { Artifact, LogEntry, RunState, WFNode, Workflow } from '../shared/types.ts';
import { fill, nodeValues, normalize } from '../shared/graph.ts';

export const ID_RE = /^[\w-]{1,64}$/;

/** Workflows, run state and logs as plain files under `root`. */
export class Store {
  root: string;
  constructor(root: string) {
    this.root = root;
    for (const d of ['data/workflows', 'data/runs', 'data/logs', 'workspaces']) fs.mkdirSync(path.join(root, d), { recursive: true });
  }
  private file(kind: 'workflows' | 'runs', id: string) {
    if (!ID_RE.test(id)) throw new Error('Bad workflow id.');
    return path.join(this.root, 'data', kind, `${id}.json`);
  }
  private write(file: string, value: unknown) {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  }
  list(): Workflow[] {
    const dir = path.join(this.root, 'data/workflows');
    return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => {
      try { return [normalize(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))]; } catch (e) { console.error(`Skipping unreadable workflow ${f}:`, e); return []; }
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  get(id: string): Workflow | undefined {
    const f = this.file('workflows', id);
    return fs.existsSync(f) ? normalize(JSON.parse(fs.readFileSync(f, 'utf8'))) : undefined;
  }
  save(wf: Workflow) { this.write(this.file('workflows', wf.id), wf); }
  /** Removes the workflow and its run history. The workspace holds generated code, so it is kept. */
  remove(id: string) {
    fs.rmSync(this.file('workflows', id), { force: true });
    fs.rmSync(this.file('runs', id), { force: true });
    fs.rmSync(path.join(this.root, 'data/logs', id), { recursive: true, force: true });
    fs.rmSync(this.checkpointDir(id), { recursive: true, force: true });
  }
  getRun(id: string): RunState | undefined {
    const f = this.file('runs', id);
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : undefined;
  }
  saveRun(run: RunState) { this.write(this.file('runs', run.workflowId), run); }

  logPath(id: string, node: string) {
    if (!ID_RE.test(id) || !ID_RE.test(node)) throw new Error('Bad id.');
    return path.join(this.root, 'data/logs', id, `${node}.jsonl`);
  }
  log(id: string, node: string, entry: LogEntry) {
    const f = this.logPath(id, node);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(entry) + '\n');
  }
  readLog(id: string, node: string): LogEntry[] {
    const f = this.logPath(id, node);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).slice(-2000).map((l) => JSON.parse(l)) : [];
  }
  clearLogs(id: string) { fs.rmSync(path.join(this.root, 'data/logs', id), { recursive: true, force: true }); }

  checkpointDir(id: string) {
    if (!ID_RE.test(id)) throw new Error('Bad workflow id.');
    return path.join(this.root, 'data/checkpoints', `${id}.git`);
  }
  workspace(id: string) {
    if (!ID_RE.test(id)) throw new Error('Bad workflow id.');
    return path.join(this.root, 'workspaces', id);
  }
  /** Create the folder layout the plugin expects; the legacy code is linked, never copied. */
  prepareWorkspace(wf: Workflow) {
    const ws = this.workspace(wf.id);
    for (const d of ['legacy', 'analysis', 'modernized', 'inputs']) fs.mkdirSync(path.join(ws, d), { recursive: true });
    const link = path.join(ws, 'legacy', wf.project.name);
    const source = fs.realpathSync(wf.project.source);
    const st = fs.lstatSync(link, { throwIfNoEntry: false });
    if (st?.isSymbolicLink() && fs.readlinkSync(link) !== source) fs.unlinkSync(link);
    else if (st && !st.isSymbolicLink()) throw new Error(`${link} exists and is not a link.`);
    if (!fs.existsSync(link)) fs.symlinkSync(source, link, 'dir');
    return ws;
  }
  /** Resolve a workspace path, refusing anything that leaves the workspace, links included. */
  resolve(id: string, rel: string): string | undefined {
    const ws = this.workspace(id);
    const full = path.resolve(ws, rel);
    if (!fs.existsSync(full)) return undefined;
    const real = fs.realpathSync(full), base = fs.realpathSync(ws);
    return real.startsWith(base + path.sep) ? real : undefined;
  }
  outputs(wf: Workflow, n: WFNode) {
    const v = nodeValues(wf, n);
    return (n.data.outputs ?? []).map((o) => fill(o, v)).filter(Boolean);
  }
  outputReady(id: string, rel: string) {
    const f = this.resolve(id, rel);
    if (!f) return false;
    const st = fs.statSync(f);
    return st.isDirectory() ? fs.readdirSync(f).length > 0 : st.size > 0;
  }
  artifacts(wf: Workflow, n: WFNode): Artifact[] {
    const ws = this.workspace(wf.id);
    if (!fs.existsSync(ws)) return [];
    const declared = this.outputs(wf, n);
    const extra: string[] = [];
    for (const dir of [`analysis/${wf.project.name}`, `analysis/${wf.project.name}/build`, `analysis/${wf.project.name}/security`]) {
      const full = this.resolve(wf.id, dir);
      if (full && wf.project.name) for (const e of fs.readdirSync(full, { withFileTypes: true }))
        if (e.isFile() && !/^\.|SECRETS|\.local\./i.test(e.name)) extra.push(`${dir}/${e.name}`);
    }
    return [...new Set([...declared, ...extra])].flatMap((p) => {
      const f = this.resolve(wf.id, p);
      const st = f && fs.statSync(f);
      return st && st.isFile() ? [{ path: p, size: st.size, modified: st.mtime.toISOString(), declared: declared.includes(p) }] : [];
    });
  }
}
