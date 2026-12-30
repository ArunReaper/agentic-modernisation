import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Check, CheckCircle2, Circle, Download, ExternalLink, SquareTerminal, Undo2 } from 'lucide-react';
import type { SheetCheck, ToolHealth, VerifyModule } from '../../shared/types.ts';
import { builderBefore, nodeValues, phaseReport } from '../../shared/graph.ts';
import { stageDef } from '../../shared/stages.ts';
import { api } from '../api.ts';
import { act, attempt, toast, useStore } from '../store.ts';
import { FieldInput, StageForm, useSetField } from '../components/StageForm.tsx';
import { Markdown } from './Markdown.tsx';
import { Card, Choice, Doc, Empty, OneField, Report, useFields, useOutput, VERDICT, type Ctx } from './parts.tsx';

const useRun = (id: string) => useStore((s) => s.run?.nodes[id]);
const useLive = () => useStore((s) => s.run?.mode === 'live');
const useBusy = () => useStore((s) => Object.values(s.run?.nodes ?? {}).some((n) => n.status === 'running'));

function Intent({ ctx }: { ctx: Ctx }) {
  const { values } = useFields(ctx.node);
  return <>
    <Card title="What do you want to build?">
      <div className="split">
        <OneField node={ctx.node} name="intent" />
        <div className="field"><span className="label">How it reads</span><div className="preview">{values.intent?.trim() ? <Markdown text={values.intent} /> : <p className="muted">Your formatted text appears here.</p>}</div></div>
      </div>
      <p className="muted">Useful to cover: what the application should do, what the legacy one does today, who uses it, and what must not change. It is saved word for word to intent.md when the stage runs.</p>
    </Card>
    <Doc ctx={ctx} name="INTENT.md" title="What the agent recorded" />
  </>;
}

const QUESTIONS = [
  ['The application', ['name', 'source', 'currentStack', 'targetStack']], ['Is this the whole system or a slice?', ['scope']], ['Can it build and test here?', ['build']],
  ['Is there custom build tooling?', ['tooling']], ['Has anyone tried before?', ['prior']], ['Is anything off limits?', ['offlimits']],
] as const;
function TechSpec({ ctx }: { ctx: Ctx }) {
  const wf = useStore((s) => s.wf)!;
  const setField = useSetField(ctx.node);
  const values = nodeValues(wf, ctx.node), fields = stageDef('techspec')!.fields;
  const has = (k: string) => !!values[k]?.trim();
  const required = (k: string) => fields.find((f) => f.key === k)!.required;
  const [open, setOpen] = useState(() => QUESTIONS.findIndex(([, ks]) => ks.some((k) => required(k) && !has(k))));
  const answered = QUESTIONS.filter(([, ks]) => ks.every(has)).length;
  return <>
    <Card title="Six questions about the application" aside={<span className="muted">{answered} of {QUESTIONS.length} answered</span>}>
      <div className="accordion">{QUESTIONS.map(([title, keys], i) => {
        const done = keys.every(has);
        return (
          <section key={title}>
            <h4><button aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
              {done ? <CheckCircle2 size={16} className="ok" aria-label="Answered" /> : <Circle size={16} aria-label="Not answered" />}<span>{i + 1}. {title}</span>
              {open !== i && <small>{done ? keys.map((k) => values[k]).join(' · ') : keys.some(required) ? 'Not answered' : 'Optional'}</small>}
            </button></h4>
            {open === i && <div className={keys.length > 1 ? 'grid2' : ''}>
              {keys.map((k) => { const f = fields.find((x) => x.key === k)!; return <FieldInput key={k} f={f} value={values[k] ?? ''} set={(v) => setField(f, v)} />; })}
              {i < QUESTIONS.length - 1 && <button className="next" onClick={() => setOpen(i + 1)}>Next question</button>}
            </div>}
          </section>
        );
      })}</div>
    </Card>
    <Doc ctx={ctx} name="PREFLIGHT.md" title="Environment check" empty="The agent checks this computer against your answers and writes its findings here." />
  </>;
}

const Assess = ({ ctx }: { ctx: Ctx }) => <>
  <Report ctx={ctx} name="REPORT.html" title="Assessment report" empty="The report opens here once the assessment has run." />
  <Doc ctx={ctx} name="ASSESSMENT.md" title="Read the full assessment text" folded />
</>;
const MapStage = ({ ctx }: { ctx: Ctx }) => <Report ctx={ctx} name="TOPOLOGY.html" title="System map" empty="The interactive map opens here once the stage has run." />;

function Rules({ ctx }: { ctx: Ctx }) {
  const wf = useStore((s) => s.wf)!;
  const { values } = useFields(ctx.node);
  const rules = ctx.view.rules;
  const [prio, setPrio] = useState('all');
  const shown = rules?.filter((r) => prio === 'all' || r.priority === prio) ?? [];
  const format = values.format === 'csv' ? 'csv' : 'xlsx', other = format === 'csv' ? 'xlsx' : 'csv';
  const sheetName = (ext: string) => `${wf.project.name}-rules-signoff.${ext}`;
  return <>
    <Card title="Before it runs">
      <Choice node={ctx.node} name="format" notes={{ xlsx: 'Verified is a drop-down: yes, no or clarification.', csv: 'Plain text that opens in any spreadsheet program.' }} />
      <Choice node={ctx.node} name="depth" notes={{ standard: 'About one rule per 40 to 80 lines of logic.', thorough: 'One rule per decision. Uses more agents and costs more.' }} />
    </Card>
    <Card title="Business rules" aside={!!rules?.length && <>
      <a className="link" href={api.sheetUrl(wf.id, other)} download={sheetName(other)}>as {other === 'csv' ? 'CSV' : 'Excel'}</a>
      <a className="button primary" href={api.sheetUrl(wf.id, format)} download={sheetName(format)}><Download size={13} />Download the sign-off sheet</a>
    </>}>
      {!rules?.length ? <Empty ctx={ctx}>{rules ? 'BUSINESS_RULES.md exists, but no rule cards could be read from it.' : 'The extracted rules are listed here, with a sheet your client can sign off.'}</Empty> : <>
        <p>Send the sheet to whoever signs off the rules. They fill in <b>Verified</b> and <b>Clarification</b>, and may correct the rule text. Then submit it in the Rules-Submission stage.</p>
        <Chips value={prio} set={setPrio} options={[['all', `All ${rules.length}`], ...['P0', 'P1', 'P2'].map((p) => [p, `${p} ${rules.filter((r) => r.priority === p).length}`] as [string, string])]} />
        <div className="table"><table>
          <thead><tr><th>Rule</th><th>What it says</th><th>Priority</th><th>Confidence</th><th>Source</th></tr></thead>
          <tbody>{shown.map((r) => <tr key={r.id}><td className="nowrap">{r.id}</td><td><details><summary>{r.title}</summary>
            <p>{r.plain}</p><dl className="gwt"><dt>Given</dt><dd>{r.given}</dd><dt>When</dt><dd>{r.when}</dd><dt>Then</dt><dd>{r.then}</dd></dl>{r.question && <p className="ask">{r.question}</p>}
          </details></td><td>{r.priority}</td><td>{r.confidence}</td><td><code>{r.source}</code></td></tr>)}</tbody>
        </table></div>
      </>}
    </Card>
  </>;
}

function Chips({ value, set, options }: { value: string; set: (v: string) => void; options: [string, string][] }) {
  return <div className="chips">{options.map(([v, l]) => <button key={v} aria-pressed={value === v} onClick={() => set(v)}>{l}</button>)}</div>;
}

function SheetResult({ c }: { c: SheetCheck }) {
  const [show, setShow] = useState('all');
  const corrected = c.rules.filter((r) => r.changes.length).length;
  const rows = c.rules.filter((r) => show === 'all' || (show === 'blank' ? !r.verified : show === 'changed' ? r.changes.length : r.verified === show));
  return <>
    {c.problems.length > 0 && <div className="notice bad"><b>Correct these in the sheet and upload it again</b><ul>{c.problems.slice(0, 20).map((p) => <li key={p}>{p}</li>)}</ul>{c.problems.length > 20 && <p>And {c.problems.length - 20} more.</p>}</div>}
    {!c.problems.length && c.counts.blank > 0 && <div className="notice"><b>{c.counts.blank} {c.counts.blank === 1 ? 'rule has' : 'rules have'} no answer</b><p>You can still run the stage. The agent will ask whether to go on without them.</p></div>}
    <Chips value={show} set={setShow} options={[['all', `All ${c.rules.length}`], ['yes', `Yes ${c.counts.yes}`], ['no', `No ${c.counts.no}`], ['clarification', `Clarification ${c.counts.clarification}`], ['blank', `No answer ${c.counts.blank}`], ['changed', `Reworded ${corrected}`]]} />
    <div className="table"><table>
      <thead><tr><th>Rule</th><th>Title</th><th>Priority</th><th>Verified</th><th>Clarification and corrections</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><td className="nowrap">{r.id}</td><td>{r.title}</td><td>{r.priority}</td>
        <td><span className={`pill ${{ yes: 'done', no: 'failed', clarification: 'waiting' }[r.verified as string] ?? ''}`}>{r.verified || (r.absent ? 'row missing' : 'no answer')}</span></td>
        <td>{r.clarification}{r.changes.map((x) => <p key={x.column} className="change"><b>{x.column}:</b> <del>{x.was || '(empty)'}</del> <ins>{x.now || '(empty)'}</ins></p>)}</td></tr>)}</tbody>
    </table></div>
    {corrected > 0 && <p className="muted">A reworded rule is recorded as wrong as extracted, with the correction as the right version, so the build follows the correction.</p>}
  </>;
}
const RulesSubmit = ({ ctx }: { ctx: Ctx }) => {
  const { values } = useFields(ctx.node);
  return <>
    <Card title="Upload the sheet your client returned">
      <OneField node={ctx.node} name="sheet" />
      {ctx.loaded && ctx.view.extracted === false && <div className="notice"><p>No extracted rules were found yet. Run Rules-Extraction first, so the sheet can be checked against them.</p></div>}
      {ctx.view.extracted && ctx.view.sheetError && <div className="notice bad"><b>This sheet cannot be used</b><p>{ctx.view.sheetError}</p></div>}
      {values.sheet && ctx.view.sheet && <SheetResult key={values.sheet} c={ctx.view.sheet} />}
    </Card>
    <Doc ctx={ctx} name="RULE_REVIEWS.md" title="Recorded answers" />
  </>;
};

const BUILD: Record<string, string> = { uplift: 'Uplift', transform: 'Transform', reimagine: 'Reimagine' };
function Brief({ ctx }: { ctx: Ctx }) {
  const run = useRun(ctx.node.id), live = useLive(), doc = useOutput(ctx, 'MODERNIZATION_BRIEF.md');
  const phases = ctx.view.phases ?? [];
  const [by, setBy] = useState(''), [scope, setScope] = useState(''), [change, setChange] = useState('');
  const outdated = live && !!run?.sessionId && run.status !== 'running' && !!ctx.view.rulesVersion && run.rulesSeen !== ctx.view.rulesVersion;
  const canReply = live && run?.waitReason === 'question';
  const reply = (text: string) => act({ type: 'reply', nodeId: ctx.node.id, text });
  return <>
    {outdated && <div className="notice"><b>This brief may not include the latest rule answers</b><p>The signed-off rules were recorded or changed after the agent read them. Update the brief before you approve it or build from it.</p><button onClick={() => reply('The signed-off rules were recorded again. Read them and update the brief.')}>Update the brief</button></div>}
    {phases.length > 0 && <Card title="Phases" aside={phases[0].command && <span>Suggested build path: <b>{BUILD[phases[0].command]}</b></span>}>
      <ol className="phases">{phases.map((p) => <li key={p.n}><b>{p.n}. {p.name}</b><span className="muted">{[BUILD[p.command], p.scale && `size ${p.scale}`].filter(Boolean).join(' · ')}</span><p>{p.modules}</p>{p.risk && <small>Risk: {p.risk}</small>}</li>)}</ol>
    </Card>}
    <Doc ctx={ctx} name="MODERNIZATION_BRIEF.md" title="Modernisation brief" empty="The phased plan opens here, ready to share with your client for sign-off." print />
    {doc && canReply && <Card title="Sign-off">
      <form className="grid2" onSubmit={(e) => { e.preventDefault(); void reply(`Approved by: ${by.trim()}\nDate: ${new Date().toLocaleDateString('en-CA')}\nApproval covers: ${scope}\nRecord this in the approval block exactly as given.`); }}>
        <label className="field"><span className="label">Approved by</span><input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Name of the approver" /></label>
        <label className="field"><span className="label">Approval covers</span><select value={scope} onChange={(e) => setScope(e.target.value)}><option value="">Choose…</option><option>Phase 1 only</option><option>Full plan</option></select></label>
        <button className="primary" disabled={!by.trim() || !scope}><Check size={13} />Record approval</button>
      </form>
      <form onSubmit={async (e) => { e.preventDefault(); if (await reply(`Not approved yet. Please change the brief: ${change.trim()}`)) setChange(''); }}>
        <label className="field"><span className="label">Or ask for changes</span><textarea rows={2} value={change} onChange={(e) => setChange(e.target.value)} placeholder="What should be different?" /></label>
        <button disabled={!change.trim()}>Send to the agent</button>
      </form>
    </Card>}
  </>;
}

interface Dir { dirs: Map<string, Dir>; files: string[] }
function CodeFiles({ ctx }: { ctx: Ctx }) {
  const wf = useStore((s) => s.wf)!;
  const files = ctx.view.code?.files;
  const [pick, setPick] = useState<string>(), [text, setText] = useState('');
  const key = files?.join('\n');
  const tree = useMemo(() => {
    const root: Dir = { dirs: new Map(), files: [] };
    for (const f of files ?? []) {
      let d = root;
      for (const p of f.split('/').slice(0, -1)) { if (!d.dirs.has(p)) d.dirs.set(p, { dirs: new Map(), files: [] }); d = d.dirs.get(p)!; }
      d.files.push(f);
    }
    return root;
  }, [key]);
  const url = pick && api.fileUrl(wf.id, `modernized/${pick}`);
  useEffect(() => {
    if (!url) return;
    let live = true;
    setText('');
    void attempt(async () => { const t = await api.text(url); if (live) setText(t.includes('\0') ? 'This is not a text file.' : t.length > 300_000 ? `${t.slice(0, 300_000)}\n… cut here. Open the full file to see the rest.` : t); });
    return () => { live = false; };
  }, [url]);
  const render = (d: Dir, depth: number): ReactNode => <ul>
    {[...d.dirs].map(([name, x]) => <li key={name}><details open={depth < 2}><summary>{name}</summary>{render(x, depth + 1)}</details></li>)}
    {d.files.map((f) => <li key={f}><button className="link" aria-current={pick === f} onClick={() => setPick(f)}>{f.split('/').at(-1)}</button></li>)}
  </ul>;
  return (
    <Card title="Generated code" aside={!!files?.length && <span className="muted">{files.length}{ctx.view.code!.more ? '+' : ''} files</span>}>
      {!files?.length ? <Empty ctx={ctx}>New files are listed here while the agent writes them.</Empty> : <div className="code">
        <nav aria-label="Generated files">{render(tree, 0)}</nav>
        <div>{pick ? <><header><code>{pick}</code><a href={url} target="_blank" rel="noreferrer">Full view<ExternalLink size={12} /></a></header><pre>{text}</pre></> : <p className="muted empty">Choose a file to read it.</p>}</div>
      </div>}
    </Card>
  );
}
const PHASE: Record<string, [string, string]> = { idle: ['', 'not started'], running: ['running', 'running'], waiting: ['waiting', 'waiting for you'], done: ['done', 'done'], failed: ['failed', 'failed'], skipped: ['', 'left out'] };
function PhaseList({ ctx }: { ctx: Ctx }) {
  const wf = useStore((s) => s.wf)!;
  const run = useRun(ctx.node.id), busy = useBusy();
  const goBack = (i: number) => {
    const n = run!.phases![i].n;
    if (confirm(`Go back to the start of phase ${n} and build it again? The generated code returns to how it was before phase ${n}, and later phases and stages are repeated. The current files are saved as a checkpoint first.`)) void act({ type: 'rebuildPhase', nodeId: ctx.node.id, phase: i });
  };
  return <ol className="phases">{run!.phases!.map((p, i) => {
    const report = ctx.files.find((f) => f.path === phaseReport(wf.project.name, p.n)), c = p.changed;
    return <li key={i}><b>{p.n}. {p.name}</b> <i className={`pill ${PHASE[p.status][0]}`}>{PHASE[p.status][1]}</i>
      <p>{p.modules}</p>
      {c && <span className="muted">Files: {c.added} added, {c.modified} changed, {c.deleted} deleted</span>}
      {p.approvedBy && <span className="muted">Approved by {p.approvedBy}</span>}
      {!!p.costUsd && <span className="muted">About ${p.costUsd.toFixed(2)} at API prices</span>}
      <div className="row">{report && p.commit && <a href={api.fileUrl(wf.id, report.path)} target="_blank" rel="noreferrer">Phase report<ExternalLink size={12} /></a>}
        {p.base && p.status !== 'idle' && p.status !== 'skipped' && <button className="link" disabled={busy} onClick={() => goBack(i)}>Go back and rebuild</button>}</div>
    </li>;
  })}</ol>;
}
function CodeGen({ ctx }: { ctx: Ctx }) {
  const wf = useStore((s) => s.wf)!;
  const phases = ctx.view.phases ?? [];
  const run = useRun(ctx.node.id), doc = useOutput(ctx, 'MODERNIZATION_BRIEF.md');
  const terminal = () => attempt(async () => {
    const r = await api.terminal(wf.id, ctx.node.id);
    if (r.opened) { toast('Opened in Terminal'); return; }
    await navigator.clipboard.writeText(r.command);
    toast('The command was copied. Paste it into a terminal to follow the progress.');
  });
  return <>
    <Card title="How to build it">
      <Choice node={ctx.node} name="approach" tag={phases[0]?.command ? { [phases[0].command]: 'suggested in the brief' } : {}} notes={{ uplift: 'Keeps the code and fixes what the new version breaks.', transform: 'Rewrites each module in the target stack, with tests that prove it behaves the same.', reimagine: 'Rebuilds from the extracted intent, with two checkpoints for you.' }} />
      <OneField node={ctx.node} name="args" />
      {new Set(phases.map((p) => p.command)).size > 1 && <div className="notice"><p>The brief uses different build paths: {phases.map((p) => `phase ${p.n} ${BUILD[p.command] ?? 'not stated'}`).join(', ')}. This stage builds only the phases of the approach you choose. Add one Code-Generation stage for each path.</p></div>}
    </Card>
    <Card title="Progress" aside={<button onClick={terminal}><SquareTerminal size={14} />Open in terminal</button>}>
      {run?.phases ? <PhaseList ctx={ctx} /> : doc && !phases.length ? <div className="notice"><p>No phases could be read from the brief. One session would build everything, without checkpoints in between. Ask for a corrected brief in the Modernisation-Brief stage.</p></div> : null}
      <p className="muted">Each phase of the brief is built in its own agent session. When one is done, its files are saved as a checkpoint and you decide whether the next one starts. Follow the agent under Activity, or in a terminal window that only shows progress. If the agent asks something during a phase, reply under Activity.</p>
    </Card>
    <CodeFiles ctx={ctx} />
  </>;
}

const STATE: Record<string, [string, string]> = { pass: ['done', 'pass'], gap: ['waiting', 'not proven'], fail: ['failed', 'fail'], na: ['', 'not applicable'] };
function Module({ m, why, set }: { m: VerifyModule; why: Record<string, string>; set?: (key: string, v: string) => void }) {
  return (
    <details className="module" open={m.verdict !== 'PROVEN'}>
      <summary><b>{m.name}</b><span className={`pill ${VERDICT[m.verdict] ?? ''}`}>{m.verdict}</span></summary>
      <ul className="checks">{m.checks.map((c) => <li key={c.label}><span className={`pill ${STATE[c.state]?.[0] ?? ''}`}>{STATE[c.state]?.[1] ?? c.state}</span><div><b>{c.label}</b><p>{c.detail}</p></div></li>)}</ul>
      {m.needsPerson.length > 0 && <div className="notice"><b>For a person to review</b><ul>{m.needsPerson.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {m.differing.length > 0 && <><h4>Differences between old and new</h4><ul className="diffs">{m.differing.map((d) => {
        const k = JSON.stringify([m.name, d.set, d.id]);
        return <li key={k}><p><b>{d.id}</b> {d.reason}</p>{set && <input aria-label={`Why ${d.id} is acceptable`} placeholder="If this is intended, say why" value={why[k] ?? ''} onChange={(e) => set(k, e.target.value)} />}</li>;
      })}</ul></>}
    </details>
  );
}
function Verify({ ctx }: { ctx: Ctx }) {
  const wf = useStore((s) => s.wf)!;
  const id = ctx.node.id, run = useRun(id), live = useLive(), busy = useBusy();
  const v = ctx.view.verification;
  const back = builderBefore(wf, id);
  const open = v?.modules.filter((m) => m.verdict !== 'PROVEN') ?? [];
  const problems = open.map((m) => `- ${m.name} (${m.verdict}): ${m.checks.filter((c) => c.state === 'fail' || c.state === 'gap').map((c) => `${c.label}: ${c.detail}`).join(' ')}`).join('\n');
  const [text, setText] = useState(''), [why, setWhy] = useState<Record<string, string>>({});
  const [by, setBy] = useState(''), [role, setRole] = useState(''), [conditions, setConditions] = useState('');
  useEffect(() => { setText(problems && `Verification found the points below. Fix them so that old and new behave the same.\n${problems}`); setWhy({}); }, [problems]);
  const waiting = live && run?.waitReason === 'approval';
  const proven = v?.overall === 'PROVEN';
  const chosen = Object.entries(why).filter(([, x]) => x.trim());
  const sign = (e: FormEvent) => { e.preventDefault(); void act({ type: 'approve', nodeId: id, by, signoff: { role, conditions } }); };
  return <>
    <Card title="What to verify"><OneField node={ctx.node} name="module" /></Card>
    <Card title="Verdicts" aside={v && <span className={`pill big ${VERDICT[v.overall] ?? ''}`}>{v.overall}</span>}>
      {!v ? <Empty ctx={ctx}>Each module gets one verdict here: PROVEN, PARTLY PROVEN or NOT PROVEN.</Empty> : <>
        {!v.modules.length && <p>No built module was found to judge.</p>}
        {v.modules.map((m) => <Module key={m.name} m={m} why={why} set={waiting ? (k, x) => setWhy((w) => ({ ...w, [k]: x })) : undefined} />)}
      </>}
    </Card>
    {waiting && v && !proven && <Card title="Fix it, or accept the differences">
      {back && <form onSubmit={(e) => { e.preventDefault(); void act({ type: 'sendBack', nodeId: id, text }); }}>
        <label className="field"><span className="label">Send back to {back.data.title}</span><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button className="primary" disabled={busy || !text.trim()}><Undo2 size={13} />Send back and verify again</button>
      </form>}
      {open.some((m) => m.differing.length) && <form onSubmit={(e) => { e.preventDefault(); void act({ type: 'approveDifferences', nodeId: id, by, items: chosen.map(([k, x]) => { const [module, set, d] = JSON.parse(k); return { module, set, id: d, why: x }; }) }); }}>
        <label className="field"><span className="label">Or accept intended differences</span><small>Write the reason next to each difference above. The check then runs again.</small><input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Name of the person accepting" /></label>
        <button disabled={busy || !by.trim() || !chosen.length}>Accept {chosen.length || ''} and verify again</button>
      </form>}
    </Card>}
    {waiting && v && <Card title="Sign-off">
      <form className="grid2" onSubmit={sign}>
        <label className="field"><span className="label">Name</span><input value={by} onChange={(e) => setBy(e.target.value)} /></label>
        <label className="field"><span className="label">Role</span><input value={role} onChange={(e) => setRole(e.target.value)} /></label>
        <label className="field wide"><span className="label">Conditions{!proven && <em> required, because the verdict is {v.overall}</em>}</span><textarea rows={2} value={conditions} onChange={(e) => setConditions(e.target.value)} /></label>
        <button className={proven ? 'primary' : ''} disabled={!by.trim() || (!proven && !conditions.trim())}><Check size={13} />{conditions.trim() ? 'Accept with conditions' : 'Accept'}</button>
      </form>
      <p className="muted">Your name, role, today's date and the decision are written into VERIFICATION.md.</p>
    </Card>}
    <Doc ctx={ctx} name="VERIFICATION.md" title="Read the full verification record" folded />
  </>;
}

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info', 'unknown'];
function Findings({ ctx, kind }: { ctx: Ctx; kind: 'SAST' | 'DAST' }) {
  const scan = ctx.view.scan, [sev, setSev] = useState('all');
  if (!scan) return <Card title="Findings"><Empty ctx={ctx}>The combined findings are listed here after the scan.</Empty></Card>;
  const missed = scan.tools.filter((t) => !t.ran);
  const rows = scan.findings.filter((f) => sev === 'all' || f.severity === sev);
  return (
    <Card title="Findings" aside={<span className="muted">{scan.findings.length} in total</span>}>
      {scan.unreadable && <div className="notice bad"><p>The findings data could not be read completely. Use the report below, or run the stage again.</p></div>}
      {!scan.unreadable && !scan.tools.some((t) => t.ran) && <div className="notice bad"><p>No scanner is recorded as having run, so this says nothing about the security of the code.</p></div>}
      {missed.length > 0 && <div className="notice"><b>Not every scanner ran</b><ul>{missed.map((t) => <li key={t.name}>{t.name}: {t.note || 'no reason given'}</li>)}</ul></div>}
      <p className="muted">{scan.tools.filter((t) => t.ran).map((t) => `${t.name} ${t.version}`.trim()).join(' · ')}</p>
      {scan.findings.length > 0 && <>
        <Chips value={sev} set={setSev} options={[['all', 'All'], ...SEVERITIES.map((s) => [s, `${s[0].toUpperCase()}${s.slice(1)} ${scan.findings.filter((f) => f.severity === s).length}`] as [string, string]).filter(([, l]) => !l.endsWith(' 0'))]} />
        <div className="table"><table>
          <thead><tr><th>ID</th><th>Severity</th><th>Finding</th><th>{kind === 'SAST' ? 'Where' : 'URL'}</th><th>Tool</th></tr></thead>
          <tbody>{rows.map((f, i) => <tr key={`${f.id}-${i}`}><td className="nowrap">{f.id}</td><td><span className={`pill sev-${f.severity}`}>{f.severity}</span></td><td>{f.title}{f.cwe && <span className="muted"> {f.cwe}</span>}{f.fix && <p className="muted">Fix: {f.fix}</p>}</td><td><code>{f.location}</code></td><td>{f.tool}</td></tr>)}</tbody>
        </table></div>
      </>}
    </Card>
  );
}
function Machine({ need }: { need: ('docker' | 'java' | 'maven')[] }) {
  const [t, setT] = useState<ToolHealth>();
  const load = () => { setT(undefined); void attempt(async () => setT(await api.tools())); };
  useEffect(load, []);
  const missing = { docker: 'Docker is not running. Start Docker, or the scanners cannot run.', java: 'No Java was found. The code cannot be built for the scan.', maven: 'No Maven was found. That matters only if the project builds with it.' };
  const bad = t ? need.filter((k) => !t[k]) : [];
  return <div className={`notice ${!t ? '' : bad.length ? '' : 'good'}`}><b>{!t ? 'Checking this computer…' : bad.length ? 'This computer is not ready yet' : 'This computer is ready for the scan'}</b>
    {bad.length > 0 && <><ul>{bad.map((k) => <li key={k}>{missing[k]}</li>)}</ul><button onClick={load}>Check again</button></>}</div>;
}
const SCANNERS = [
  ['SpotBugs + Find Security Bugs', 'Bug patterns in compiled Java'], ['SonarQube Community Build + SpotBugs plugin', 'Code quality and security rules'],
  ['Semgrep CE', 'Insecure patterns in the source'], ['OWASP Dependency-Check', 'Known vulnerabilities in libraries'],
];
const Sast = ({ ctx }: { ctx: Ctx }) => <>
  <Card title="Scanners"><ul className="tools">{SCANNERS.map(([n, d]) => <li key={n}><b>{n}</b><span className="muted">{d}</span></li>)}</ul><Machine need={['docker', 'java', 'maven']} /></Card>
  <Findings ctx={ctx} kind="SAST" />
  <Report ctx={ctx} name="security/SAST_REPORT.html" title="Consolidated SAST report" empty="The report opens here once the scan has run." />
</>;
const Dast = ({ ctx }: { ctx: Ctx }) => <>
  <Card title="What to scan">
    <OneField node={ctx.node} name="url" />
    <Choice node={ctx.node} name="mode" notes={{ 'baseline (passive only)': 'Looks at normal responses. Safe for any test instance.', 'full (active attacks)': 'Sends attack requests and can change or delete data. Use a throwaway instance.' }} />
    <Machine need={['docker']} />
  </Card>
  <Findings ctx={ctx} kind="DAST" />
  <Report ctx={ctx} name="security/DAST_REPORT.html" title="Consolidated DAST report" empty="The report opens here once OWASP ZAP has run." />
</>;

const SecFix = ({ ctx }: { ctx: Ctx }) => <>
  <Card title="Both security reports"><div className="grid2"><OneField node={ctx.node} name="sast" /><OneField node={ctx.node} name="dast" /></div></Card>
  <Doc ctx={ctx} name="security/SECURITY_FIXES.md" title="What was fixed" empty="Every finding is listed here as fixed, false positive or not fixed, with the evidence." />
</>;
const Deploy = ({ ctx }: { ctx: Ctx }) => <>
  <Card title="Where it will run"><OneField node={ctx.node} name="environment" /></Card>
  <Doc ctx={ctx} name="DEPLOYMENT_PLAN.md" title="Deployment plan" empty="The plan opens here. This stage only writes the plan; it deploys nothing." print />
</>;

export const PANELS: Record<string, (p: { ctx: Ctx }) => ReactNode> = {
  intent: Intent, techspec: TechSpec, assess: Assess, map: MapStage, rules: Rules, 'rules-submit': RulesSubmit, brief: Brief,
  codegen: CodeGen, verify: Verify, sast: Sast, dast: Dast, secfix: SecFix, deploy: Deploy,
};
export const Custom = ({ ctx }: { ctx: Ctx }) => <Card title="Task"><p className="task">{ctx.node.data.command || 'No task yet. Set it in the stage settings on the canvas.'}</p><StageForm node={ctx.node} /></Card>;
