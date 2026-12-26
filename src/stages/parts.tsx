import { useEffect, useState, type ReactNode } from 'react';
import { Download, ExternalLink, Printer } from 'lucide-react';
import type { Artifact, StageView, WFNode } from '../../shared/types.ts';
import { fill, nodeValues } from '../../shared/graph.ts';
import { stageDef } from '../../shared/stages.ts';
import { api } from '../api.ts';
import { attempt, patch, useStore } from '../store.ts';
import { FieldInput } from '../components/StageForm.tsx';
import { Markdown } from './Markdown.tsx';

export interface Ctx { node: WFNode; view: StageView; files: Artifact[]; loaded: boolean }

export function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="card"><header><h3>{title}</h3>{aside}</header>{children}</section>;
}

/** The stage's own fields and values, with a setter. */
export function useFields(node: WFNode) {
  const wf = useStore((s) => s.wf)!;
  const values = nodeValues(wf, node);
  const field = (key: string) => stageDef(node.data.stageType)!.fields.find((f) => f.key === key)!;
  return { values, field, set: (key: string, v: string) => patch(node.id, { values: { ...node.data.values, [key]: v } }) };
}

/** A select field shown as cards, so the options can be compared. */
export function Choice({ node, name, notes = {}, tag = {} }: { node: WFNode; name: string; notes?: Record<string, string>; tag?: Record<string, string> }) {
  const { values, field, set } = useFields(node);
  const f = field(name);
  return (
    <fieldset className="choice">
      <legend>{f.label}{f.required && <em> required</em>}</legend>
      <div>{f.options!.map((o) => (
        <label key={o.value} className={values[name] === o.value ? 'on' : ''}>
          <input type="radio" name={`${node.id}-${name}`} checked={values[name] === o.value} onChange={() => set(name, o.value)} />
          <span><b>{o.label}</b>{tag[o.value] && <i className="tag">{tag[o.value]}</i>}{notes[o.value] && <small>{notes[o.value]}</small>}</span>
        </label>
      ))}</div>
    </fieldset>
  );
}
export function OneField({ node, name }: { node: WFNode; name: string }) {
  const { values, field, set } = useFields(node);
  return <FieldInput f={field(name)} value={values[name] ?? ''} set={(v) => set(name, v)} />;
}

export function useOutput({ node, files }: Pick<Ctx, 'node' | 'files'>, name: string) {
  const wf = useStore((s) => s.wf)!;
  const path = fill(name === 'intent.md' ? name : `analysis/{{name}}/${name}`, nodeValues(wf, node));
  const file = files.find((f) => f.path === path);
  return file && { ...file, url: api.fileUrl(wf.id, file.path) };
}
const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** A generated page, small, with a link to the full one. */
export function Report({ ctx, name, title, empty }: { ctx: Ctx; name: string; title: string; empty: string }) {
  const f = useOutput(ctx, name);
  return (
    <Card title={title} aside={f && <><span className="muted">{when(f.modified)}</span><a className="button" href={f.url} target="_blank" rel="noreferrer">Full view<ExternalLink size={13} /></a></>}>
      {f ? <div className="mini"><iframe title={title} sandbox="allow-scripts allow-popups" src={`${f.url}?v=${encodeURIComponent(f.modified)}`} /></div> : <Empty ctx={ctx}>{empty}</Empty>}
    </Card>
  );
}
export function Empty({ ctx, children }: { ctx: Pick<Ctx, 'loaded'>; children: ReactNode }) {
  return <p className="muted empty">{ctx.loaded ? children : 'Loading…'}</p>;
}

/** A Markdown result, readable in place. */
export function Doc({ ctx, name, title, empty, print, folded }: { ctx: Ctx; name: string; title: string; empty?: string; print?: boolean; folded?: boolean }) {
  const f = useOutput(ctx, name);
  const [text, setText] = useState<string>();
  const url = f?.url, version = f?.modified;
  useEffect(() => {
    if (!url) { setText(undefined); return; }
    let live = true;
    void attempt(async () => { const t = await api.text(url); if (live) setText(t); });
    return () => { live = false; };
  }, [url, version]);
  if (!f && !empty) return null;
  const body = f ? (text === undefined ? <p className="muted empty">Loading…</p> : <Markdown text={text} />) : <Empty ctx={ctx}>{empty}</Empty>;
  if (folded) return <details className="card fold"><summary>{title}</summary>{body}</details>;
  return (
    <div className={print ? 'printable' : undefined}>
      <Card title={title} aside={f && <>
        <span className="muted">{when(f.modified)}</span>
        {print && <button title="Print, or save as PDF, to share it" onClick={() => window.print()}><Printer size={13} />Print or PDF</button>}
        <a className="button" href={f.url} download={f.path.split('/').at(-1)}><Download size={13} />Download</a>
      </>}>{body}</Card>
    </div>
  );
}

export const VERDICT: Record<string, string> = { PROVEN: 'done', 'PARTLY PROVEN': 'waiting', 'NOT PROVEN': 'failed' };
