import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { normalize, validate } from '../shared/graph.ts';
import { fromTemplate, uid } from '../shared/stages.ts';
import type { LogEntry, RunState } from '../shared/types.ts';
import { claudeRunner, dryRunner } from './agent.ts';
import { rulesSheet, stageView, withTool } from './results.ts';
import { SheetError } from './sheet.ts';
import { Engine, UserError } from './engine.ts';
import { Store } from './store.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = Number(process.env.PORT ?? 4400);
const store = new Store(process.env.TOOL_ROOT ?? ROOT);
const engine = new Engine(store, { live: withTool(store, claudeRunner), dry: dryRunner });
const app = express();

// This server starts agents, so only pages it serves itself may talk to it.
const hosts = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`, '127.0.0.1:5173', 'localhost:5173']);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!hosts.has(req.headers.host ?? '') || (origin && !hosts.has(origin.replace(/^http:\/\//, '')))) { res.status(403).json({ error: 'Forbidden' }); return; }
  next();
});
app.use('/api', express.json({ limit: '10mb' }));

const find = (req: Request) => {
  const wf = store.get(String(req.params.id));
  if (!wf) throw new UserError('This workflow no longer exists.');
  return wf;
};

app.get('/api/workflows', (_q, res) => {
  if (!store.list().length) store.save(fromTemplate('full'));
  res.json(store.list().map(({ id, name }) => ({ id, name })));
});
app.post('/api/workflows', (req, res) => {
  const { template, name, workflow } = req.body ?? {};
  const wf = workflow ? normalize(workflow) : fromTemplate(String(template ?? 'blank'), name);
  wf.id = uid('wf');
  wf.updatedAt = new Date().toISOString();
  // A copy or an import may point at different code: the person confirms again.
  wf.project.sanitized = false;
  store.save(wf);
  res.json(wf);
});
app.get('/api/workflows/:id', (req, res) => { res.json({ workflow: find(req), run: engine.run(String(req.params.id)) }); });
app.put('/api/workflows/:id', (req, res) => {
  const old = find(req);
  const wf = normalize(req.body);
  wf.id = old.id;
  wf.updatedAt = new Date().toISOString();
  store.save(wf);
  engine.onSaved(wf);
  res.json({ ok: true, issues: validate(wf) });
});
app.delete('/api/workflows/:id', (req, res) => {
  const wf = find(req);
  if (engine.busy(wf.id)) throw new UserError('Stop the run before deleting this workflow.');
  store.remove(wf.id);
  engine.forget(wf.id);
  res.json({ ok: true });
});
app.post('/api/workflows/:id/action', (req, res) => { res.json(engine.act(find(req).id, req.body)); });
app.get('/api/workflows/:id/nodes/:node/log', (req, res) => { res.json(store.readLog(find(req).id, req.params.node)); });
app.get('/api/workflows/:id/nodes/:node/artifacts', (req, res) => {
  const wf = find(req);
  const n = wf.nodes.find((x) => x.id === req.params.node);
  res.json(n ? store.artifacts(wf, n) : []);
});
const stage = (req: Request) => {
  const wf = find(req), n = wf.nodes.find((x) => x.id === req.params.node);
  if (!n) throw new UserError('This stage no longer exists.');
  return { wf, n };
};
app.get('/api/workflows/:id/nodes/:node/view', async (req, res) => {
  const { wf, n } = stage(req);
  res.json(await stageView(store, wf, n, typeof req.query.sheet === 'string' ? req.query.sheet : undefined));
});
app.get('/api/workflows/:id/rules-sheet.:format', (req, res) => {
  const wf = find(req), format = req.params.format === 'csv' ? 'csv' : 'xlsx';
  const data = rulesSheet(store, wf, format);
  res.set({ 'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${wf.project.name}-rules-signoff.${format}"` });
  res.send(data);
});
/** Opens a terminal window that follows this stage's activity. */
app.post('/api/workflows/:id/nodes/:node/terminal', (req, res) => {
  const { wf, n } = stage(req);
  const q = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
  const command = [process.execPath, path.join(ROOT, 'server/watch.ts'), store.logPath(wf.id, n.id), n.data.title.replace(/[^\p{L}\p{N} _/-]/gu, '')].map(q).join(' ');
  if (process.platform !== 'darwin') { res.json({ opened: false, command }); return; }
  const dir = path.join(store.root, 'data/terminal');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${n.id}.command`);
  fs.writeFileSync(file, `#!/bin/sh\nclear\nexec ${command}\n`, { mode: 0o755 });
  execFile('open', ['-a', 'Terminal', file], { timeout: 10_000 }, (err) => res.json({ opened: !err, command }));
});
app.post('/api/workflows/:id/upload', express.raw({ type: 'application/octet-stream', limit: '50mb' }), (req, res) => {
  const wf = find(req);
  const name = path.basename(String(req.query.name ?? '')).replace(/[^\w.-]+/g, '_').replace(/^\.+/, '');
  if (!name || !Buffer.isBuffer(req.body) || !req.body.length) throw new UserError('Choose a file that is not empty.');
  const dir = path.join(store.workspace(wf.id), 'inputs');
  fs.mkdirSync(dir, { recursive: true });
  const rel = `inputs/${Date.now()}-${name}`;
  fs.writeFileSync(path.join(store.workspace(wf.id), rel), req.body);
  res.json({ path: rel });
});
/** A quick look at file names only, to catch a source folder that is obviously not sanitized or not Java/JSP. */
app.post('/api/check-source', (req, res) => {
  const dir = String(req.body?.source ?? '');
  if (!path.isAbsolute(dir) || !fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) { res.json({ ok: false, warnings: ['This folder does not exist. Use an absolute path.'] }); return; }
  const flagged: string[] = [];
  let java = 0, seen = 0;
  const todo = [dir];
  while (todo.length && seen < 50_000) {
    const d = todo.pop()!;
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      seen++;
      const rel = path.relative(dir, path.join(d, e.name));
      if (['.git', '.svn', '.hg'].includes(e.name)) { flagged.push(rel); continue; }
      if (e.isDirectory()) { if (e.name !== 'node_modules') todo.push(path.join(d, e.name)); continue; }
      if (/\.(java|jsp|jspx|tag)$/i.test(e.name)) java++;
      if (/^\.env|\.(pem|key|jks|p12|pfx|keystore|dump|bak|log)$/i.test(e.name)) flagged.push(rel);
    }
  }
  const warnings: string[] = [];
  if (!java) warnings.push('No Java or JSP files were found. Only JSP/Java applications are supported for now.');
  if (flagged.length) warnings.push(`Check these before running, they often hold secrets: ${flagged.slice(0, 8).join(', ')}${flagged.length > 8 ? ` and ${flagged.length - 8} more` : ''}.`);
  res.json({ ok: true, java, warnings });
});
app.get('/api/health', (_q, res) => {
  execFile(process.env.CLAUDE_BIN || 'claude', ['plugin', 'list', '--json'], { timeout: 20_000 }, (err, out) => {
    if (err) { res.json({ claude: !('code' in err && err.code === 'ENOENT'), plugin: null }); return; }
    res.json({ claude: true, plugin: out.includes('code-modernization') });
  });
});
/** What the scan and build stages rely on, on this computer. */
app.get('/api/tools', async (_q, res) => {
  const ask = (cmd: string, args: string[]) => new Promise<string>((ok) => execFile(cmd, args, { timeout: 8000 }, (err, out, errOut) => ok(err ? '' : `${out}${errOut}`.split('\n')[0].trim())));
  const [docker, java, maven] = await Promise.all([ask('docker', ['info', '--format', '{{.ServerVersion}}']), ask('java', ['-version']), ask('mvn', ['-v'])]);
  res.json({ docker: !!docker, java, maven: maven.replace(/\x1b\[[\d;]*m/g, '') });
});
app.get('/api/workflows/:id/events', (req, res) => {
  const { id } = find(req);
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const send = (type: string, data: unknown) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
  const onRun = (r: RunState) => { if (r.workflowId === id) send('run', r); };
  const onLog = (w: string, nodeId: string, entry: LogEntry) => { if (w === id) send('log', { nodeId, entry }); };
  const onCleared = (w: string) => { if (w === id) send('cleared', {}); };
  engine.on('run', onRun).on('log', onLog).on('cleared', onCleared);
  send('run', engine.run(id));
  const beat = setInterval(() => res.write(': \n\n'), 25_000);
  req.on('close', () => { clearInterval(beat); engine.off('run', onRun).off('log', onLog).off('cleared', onCleared); });
});

// Reports are built from untrusted code: the sandbox gives them their own origin, away from the API.
app.get('/files/:id/*path', (req, res) => {
  const rel = ([] as string[]).concat(req.params.path).join('/');
  const file = /^(analysis|modernized|inputs|intent\.md)(\/|$)/.test(rel) ? store.resolve(String(req.params.id), rel) : undefined;
  if (!file || !fs.statSync(file).isFile()) { res.status(404).send('Not found'); return; }
  res.set({ 'Content-Security-Policy': 'sandbox allow-scripts allow-popups allow-downloads', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  if (/^modernized\//.test(rel) || /\.(md|json|csv|txt|mmd|patch|ya?ml)$/i.test(file)) res.type('text/plain; charset=utf-8');
  const root = fs.realpathSync(store.workspace(String(req.params.id)));
  res.sendFile(path.relative(root, file), { root, dotfiles: 'deny' });
});

app.use(express.static(path.join(ROOT, 'dist')));
app.use((err: Error, _q: Request, res: Response, _n: NextFunction) => {
  if (!(err instanceof UserError || err instanceof SheetError)) console.error(err);
  res.status(400).json({ error: err.message });
});

const server = app.listen(PORT, '127.0.0.1', () => console.log(`Agentic Modernisation Workflow: http://127.0.0.1:${PORT}`));
server.on('error', (e) => { console.error(e.message); process.exit(1); });
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { engine.killAll(); setTimeout(() => process.exit(0), 300); });
