import { useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { ChevronDown, Download, FlaskConical, Info, LayoutGrid, Pause, Play, Plus, Redo2, Square, Trash2, Undo2, Upload, Workflow as Logo } from 'lucide-react';
import type { NodeKind } from '../shared/types.ts';
import { STAGES, TEMPLATES } from '../shared/stages.ts';
import { api } from './api.ts';
import { act, attempt, addNode, boot, copy, createWorkflow, deleteWorkflow, flush, open, paste, patchProject, redo, tidy, toast, undo, useStore } from './store.ts';
import { Canvas, DND } from './components/Canvas.tsx';
import { Inspector } from './components/Inspector.tsx';
import { StageIcon } from './components/icons.tsx';
import { StageScreen, useOpenStage } from './stages/StageScreen.tsx';

export function App() {
  const wf = useStore((s) => s.wf);
  const note = useStore((s) => s.toast);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(false);
  const openId = useOpenStage();
  const stage = wf?.nodes.find((n) => n.id === openId && n.type === 'agent');
  useEffect(() => { boot().catch((e) => setError(e.message)); }, []);
  // Sanitizing comes before anything else, so say it first.
  const id = wf?.id;
  useEffect(() => { if (id && !useStore.getState().wf!.project.sanitized) setInfo(true); }, [id]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (!(e.metaKey || e.ctrlKey) || t.closest('input, textarea, select, dialog, .screen')) return;
      const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === 'c' && !window.getSelection()?.toString()) copy();
      else if (k === 'v') paste();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  if (error) return <div className="splash"><b>The tool could not start</b><p>{error}</p><button onClick={() => location.reload()}>Try again</button></div>;
  if (!wf) return <div className="splash">Loading…</div>;
  return (
    <ReactFlowProvider>
      <div className="app">
        <TopBar openInfo={() => setInfo(true)} />
        {stage ? <StageScreen key={stage.id} node={stage} /> : <main><Palette /><div className="canvas"><Canvas /></div><Inspector openInfo={() => setInfo(true)} /></main>}
      </div>
      {info && <InfoDialog close={() => setInfo(false)} />}
      {note && <div className={`toast ${note.bad ? 'bad' : ''}`} role={note.bad ? 'alert' : 'status'}>{note.text}</div>}
    </ReactFlowProvider>
  );
}

function TopBar({ openInfo }: { openInfo: () => void }) {
  const { wf, run, list, saving, past, future } = useStore();
  const [menu, setMenu] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const status = run?.status ?? 'idle';
  const busy = status === 'running';
  const partial = Object.values(run?.nodes ?? {}).some((n) => n.status !== 'idle') && !['completed', 'idle'].includes(status) && run?.mode === 'live';
  const label = { idle: 'Not started', running: 'Running', paused: 'Paused', waiting: 'Waiting for you', completed: 'Completed', failed: 'Stage failed', stopped: 'Stopped' }[status];
  const exportFile = () => {
    const { project, ...rest } = wf!;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...rest, project: { ...project, source: '', sanitized: false } }, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `${wf!.name.replace(/[^\w-]+/g, '-')}.workflow.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const restart = () => { if (!partial || confirm('Start again from the first stage? Stage status and activity logs are cleared. Files in the workspace are kept.')) void act({ type: 'start', mode: 'live' }); };
  return (
    <header className="top">
      <Logo size={18} aria-hidden /><h1>Agentic Modernisation Workflow</h1>
      <div className="menu-wrap" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}>
        <button className="picker" aria-expanded={menu} onClick={() => setMenu(!menu)}><span>{wf!.name}</span><ChevronDown size={14} /></button>
        {menu && <div className="menu" onClick={() => setMenu(false)}>
          {list.map((l) => <button key={l.id} aria-current={l.id === wf!.id} onClick={() => attempt(() => open(l.id))}>{l.name}</button>)}
          <hr /><span className="menu-label">New from template</span>
          {TEMPLATES.map((t) => <button key={t.id} onClick={() => createWorkflow({ template: t.id })}><Plus size={13} />{t.name}</button>)}
          <hr />
          <button onClick={async () => { if (await attempt(flush)) void createWorkflow({ workflow: { ...useStore.getState().wf!, name: `${wf!.name} copy` } }); }}><Plus size={13} />Duplicate this workflow</button>
          <button onClick={() => { if (confirm(`Delete "${wf!.name}"? Files its agents produced stay in the workspaces folder.`)) void deleteWorkflow(); }}><Trash2 size={13} />Delete this workflow</button>
        </div>}
      </div>
      <span className="muted save">{{ saved: 'Saved', saving: 'Saving…', error: 'Not saved' }[saving]}</span>
      <div className="group">
        <button className="icon" title="Undo (⌘Z)" aria-label="Undo" disabled={!past.length} onClick={undo}><Undo2 size={16} /></button>
        <button className="icon" title="Redo (⇧⌘Z)" aria-label="Redo" disabled={!future.length} onClick={redo}><Redo2 size={16} /></button>
        <button className="icon" title="Tidy up the layout" aria-label="Tidy up the layout" onClick={tidy}><LayoutGrid size={16} /></button>
        <button className="icon" title="Export" aria-label="Export" onClick={exportFile}><Download size={16} /></button>
        <button className="icon" title="Import" aria-label="Import" onClick={() => file.current!.click()}><Upload size={16} /></button>
        <input ref={file} type="file" accept=".json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          let workflow: unknown;
          try { workflow = JSON.parse(await f.text()); } catch { toast('This file is not valid JSON.', true); return; }
          void createWorkflow({ workflow });
        }} />
        <button className="icon" title="About this tool" aria-label="About this tool" onClick={openInfo}><Info size={16} /></button>
      </div>
      <div className="spacer" />
      <span className={`run-status ${status}`}>{label}{run?.mode === 'dry' && status !== 'idle' ? ' (dry run)' : ''}</span>
      {busy || (run?.active && status === 'paused') ? <>
        {run!.paused ? <button onClick={() => act({ type: 'resume' })}><Play size={14} />Resume</button> : <button title="Finish the current stage, then wait" onClick={() => act({ type: 'pause' })}><Pause size={14} />Pause</button>}
        <button onClick={() => act({ type: 'stop' })}><Square size={14} />Stop</button>
      </> : <>
        <button title="Walk through the workflow without starting agents" onClick={() => { if (run?.mode !== 'live' || !Object.values(run.nodes).some((n) => n.status !== 'idle') || confirm('A dry run clears the status and activity logs of the last real run. Files are kept. Go on?')) void act({ type: 'start', mode: 'dry' }); }}><FlaskConical size={14} />Dry run</button>
        {partial && <button onClick={restart}>Start over</button>}
        {partial ? <button className="primary" onClick={() => act({ type: 'continue', mode: 'live' })}><Play size={14} />Continue</button> : <button className="primary" onClick={restart}><Play size={14} />Run</button>}
      </>}
    </header>
  );
}

function Palette() {
  const item = (kind: NodeKind, title: string, icon?: string, stageType?: string) => (
    <button key={title} draggable title="Click to add, or drag onto the canvas" onDragStart={(e) => { e.dataTransfer.setData(DND, JSON.stringify({ kind, stageType })); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => addNode(kind, stageType)}>
      <StageIcon name={icon} />{title}
    </button>
  );
  return (
    <nav className="palette" aria-label="Add nodes">
      <h3>Add nodes</h3>
      {item('agent', 'Custom agent')}{item('branch', 'If / Else', 'branch')}{item('note', 'Note', 'note')}{item('end', 'End', 'end')}
      <h3>Stages</h3>
      {STAGES.map((s) => item('agent', s.title, s.icon, s.type))}
    </nav>
  );
}

const SANITIZE = [
  ['Credentials', 'Passwords, API keys, tokens, private keys, certificates and database credentials, including config files such as context.xml, .properties and .env.'],
  ['Personal and client data', 'Names, emails, phone numbers, salaries and production records in SQL scripts, dumps, test data and logs.'],
  ['Internal details', 'Server names, IP addresses, URLs and client-confidential information in code or comments.'],
  ['Version control history', 'The .git folder can still contain secrets you removed.'],
];
function InfoDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const wf = useStore((s) => s.wf)!;
  const [health, setHealth] = useState<{ claude: boolean; plugin: boolean | null }>();
  useEffect(() => { ref.current!.showModal(); api.health().then(setHealth, () => {}); }, []);
  return (
    <dialog ref={ref} onClose={close} aria-labelledby="info-title">
      <h2 id="info-title">First, sanitize the legacy code</h2>
      <p>Agents read your source code. Work on a copy, and remove or replace with dummy values:</p>
      <dl>{SANITIZE.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
      <p>Change any real password or key you find at its source too. Leave the business logic alone, and check that the copy still builds.</p>
      <h3>What this tool does</h3>
      <p>It takes a legacy application through the stages below. Each stage is its own agent with a fresh context, and hands its results to the next one as files. You can add, remove, reorder, skip and repeat stages.</p>
      <p><b>Supported legacy stack: JSP/Java applications only, for now.</b></p>
      {health && !health.claude && <p className="banner bad">Claude Code was not found on this computer. Agents cannot run until it is installed.</p>}
      {health?.claude && health.plugin === false && <p className="banner bad">The code-modernization plugin is not installed. In Claude Code, run <code>/plugin install code-modernization@claude-plugins-official</code></p>}
      <ol className="stages">{STAGES.map((s) => <li key={s.type}><StageIcon name={s.icon} /><div><b>{s.title}</b><span>{s.info}</span></div></li>)}</ol>
      <footer>
        <label className="check"><input type="checkbox" checked={wf.project.sanitized} onChange={(e) => patchProject({ sanitized: e.target.checked })} /><span>I will only use a sanitized copy</span></label>
        <button className="primary" onClick={() => ref.current!.close()}>{wf.project.sanitized ? 'Go to the workflow' : 'Look around first'}</button>
      </footer>
    </dialog>
  );
}
