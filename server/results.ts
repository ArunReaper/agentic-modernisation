import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DifferenceApproval, Phase, PhaseRun, ScanReport, SheetCheck, Signoff, StageView, VerifyModule, WFNode, Workflow } from '../shared/types.ts';
import { nodeValues } from '../shared/graph.ts';
import type { AgentJob, Runner } from './agent.ts';
import { cardCount, checkSheet, parseRules, SheetError, toCsv, toXlsx } from './sheet.ts';
import type { Store } from './store.ts';

/** Reading and recording results is done here, by fixed rules, so the same files always give the same answer. */
const str = (x: unknown, max = 2000) => (typeof x === 'string' ? x.slice(0, max) : typeof x === 'number' ? String(x) : '');
const arr = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const one = (s: string) => s.replace(/\s*[\r\n|]+\s*/g, ' ').trim();

function read(store: Store, wf: Workflow, rel: string) {
  if (!wf.project.name) return undefined;
  const f = store.resolve(wf.id, `analysis/${wf.project.name}/${rel}`);
  return f && fs.statSync(f).isFile() ? fs.readFileSync(f, 'utf8') : undefined;
}
function write(file: string, text: string) {
  fs.writeFileSync(`${file}.tmp`, text);
  fs.renameSync(`${file}.tmp`, file);
}

// ---- rules ------------------------------------------------------------------
export function rulesOf(store: Store, wf: Workflow) {
  const md = read(store, wf, 'BUSINESS_RULES.md');
  return md === undefined ? undefined : parseRules(md);
}
export function rulesSheet(store: Store, wf: Workflow, format: string): Buffer {
  const md = read(store, wf, 'BUSINESS_RULES.md') ?? '';
  const rules = parseRules(md), cards = cardCount(md);
  if (!rules.length) throw new SheetError('BUSINESS_RULES.md has no rule cards to put in the sheet.');
  if (rules.length !== cards || new Set(rules.map((r) => r.id)).size !== cards) throw new SheetError(`BUSINESS_RULES.md has ${cards} rule cards, but only ${new Set(rules.map((r) => r.id)).size} could be read as separate rules.`);
  return format === 'csv' ? toCsv(rules) : toXlsx(rules);
}
export async function sheetOf(store: Store, wf: Workflow, rel: string): Promise<SheetCheck> {
  const rules = rulesOf(store, wf);
  if (!rules?.length) throw new SheetError('The rules have not been extracted yet, so there is nothing to compare the sheet with.');
  const file = /^(inputs|analysis)\//.test(rel) && /\.(xlsx|csv)$/i.test(rel) ? store.resolve(wf.id, rel) : undefined;
  if (!file) throw new SheetError('The sheet was not found. Upload it again (.xlsx or .csv).');
  return checkSheet(file, rules);
}
/** Identifies the recorded rule answers; empty when there are none. */
export function rulesVersion(store: Store, wf: Workflow): string {
  const raw = read(store, wf, 'RULE_REVIEWS.json');
  return raw === undefined ? '' : createHash('sha256').update(raw).digest('hex').slice(0, 16);
}
/** Writes the reviews in the plugin's own format. Returns what the agent and the person should know. */
export function recordReviews(store: Store, wf: Workflow, check: SheetCheck, at = new Date().toISOString()): string {
  if (check.problems.length) throw new SheetError(`Correct the sheet and submit it again. ${check.problems.slice(0, 8).join(' ')}${check.problems.length > 8 ? ` And ${check.problems.length - 8} more.` : ''}`);
  const dir = path.join(store.workspace(wf.id), 'analysis', wf.project.name);
  let old: Record<string, any> = {};
  try { old = JSON.parse(read(store, wf, 'RULE_REVIEWS.json') ?? '{}').reviews ?? {}; } catch { throw new SheetError('The existing RULE_REVIEWS.json cannot be read. Move it away and try again.'); }
  const reviews: Record<string, { verdict: string; at: string; title: string; note?: string }> = { ...old };
  for (const r of check.rules) {
    if (!r.verified) continue;
    const fixes = r.changes.map((c) => `${c.column} corrected to: ${c.now || '(empty)'}`);
    // A rule the reviewer reworded is not right as extracted: the build must follow the correction.
    const verdict = r.verified === 'clarification' ? 'discuss' : r.verified === 'no' || fixes.length ? 'wrong' : 'confirmed';
    const note = [r.clarification, ...fixes].filter(Boolean).join('\n');
    reviews[r.id] = { verdict, at, title: r.title, ...(note && { note }) };
  }
  const ids = Object.keys(reviews).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const open = check.rules.filter((r) => !reviews[r.id]);
  const n = (v: string) => ids.filter((i) => reviews[i].verdict === v).length;
  write(path.join(dir, 'RULE_REVIEWS.json'), `${JSON.stringify({ system: wf.project.name, version: 1, reviews: Object.fromEntries(ids.map((i) => [i, reviews[i]])) }, null, 2)}\n`);
  write(path.join(dir, 'RULE_REVIEWS.md'), [
    `# Rule reviews: ${wf.project.name}`, '',
    `${n('confirmed')} confirmed, ${n('wrong')} wrong or corrected, ${n('discuss')} to discuss, ${open.length} not reviewed. Recorded from the signed-off sheet by the workflow tool.`, '',
    '| Rule | Verdict | When | Title | Note |', '|---|---|---|---|---|',
    ...ids.map((i) => `| ${i} | ${reviews[i].verdict} | ${one(str(reviews[i].at))} | ${one(str(reviews[i].title))} | ${one(str(reviews[i].note, 8000))} |`), '',
    ...(open.length ? ['## Not reviewed', '', ...open.map((r) => `- ${r.id} (${r.priority}): ${r.title}`), ''] : []),
  ].join('\n'));
  const mute = check.rules.filter((r) => ['no', 'clarification'].includes(r.verified) && !r.clarification && !r.changes.length);
  return [
    `Recorded: ${n('confirmed')} confirmed, ${n('wrong')} wrong or corrected, ${n('discuss')} to discuss.`,
    `Rules without an answer: ${open.length ? open.map((r) => `${r.id} (${r.priority})`).join(', ') : 'none'}.`,
    `Marked no or clarification without an explanation: ${mute.length ? mute.map((r) => `${r.id} (${r.priority})`).join(', ') : 'none'}.`,
  ].join('\n');
}

/** Wraps the agent with the steps that must not depend on a model: making the rules sheet and reading it back. */
export const withTool = (store: Store, runner: Runner): Runner => (job: AgentJob) => {
  const { wf, node } = job, type = node.data.stageType;
  if (type !== 'rules' && type !== 'rules-submit') return runner(job);
  let inner: ReturnType<Runner> | undefined, stopped = false;
  const failed = (error: string, costUsd = 0) => ({ status: 'failed' as const, text: '', costUsd, error });
  const done = (async () => {
    let facts: string | undefined;
    if (type === 'rules-submit' && job.reply === undefined) {
      facts = recordReviews(store, wf, await sheetOf(store, wf, nodeValues(wf, node).sheet ?? ''));
      job.log('info', `The tool read the sheet and wrote RULE_REVIEWS.json.\n${facts}`);
    }
    if (stopped) return failed('Stopped.');
    inner = runner({ ...job, facts });
    const o = await inner.done;
    if (type !== 'rules' || o.status !== 'complete') return o;
    try {
      const format = nodeValues(wf, node).format === 'csv' ? 'csv' : 'xlsx', rel = `analysis/${wf.project.name}/rules-signoff.${format}`;
      fs.writeFileSync(path.join(store.workspace(wf.id), rel), rulesSheet(store, wf, format));
      job.log('info', `The tool wrote ${rel} with ${rulesOf(store, wf)!.length} rules.`);
    } catch (e) { return { ...failed((e as Error).message, o.costUsd), text: o.text }; }
    return o;
  })().catch((e: Error) => failed(e.message));
  return { done, kill: () => { stopped = true; inner?.kill(); } };
};

// ---- brief --------------------------------------------------------------------
export function parsePhases(md: string): Phase[] {
  return [...md.replace(/\r\n/g, '\n').matchAll(/^#{2,5} Phase (\d+)\s*[—–:-]\s*(.*)\n([\s\S]*?)(?=^#{1,5} |(?![\s\S]))/gm)].flatMap(([, n, name, body]) => {
    const line = (k: string) => body.match(new RegExp(`^\\**${k}:\\**[ \\t]*(.*)$`, 'm'))?.[1].trim() ?? '';
    const command = line('Command').match(/uplift|transform|reimagine/)?.[0] ?? '';
    return command || line('Modules') ? [{ n: Number(n), name: name.trim(), command, modules: line('Modules'), scale: line('Scale'), risk: line('Risk') }] : [];
  });
}

/** The phases one Code-Generation stage builds: those the brief gives to its approach, or all when it names none for it. */
export function buildPhases(store: Store, wf: Workflow, n: WFNode): PhaseRun[] {
  const all = parsePhases(read(store, wf, 'MODERNIZATION_BRIEF.md') ?? ''), approach = nodeValues(wf, n).approach;
  const own = all.some((p) => p.command === approach) ? all.filter((p) => !p.command || p.command === approach) : all;
  return own.map((p) => ({ n: p.n, name: p.name, modules: p.modules, status: 'idle' }));
}

// ---- verification ---------------------------------------------------------------
export function verification(store: Store, wf: Workflow): StageView['verification'] {
  const raw = read(store, wf, 'VERIFICATION.json');
  if (raw === undefined) return undefined;
  let d: any;
  try { d = JSON.parse(raw); } catch { return undefined; }
  const modules: VerifyModule[] = arr(d?.modules).map((m) => ({
    name: str(m?.name, 100), path: str(m?.path, 300), verdict: str(m?.verdict, 20),
    checks: arr(m?.checks).map((c) => ({ label: str(c?.label, 60), state: str(c?.state, 10), detail: str(c?.detail) })),
    needsPerson: arr(m?.needsPerson).map((x) => str(x)),
    differing: (['equivalence', 'fresh'] as const).flatMap((k) => arr(m?.evidence?.[k]?.differing).map((x) => ({ set: k === 'fresh' ? 'fresh' as const : 'cases' as const, id: str(x?.id, 80), reason: str(x?.reason) }))),
  }));
  return { overall: str(d?.overall?.verdict, 20), generated: str(d?.generated, 60), modules };
}
/** Notes a person's acceptance on the compared case itself, where the plugin's judge looks for it. */
export function approveDifferences(store: Store, wf: Workflow, by: string, items: DifferenceApproval[]) {
  if (!items.length) throw new Error('Choose at least one difference to approve.');
  const mods = verification(store, wf)?.modules ?? [];
  const edits = new Map<string, any>();
  for (const it of items) {
    if (!it.why?.trim()) throw new Error(`Give a reason for ${it.id}.`);
    const mod = mods.find((m) => m.name === it.module);
    if (!mod?.differing.some((x) => x.id === it.id && x.set === it.set)) throw new Error(`${it.id} is not a difference of ${it.module}.`);
    const name = it.set === 'fresh' ? 'fresh-cases.json' : 'cases.json', eq = `analysis/${wf.project.name}/equivalence`;
    // Same lookup as the plugin: the module's own folder when it holds cases, else the shared one.
    const own = ['cases.json', 'fresh-cases.json'].some((f) => store.resolve(wf.id, `${eq}/${mod.name}/${f}`));
    const file = store.resolve(wf.id, `${eq}/${own ? `${mod.name}/` : ''}${name}`);
    if (!file) throw new Error(`The ${name} of ${mod.name} was not found.`);
    if (!edits.has(file)) edits.set(file, JSON.parse(fs.readFileSync(file, 'utf8')));
    const hits = arr(edits.get(file).cases).filter((c) => c?.id === it.id);
    if (hits.length !== 1) throw new Error(`${it.id} was not found once in ${name}.`);
    hits[0].approvedDifference = `${one(it.why)} (approved by ${one(by)}, ${new Date().toISOString().slice(0, 10)})`;
  }
  for (const [file, value] of edits) write(file, `${JSON.stringify(value, null, 2)}\n`);
}
/** Fills in the sign-off block of VERIFICATION.md. */
export function signVerification(store: Store, wf: Workflow, by: string, s: Signoff) {
  const file = store.resolve(wf.id, `analysis/${wf.project.name}/VERIFICATION.md`);
  if (!file) throw new Error('VERIFICATION.md was not found.');
  const v = verification(store, wf);
  if (v && v.overall !== 'PROVEN' && !s.conditions?.trim()) throw new Error(`The verdict is ${v.overall}. Say under which conditions you accept it.`);
  const cells: Record<string, string> = { Name: by, Role: s.role || '-', Date: new Date().toISOString().slice(0, 10), Decision: s.conditions?.trim() ? `accept with conditions: ${s.conditions}` : 'accept' };
  const text = fs.readFileSync(file, 'utf8');
  const at = text.search(/^## Sign-off/m);
  const block = `## Sign-off\n\n| | |\n|---|---|\n${Object.entries(cells).map(([k, x]) => `| ${k} | ${one(x)} |`).join('\n')}\n`;
  const rest = at < 0 ? '' : text.slice(at + 3), next = rest.search(/^## /m);
  write(file, at < 0 ? `${text.trimEnd()}\n\n${block}` : text.slice(0, at) + block + (next < 0 ? '' : `\n${rest.slice(next)}`));
}

// ---- scans ----------------------------------------------------------------------
export function scanReport(store: Store, wf: Workflow, kind: 'SAST' | 'DAST'): ScanReport | undefined {
  const raw = read(store, wf, `security/${kind}_REPORT.json`);
  if (raw === undefined) return undefined;
  let d: any;
  try { d = JSON.parse(raw); } catch { return { unreadable: true, tools: [], findings: [] }; }
  const sev = (x: unknown) => { const s = str(x, 20).toLowerCase(); return s === 'informational' ? 'info' : ['critical', 'high', 'medium', 'low', 'info'].includes(s) ? s : 'unknown'; };
  return {
    unreadable: !Array.isArray(d?.tools) || !Array.isArray(d?.findings),
    tools: arr(d?.tools).map((t) => ({ name: str(t?.name, 80), version: str(t?.version, 60), ran: t?.ran === true, note: str(t?.note) })),
    findings: arr(d?.findings).slice(0, 5000).map((f) => ({ id: str(f?.id, 60), severity: sev(f?.severity), title: str(f?.title, 400), cwe: str(f?.cwe, 60), location: str(f?.location, 400), tool: str(f?.tool, 120), fix: str(f?.fix) })),
  };
}

// ---- generated code ---------------------------------------------------------------
const SKIP = new Set(['node_modules', 'target', 'build', 'dist', 'bin', 'obj', '__pycache__']);
export function codeFiles(store: Store, wf: Workflow, cap = 3000) {
  const base = store.resolve(wf.id, 'modernized'), files: string[] = [];
  const todo = base ? [''] : [];
  while (todo.length) {
    const d = todo.pop()!;
    for (const e of fs.readdirSync(path.join(base!, d), { withFileTypes: true })) {
      if (e.name.startsWith('.') || (e.isDirectory() && SKIP.has(e.name))) continue;
      const rel = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) todo.push(rel);
      else if (e.isFile()) { if (files.length >= cap) return { files: files.sort(), more: true }; files.push(rel); }
    }
  }
  return { files: files.sort(), more: false };
}

export async function stageView(store: Store, wf: Workflow, n: WFNode, sheet?: string): Promise<StageView> {
  const v: StageView = {};
  switch (n.data.stageType) {
    case 'rules': v.rules = rulesOf(store, wf); break;
    case 'rules-submit':
      v.extracted = !!rulesOf(store, wf)?.length;
      if (sheet) try { v.sheet = await sheetOf(store, wf, sheet); } catch (e) { v.sheetError = (e as Error).message; }
      break;
    case 'brief': case 'codegen': v.phases = parsePhases(read(store, wf, 'MODERNIZATION_BRIEF.md') ?? ''); if (n.data.stageType === 'codegen') v.code = codeFiles(store, wf); else v.rulesVersion = rulesVersion(store, wf); break;
    case 'verify': v.verification = verification(store, wf); break;
    case 'sast': v.scan = scanReport(store, wf, 'SAST'); break;
    case 'dast': v.scan = scanReport(store, wf, 'DAST'); break;
  }
  return v;
}
