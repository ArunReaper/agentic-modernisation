import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Outcome, Runner } from '../server/agent.ts';
import { claudeRunner, parseStatus } from '../server/agent.ts';
import { Engine } from '../server/engine.ts';
import { Store } from '../server/store.ts';
import { arrange, fillCommand, normalize, removeNodes, validate } from '../shared/graph.ts';
import { fromTemplate, makeNode, STAGES } from '../shared/stages.ts';
import type { WFEdge, WFNode, Workflow } from '../shared/types.ts';

const edge = (source: string, target: string, sourceHandle = 'out'): WFEdge => ({ id: `${source}-${sourceHandle}-${target}`, source, target, sourceHandle, targetHandle: 'in' });
const agent = (id: string, d = {}): WFNode => { const n = makeNode('agent'); return { ...n, id, data: { ...n.data, title: id, command: `do ${id}`, ...d } }; };
const at = (n: WFNode, id: string): WFNode => ({ ...n, id });

function setup(nodes: WFNode[], edges: WFEdge[], script: Record<string, Partial<Outcome>[]> = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-'));
  const src = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-'));
  const wf: Workflow = { ...fromTemplate('blank'), nodes, edges, project: { name: 'app', source: src, currentStack: '', targetStack: 'Java 21', sanitized: true } };
  const calls: string[] = [];
  const runner: Runner = (j) => {
    calls.push(j.reply ? `${j.node.id}<${j.reply}` : j.node.id);
    j.onSession(`s-${j.node.id}`);
    const o = script[j.node.id]?.shift() ?? {};
    return { done: new Promise((r) => setTimeout(() => r({ status: 'complete', text: `${j.node.id} ok`, costUsd: 1, ...o }), 5)), kill() {} };
  };
  const store = new Store(root);
  store.save(wf);
  const engine = new Engine(store, { live: runner, dry: runner });
  const settle = async () => { while (engine.busy(wf.id)) await once(engine, 'run'); return engine.run(wf.id); };
  return { wf, store, engine, calls, settle, src };
}
const chain = (...agents: WFNode[]) => {
  const nodes = [at(makeNode('start'), 'S'), ...agents, at(makeNode('end'), 'E')];
  return [nodes, nodes.slice(1).map((n, i) => edge(nodes[i].id, n.id))] as const;
};

test('runs in order, passes through skipped stages, completes', async () => {
  const t = setup(...chain(agent('a'), agent('b', { skip: true }), agent('c')));
  t.engine.act(t.wf.id, { type: 'start', mode: 'live' });
  const run = await t.settle();
  assert.deepEqual(t.calls, ['a', 'c']);
  assert.equal(run.nodes.b.status, 'skipped');
  assert.equal(run.status, 'completed');
});

test('question → reply resumes the session; approval needs a name; costs add up', async () => {
  const t = setup(...chain(agent('a', { approval: true }), agent('b')), { a: [{ status: 'question' }] });
  t.engine.act(t.wf.id, { type: 'start', mode: 'live' });
  assert.equal((await t.settle()).nodes.a.waitReason, 'question');
  t.engine.act(t.wf.id, { type: 'reply', nodeId: 'a', text: 'yes' });
  const run = await t.settle();
  assert.equal(run.nodes.a.waitReason, 'approval');
  assert.equal(run.nodes.a.costUsd, 2);
  assert.deepEqual(t.calls, ['a', 'a<yes']);
  assert.throws(() => t.engine.act(t.wf.id, { type: 'approve', nodeId: 'a', by: ' ' }), /name/);
  t.engine.act(t.wf.id, { type: 'approve', nodeId: 'a', by: 'Sam' });
  assert.equal((await t.settle()).status, 'completed');
});

test('branch takes the matching path and joins again', async () => {
  const b = at(makeNode('branch'), 'B');
  b.data.cases = [{ id: 'bad', label: 'x', source: 'output', path: '', op: 'contains', value: 'not proven' }];
  const nodes = [at(makeNode('start'), 'S'), agent('a'), b, agent('fix'), agent('ship'), agent('last'), at(makeNode('end'), 'E')];
  const edges = [edge('S', 'a'), edge('a', 'B'), edge('B', 'fix', 'bad'), edge('B', 'ship', 'else'), edge('fix', 'last'), edge('ship', 'last'), edge('last', 'E')];
  const t = setup(nodes, edges, { a: [{ text: 'core: NOT PROVEN' }] });
  t.engine.act(t.wf.id, { type: 'start', mode: 'live' });
  const run = await t.settle();
  assert.deepEqual(t.calls, ['a', 'fix', 'last']);
  assert.equal(run.nodes.ship.status, 'bypassed');
  assert.equal(run.status, 'completed');
});

test('failure halts, retry goes on, missing outputs count as failure', async () => {
  const t = setup(...chain(agent('a'), agent('b', { outputs: ['analysis/{{name}}/R.md'] })), { a: [{ status: 'failed', error: 'boom' }] });
  t.engine.act(t.wf.id, { type: 'start', mode: 'live' });
  assert.equal((await t.settle()).status, 'failed');
  assert.deepEqual(t.calls, ['a']);
  t.engine.act(t.wf.id, { type: 'retry', nodeId: 'a' });
  assert.match((await t.settle()).nodes.b.error!, /analysis\/app\/R\.md/);
  fs.mkdirSync(path.join(t.store.workspace(t.wf.id), 'analysis/app'));
  fs.writeFileSync(path.join(t.store.workspace(t.wf.id), 'analysis/app/R.md'), 'x');
  t.engine.act(t.wf.id, { type: 'continue', mode: 'live' });
  assert.equal((await t.settle()).status, 'completed');
  assert.deepEqual(t.calls, ['a', 'b' , 'b'].toSpliced(1, 0, 'a'));
});

test('run from here, run only this, stop, pause', async () => {
  const t = setup(...chain(agent('a'), agent('b'), agent('c')));
  t.engine.act(t.wf.id, { type: 'runOnly', nodeId: 'b', mode: 'live' });
  assert.equal((await t.settle()).status, 'idle');
  t.engine.act(t.wf.id, { type: 'runFrom', nodeId: 'b', mode: 'live' });
  assert.equal((await t.settle()).status, 'completed');
  assert.deepEqual(t.calls, ['b', 'b', 'c']);
  t.engine.act(t.wf.id, { type: 'start', mode: 'live' });
  t.engine.act(t.wf.id, { type: 'pause' });
  assert.equal((await t.settle()).status, 'paused');
  t.engine.act(t.wf.id, { type: 'resume' });
  t.engine.act(t.wf.id, { type: 'stop' });
  const run = await t.settle();
  assert.equal(run.status, 'stopped');
  assert.equal(run.nodes.b.status, 'failed');
});

test('a stage with an unfilled form waits, then runs', async () => {
  const n = at(makeNode('agent', undefined, 'intent'), 'i');
  const t = setup(...chain(n));
  t.engine.act(t.wf.id, { type: 'start', mode: 'live' });
  assert.equal((await t.settle()).nodes.i.waitReason, 'input');
  const wf = structuredClone(t.wf);
  wf.nodes[1].data.values = { intent: '**keep** it' };
  wf.nodes[1].data.outputs = ['intent.md'];
  t.store.save(wf);
  t.engine.onSaved(wf);
  t.engine.act(wf.id, { type: 'submit', nodeId: 'i' });
  assert.equal((await t.settle()).status, 'completed');
  assert.match(fs.readFileSync(path.join(t.store.workspace(wf.id), 'intent.md'), 'utf8'), /\*\*keep\*\* it/);
});

test('live runs are refused without a sanitized, existing source', () => {
  const t = setup(...chain(agent('a')));
  t.store.save({ ...t.wf, project: { ...t.wf.project, sanitized: false } });
  assert.throws(() => t.engine.act(t.wf.id, { type: 'start', mode: 'live' }), /sanitized/);
  t.store.save({ ...t.wf, project: { ...t.wf.project, name: '../x' } });
  assert.throws(() => t.engine.act(t.wf.id, { type: 'start', mode: 'live' }), /application name/);
});

test('files outside the workspace, the legacy link included, are not served', () => {
  const t = setup(...chain(agent('a')));
  fs.writeFileSync(path.join(t.src, 'secret'), 'x');
  t.store.prepareWorkspace(t.wf);
  assert.equal(t.store.resolve(t.wf.id, 'legacy/app/secret'), undefined);
  assert.equal(t.store.resolve(t.wf.id, '../../data/workflows'), undefined);
});

test('graph helpers: template, delete re-joins, snake layout, quoting', () => {
  const wf = fromTemplate('full');
  assert.equal(new Set(wf.nodes.map((n) => n.data.stageType).filter(Boolean)).size, STAGES.length);
  assert.deepEqual(validate(wf), []);
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(wf))).nodes, JSON.parse(JSON.stringify(wf.nodes)));
  const r = removeNodes(wf.nodes, wf.edges, [wf.nodes[3].id, wf.nodes[4].id]);
  assert.ok(r.edges.some((e) => e.source === wf.nodes[2].id && e.target === wf.nodes[5].id));
  const laid = arrange(r.nodes, r.edges);
  assert.equal(new Set(laid.map((n) => `${n.position.x},${n.position.y}`)).size, laid.length);
  assert.equal(fillCommand('/x {{name}} "{{t}}"', { name: 'a', t: 'Java "21"\nrm' }), '/x a "Java  21 rm"');
  assert.equal(fillCommand('/x {{name}} "{{t}}"', { name: 'a', t: '' }), '/x a');
});

test('claude process: arguments, stream parsing, status line', async () => {
  const t = setup(...chain(agent('a')));
  const ws = t.store.prepareWorkspace(t.wf);
  const bin = path.join(ws, 'fake-claude');
  fs.writeFileSync(bin, `#!/usr/bin/env node
const fs=require('fs');fs.writeFileSync('args.json',JSON.stringify({args:process.argv.slice(2),input:fs.readFileSync(0,'utf8')}));
const p=(o)=>console.log(JSON.stringify(o));
p({type:'system',subtype:'init',session_id:'abc',model:'m'});
p({type:'assistant',message:{content:[{type:'text',text:'hello'},{type:'tool_use',name:'Read',input:{file_path:'x'}}]}});
p({type:'result',subtype:'success',is_error:false,result:'Approve?\\n\\nSTAGE_STATUS: NEEDS_INPUT',total_cost_usd:0.5});`, { mode: 0o755 });
  process.env.CLAUDE_BIN = bin;
  const logs: string[] = [];
  let sid = '';
  const o = await claudeRunner({ wf: t.wf, node: t.wf.nodes[1], workspace: ws, upstream: '', log: (k, x) => logs.push(`${k}:${x}`), onSession: (s) => { sid = s; } }).done;
  assert.deepEqual({ ...o, error: undefined }, { status: 'question', text: 'Approve?', costUsd: 0.5, error: undefined });
  assert.equal(sid, 'abc');
  assert.ok(logs.includes('text:hello') && logs.includes('tool:Read: x'));
  const seen = JSON.parse(fs.readFileSync(path.join(ws, 'args.json'), 'utf8'));
  assert.equal(seen.input, 'do a');
  assert.ok(!seen.args.some((x: string) => /dangerously|bypass/.test(x)));
  assert.equal(parseStatus('done, trust me').status, 'question');
});
