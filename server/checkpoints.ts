import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { PhaseRun } from '../shared/types.ts';
import type { Store } from './store.ts';

/**
 * Saved states of modernized/, in a git repository of their own under data/, where agents do not work.
 * Files are listed here rather than by git: a build command may create a repository inside modernized/, and git would skip its content.
 */
function git(store: Store, id: string, args: string[], input?: string): string {
  const dir = store.checkpointDir(id);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const who = { NAME: 'Agentic Modernisation Workflow', EMAIL: 'workflow-builder@localhost' };
  Object.assign(env, {
    GIT_DIR: dir, GIT_WORK_TREE: work(store, id), GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: who.NAME, GIT_AUTHOR_EMAIL: who.EMAIL, GIT_COMMITTER_NAME: who.NAME, GIT_COMMITTER_EMAIL: who.EMAIL,
  });
  try {
    if (!fs.existsSync(path.join(dir, 'HEAD'))) {
      fs.mkdirSync(dir, { recursive: true });
      execFileSync('git', ['init', '-q', '--template='], { env, stdio: 'pipe' });
      // Store bytes exactly as they are, whatever a .gitattributes in the new code says.
      fs.mkdirSync(path.join(dir, 'info'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'info/attributes'), '* -text -filter -ident -working-tree-encoding\n');
    }
    return execFileSync('git', args, { cwd: work(store, id), env, input, stdio: 'pipe', maxBuffer: 256 * 1024 * 1024 }).toString();
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: Buffer };
    throw new Error(err.code === 'ENOENT' ? 'Git was not found. It is needed to save a checkpoint of each build phase.' : `The checkpoint could not be saved or read: ${err.stderr?.toString().trim() || err.message}`);
  }
}
function work(store: Store, id: string) {
  const dir = path.join(store.workspace(id), 'modernized');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Every file except repositories, installed packages and build output. */
function files(root: string): string[] {
  const out: string[] = [], todo = [''];
  while (todo.length) {
    const d = todo.pop()!, entries = fs.readdirSync(path.join(root, d), { withFileTypes: true });
    const names = new Set(entries.map((e) => e.name));
    const gradle = names.has('build.gradle') || names.has('build.gradle.kts');
    for (const e of entries) {
      if (e.name === '.git' || (e.isDirectory() && (['node_modules', '.gradle', '__pycache__'].includes(e.name) || (e.name === 'target' && names.has('pom.xml')) || (e.name === 'build' && gradle)))) continue;
      const rel = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) todo.push(rel);
      else if (e.isFile() || e.isSymbolicLink()) out.push(rel);
    }
  }
  return out;
}
const head = (store: Store, id: string) => git(store, id, ['for-each-ref', '--format=%(objectname)', 'refs/heads/checkpoints']).trim();

/** Records modernized/ as it is now and returns the checkpoint's id. Without changes that is the latest one. */
export function saveCheckpoint(store: Store, id: string, label: string): string {
  git(store, id, ['read-tree', '--empty']);
  const list = files(work(store, id));
  if (list.length) git(store, id, ['update-index', '-z', '--add', '--stdin'], `${list.join('\0')}\0`);
  const tree = git(store, id, ['write-tree']).trim(), last = head(store, id);
  if (last && git(store, id, ['rev-parse', `${last}^{tree}`]).trim() === tree) return last;
  const commit = git(store, id, ['commit-tree', tree, ...(last ? ['-p', last] : []), '-m', label]).trim();
  git(store, id, ['update-ref', 'refs/heads/checkpoints', commit]);
  return commit;
}

export function changesBetween(store: Store, id: string, from: string, to: string): NonNullable<PhaseRun['changed']> {
  const kinds = git(store, id, ['diff-tree', '-r', '-z', '--no-renames', '--name-status', from, to]).split('\0').filter((_, i) => i % 2 === 0);
  const n = (k: string) => kinds.filter((x) => x === k).length;
  return { added: n('A'), modified: n('M') + n('T'), deleted: n('D') };
}

/** Puts modernized/ back to a checkpoint. What is there now is recorded first; its id is returned. */
export function restoreCheckpoint(store: Store, id: string, commit: string, label: string): string {
  const now = saveCheckpoint(store, id, `Before: ${label}`), root = work(store, id);
  for (const f of git(store, id, ['diff-tree', '-r', '-z', '--no-renames', '--name-only', '--diff-filter=A', commit, now]).split('\0').filter(Boolean)) {
    fs.unlinkSync(path.join(root, f));
    for (let d = path.dirname(f); d !== '.' && !fs.readdirSync(path.join(root, d)).length; d = path.dirname(d)) fs.rmdirSync(path.join(root, d));
  }
  git(store, id, ['read-tree', commit]);
  git(store, id, ['checkout-index', '-a', '-f']);
  saveCheckpoint(store, id, label);
  return now;
}
