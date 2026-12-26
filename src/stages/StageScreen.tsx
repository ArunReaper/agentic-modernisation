import { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight, LayoutGrid, Play, Square, StepForward } from 'lucide-react';
import type { Artifact, StageView, WFNode, Workflow } from '../../shared/types.ts';
import { ancestors, nodeValues } from '../../shared/graph.ts';
import { stageDef } from '../../shared/stages.ts';
import { api } from '../api.ts';
import { act, attempt, select, useStore } from '../store.ts';
import { Pill } from '../components/Canvas.tsx';
import { Activity, Banner, Results } from '../components/Inspector.tsx';
import { iconOf, StageIcon } from '../components/icons.tsx';
import { Custom, PANELS } from './panels.tsx';

const sub = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); };
/** The stage whose screen is open; kept in the address so Back and reload work. */
export const useOpenStage = () => useSyncExternalStore(sub, () => location.hash.match(/^#\/stage\/([\w-]+)$/)?.[1]);
export const openStage = (id?: string) => { location.hash = id ? `/stage/${id}` : ''; if (id) select([id]); };

/** Agent stages in the order they run. */
const inOrder = (wf: Workflow) => {
  const depth = new Map(wf.nodes.map((n) => [n.id, ancestors(wf.edges, n.id).size]));
  return wf.nodes.filter((n) => n.type === 'agent').sort((a, b) => depth.get(a.id)! - depth.get(b.id)!);
};

export function StageScreen({ node }: { node: WFNode }) {
  const wf = useStore((s) => s.wf)!;
  const runs = useStore((s) => s.run?.nodes);
  const dry = useStore((s) => s.run?.mode === 'dry');
  const run = runs?.[node.id], status = run?.status ?? 'idle', busy = status === 'running';
  const [data, setData] = useState<{ view: StageView; files: Artifact[] }>();
  const sheet = node.data.stageType === 'rules-submit' ? nodeValues(wf, node).sheet ?? '' : '';
  const name = wf.project.name;
  useEffect(() => {
    let live = true;
    const load = async () => { const [view, files] = await Promise.all([api.view(wf.id, node.id, sheet), api.artifacts(wf.id, node.id)]); if (live) setData({ view, files }); };
    void attempt(load);
    // While the agent works, new files show up without a reload.
    const t = busy ? setInterval(() => void load().catch(() => {}), 5000) : undefined;
    return () => { live = false; clearInterval(t); };
  }, [wf.id, node.id, status, run?.waitReason, sheet, busy, name]);

  const stages = inOrder(wf), at = stages.findIndex((n) => n.id === node.id);
  const go = (n?: WFNode) => n && openStage(n.id);
  const Panel = PANELS[node.data.stageType ?? ''] ?? Custom;
  const ctx = { node, view: data?.view ?? {}, files: data?.files ?? [], loaded: !!data };
  return (
    <div className="screen">
      <nav className="rail" aria-label="Stages">
        <button onClick={() => openStage()}><LayoutGrid size={14} />Workflow</button>
        <ol>{stages.map((n) => <li key={n.id}><button aria-current={n.id === node.id ? 'page' : undefined} onClick={() => go(n)}><StageIcon name={iconOf(n)} /><span>{n.data.title}</span><Pill run={runs?.[n.id]} skip={n.data.skip} /></button></li>)}</ol>
      </nav>
      <div className="stage-main">
        <header className="stage-head">
          <h2><StageIcon name={iconOf(node)} size={20} />{node.data.title}<Pill run={run} skip={node.data.skip} /></h2>
          <div className="row">
            {busy ? <button onClick={() => act({ type: 'stopNode', nodeId: node.id })}><Square size={13} />Stop</button> : <>
              <button disabled={node.data.skip} title="Run just this stage" onClick={() => act({ type: 'runOnly', nodeId: node.id, mode: 'live' })}><Play size={13} />Run only this</button>
              <button disabled={node.data.skip} title="Run this stage again and everything after it" onClick={() => act({ type: 'runFrom', nodeId: node.id, mode: 'live' })}><StepForward size={13} />Run from here</button>
            </>}
          </div>
          <p className="muted">{stageDef(node.data.stageType)?.info ?? node.data.description}</p>
        </header>
        {run && <Banner node={node} run={run} dry={dry} onScreen />}
        <Panel ctx={ctx} />
        <details className="card fold"><summary>All files</summary><Results node={node} run={run} listOnly /></details>
        <footer className="row"><button disabled={at < 1} onClick={() => go(stages[at - 1])}><ArrowLeft size={14} />{stages[at - 1]?.data.title ?? 'Previous'}</button><button disabled={at === stages.length - 1} onClick={() => go(stages[at + 1])}>{stages[at + 1]?.data.title ?? 'Next'}<ArrowRight size={14} /></button></footer>
      </div>
      <aside className="stage-side" aria-label="Agent activity"><h3>Activity</h3><Activity node={node} run={run} /></aside>
    </div>
  );
}
