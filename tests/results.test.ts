import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Runner } from '../server/agent.ts';
import { systemPrompt } from '../server/agent.ts';
import { Engine } from '../server/engine.ts';
import { parsePhases, recordReviews, rulesSheet, scanReport, sheetOf, stageView, verification, withTool } from '../server/results.ts';
import { checkSheet, parseCsv, parseRules, toCsv, toXlsx } from '../server/sheet.ts';
import { Store } from '../server/store.ts';
import { strToU8, zipSync } from 'fflate';
import { builderBefore, normalize } from '../shared/graph.ts';
import { fromTemplate, stageDef } from '../shared/stages.ts';

const RULES = `# Business Rules — shop

| ID | Name | Category | Priority | Source | Confidence |
|---|---|---|---|---|---|
| RULE-001 | Line total | Calculation | P0 | \`src/Order.java:1\` | High |

## Calculation

### RULE-001: Line total
**Category:** Calculation
**Priority:** P0
**Source:** \`src/Order.java:1\`
**Plain English:** The line total is quantity times price.
**Specification:**
  Given an order line with quantity q and price p
  When  the total is calculated
  Then  total = q * p
  And   no rounding is applied
**Parameters:** none
**Confidence:** High

### RULE-002: Discount / large orders
**Category:** Calculation
**Priority:** P0
**Source:** \`src/Order.java:4-9\`
**Plain English:** Orders over 100 get 10% off, "always"; see <b>.
**Specification:**
  Given an order total above 100
  When  the invoice is made
  Then  10% is taken off
**Suspected defect:** The limit is compared before tax
**Confidence:** Medium — Is the limit 100 or 1,000?

## Validation

### RULE-003: Quantity must be positive
**Category:** Validation
**Priority:** P1
**Source:** \`src/Order.java:12\`
**Plain English:** =1+1 is refused.
**Specification:**
  Given a quantity below 1
  When  the line is saved
  Then  =error, nothing is saved
**Confidence:** High

## Rules requiring SME confirmation

- **RULE-002** (Medium): Is the limit 100 or 1,000?
`;

function workspace(files: Record<string, string> = {}) {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'wf-')));
  const src = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-'));
  const wf = fromTemplate('full');
  wf.project = { name: 'shop', source: src, currentStack: 'JSP', targetStack: 'Java 21', sanitized: true };
  store.save(wf);
  store.prepareWorkspace(wf);
  const put = (rel: string, text: string | Buffer) => { const f = path.join(store.workspace(wf.id), rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  put('analysis/shop/BUSINESS_RULES.md', RULES);
  for (const [k, v] of Object.entries(files)) put(k, v);
  const node = (type: string) => wf.nodes.find((n) => n.data.stageType === type)!;
  const get = (rel: string) => fs.readFileSync(path.join(store.workspace(wf.id), rel), 'utf8');
  return { store, wf, put, get, node };
}

test('rule cards are read completely', () => {
  const r = parseRules(RULES);
  assert.equal(r.length, 3);
  assert.equal(r[0].then, 'total = q * p\n  And   no rounding is applied');
  assert.deepEqual([r[1].given, r[1].when, r[1].then, r[1].source, r[1].confidence], ['an order total above 100', 'the invoice is made', '10% is taken off', 'src/Order.java:4-9', 'Medium']);
  assert.equal(r[1].question, 'Is the limit 100 or 1,000?\nSuspected defect: The limit is compared before tax');
  assert.equal(r[2].then, '=error, nothing is saved');
});

test('an untouched sheet comes back without changes, in both formats, and is always the same file', async () => {
  const { store, wf, put } = workspace();
  for (const f of ['csv', 'xlsx']) {
    const data = rulesSheet(store, wf, f);
    assert.deepEqual(data, rulesSheet(store, wf, f));
    put(`inputs/s.${f}`, data);
    const c = await sheetOf(store, wf, `inputs/s.${f}`);
    assert.deepEqual([c.problems, c.counts.blank, c.rules.flatMap((r) => r.changes)], [[], 3, []], f);
  }
  assert.match(toCsv(parseRules(RULES)).toString(), /"'=error, nothing is saved"/);
  await assert.rejects(sheetOf(store, wf, 'legacy/s.csv'), /not found/);
});

test('answers and corrections are recorded in the plugin format; unclear sheets are refused', async () => {
  const { store, wf, put, get } = workspace();
  const rows = parseCsv(rulesSheet(store, wf, 'csv').toString()).filter((r) => r.length > 1);
  const col = (h: string) => rows[0].indexOf(h);
  const save = (sep = ',') => put('inputs/s.csv', rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(sep)).join('\n'));
  rows[1][col('Verified')] = 'Yes';
  rows[2][col('Verified')] = 'yes'; rows[2][col('Then')] = '12% is taken off';
  rows[3][col('Verified')] = 'maybe';
  save();
  const bad = await sheetOf(store, wf, 'inputs/s.csv');
  assert.match(bad.problems[0], /RULE-003 has "maybe"/);
  assert.throws(() => recordReviews(store, wf, bad), /Correct the sheet/);
  assert.equal(fs.existsSync(path.join(store.workspace(wf.id), 'analysis/shop/RULE_REVIEWS.json')), false);

  rows[3][col('Verified')] = ''; save(';');
  const facts = recordReviews(store, wf, await sheetOf(store, wf, 'inputs/s.csv'), '2026-01-01T00:00:00Z');
  const saved = JSON.parse(get('analysis/shop/RULE_REVIEWS.json'));
  assert.deepEqual(saved, { system: 'shop', version: 1, reviews: {
    'RULE-001': { verdict: 'confirmed', at: '2026-01-01T00:00:00Z', title: 'Line total' },
    'RULE-002': { verdict: 'wrong', at: '2026-01-01T00:00:00Z', title: 'Discount / large orders', note: 'Then corrected to: 12% is taken off' },
  } });
  assert.match(facts, /without an answer: RULE-003 \(P1\)/);
  assert.match(get('analysis/shop/RULE_REVIEWS.md'), /## Not reviewed\n\n- RULE-003/);

  rows.splice(3, 1); rows.push([...rows[1]], rows[1].map((c, i) => (i ? c : 'RULE-099'))); save();
  const c = await sheetOf(store, wf, 'inputs/s.csv');
  assert.equal(c.problems.length, 2);
  assert.equal(c.rules[2].absent, true);
  put('inputs/x.csv', 'a,b\n1,2');
  await assert.rejects(sheetOf(store, wf, 'inputs/x.csv'), /Rule ID/);
  put('inputs/x.xlsx', 'not a zip');
  await assert.rejects(sheetOf(store, wf, 'inputs/x.xlsx'), /could not be read/);
});

test('the tool writes the sheet after extraction and records answers before the submission agent starts', async () => {
  const { store, wf, put, get, node } = workspace();
  let prompt = '';
  const agent: Runner = (j) => { prompt = systemPrompt(j); return { done: Promise.resolve({ status: 'complete', text: 'ok', costUsd: 2 }), kill() {} }; };
  const run = withTool(store, agent), base = { wf, workspace: '', upstream: '', log() {}, onSession() {} };
  node('rules').data.values = { format: 'csv' };
  assert.equal((await run({ ...base, node: node('rules') }).done).status, 'complete');
  assert.match(get('analysis/shop/rules-signoff.csv'), /RULE-003/);
  put('analysis/shop/BUSINESS_RULES.md', '# nothing');
  const failed = await run({ ...base, node: node('rules') }).done;
  assert.deepEqual([failed.status, failed.costUsd], ['failed', 2]);
  put('analysis/shop/BUSINESS_RULES.md', RULES);

  prompt = '';
  const sub = node('rules-submit');
  sub.data.values = { sheet: 'inputs/none.csv' };
  assert.match((await run({ ...base, node: sub }).done).error!, /not found/);
  assert.equal(prompt, '');
  sub.data.values = { sheet: 'analysis/shop/rules-signoff.csv' };
  await run({ ...base, node: sub }).done;
  assert.match(prompt, /Established by the tool[\s\S]*without an answer: RULE-001/);
});

const phase = (n: number, c: string) => `#### Phase ${n} — Orders ${n}\nCommand: /code-modernization:modernize-${c}      (exactly one)\nModules: orders, billing\nScale: M\nRisk: low; none\nEntry criteria:\n- [ ] x\n\n`;
test('phases of the brief are read', () => {
  assert.deepEqual(parsePhases(`## 3. Phased Sequence\n\n${phase(1, 'transform')}${phase(2, 'uplift')}## 4. Next`).map((p) => [p.n, p.name, p.command, p.modules, p.scale]), [[1, 'Orders 1', 'transform', 'orders, billing', 'M'], [2, 'Orders 2', 'uplift', 'orders, billing', 'M']]);
});

const pack = (verdict: string) => JSON.stringify({ generated: 'today', overall: { verdict }, modules: [{ name: 'orders', path: 'modernized/shop/orders', verdict, checks: [], needsPerson: [], evidence: { fresh: { differing: [{ id: 'F03', reason: 'line 1' }] } } }] });
const MD = '# V\n\n## Sign-off\n\nA person fills this in.\n\n| | |\n|---|---|\n| Name | ____ |\n\n## How each verdict is computed\n\nrules\n';

function engineOn(t: ReturnType<typeof workspace>) {
  const calls: string[] = [];
  const runner: Runner = (j) => { calls.push(`${j.node.data.stageType}${j.reply ? `<${j.reply}` : ''}`); j.onSession('s'); return { done: new Promise((r) => setTimeout(() => r({ status: 'complete', text: 'ok', costUsd: 0 }), 5)), kill() {} }; };
  const engine = new Engine(t.store, { live: runner, dry: runner });
  return { engine, calls, settle: async () => { while (engine.busy(t.wf.id)) await once(engine, 'run'); return engine.run(t.wf.id); } };
}
/** Code-Generation has run and Verification waits for its sign-off. */
function atVerification(t: ReturnType<typeof workspace>, engine: Engine) {
  const run = engine.run(t.wf.id);
  for (const n of t.wf.nodes) { run.nodes[n.id] = { status: 'done', sessionId: 's' }; if (n === t.node('verify')) break; }
  Object.assign(run.nodes[t.node('verify').id], { status: 'waiting', waitReason: 'approval' });
  Object.assign(run, { status: 'waiting', active: true, startedAt: 'x' });
  return run;
}
const eq = { 'analysis/shop/VERIFICATION.json': pack('NOT PROVEN'), 'analysis/shop/VERIFICATION.md': MD, 'analysis/shop/equivalence/orders/fresh-cases.json': '{"cases":[{"id":"F03","legacy":"a","new":"b"}]}' };

test('verification sign-off is written to the report and needs conditions when not proven', () => {
  const t = workspace(eq), { engine } = engineOn(t), id = t.node('verify').id;
  atVerification(t, engine);
  assert.throws(() => engine.act(t.wf.id, { type: 'approve', nodeId: id, by: 'Asha' }), /conditions/);
  assert.equal(t.get('analysis/shop/VERIFICATION.md'), MD);
  t.wf.nodes.filter((n) => !['verify', undefined].includes(n.data.stageType)).forEach((n) => { n.data.skip = true; });
  t.store.save(t.wf);
  engine.act(t.wf.id, { type: 'approve', nodeId: id, by: 'Asha | Rao', signoff: { role: 'QA', conditions: 'fix F03\nlater' } });
  const md = t.get('analysis/shop/VERIFICATION.md');
  assert.match(md, /\| Name \| Asha Rao \|\n\| Role \| QA \|\n\| Date \| \d{4}-\d\d-\d\d \|\n\| Decision \| accept with conditions: fix F03 later \|\n\n## How each/);
  assert.equal(engine.run(t.wf.id).nodes[id].approvedBy, 'Asha | Rao');
  engine.killAll();
});

test('approved differences are recorded on the case and the check runs again', async () => {
  const t = workspace(eq), { engine, calls, settle } = engineOn(t), id = t.node('verify').id;
  atVerification(t, engine);
  const act = (item: object) => engine.act(t.wf.id, { type: 'approveDifferences', nodeId: id, by: 'Asha', items: [{ module: 'orders', set: 'fresh', id: 'F03', why: 'intended', ...item }] });
  assert.throws(() => act({ why: ' ' }), /reason/);
  assert.throws(() => act({ id: 'F04' }), /not a difference/);
  act({});
  assert.match(JSON.parse(t.get('analysis/shop/equivalence/orders/fresh-cases.json')).cases[0].approvedDifference, /^intended \(approved by Asha, /);
  assert.equal((await settle()).nodes[id].waitReason, 'approval');
  assert.deepEqual(calls, ['verify']);
});

test('sending work back continues the build session, then verifies again', async () => {
  const t = workspace({ ...eq, 'modernized/a.txt': 'x' }), { engine, calls, settle } = engineOn(t);
  atVerification(t, engine);
  const [first, second] = t.wf.nodes.filter((n) => n.data.stageType === 'verify');
  assert.equal(builderBefore(t.wf, first.id)!.data.stageType, 'codegen');
  assert.equal(builderBefore(t.wf, second.id)!.data.stageType, 'secfix');
  engine.act(t.wf.id, { type: 'sendBack', nodeId: first.id, text: 'fix F03' });
  const run = await settle();
  assert.deepEqual(calls, ['codegen<fix F03', 'verify']);
  assert.equal(run.nodes[first.id].waitReason, 'approval');
});

test('results that cannot be read are never shown as clean', async () => {
  const t = workspace({ 'analysis/shop/security/SAST_REPORT.json': '{oops', 'analysis/shop/security/DAST_REPORT.json': '{"tools":[{"name":"ZAP","ran":"yes"}],"findings":[{"id":"D-1","severity":"Weird"}]}' });
  assert.equal(scanReport(t.store, t.wf, 'SAST')!.unreadable, true);
  const d = scanReport(t.store, t.wf, 'DAST')!;
  assert.deepEqual([d.unreadable, d.tools[0].ran, d.findings[0].severity], [false, false, 'unknown']);
  assert.equal(verification(t.store, t.wf), undefined);
  assert.equal((await stageView(t.store, t.wf, t.node('rules'))).rules!.length, 3);
});

test('stages on old defaults are updated, edited ones are kept', () => {
  const wf = fromTemplate('full'), rules = wf.nodes.find((n) => n.data.stageType === 'rules')!;
  // The defaults this tool shipped first.
  const old = "After the command has written BUSINESS_RULES.md, also write the sign-off sheet analysis/{{name}}/rules-signoff.{{format}} with one row per rule and these columns in this order: Rule ID, Title, Priority, Confidence, Given, When, Then, Source (file:line), Verified, Clarification. Leave Verified and Clarification empty. Verified accepts yes / no / clarification (for xlsx, add a drop-down validation). Escape any cell that starts with =, +, - or @ so it is stored as text. Check that the row count equals the number of rule cards and state both numbers.";
  rules.data.instructions = old;
  const get = () => normalize(structuredClone(wf)).nodes.find((n) => n.id === rules.id)!.data.instructions;
  assert.equal(get(), stageDef('rules')!.instructions);
  rules.data.instructions = `${old} Also in French.`;
  assert.equal(get(), rules.data.instructions);
});

test('the workbook has the drop-down and is read back by its own reader', async () => {
  const rules = parseRules(RULES), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'x-')), 'r.xlsx');
  fs.writeFileSync(f, toXlsx([...rules, { ...rules[0], id: 'RULE-004', title: 'a\u0007 & <b> "q" ünï' }]));
  const c = await checkSheet(f, rules);
  assert.match(c.problems[0], /RULE-004 is not one/);
});

test('files that only look like a workbook say what to do', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'x-')), rules = parseRules(RULES);
  const check = (data: Uint8Array) => { const f = path.join(dir, 'r.xlsx'); fs.writeFileSync(f, data); return checkSheet(f, rules); };
  await assert.rejects(check(zipSync({ 'Index/Document.iwa': strToU8('x'), 'preview.jpg': strToU8('x') })), /Numbers.*Export To > Excel/);
  await assert.rejects(check(Buffer.from('d0cf11e0a1b11ae1', 'hex')), /password/);
  await assert.rejects(check(zipSync({ 'a.txt': strToU8('x') })), /not an Excel workbook/);
  assert.equal((await check(toXlsx(rules))).problems.length, 0);
});

test('the brief waits for the signed-off rules, and is told when they change', async () => {
  const t = workspace({ 'analysis/shop/MODERNIZATION_BRIEF.md': '# Brief', 'analysis/shop/RULE_REVIEWS.json': '{"reviews":{}}' });
  const facts: (string | undefined)[] = [], outcomes: ('failed' | 'question')[] = ['question', 'failed', 'question', 'question'];
  const runner: Runner = (j) => { facts.push(j.facts); j.onSession('s'); return { done: new Promise((r) => setTimeout(() => r({ status: outcomes.shift()!, text: 'ok', costUsd: 0 }), 5)), kill() {} }; };
  const engine = new Engine(t.store, { live: runner, dry: runner }), id = t.wf.id, brief = t.node('brief').id, submit = t.node('rules-submit');
  const settle = async () => { while (engine.busy(id)) await once(engine, 'run'); return engine.run(id).nodes; };
  engine.run(id).nodes[submit.id] = { status: 'failed', sessionId: 's' };
  for (const type of ['runOnly', 'runFrom'] as const) assert.throws(() => engine.act(id, { type, nodeId: brief, mode: 'live' }), /Rules-Submission has not finished/);
  assert.equal(engine.run(id).nodes[submit.id].status, 'failed');
  engine.run(id).nodes[submit.id].status = 'done';
  engine.act(id, { type: 'runOnly', nodeId: brief, mode: 'live' });
  for (const type of ['retry', 'reply'] as const) assert.throws(() => engine.act(id, { type, nodeId: submit.id, text: 'x' }), /already working with the results/);
  const first = (await settle())[brief].rulesSeen;
  assert.equal(first, (await stageView(t.store, t.wf, t.node('brief'))).rulesVersion);
  t.put('analysis/shop/RULE_REVIEWS.json', '{"reviews":{"RULE-001":{"verdict":"confirmed"}}}');
  const reply = async () => { engine.act(id, { type: 'reply', nodeId: brief, text: 'go on' }); return (await settle())[brief].rulesSeen; };
  assert.equal(await reply(), first);
  assert.notEqual(await reply(), first);
  await reply();
  assert.deepEqual(facts.map((f) => /read that file again/.test(f ?? '')), [false, true, true, false]);
});

test('a skipped Rules-Submission does not hold the brief back', async () => {
  const t = workspace(), { engine, calls, settle } = engineOn(t);
  t.node('rules-submit').data.skip = true;
  t.store.save(t.wf);
  engine.act(t.wf.id, { type: 'runOnly', nodeId: t.node('brief').id, mode: 'live' });
  await settle();
  assert.deepEqual(calls, ['brief']);
});
