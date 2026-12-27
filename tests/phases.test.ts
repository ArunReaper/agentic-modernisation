import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { AgentJob, Outcome, Runner } from '../server/agent.ts';
import { restoreCheckpoint, saveCheckpoint } from '../server/checkpoints.ts';
import { Engine } from '../server/engine.ts';
import { buildPhases } from '../server/results.ts';
import { Store } from '../server/store.ts';
import { fromTemplate, makeNode } from '../shared/stages.ts';
import { normalize } from '../shared/graph.ts';
import type { Workflow } from '../shared/types.ts';

const phase = (n: number, name: string, command = 'transform') => `#### Phase ${n} — ${name}\nCommand: /code-modernization:modernize-${command}\nModules: ${name}\nScale: S\nRisk: low\n`;
const BRIEF = `# Brief\n\n${phase(1, 'core')}\n${phase(2, 'web')}\n${phase(3, 'jobs')}\n`;

type Step = (write: (rel: string, text: string) => void, job: AgentJob) => Partial<Outcome> | void;
function setup(steps: Step[], brief = BRIEF) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-')), src = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-'));
  const start = makeNode('start'), gen = makeNode('agent', undefined, 'codegen'), after = makeNode('agent'), end = makeNode('end');
  gen.data.values = { approach: 'transform' };
  after.data.command = 'check';
  const nodes = [start, gen, after, end];
  const wf: Workflow = {
    ...fromTemplate('blank'), nodes, edges: nodes.slice(1).map((n, i) => ({ id: `e${i}`, source: nodes[i].id, target: n.id, sourceHandle: 'out', targetHandle: 'in' })),
    project: { name: 'shop', source: src, currentStack: '', targetStack: 'Java 21', sanitized: true },
  };
  const store = new Store(root);
  store.save(wf);
  const ws = store.workspace(wf.id);
  const write = (rel: string, text: string) => { fs.mkdirSync(path.dirname(path.join(ws, rel)), { recursive: true }); fs.writeFileSync(path.join(ws, rel), text); };
  write('analysis/shop/MODERNIZATION_BRIEF.md', brief);
  const jobs: AgentJob[] = [];
  const runner: Runner = (j) => {
    if (j.node.id !== gen.id) return { done: Promise.resolve({ status: 'complete', text: 'ok', costUsd: 0 }), kill() {} };
    jobs.push(j);
    j.onSession(j.sessionId ?? `s${jobs.length}`);
    return { done: new Promise((r) => setTimeout(() => r({ status: 'complete', text: 'built', costUsd: 1, ...steps.shift()?.(write, j) }), 5)), kill() {} };
  };
  const engine = new Engine(store, { live: runner, dry: runner });
  const act = async (a: Parameters<Engine['act']>[1]) => { engine.act(wf.id, a); while (engine.busy(wf.id)) await once(engine, 'run'); return engine.run(wf.id).nodes[gen.id]; };
  const has = (rel: string) => fs.existsSync(path.join(ws, rel));
  return { wf, store, engine, jobs, act, write, has, ws, gen: gen.id, after: after.id };
}
const build = (n: number, file: string): Step => (w) => { w(`modernized/${file}`, `phase ${n}`); w(`analysis/shop/build/PHASE_${n}.md`, 'report'); };
const status = (r: { phases?: { status: string }[] }) => r.phases!.map((p) => p.status);

test('each phase gets its own session and waits for a named person', async () => {
  const t = setup([build(1, 'a.txt'), build(2, 'b.txt'), build(3, 'c.txt')]);
  let r = await t.act({ type: 'start', mode: 'live' });
  assert.deepEqual([r.status, r.waitReason, status(r)], ['waiting', 'phase', ['waiting', 'idle', 'idle']]);
  assert.deepEqual(r.phases![0].changed, { added: 1, modified: 0, deleted: 0 });
  assert.equal(t.jobs.length, 1);
  assert.match(t.jobs[0].facts!, /Phase 1, core/);
  assert.throws(() => t.engine.act(t.wf.id, { type: 'approvePhase', nodeId: t.gen, by: ' ' }), /name/);
  r = await t.act({ type: 'approvePhase', nodeId: t.gen, by: 'Sam' });
  assert.deepEqual(status(r), ['done', 'waiting', 'idle']);
  assert.equal(t.jobs[1].reply, undefined);
  assert.equal(t.jobs[1].sessionId, undefined);
  assert.match(t.jobs[1].facts!, /Phase 2, web[\s\S]*Phase 1 \(analysis\/shop\/build\/PHASE_1\.md\)[\s\S]*Sam released/);
  assert.equal(t.engine.run(t.wf.id).nodes[t.after]?.status ?? 'idle', 'idle');
  r = await t.act({ type: 'approvePhase', nodeId: t.gen, by: 'Sam' });
  assert.deepEqual([r.status, status(r), r.costUsd], ['done', ['done', 'done', 'done'], 3]);
  assert.equal(t.engine.run(t.wf.id).status, 'completed');
});

test('a failed phase is retried alone, in a new session or in the same one', async () => {
  const t = setup([build(1, 'a.txt'), () => ({ status: 'failed', error: 'boom' }), () => ({ status: 'failed', error: 'again' }), build(2, 'b.txt')]);
  await t.act({ type: 'start', mode: 'live' });
  let r = await t.act({ type: 'approvePhase', nodeId: t.gen, by: 'Sam' });
  assert.deepEqual([r.status, r.error, status(r)], ['failed', 'boom', ['done', 'failed', 'idle']]);
  r = await t.act({ type: 'reply', nodeId: t.gen, text: 'go on' });
  assert.deepEqual([t.jobs[2].sessionId, r.status], ['s2', 'failed']);
  r = await t.act({ type: 'continue', mode: 'live' });
  assert.equal(t.jobs[3].sessionId, undefined);
  assert.match(t.jobs[3].facts!, /Phase 2, web/);
  assert.deepEqual(status(r), ['done', 'waiting', 'idle']);
});

test('a phase without a fresh report is not accepted', async () => {
  const t = setup([(w) => w('modernized/a.txt', 'x'), (w) => w('modernized/a.txt', 'y')]);
  assert.match((await t.act({ type: 'start', mode: 'live' })).error!, /PHASE_1\.md/);
  t.write('analysis/shop/build/PHASE_1.md', 'old');
  fs.utimesSync(path.join(t.ws, 'analysis/shop/build/PHASE_1.md'), new Date(0), new Date(0));
  assert.match((await t.act({ type: 'retry', nodeId: t.gen })).error!, /not updated/);
});

test('going back restores the code before a phase and repeats from there', async () => {
  const t = setup([build(1, 'a.txt'), (w) => { build(2, 'web/b.txt')(w, null as never); w('modernized/a.txt', 'spoiled'); }, build(2, 'b2.txt')]);
  await t.act({ type: 'start', mode: 'live' });
  await t.act({ type: 'approvePhase', nodeId: t.gen, by: 'Sam' });
  const r = await t.act({ type: 'rebuildPhase', nodeId: t.gen, phase: 1 });
  assert.equal(fs.readFileSync(path.join(t.ws, 'modernized/a.txt'), 'utf8'), 'phase 1');
  assert.deepEqual([t.has('modernized/web'), t.has('modernized/b2.txt')], [false, true]);
  assert.deepEqual(status(r), ['done', 'waiting', 'idle']);
  assert.equal(r.phases![0].approvedBy, 'Sam');
});

test('ending early leaves phases out, and later corrections do not start them', async () => {
  const t = setup([build(1, 'a.txt'), (w) => w('modernized/a.txt', 'fixed')]);
  await t.act({ type: 'start', mode: 'live' });
  let r = await t.act({ type: 'approvePhase', nodeId: t.gen, by: 'Sam', finish: true });
  assert.deepEqual([r.status, status(r)], ['done', ['done', 'skipped', 'skipped']]);
  assert.equal(t.engine.run(t.wf.id).status, 'completed');
  r = await t.act({ type: 'reply', nodeId: t.gen, text: 'fix it' });
  assert.match(t.jobs[1].facts!, /Phases 2, 3 were left out/);
  assert.deepEqual([r.status, status(r), t.jobs.length], ['done', ['done', 'skipped', 'skipped'], 2]);
});

test('phases follow the chosen approach; a brief without phases is built in one session', async () => {
  const mixed = setup([], `${phase(1, 'a', 'uplift')}\n${phase(2, 'b')}\n`);
  assert.deepEqual(buildPhases(mixed.store, mixed.wf, mixed.wf.nodes[1]).map((p) => p.n), [2]);
  mixed.wf.nodes[1].data.values = { approach: 'reimagine' };
  assert.deepEqual(buildPhases(mixed.store, mixed.wf, mixed.wf.nodes[1]).map((p) => p.n), [1, 2]);
  const t = setup([(w) => w('modernized/a.txt', 'x')], '# Brief without phases');
  const r = await t.act({ type: 'start', mode: 'live' });
  assert.deepEqual([r.status, r.phases, t.jobs[0].facts], ['done', undefined, undefined]);
});

test('checkpoints include nested repositories, leave out build output and keep bytes', () => {
  const t = setup([]), id = t.wf.id, m = path.join(t.ws, 'modernized');
  t.write('modernized/app/pom.xml', '<p/>');
  t.write('modernized/app/target/x.class', 'bin');
  t.write('modernized/app/src/target/T.java', 'crlf\r\n');
  t.write('modernized/app/.gitattributes', '* text eol=lf\n');
  t.write('modernized/app/.gitignore', '*.java\n');
  execFileSync('git', ['init', '-q'], { cwd: path.join(m, 'app') });
  execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@b', 'commit', '-q', '--allow-empty', '-m', 'x'], { cwd: path.join(m, 'app') });
  fs.symlinkSync('/etc', path.join(m, 'link'));
  const one = saveCheckpoint(t.store, id, 'one');
  assert.equal(saveCheckpoint(t.store, id, 'same'), one);
  t.write('modernized/app/src/target/T.java', 'changed');
  fs.unlinkSync(path.join(m, 'link'));
  fs.symlinkSync('/etc', path.join(m, 'added-link'));
  t.write('modernized/link/inner.txt', 'now a folder');
  t.write('modernized/ünï dir/n\new.txt', 'new');
  const kept = restoreCheckpoint(t.store, id, one, 'back');
  assert.equal(fs.readFileSync(path.join(m, 'app/src/target/T.java'), 'utf8'), 'crlf\r\n');
  assert.equal(fs.readlinkSync(path.join(m, 'link')), '/etc');
  assert.deepEqual([t.has('modernized/ünï dir'), t.has('modernized/app/.git/HEAD'), t.has('modernized/app/target/x.class') && !t.has('modernized/added-link'), fs.existsSync('/etc/hosts')], [false, true, true, true]);
  restoreCheckpoint(t.store, id, kept, 'forward');
  assert.deepEqual([t.has('modernized/link/inner.txt'), t.has('modernized/ünï dir/n\new.txt')], [true, true]);
});

test('the earlier default instructions are replaced', () => {
  const wf = fromTemplate('full'), n = wf.nodes.find((x) => x.data.stageType === 'codegen')!, now = n.data.instructions;
  n.data.instructions = 'Follow the approved brief phase by phase. At each checkpoint the command defines, stop with NEEDS_INPUT and say exactly what is to be approved. When a phase is finished and others remain, end with NEEDS_INPUT and ask whether to build the next one. Use COMPLETE only when every approved phase is built.';
  assert.equal(normalize(structuredClone(wf)).nodes.find((x) => x.id === n.id)!.data.instructions, now);
});
