import fs from 'node:fs';
import path from 'node:path';
import type { AgentJob, Outcome, Runner } from '../server/agent.ts';
import type { Store } from '../server/store.ts';
import type { LogEntry } from '../shared/types.ts';
import { fill, fillCommand, nodeValues, phaseReport } from '../shared/graph.ts';
import { deployPlan, DIFF_ID, GAIN, gainCode, HOLES, LABEL, MD_LABEL, MODULES, PHASES } from './invented.ts';

export interface StageSample { startedAt: string; endedAt: string; costUsd: number; result: string; ready?: string; log: Pick<LogEntry, 'kind' | 'text'>[] }
export interface Sample { docs: Record<string, string>; stages: Record<string, StageSample> }

/** Files each stage left behind in the real run. */
export const DOCS: Record<string, string[]> = {
  intent: ['INTENT.md'], techspec: ['PREFLIGHT.md'], assess: ['ASSESSMENT.md', 'ARCHITECTURE.mmd', 'REPORT.html'],
  map: ['TOPOLOGY.html', 'call-graph.mmd', 'data-lineage.mmd', 'critical-path.mmd'],
  rules: ['BUSINESS_RULES.md', 'DATA_OBJECTS.md'], 'rules-submit': ['RULE_REVIEWS.json', 'RULE_REVIEWS.md'], brief: ['MODERNIZATION_BRIEF.md'],
};
/** The signed-off sheet every demo workflow starts with. */
export const SAMPLE_SHEET = 'inputs/daytrader-rules-signed.csv';
/** Large pages are served as files of their own; the workspace only holds this note. */
export const PAGES = ['REPORT.html', 'TOPOLOGY.html'];
export const docText = (sample: Sample, name: string) => (PAGES.includes(name) ? `Served from files/${name}\n` : sample.docs[name]);

/** The brief before anybody approved it. */
function draft(md: string) {
  return md.replace(/Status: \*\*approved by .*?\*\*\./, 'Status: **draft, waiting for approval**.').replace('**Approved:**', '**Proposed:**').replace('- [x] The approval block', '- [ ] The approval block')
    .replace(/Approved by: .*\nApproval covers: .*/, 'Approved by: ____  Date: ____\nApproval covers: ____').replace(/^The approver gave no answers.*\n/m, '');
}
function approved(md: string, by: string, date: string, covers: string) {
  return md.replace(/Status: \*\*.*?\*\*\./, () => `Status: **approved by ${by} on ${date}, ${covers.toLowerCase()}**.`).replace(/Approved by: .*\nApproval covers: .*/, () => `Approved by: ${by}  Date: ${date}\nApproval covers: ${covers}`);
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const REPLAY = 'Simulated run: no agent is started. This replays the saved, shortened activity of a real run on DayTrader 7.';
const INVENTED = 'Simulated run: no agent is started. This stage has not run for real on DayTrader, so its activity and files are invented examples.';
const CANNOT = 'This is a demo without an agent, so I cannot act on a free-text reply. Nothing was changed.';

/** Stands in for `claude`: shows some activity, writes the sample files and answers with the sample message. */
export const simulatedRunner = (store: Store, sample: Sample, runMs = 3000): Runner => (job: AgentJob) => {
  const { wf, node, reply, facts = '' } = job, type = node.data.stageType ?? 'custom', v = nodeValues(wf, node);
  const name = wf.project.name, dir = `analysis/${name}`, full = (rel: string) => path.join(job.workspace, rel);
  const has = (rel: string) => fs.existsSync(full(rel));
  const read = (rel: string) => fs.readFileSync(full(rel), 'utf8');
  const write = (rel: string, text: string) => { fs.mkdirSync(path.dirname(full(rel)), { recursive: true }); fs.writeFileSync(full(rel), text); };
  const complete = (text: string): Outcome => ({ status: 'complete', text, costUsd: 0 });
  const question = (text: string): Outcome => ({ status: 'question', text, costUsd: 0 });

  const buildPhase = (n: number) => {
    const p = PHASES[n];
    for (const [f, text] of Object.entries(p?.files ?? {})) write(`modernized/${f}`, text);
    write(phaseReport(name, n), `${MD_LABEL}# Phase ${n}\n\n## Built\n\n${(p?.built ?? ['Nothing: the demo has no example for this phase']).map((x) => `- ${x}`).join('\n')}\n\n## Tests\n\n${p?.tests ?? 'none'}\n\n## Open\n\n${p?.open ?? 'None.'}\n`);
    return p;
  };
  /** Stages can be tried on their own, so later ones bring the example code along. */
  const ensureCode = () => { if (!MODULES.some((m) => built(m.phase))) for (const n of Object.keys(PHASES)) buildPhase(Number(n)); };
  const built = (n: number) => Object.keys(PHASES[n].files).every((f) => has(`modernized/${f}`));
  const correct = (text: string) => {
    if (!/RULE-004|gain|verification/i.test(text) || !has(`modernized/${GAIN}`)) return `${CANNOT} The one correction it can show is the gain percent of RULE-004, which Verification reports.`;
    write(`modernized/${GAIN}`, gainCode(true));
    return 'Gain percent is now rounded to whole percents, as in the legacy application (RULE-004). Nothing else was changed.';
  };

  const verify = (): Outcome => {
    ensureCode();
    const casesFile = `${dir}/equivalence/quotes/cases.json`, exact = has(`modernized/${GAIN}`) && read(`modernized/${GAIN}`) === gainCode(false);
    const old = has(casesFile) ? JSON.parse(read(casesFile)).cases.find((c: { id: string }) => c.id === DIFF_ID)?.approvedDifference : undefined;
    const one = { id: DIFF_ID, input: 'price 20.00, opened at 17.00', legacy: 'gain 18.00%', new: exact ? 'gain 17.65%' : 'gain 18.00%', ...(exact && old && { approvedDifference: old }) };
    write(casesFile, `${JSON.stringify({ note: LABEL, cases: [{ id: 'QUOTE-001', input: 'price 100.00, opened at 100.00', legacy: 'gain 0.00%', new: 'gain 0.00%' }, one] }, null, 2)}\n`);
    const differs = exact && !old;
    const modules = MODULES.filter((m) => built(m.phase)).map((m) => {
      const bad = m.name === 'quotes' && differs, same = `${m.cases - (bad ? 1 : 0)} of ${m.cases} cases gave the same result.`;
      return {
        name: m.name, path: `modernized/daytrader/src/main/java/com/example/daytrader/${m.name}`, verdict: bad ? 'PARTLY PROVEN' : 'PROVEN',
        checks: [
          { label: 'Tests', state: 'pass', detail: `${PHASES[m.phase].tests} tests pass.` },
          { label: 'Old and new compared', state: bad ? 'fail' : 'pass', detail: bad ? `${same} ${DIFF_ID} differs: RULE-004, gain percent.` : `${same}${m.name === 'quotes' && old ? ' One difference was accepted by a person.' : ''}` },
          { label: 'Deliberate errors are noticed', state: 'pass', detail: '5 of 5 planted errors made a test fail.' },
        ],
        needsPerson: [], evidence: { equivalence: { differing: bad ? [{ id: DIFF_ID, reason: 'Gain percent: old 18.00, new 17.65. The old application rounds to whole percents (RULE-004).' }] : [] } },
      };
    });
    const overall = differs ? 'PARTLY PROVEN' : 'PROVEN', at = new Date().toISOString();
    write(`${dir}/VERIFICATION.json`, `${JSON.stringify({ note: LABEL, generated: at, overall: { verdict: overall }, modules }, null, 2)}\n`);
    write(`${dir}/VERIFICATION.md`, `${MD_LABEL}# Verification: ${name}\n\nOverall: **${overall}**\n\n| Module | Verdict | Compared |\n|---|---|---|\n${modules.map((m) => `| ${m.name} | ${m.verdict} | ${m.checks[1].detail} |`).join('\n')}\n\n## Sign-off\n\n| | |\n|---|---|\n| Name | |\n| Role | |\n| Date | |\n| Decision | |\n`);
    return complete(`${modules.map((m) => `${m.name}: ${m.verdict}`).join('\n')}\n\nOverall: ${overall}`);
  };

  const scan = (kind: 'SAST' | 'DAST'): Outcome => {
    ensureCode();
    const findings = HOLES.filter((h) => h.scan === kind && has(`modernized/${h.file}`) && read(`modernized/${h.file}`).includes(h.from)).map((h, i) => ({
      id: `${kind}-00${i + 1}`, severity: h.severity, title: h.title, cwe: h.cwe, tool: h.tool, fix: h.fix,
      location: h.where ? `${(v.url ?? '').replace(/\/$/, '')}${h.where}` : `${h.file}:${read(`modernized/${h.file}`).split('\n').findIndex((l) => l.includes(h.from)) + 1}`,
    }));
    const ran = (n: string) => ({ name: n, version: '', ran: true, note: '' });
    const tools = kind === 'DAST' ? [ran('OWASP ZAP')] : [ran('SpotBugs + Find Security Bugs'), ran('SonarQube Community Build'), ran('Semgrep CE'), { name: 'OWASP Dependency-Check', version: '', ran: false, note: 'Example: the vulnerability database could not be downloaded.' }];
    write(`${dir}/security/${kind}_REPORT.json`, `${JSON.stringify({ note: LABEL, tools, findings }, null, 2)}\n`);
    write(`${dir}/security/${kind}_REPORT.md`, `${MD_LABEL}# ${kind} report: ${name}\n\n| ID | Severity | Finding | Where | Tool |\n|---|---|---|---|---|\n${findings.map((f) => `| ${f.id} | ${f.severity} | ${f.title} (${f.cwe}) | ${f.location} | ${f.tool} |`).join('\n')}\n`);
    write(`${dir}/security/${kind}_REPORT.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><title>${kind} report</title><style>body{font:15px/1.5 system-ui,sans-serif;margin:32px;color:#1b2330}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:8px;border-bottom:1px solid #e3e7ed;vertical-align:top}.label{padding:10px 14px;background:#fff4e0;border-radius:8px}</style><p class="label"><b>${LABEL}</b></p><h1>${kind} report: ${esc(name)}</h1><p>${findings.length} findings from ${tools.filter((t) => t.ran).length} of ${tools.length} tools.</p><table><tr><th>ID<th>Severity<th>Finding<th>Where<th>Fix</tr>${findings.map((f) => `<tr><td>${f.id}<td>${f.severity}<td>${esc(f.title)} (${f.cwe})<td>${esc(f.location)}<td>${esc(f.fix)}</tr>`).join('')}</table></html>`);
    const missed = tools.filter((t) => !t.ran);
    return complete(`${findings.length} findings are in the ${kind} report.${missed.length ? ` ${missed.map((t) => t.name).join(', ')} did not run.` : ''}`);
  };

  const secfix = (): Outcome => {
    if (reply) return complete(correct(reply));
    const rows: string[] = [];
    for (const kind of ['SAST', 'DAST'] as const) {
      const f = `${dir}/security/${kind}_REPORT.json`;
      for (const x of has(f) ? JSON.parse(read(f)).findings : []) {
        const h = HOLES.find((y) => y.title === x.title)!, file = `modernized/${h.file}`;
        if (h.to) write(file, read(file).replace(h.from, () => h.to!));
        rows.push(`| ${x.id} | ${x.title} | ${h.to ? 'fixed' : 'not fixed'} | ${h.to ? `${h.fix} Changed: \`${h.file.split('/').at(-1)}\`. Build and tests pass.` : h.why} |`);
      }
    }
    write(`${dir}/security/SECURITY_FIXES.md`, `${MD_LABEL}# Security fixes: ${name}\n\n${rows.length ? `| ID | Finding | Result | Details |\n|---|---|---|---|\n${rows.join('\n')}` : 'There were no findings to fix. Run the scans first.'}\n`);
    return complete(`${rows.filter((r) => r.includes('| fixed |')).length} of ${rows.length} findings are fixed. The rest is listed with the reason in SECURITY_FIXES.md.`);
  };

  const steps: Pick<LogEntry, 'kind' | 'text'>[] = [];
  const say = (kind: LogEntry['kind'], ...texts: string[]) => texts.forEach((text) => steps.push({ kind, text }));
  let finish: () => Outcome;
  const saved = sample.stages[type], phase = Number(facts.match(/^This session builds one phase .*?: Phase (\d+),/)?.[1] ?? 0);
  // The saved message describes the sample sheet, so any other sheet gets the tool's own counts.
  if (saved && (type !== 'rules-submit' || (v.sheet === SAMPLE_SHEET && /Recorded: 46 confirmed/.test(facts)))) {
    say('info', REPLAY);
    if (!reply) steps.push(...saved.log.filter((x) => x.kind !== 'info'));
    finish = () => {
      if (type === 'brief') {
        const m = reply?.match(/^Approved by: (.+)\nDate: (.+)\nApproval covers: (.+)$/m), base = draft(sample.docs['MODERNIZATION_BRIEF.md']);
        write(`${dir}/MODERNIZATION_BRIEF.md`, m ? approved(base, m[1], m[2], m[3]) : base);
        if (m) return complete(`The approval by ${m[1]} is recorded in the brief: ${m[3].toLowerCase()}. The questions in section 7 are still open. For the build, the demo assumes the recommended answers.`);
        return question(reply ? `${CANNOT} To go on, use the Sign-off form of this stage.` : saved.ready!);
      }
      if (reply) return complete(CANNOT);
      if (type !== 'rules-submit') for (const d of DOCS[type]) {
        const text = docText(sample, d);
        write(`${dir}/${d}`, type === 'intent' ? text.replace(/^> .*$/m, () => (v.intent ?? '').split('\n').map((l) => `> ${l}`).join('\n')) : text);
      }
      return complete(saved.result);
    };
  } else if (type === 'rules-submit') {
    say('info', 'Simulated run: the tool read your sheet for real, in this browser. No agent judges the answers.');
    finish = () => (reply ? complete('Going on with the answers as they are.') : /Rules without an answer: none/.test(facts) ? complete(facts) : question(`${facts}\n\nShould I go on without the missing answers? Reply here, or upload a completed sheet and run the stage again.`));
  } else {
    say('info', type === 'custom' ? 'Simulated run: no agent is started. A real one would work on the task you wrote.' : INVENTED);
    switch (type) {
      case 'codegen':
        if (reply) say('tool', 'Bash: Read the reported difference and the rule card');
        else say('tool', `Bash: Read the brief${phase ? `, phase ${phase}` : ''}`, 'Bash: Record how the legacy application behaves', ...Object.keys((phase ? PHASES[phase]?.files : undefined) ?? {}).map((f) => `Write: modernized/${f}`), 'Bash: Run the build and all tests');
        if (phase === 1 && !reply) say('text', 'The demo assumes the recommended answers to the open questions in section 7 of the brief.');
        finish = () => {
          if (reply) {
            const text = correct(reply), at = facts.match(/Add what you changed to (\S+)\./)?.[1] ?? (phase ? phaseReport(name, phase) : '');
            if (at) write(at, `${has(at) ? read(at).trimEnd() : MD_LABEL.trimEnd()}\n\n## After a reply\n\n${text}\n`);
            return complete(text);
          }
          const all = phase ? [phase] : Object.keys(PHASES).map(Number);
          const done = all.map(buildPhase);
          return complete(phase ? `Phase ${phase} is built.\n\n${(done[0]?.built ?? []).map((x) => `- ${x}`).join('\n')}\n\nTests passed: ${done[0]?.tests ?? 'none'}\nOpen: ${done[0]?.open ?? 'None.'}` : 'All phases are built.');
        };
        break;
      case 'verify': say('tool', 'Bash: Run the tests of every module', 'Bash: Replay the recorded cases on old and new', 'Bash: Plant deliberate errors and check that tests notice'); finish = verify; break;
      case 'sast': say('tool', 'Bash: Run SpotBugs with Find Security Bugs', 'Bash: Run SonarQube Community Build', 'Bash: Run Semgrep CE', 'Bash: Run OWASP Dependency-Check'); finish = () => scan('SAST'); break;
      case 'dast': say('tool', 'Bash: Check that the test instance answers', 'Bash: Run OWASP ZAP', 'Bash: Combine the findings'); finish = () => scan('DAST'); break;
      case 'secfix': say('tool', 'Bash: Read both security reports', 'Edit: the affected files, one finding at a time', 'Bash: Run the build and all tests'); finish = secfix; break;
      case 'deploy': say('tool', 'Bash: Read the verification and security results', `Write: ${dir}/DEPLOYMENT_PLAN.md`); finish = () => { write(`${dir}/DEPLOYMENT_PLAN.md`, deployPlan(name, v.environment ?? '')); return complete('The deployment plan is written. Nothing was deployed.'); }; break;
      default:
        say('text', `Task: ${fillCommand(node.data.command ?? '', v)}`);
        finish = () => {
          for (const o of (node.data.outputs ?? []).map((x) => fill(x, v).trim()).filter(Boolean)) if (path.resolve(full(o)).startsWith(`${path.resolve(job.workspace)}/`) && !has(o)) write(o, `${LABEL}\n\nA real agent would write its result here.\n`);
          return complete(reply ? CANNOT : 'Finished. This is a placeholder: the demo runs no agent.');
        };
    }
    if (reply && !['codegen', 'secfix'].includes(type)) finish = () => complete(CANNOT);
  }

  let timer: ReturnType<typeof setTimeout>, end!: (o: Outcome) => void;
  const done = new Promise<Outcome>((r) => { end = r; });
  const gap = Math.min(600, runMs / (steps.length + 1));
  const next = () => {
    const s = steps.shift();
    if (s) { job.log(s.kind, s.text); timer = setTimeout(next, gap); return; }
    try { const o = finish(); if (o.text) job.log('text', o.text); end(o); } catch (e) { end({ status: 'failed', text: '', costUsd: 0, error: `The demo could not simulate this: ${(e as Error).message}` }); }
  };
  // Not at once: the engine has to know the run before the session is announced.
  timer = setTimeout(() => { job.onSession(job.sessionId ?? `demo-${node.id}`); next(); }, 0);
  return { done, kill: () => { clearTimeout(timer); end({ status: 'failed', text: '', costUsd: 0, error: 'Stopped.' }); } };
};

/** The same walk-through as server/agent.ts, which cannot be loaded in a browser. */
export const demoDryRunner = (runMs = 900): Runner => ({ wf, node, log }) => {
  log('info', 'Dry run: no agent is started and no files are written.');
  log('text', `Would send: ${fillCommand(node.data.command ?? '', nodeValues(wf, node)) || '(empty task)'}`);
  let end!: (o: Outcome) => void;
  const done = new Promise<Outcome>((r) => { end = r; });
  const timer = setTimeout(() => end({ status: 'complete', text: 'Dry run finished. Nothing was produced.', costUsd: 0 }), runMs);
  return { done, kill: () => { clearTimeout(timer); end({ status: 'failed', text: '', costUsd: 0, error: 'Stopped.' }); } };
};
