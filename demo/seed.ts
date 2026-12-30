import fs from 'node:fs';
import path from 'node:path';
import type { RunState, Workflow } from '../shared/types.ts';
import { FILE_DEFAULTS, fromTemplate } from '../shared/stages.ts';
import { fill } from '../shared/graph.ts';
import { rulesSheet, rulesVersion } from '../server/results.ts';
import { parseRules, toCsv } from '../server/sheet.ts';
import type { Store } from '../server/store.ts';
import { DOCS, docText, SAMPLE_SHEET, type Sample } from './runner.ts';

export const SOURCE = '/demo/daytrader7-sanitized';
export const LANDING = 'wf_demo';
const VALUES: Record<string, Record<string, string>> = {
  intent: { intent: 'Modernise DayTrader 7 to Java 21 and Spring Boot. Keep login, portfolio, quotes, and buying and selling working exactly as they do today. All the functionalities should keep working as they were in the legacy application.' },
  techspec: { scope: 'This is the whole system.', build: 'Yes you can.', tooling: 'No', prior: 'No', offlimits: 'No' },
  rules: { format: 'xlsx', depth: 'standard' },
  'rules-submit': { sheet: SAMPLE_SHEET },
  codegen: { approach: 'transform' },
  dast: { url: 'http://localhost:8080', mode: 'baseline (passive only)' },
  secfix: FILE_DEFAULTS,
  deploy: { environment: 'Containers on one Linux server, with a managed PostgreSQL database' },
};

/** Fills in what is still empty, so that a visitor can press Run at once. */
export function prefill(wf: Workflow, source = SOURCE): Workflow {
  const p = wf.project;
  wf.project = { name: p.name || 'DayTrader', source: p.source || source, currentStack: p.currentStack || 'Java 8, JSP', targetStack: p.targetStack || 'Java 21, Spring Boot, React', sanitized: p.sanitized };
  for (const n of wf.nodes) {
    const own = VALUES[n.data.stageType ?? ''];
    if (own) n.data.values = { ...Object.fromEntries(Object.entries(own).map(([k, x]) => [k, fill(x, { name: wf.project.name })])), ...Object.fromEntries(Object.entries(n.data.values ?? {}).filter(([, x]) => x)) };
  }
  return wf;
}
/** The sheet as a client would return it: every rule answered with yes. */
export function addSignedSheet(store: Store, wf: Workflow, sample: Sample) {
  const file = path.join(store.workspace(wf.id), SAMPLE_SHEET);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, toCsv(parseRules(sample.docs['BUSINESS_RULES.md'])).toString().replace(/,"",""\r\n/g, ',"yes",""\r\n'));
}

/** The workflow a visitor sees first: seven stages with the results of the real run, the rest still to do. */
export function seedLanding(store: Store, sample: Sample, source = SOURCE): Workflow {
  const wf = prefill(fromTemplate('full', 'DayTrader 7 (sample)'), source);
  wf.id = LANDING;
  wf.project.sanitized = true;
  store.save(wf);
  const ws = store.prepareWorkspace(wf);
  addSignedSheet(store, wf, sample);
  fs.writeFileSync(path.join(ws, 'intent.md'), `# Intent\n\n${VALUES.intent.intent}\n`);
  const run: RunState = { workflowId: wf.id, mode: 'live', status: 'stopped', active: false, paused: false, nodes: {}, startedAt: sample.stages.intent.startedAt, endedAt: sample.stages.brief.endedAt };
  run.nodes[wf.nodes.find((n) => n.type === 'start')!.id] = { status: 'done' };
  for (const n of wf.nodes) {
    const type = n.data.stageType ?? '', s = sample.stages[type];
    if (!s) continue;
    const end = new Date(s.endedAt), dir = path.join(ws, 'analysis', wf.project.name);
    fs.mkdirSync(dir, { recursive: true });
    for (const d of DOCS[type]) { fs.writeFileSync(path.join(dir, d), docText(sample, d)); fs.utimesSync(path.join(dir, d), end, end); }
    if (type === 'rules') fs.writeFileSync(path.join(dir, 'rules-signoff.xlsx'), rulesSheet(store, wf, 'xlsx'));
    run.nodes[n.id] = { status: 'done', startedAt: s.startedAt, endedAt: s.endedAt, costUsd: s.costUsd, result: s.result, sessionId: `demo-${n.id}`, ...(type === 'brief' && { rulesSeen: rulesVersion(store, wf) }) };
    const from = Date.parse(s.startedAt), all = [...s.log, { kind: 'text' as const, text: s.result }, { kind: 'result' as const, text: 'Stage finished' }];
    all.forEach((e, i) => store.log(wf.id, n.id, { ...e, t: new Date(from + ((end.getTime() - from) * i) / (all.length - 1)).toISOString() }));
  }
  store.saveRun(run);
  return wf;
}
