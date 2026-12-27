import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, FastForward, Maximize2, Play, RotateCcw, Send, Square, StepForward, Trash2 } from 'lucide-react';
import type { Artifact, BranchCase, NodeData, NodeRun, WFNode } from '../../shared/types.ts';
import { missingFields, validate } from '../../shared/graph.ts';
import { MODELS, stageDef, uid } from '../../shared/stages.ts';
import { api } from '../api.ts';
import { act, attempt, duplicate, loadLog, patch, patchProject, remove, rename, runStage, select, toast, toggleSkip, useStore } from '../store.ts';
import { openStage } from '../stages/StageScreen.tsx';
import { Pill } from './Canvas.tsx';
import { FieldInput, StageForm } from './StageForm.tsx';
import { iconOf, StageIcon } from './icons.tsx';

export function Inspector({ openInfo }: { openInfo: () => void }) {
  const selected = useStore((s) => s.selected);
  const node = useStore((s) => (selected.length === 1 ? s.wf!.nodes.find((n) => n.id === selected[0]) : undefined));
  if (selected.length > 1) return (
    <aside className="inspector"><div className="body"><h2>{selected.length} stages selected</h2><button onClick={() => remove(selected)}><Trash2 size={14} />Delete them</button></div></aside>
  );
  return <aside className="inspector">{node ? (node.type === 'agent' ? <AgentPanel key={node.id} node={node} /> : <SimplePanel key={node.id} node={node} />) : <WorkflowPanel openInfo={openInfo} />}</aside>;
}

function WorkflowPanel({ openInfo }: { openInfo: () => void }) {
  const wf = useStore((s) => s.wf)!;
  const issues = validate(wf);
  return (
    <div className="body">
      <h2>Workflow</h2>
      <div className="field"><label htmlFor="wf-name">Name</label><input id="wf-name" value={wf.name} onChange={(e) => rename(e.target.value)} /></div>
      {stageDef('techspec')!.fields.filter((f) => f.project).map((f) => <FieldInput key={f.key} f={f} value={wf.project[f.project!]} set={(v) => patchProject({ [f.project!]: v })} />)}
      <label className="check"><input type="checkbox" checked={wf.project.sanitized} onChange={(e) => patchProject({ sanitized: e.target.checked })} />
        <span>This folder is a sanitized copy: no secrets, personal data, internal addresses or version history. <button className="link" onClick={openInfo}>What to remove</button></span></label>
      <h3>Checks</h3>
      {issues.length ? <ul className="issues">{issues.map((i) => <li key={i.message} className={i.level}>{i.nodeId ? <button className="link" onClick={() => select([i.nodeId!])}>{i.message}</button> : i.message}</li>)}</ul> : <p className="muted">Every stage is connected.</p>}
      <p className="muted">Select a stage to set it up, watch its agent or see its results.</p>
    </div>
  );
}

function SimplePanel({ node }: { node: WFNode }) {
  const set = (d: Partial<NodeData>) => patch(node.id, d);
  const cases = node.data.cases ?? [];
  const setCase = (id: string, c: Partial<BranchCase>) => set({ cases: cases.map((x) => (x.id === id ? { ...x, ...c } : x)) });
  return (
    <div className="body">
      <h2><StageIcon name={iconOf(node)} size={17} />{node.data.title}</h2>
      <div className="field"><label htmlFor="n-title">Title</label><input id="n-title" value={node.data.title} onChange={(e) => set({ title: e.target.value })} /></div>
      {node.type === 'note' && <div className="field"><label htmlFor="n-text">Text</label><textarea id="n-text" rows={6} value={node.data.description} onChange={(e) => set({ description: e.target.value })} /></div>}
      {node.type === 'branch' && <>
        <p className="muted">The first condition that matches decides the path. Matching ignores upper and lower case. If none matches, Else is used.</p>
        {cases.map((c) => (
          <fieldset key={c.id}>
            <input aria-label="Condition name" value={c.label} onChange={(e) => setCase(c.id, { label: e.target.value })} />
            <select aria-label="Look in" value={c.source} onChange={(e) => setCase(c.id, { source: e.target.value as BranchCase['source'] })}><option value="output">Final message of the previous stage</option><option value="file">A file in the workspace</option></select>
            {c.source === 'file' && <input aria-label="File path" placeholder="analysis/{{name}}/VERIFICATION.md" value={c.path} onChange={(e) => setCase(c.id, { path: e.target.value })} />}
            <select aria-label="Test" value={c.op} onChange={(e) => setCase(c.id, { op: e.target.value as BranchCase['op'] })}><option value="contains">contains</option><option value="not_contains">does not contain</option><option value="equals">equals</option></select>
            <input aria-label="Text to look for" placeholder="e.g. NOT PROVEN" value={c.value} onChange={(e) => setCase(c.id, { value: e.target.value })} />
            {cases.length > 1 && <button className="link" onClick={() => set({ cases: cases.filter((x) => x.id !== c.id) })}>Remove condition</button>}
          </fieldset>
        ))}
        <button onClick={() => set({ cases: [...cases, { id: uid('c'), label: `Condition ${cases.length + 1}`, source: 'output', path: '', op: 'contains', value: '' }] })}>Add condition</button>
      </>}
      {node.type !== 'start' && <button className="danger" onClick={() => remove([node.id])}><Trash2 size={14} />Delete</button>}
    </div>
  );
}

type Tab = 'setup' | 'activity' | 'results';
function AgentPanel({ node }: { node: WFNode }) {
  const run = useStore((s) => s.run?.nodes[node.id]);
  const mode = useStore((s) => s.run?.mode);
  const status = run?.status ?? 'idle';
  const [tab, setTab] = useState<Tab>(status === 'idle' || run?.waitReason === 'input' ? 'setup' : 'activity');
  useEffect(() => { if (status === 'running') setTab('activity'); }, [status]);
  const busy = status === 'running';
  return (
    <>
      <header className="insp-head">
        <h2><StageIcon name={iconOf(node)} size={17} /><span>{node.data.title}</span><Pill run={run} skip={node.data.skip} /></h2>
        <p className="muted">{stageDef(node.data.stageType)?.info ?? node.data.description}</p>
        <button className="primary" onClick={() => openStage(node.id)}><Maximize2 size={13} />Open stage</button>
        <div className="row">
          {busy ? <button onClick={() => act({ type: 'stopNode', nodeId: node.id })}><Square size={13} />Stop</button> : <>
            <button onClick={() => runStage(node.id, 'runOnly')} disabled={node.data.skip} title="Run just this stage"><Play size={13} />Run only this</button>
            <button onClick={() => runStage(node.id, 'runFrom')} disabled={node.data.skip} title="Run this stage again and everything after it"><StepForward size={13} />Run from here</button>
          </>}
          <button className="icon" title={node.data.skip ? 'Do not skip' : 'Skip'} aria-label={node.data.skip ? 'Do not skip' : 'Skip'} aria-pressed={!!node.data.skip} onClick={() => toggleSkip(node.id)}><FastForward size={14} /></button>
          <button className="icon" title="Duplicate" aria-label="Duplicate" onClick={() => duplicate(node.id)}><Copy size={14} /></button>
          <button className="icon" title="Delete" aria-label="Delete" onClick={() => remove([node.id])}><Trash2 size={14} /></button>
        </div>
      </header>
      {run && <Banner node={node} run={run} dry={mode === 'dry'} />}
      <div className="tabs" role="tablist">
        {(['setup', 'activity', 'results'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{{ setup: 'Setup', activity: 'Activity', results: 'Results' }[t]}</button>)}
      </div>
      {tab === 'setup' && <Setup node={node} />}
      {tab === 'activity' && <Activity node={node} run={run} />}
      {tab === 'results' && <Results node={node} run={run} />}
    </>
  );
}

export function Banner({ node, run, dry, onScreen }: { node: WFNode; run: NodeRun; dry: boolean; onScreen?: boolean }) {
  const wf = useStore((s) => s.wf)!;
  const [by, setBy] = useState('');
  const id = node.id;
  const phase = run.phases?.[run.phase ?? -1];
  if (run.status === 'failed') return <div className="banner bad"><b>{phase ? `Phase ${phase.n} did not finish` : 'This stage did not finish'}</b><p>{run.error}</p>
    {phase && <p>Finished phases are kept. {run.sessionId ? 'To let the same agent go on with what it knows, reply under Activity. ' : ''}Try again starts this phase in a new session with the files as they are.</p>}<button onClick={() => act({ type: 'retry', nodeId: id })}><RotateCcw size={13} />Try again</button></div>;
  if (run.waitReason === 'input') {
    const left = missingFields(wf, node);
    return <div className="banner"><b>{left.length ? 'Fill in the setup to go on' : 'Ready to go on'}</b>{left.length > 0 && <p>Still needed: {left.join(', ')}</p>}<button className="primary" disabled={left.length > 0} onClick={() => act({ type: 'submit', nodeId: id })}>Continue</button></div>;
  }
  if (run.waitReason === 'question') return <div className="banner"><b>The agent needs your reply</b><p>Read its last message under Activity and answer there.</p></div>;
  if (run.waitReason === 'approval' && !dry && node.data.stageType === 'verify') return <div className="banner"><b>Review the verdicts, then sign off</b>{onScreen ? <p>The choices are below the verdicts.</p> : <button onClick={() => openStage(id)}>Open the verdicts</button>}</div>;
  if (run.waitReason === 'phase' && phase) {
    const next = run.phases!.find((p) => p.status === 'idle')!;
    const c = phase.changed, none = c && !c.added && !c.modified && !c.deleted;
    return (
      <form className="banner" onSubmit={(e) => { e.preventDefault(); void act({ type: 'approvePhase', nodeId: id, by }); }}>
        <b>Phase {phase.n} is built. Review it, then decide</b>
        <p>{none ? 'It changed no files in modernized/. Check why before you approve. ' : ''}To ask for changes, reply to the agent under Activity.{!onScreen && <> <button type="button" className="link" onClick={() => openStage(id)}>Open the stage</button> to see the code.</>}</p>
        <div className="row"><input aria-label="Your name" placeholder="Name of the approver" value={by} onChange={(e) => setBy(e.target.value)} />
          <button className="primary" disabled={!by.trim()}><Check size={13} />Approve and build phase {next.n}</button>
          <button type="button" disabled={!by.trim()} onClick={() => { if (confirm(`Approve phase ${phase.n} and leave out the remaining phases? The workflow goes on with the next stage.`)) void act({ type: 'approvePhase', nodeId: id, by, finish: true }); }}>Approve and end the build here</button></div>
      </form>
    );
  }
  if (run.waitReason === 'approval') return (
    <form className="banner" onSubmit={(e) => { e.preventDefault(); void act({ type: 'approve', nodeId: id, by }); }}>
      <b>Review the results, then approve</b>
      <p>{dry ? 'Dry run: any name will do.' : 'To ask for changes, reply to the agent under Activity.'}</p>
      <div className="row"><input aria-label="Your name" placeholder="Name of the approver" value={by} onChange={(e) => setBy(e.target.value)} /><button className="primary" disabled={!by.trim()}><Check size={13} />Approve</button></div>
    </form>
  );
  if (run.approvedBy) return <div className="banner ok"><b>Approved by {run.approvedBy}</b><p>{new Date(run.approvedAt!).toLocaleString()}</p></div>;
  return null;
}

function Setup({ node }: { node: WFNode }) {
  const d = node.data;
  const set = (x: Partial<NodeData>) => patch(node.id, x);
  const custom = !stageDef(d.stageType);
  return (
    <div className="body">
      <StageForm node={node} />
      {!custom && !stageDef(d.stageType)!.fields.length && <p className="muted">This stage needs nothing from you. It reads what earlier stages produced.</p>}
      <details open={custom}>
        <summary>Agent settings</summary>
        <div className="field"><label htmlFor="a-title">Title</label><input id="a-title" value={d.title} onChange={(e) => set({ title: e.target.value })} /></div>
        <div className="field"><label htmlFor="a-desc">Short description</label><input id="a-desc" value={d.description} onChange={(e) => set({ description: e.target.value })} /></div>
        <div className="field"><label htmlFor="a-cmd">Task for the agent{custom && <em> required</em>}</label><textarea id="a-cmd" rows={3} spellCheck={false} placeholder="A prompt or a slash command" value={d.command} onChange={(e) => set({ command: e.target.value })} /><small>{'{{name}}, {{targetStack}} and the keys of this stage\'s fields are filled in.'}</small></div>
        <div className="field"><label htmlFor="a-ins">Extra instructions</label><textarea id="a-ins" rows={5} value={d.instructions} onChange={(e) => set({ instructions: e.target.value })} /></div>
        <div className="field"><label htmlFor="a-out">Files it must produce</label><textarea id="a-out" rows={2} spellCheck={false} placeholder="analysis/{{name}}/RESULT.md" value={(d.outputs ?? []).join('\n')} onChange={(e) => set({ outputs: e.target.value.split('\n') })} /><small>One per line. The stage fails if one is missing at the end.</small></div>
        <div className="two">
          <div className="field"><label htmlFor="a-model">Model</label><select id="a-model" value={d.model} onChange={(e) => set({ model: e.target.value })}>{MODELS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}<option value="">Claude Code default</option></select></div>
          <div className="field"><label htmlFor="a-eff">Effort</label><select id="a-eff" value={d.effort} onChange={(e) => set({ effort: e.target.value as NodeData['effort'] })}><option value="">Default</option>{['low', 'medium', 'high', 'xhigh', 'max'].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div className="field"><label htmlFor="a-perm">Permissions</label><select id="a-perm" value={d.permissionMode} onChange={(e) => set({ permissionMode: e.target.value as NodeData['permissionMode'] })}><option value="auto">Auto (checked per action)</option><option value="acceptEdits">File edits only</option></select></div>
          <div className="field"><label htmlFor="a-bud">Spending limit (USD)</label><input id="a-bud" type="number" min="0" step="0.5" placeholder="None" value={d.maxBudgetUsd} onChange={(e) => set({ maxBudgetUsd: e.target.value })} /></div>
        </div>
        <label className="check"><input type="checkbox" checked={!!d.approval} onChange={(e) => set({ approval: e.target.checked })} /><span>Wait for a named person to approve before the next stage</span></label>
      </details>
    </div>
  );
}

export function Activity({ node, run }: { node: WFNode; run?: NodeRun }) {
  const log = useStore((s) => s.logs[node.id]);
  const wf = useStore((s) => s.wf)!;
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!log) void attempt(() => loadLog(node.id)); }, [log, node.id]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [log?.length]);
  const can = !!run?.sessionId && run.status !== 'running';
  const send = async () => { if (await act({ type: 'reply', nodeId: node.id, text })) setText(''); };
  return (
    <>
      <div className="log" aria-live="polite">
        {!log?.length && <p className="muted">Nothing yet. What the agent says and does shows up here while it runs.</p>}
        {log?.map((e, i) => <div key={i} className={`entry ${e.kind}`}><time>{new Date(e.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time><div>{e.text}</div></div>)}
        {run?.status === 'running' && <div className="entry info live"><time /><div>Working…</div></div>}
        <div ref={end} />
      </div>
      {run?.sessionId && (
        <div className="reply">
          <textarea aria-label="Reply to the agent" rows={3} disabled={!can} placeholder={can && run.waitReason === 'phase' ? 'Ask for a change to this phase. To approve it, use the button.' : can ? 'Reply, ask for a change or approve…' : 'You can reply when the agent finishes its turn'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && can) void send(); }} />
          <div className="row">
            <button className="link" title="Copies a command that opens this agent's session in your terminal" onClick={() => attempt(async () => { await navigator.clipboard.writeText(`cd ${JSON.stringify(`workspaces/${wf.id}`)} && claude --resume ${run.sessionId}`); toast('Command copied. Run it from the tool\'s folder.'); })}>Copy terminal command</button>
            <button className="primary" disabled={!can || !text.trim()} onClick={send}><Send size={13} />Send</button>
          </div>
        </div>
      )}
    </>
  );
}

export function Results({ node, run, listOnly }: { node: WFNode; run?: NodeRun; listOnly?: boolean }) {
  const wf = useStore((s) => s.wf)!;
  const [files, setFiles] = useState<Artifact[]>();
  const [pick, setPick] = useState<string>();
  useEffect(() => { void attempt(async () => setFiles(await api.artifacts(wf.id, node.id))); }, [wf.id, node.id, run?.status]);
  const viewable = (p: string) => /\.(html?|md|json|csv|txt|mmd)$/i.test(p);
  const shown = files?.find((f) => f.path === pick) ?? files?.find((f) => f.declared && viewable(f.path));
  const list = (title: string, fs: Artifact[]) => fs.length > 0 && <>
    <h3>{title}</h3>
    <ul className="files">{fs.map((f) => <li key={f.path}>
      <button className="link" aria-current={shown?.path === f.path} disabled={!viewable(f.path)} onClick={() => setPick(f.path)}>{f.path.split('/').at(-1)}</button>
      <span className="muted">{f.size < 1024 ? `${f.size} B` : `${Math.round(f.size / 1024)} KB`}</span>
      <a href={api.fileUrl(wf.id, f.path)} target="_blank" rel="noreferrer">{viewable(f.path) ? 'Full view' : 'Download'}<ExternalLink size={12} /></a>
    </li>)}</ul></>;
  return (
    <div className="body">
      {run && (run.costUsd || run.startedAt) && <p className="muted">{run.startedAt && `Started ${new Date(run.startedAt).toLocaleString()}`}{!!run.costUsd && ` · about $${run.costUsd.toFixed(2)} at API prices`}</p>}
      {shown && (!listOnly || pick) && <iframe title={`Preview of ${shown.path}`} sandbox="allow-scripts allow-popups" src={`${api.fileUrl(wf.id, shown.path)}?v=${encodeURIComponent(shown.modified)}`} />}
      {files && !files.length && <p className="muted">No files yet. They appear here once the stage has run.</p>}
      {files && list('From this stage', files.filter((f) => f.declared))}
      {files && list('Other results in the workspace', files.filter((f) => !f.declared))}
    </div>
  );
}
