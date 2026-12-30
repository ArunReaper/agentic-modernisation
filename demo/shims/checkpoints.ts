import type { PhaseRun } from '../../shared/types.ts';
import type { Store } from '../../server/store.ts';
import fs from './fs.ts';
import path from './path.ts';

/** Saved states of modernized/, kept in memory instead of in a git repository. Same functions as server/checkpoints.ts. */
type Tree = Map<string, Uint8Array>;
const saved = new Map<string, { id: string; tree: Tree }[]>();
const root = (store: Store, id: string) => { const d = path.join(store.workspace(id), 'modernized'); fs.mkdirSync(d); return d; };
const same = (a?: Uint8Array, b?: Uint8Array) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);

function now(dir: string): Tree {
  const out: Tree = new Map(), todo = [''];
  while (todo.length) {
    const d = todo.pop()!;
    for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true }) as { name: string; isDirectory(): boolean }[]) {
      const rel = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) todo.push(rel); else out.set(rel, fs.readFileSync(path.join(dir, rel)));
    }
  }
  return out;
}
function diff(a: Tree, b: Tree) {
  const added = [...b.keys()].filter((k) => !a.has(k)), deleted = [...a.keys()].filter((k) => !b.has(k));
  return { added, deleted, modified: [...b.keys()].filter((k) => a.has(k) && !same(a.get(k), b.get(k))) };
}
const find = (id: string, commit: string) => {
  const c = saved.get(id)?.find((x) => x.id === commit);
  if (!c) throw new Error('The checkpoint could not be read.');
  return c.tree;
};

export function saveCheckpoint(store: Store, id: string, _label: string): string {
  const list = saved.get(id) ?? [], tree = now(root(store, id)), last = list.at(-1);
  saved.set(id, list);
  if (last) { const d = diff(last.tree, tree); if (!d.added.length && !d.deleted.length && !d.modified.length) return last.id; }
  const commit = crypto.randomUUID().replace(/-/g, '');
  list.push({ id: commit, tree });
  return commit;
}
export function changesBetween(_store: Store, id: string, from: string, to: string): NonNullable<PhaseRun['changed']> {
  const d = diff(find(id, from), find(id, to));
  return { added: d.added.length, modified: d.modified.length, deleted: d.deleted.length };
}
export function restoreCheckpoint(store: Store, id: string, commit: string, label: string): string {
  const before = saveCheckpoint(store, id, `Before: ${label}`), dir = root(store, id);
  fs.rmSync(dir, { recursive: true });
  fs.mkdirSync(dir);
  for (const [rel, data] of find(id, commit)) { fs.mkdirSync(path.dirname(path.join(dir, rel))); fs.writeFileSync(path.join(dir, rel), data); }
  saveCheckpoint(store, id, label);
  return before;
}
