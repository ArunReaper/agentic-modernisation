import path from './path.ts';

/** The parts of node:fs the engine uses, kept in memory. Everything is gone after a reload. */
type Item = { kind: 'dir' } | { kind: 'link'; to: string } | { kind: 'file'; data: Uint8Array; time: Date };
const items = new Map<string, Item>([['/', { kind: 'dir' }]]);

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
/** Just enough of Node's Buffer for the spreadsheet code. */
class MiniBuffer extends Uint8Array<ArrayBuffer> {
  static override from(x: any): any { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; const out = new MiniBuffer(b.length); out.set(b); return out; }
  static isBuffer(x: unknown) { return x instanceof MiniBuffer; }
  override toString(enc = 'utf8') { return enc === 'hex' ? hex(this) : new TextDecoder('utf-8', { ignoreBOM: true }).decode(this); }
}
(globalThis as any).Buffer ??= MiniBuffer;

const missing = (p: string) => Object.assign(new Error(`ENOENT: no such file or directory, '${p}'`), { code: 'ENOENT' });
/** Follows links in every part of the path, the last one too unless `keep` is set. */
function real(p: string, keep = false): string {
  let at = '/';
  const parts = path.resolve(p).split('/').filter(Boolean);
  parts.forEach((s, i) => {
    at = path.join(at, s);
    const x = items.get(at);
    if (x?.kind === 'link' && !(keep && i === parts.length - 1)) at = real(x.to);
  });
  return at;
}
const stat = (p: string, keep: boolean, o?: { throwIfNoEntry?: boolean }) => {
  const x = items.get(real(p, keep));
  if (!x) { if (o?.throwIfNoEntry === false) return undefined; throw missing(p); }
  const time = x.kind === 'file' ? x.time : new Date(0);
  return { size: x.kind === 'file' ? x.data.length : 0, mtime: time, mtimeMs: time.getTime(), isFile: () => x.kind === 'file', isDirectory: () => x.kind === 'dir', isSymbolicLink: () => x.kind === 'link' };
};
const mkdirSync = (p: string, _o?: unknown) => { for (let d = real(p); !items.has(d); d = path.dirname(d)) items.set(d, { kind: 'dir' }); };
const readFileSync = (p: string, enc?: string) => {
  const x = items.get(real(p));
  if (x?.kind !== 'file') throw missing(p);
  const b = MiniBuffer.from(x.data);
  return enc ? b.toString(enc) : b;
};
const writeFileSync = (p: string, data: string | Uint8Array) => {
  const f = real(p);
  if (!items.has(path.dirname(f))) throw missing(p);
  items.set(f, { kind: 'file', data: typeof data === 'string' ? new TextEncoder().encode(data) : data.slice(), time: new Date() });
};

export default {
  mkdirSync, readFileSync, writeFileSync,
  existsSync: (p: string) => items.has(real(p)),
  statSync: (p: string, o?: { throwIfNoEntry?: boolean }) => stat(p, false, o),
  lstatSync: (p: string, o?: { throwIfNoEntry?: boolean }) => stat(p, true, o),
  realpathSync: (p: string) => { const f = real(p); if (!items.has(f)) throw missing(p); return f; },
  readlinkSync: (p: string) => { const x = items.get(real(p, true)); if (x?.kind !== 'link') throw missing(p); return x.to; },
  symlinkSync: (to: string, p: string) => { items.set(real(p, true), { kind: 'link', to }); },
  unlinkSync: (p: string) => { if (!items.delete(real(p, true))) throw missing(p); },
  appendFileSync: (p: string, text: string) => writeFileSync(p, (items.has(real(p)) ? readFileSync(p, 'utf8') : '') + text),
  renameSync: (a: string, b: string) => { const x = items.get(real(a, true)); if (!x) throw missing(a); items.delete(real(a, true)); items.set(real(b, true), x); },
  utimesSync: (p: string, _a: Date, m: Date) => { const x = items.get(real(p)); if (x?.kind === 'file') x.time = m; },
  rmSync: (p: string, o?: { recursive?: boolean; force?: boolean }) => {
    const f = real(p, true);
    if (!items.has(f) && !o?.force) throw missing(p);
    for (const k of [...items.keys()]) if (k === f || k.startsWith(`${f}/`)) items.delete(k);
  },
  readdirSync: (p: string, o?: { withFileTypes?: boolean }) => {
    const d = real(p), pre = d === '/' ? '/' : `${d}/`;
    if (items.get(d)?.kind !== 'dir') throw missing(p);
    const names = [...items.keys()].filter((k) => k !== '/' && k.startsWith(pre) && !k.slice(pre.length).includes('/')).map((k) => k.slice(pre.length)).sort();
    if (!o?.withFileTypes) return names;
    return names.map((name) => { const k = items.get(pre + name)!.kind; return { name, isFile: () => k === 'file', isDirectory: () => k === 'dir', isSymbolicLink: () => k === 'link' }; });
  },
};
