import { useRef, useState } from 'react';
import { Bold, Italic, List, Underline } from 'lucide-react';
import type { Field, WFNode } from '../../shared/types.ts';
import { fill, nodeValues } from '../../shared/graph.ts';
import { FILE_DEFAULTS, stageDef } from '../../shared/stages.ts';
import { api } from '../api.ts';
import { attempt, patch, patchProject, useStore } from '../store.ts';

/** Stores a field where it belongs: on the project or on the stage. */
export const useSetField = (node: WFNode) => (f: Field, v: string) => (f.project ? patchProject({ [f.project]: v }) : patch(node.id, { values: { ...node.data.values, [f.key]: v } }));

export function StageForm({ node }: { node: WFNode }) {
  const wf = useStore((s) => s.wf)!;
  const missing = useStore((s) => s.run?.nodes[node.id]?.missing);
  const fields = stageDef(node.data.stageType)?.fields ?? [];
  const values = nodeValues(wf, node);
  const set = useSetField(node);
  return (
    <>
      {fields.map((f) => (
        <FieldInput key={f.key} f={f} value={values[f.key] ?? ''} bad={!!missing?.includes(f.label) && !values[f.key]?.trim()} set={(v) => set(f, v)} />
      ))}
    </>
  );
}

export function FieldInput({ f, value, set, bad }: { f: Field; value: string; set: (v: string) => void; bad?: boolean }) {
  const id = `f-${f.key}`;
  const common = { id, value, placeholder: f.placeholder, 'aria-invalid': bad || undefined, onChange: (e: { target: { value: string } }) => set(e.target.value) };
  return (
    <div className="field">
      <label htmlFor={id}>{f.label}{f.required && <em> required</em>}</label>
      {f.type === 'text' && <input {...common} spellCheck={false} />}
      {f.type === 'textarea' && <textarea {...common} rows={2} />}
      {f.type === 'richtext' && <RichText {...common} set={set} />}
      {f.type === 'select' && <select {...common}><option value="">Choose…</option>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
      {f.type === 'file' && <FileInput f={f} id={id} value={value} set={set} />}
      {f.help && <small>{f.help}</small>}
      {f.project === 'source' && <SourceCheck source={value} />}
    </div>
  );
}

/** Markdown editor: the text goes to intent.md exactly as it reads here. */
function RichText({ set, ...p }: { id: string; value: string; placeholder?: string; set: (v: string) => void; onChange: (e: { target: { value: string } }) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const wrap = (a: string, b = a) => {
    const t = ref.current!, { selectionStart: s, selectionEnd: e, value: v } = t;
    set(v.slice(0, s) + a + v.slice(s, e) + b + v.slice(e));
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(s + a.length, e + a.length); });
  };
  const bullets = () => {
    const t = ref.current!, v = t.value, s = v.lastIndexOf('\n', t.selectionStart - 1) + 1, e = t.selectionEnd;
    set(v.slice(0, s) + v.slice(s, e).split('\n').map((l) => `- ${l}`).join('\n') + v.slice(e));
    t.focus();
  };
  return (
    <div className="rich">
      <div className="rich-bar" role="toolbar" aria-label="Formatting">
        <button type="button" title="Bold (⌘B)" aria-label="Bold" onClick={() => wrap('**')}><Bold size={14} /></button>
        <button type="button" title="Italic (⌘I)" aria-label="Italic" onClick={() => wrap('*')}><Italic size={14} /></button>
        <button type="button" title="Underline (⌘U)" aria-label="Underline" onClick={() => wrap('<u>', '</u>')}><Underline size={14} /></button>
        <button type="button" title="Bullets" aria-label="Bullets" onClick={bullets}><List size={14} /></button>
      </div>
      <textarea {...p} ref={ref} rows={12} onKeyDown={(e) => {
        const f = (e.metaKey || e.ctrlKey) && { b: () => wrap('**'), i: () => wrap('*'), u: () => wrap('<u>', '</u>') }[e.key];
        if (f) { e.preventDefault(); f(); }
      }} />
    </div>
  );
}

function FileInput({ f, id, value, set }: { f: Field; id: string; value: string; set: (v: string) => void }) {
  const wf = useStore((s) => s.wf)!;
  const [busy, setBusy] = useState(false);
  const own = FILE_DEFAULTS[f.key];
  const ownPath = own && fill(own, { name: wf.project.name });
  return (
    <div className="file">
      <input id={id} type="file" accept={f.accept} disabled={busy} onChange={async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBusy(true);
        await attempt(async () => set((await api.upload(wf.id, file)).path));
        setBusy(false);
      }} />
      {ownPath && wf.project.name && value !== ownPath && <button type="button" className="link" onClick={() => set(ownPath)}>Use the report from this workflow</button>}
      {value && <div className="file-value"><code>{value}</code><button type="button" className="link" onClick={() => set('')}>Remove</button></div>}
    </div>
  );
}

function SourceCheck({ source }: { source: string }) {
  const [res, setRes] = useState<{ source: string; ok: boolean; warnings: string[] }>();
  return (
    <>
      <button type="button" className="link" disabled={!source.trim()} onClick={() => attempt(async () => setRes({ source, ...(await api.checkSource(source)) }))}>Check this folder</button>
      {res?.source === source && (res.warnings.length ? res.warnings.map((w) => <small key={w} className="warn-text">{w}</small>) : <small>Java/JSP code found and no obvious secret files. This checks file names only.</small>)}
    </>
  );
}
