import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Engine } from '../server/engine.ts';
import { parsePhases, scanReport, stageView, verification, withTool } from '../server/results.ts';
import { parseRules } from '../server/sheet.ts';
import { Store } from '../server/store.ts';
import { HOLES, LABEL, PHASES } from '../demo/invented.ts';
import { DOCS, PAGES, simulatedRunner, type Sample } from '../demo/runner.ts';
import { seedLanding } from '../demo/seed.ts';

const demo = path.resolve(import.meta.dirname, '../demo'), dir = path.join(demo, 'sample');
const docs = Object.fromEntries(fs.readdirSync(dir).filter((f) => f !== 'stages.json').map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
const sample: Sample = { docs, stages: JSON.parse(fs.readFileSync(path.join(dir, 'stages.json'), 'utf8')) };

/** The demo's own code on the real engine, real files and real checkpoints. */
function setup() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'demo-')));
  const wf = seedLanding(store, sample, fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-')));
  const engine = new Engine(store, { live: withTool(store, simulatedRunner(store, sample, 5)), dry: simulatedRunner(store, sample, 5) });
  const act = async (a: Parameters<Engine['act']>[1]) => { engine.act(wf.id, a); while (engine.busy(wf.id)) await once(engine, 'run'); return engine.run(wf.id); };
  const id = (title: string) => wf.nodes.find((n) => n.data.title === title)!.id;
  const read = (rel: string) => fs.readFileSync(path.join(store.workspace(wf.id), rel), 'utf8');
  return { store, wf, engine, act, id, read };
}

test('the published sample holds nothing private', () => {
  const all = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of all(demo)) {
    const text = fs.readFileSync(f, 'utf8');
    for (const bad of [/\/Users\//, /\/home\/\w/, /\/private\/tmp/, /\barun\b(?!reaper)/i, /uid:0:xxx/, /SECRETS\.local/, /sk-ant-/]) assert.doesNotMatch(text, bad, `${path.relative(demo, f)}: ${bad}`);
  }
});

test('the sample is complete and readable', () => {
  assert.equal(parseRules(docs['BUSINESS_RULES.md']).length, 46);
  assert.deepEqual(parsePhases(docs['MODERNIZATION_BRIEF.md']).map((p) => p.n), Object.keys(PHASES).map(Number));
  for (const f of Object.values(DOCS).flat()) assert.ok(PAGES.includes(f) ? fs.existsSync(path.join(demo, 'public/files', f)) : docs[f], f);
  for (const p of Object.values(PHASES)) for (const [f, text] of Object.entries(p.files)) assert.ok(text.slice(0, 120).includes(LABEL), `${f} is not labelled`);
});

test('a visitor can go from the first screen to the end, and invented files say so', async () => {
  const t = setup();
  assert.equal(t.engine.run(t.wf.id).status, 'stopped');
  assert.equal((await stageView(t.store, t.wf, t.wf.nodes.find((n) => n.data.stageType === 'brief')!)).rulesVersion, t.engine.run(t.wf.id).nodes[t.id('Modernisation-Brief')].rulesSeen);
  const gen = t.id('Code-Generation'), ver = t.id('Verification');
  let r = await t.act({ type: 'continue', mode: 'live' });
  for (let i = 0; i < 6; i++) { assert.equal(r.nodes[gen].waitReason ?? 'done', i < 5 ? 'phase' : 'done', r.nodes[gen].error); if (i < 5) r = await t.act({ type: 'approvePhase', nodeId: gen, by: 'Sam' }); }
  assert.equal(verification(t.store, t.wf)!.overall, 'PARTLY PROVEN');
  r = await t.act({ type: 'sendBack', nodeId: ver, text: 'Verification found the points below: gain percent' });
  assert.equal(r.nodes[ver].waitReason, 'approval', r.nodes[gen].error ?? r.nodes[ver].error);
  assert.equal(verification(t.store, t.wf)!.overall, 'PROVEN');
  r = await t.act({ type: 'approve', nodeId: ver, by: 'Sam' });
  const fix = t.id('Security-Fix');
  assert.equal(r.nodes[fix].waitReason, 'approval', JSON.stringify(r.nodes));
  const n = scanReport(t.store, t.wf, 'SAST')!.findings.length + scanReport(t.store, t.wf, 'DAST')!.findings.length;
  assert.equal(n, HOLES.length);
  assert.equal((t.read('analysis/DayTrader/security/SECURITY_FIXES.md').match(/^\| [SD]AST-/gm) ?? []).length, n);
  for (const h of HOLES.filter((x) => x.to)) assert.ok(t.read(`modernized/${h.file}`).includes(h.to!) && !t.read(`modernized/${h.file}`).includes(h.from), h.title);
  r = await t.act({ type: 'approve', nodeId: fix, by: 'Sam' });
  r = await t.act({ type: 'approve', nodeId: t.id('Re-Verification'), by: 'Sam' });
  assert.equal(r.status, 'completed');
  for (const f of ['VERIFICATION.md', 'VERIFICATION.json', 'DEPLOYMENT_PLAN.md', 'build/PHASE_1.md', 'security/SAST_REPORT.html', 'security/DAST_REPORT.md', 'security/SECURITY_FIXES.md', 'equivalence/quotes/cases.json']) assert.ok(t.read(`analysis/DayTrader/${f}`).includes(LABEL), f);
});

test('accepting the difference proves the module too', async () => {
  const t = setup(), gen = t.id('Code-Generation'), ver = t.id('Verification');
  await t.act({ type: 'continue', mode: 'live' });
  await t.act({ type: 'approvePhase', nodeId: gen, by: 'Sam', finish: true });
  const d = verification(t.store, t.wf)!.modules[0].differing[0];
  const r = await t.act({ type: 'approveDifferences', nodeId: ver, by: 'Sam', items: [{ module: 'quotes', set: d.set, id: d.id, why: 'The exact value is better' }] });
  assert.equal(r.nodes[ver].waitReason, 'approval', r.nodes[ver].error);
  assert.equal(verification(t.store, t.wf)!.overall, 'PROVEN');
});

test('starting over goes through the first stages and waits for the approval of the plan', async () => {
  const t = setup(), brief = t.id('Modernisation-Brief');
  let r = await t.act({ type: 'start', mode: 'live' });
  assert.equal(r.nodes[brief].waitReason, 'question', JSON.stringify(Object.values(r.nodes).map((n) => n.error)));
  assert.match(t.read('analysis/DayTrader/MODERNIZATION_BRIEF.md'), /waiting for approval[\s\S]*Approved by: ____/);
  assert.match(t.read('analysis/DayTrader/RULE_REVIEWS.md'), /46 confirmed/);
  r = await t.act({ type: 'reply', nodeId: brief, text: 'Approved by: Kim\nDate: 2026-12-30\nApproval covers: Full plan\nRecord this.' });
  assert.equal(r.nodes[brief].status, 'done');
  assert.match(t.read('analysis/DayTrader/MODERNIZATION_BRIEF.md'), /approved by Kim on 2026-12-30, full plan[\s\S]*Approved by: Kim/);
});
