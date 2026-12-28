import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import type { DifferenceApproval, LogEntry, NodeRun, PhaseRun, RunState, Signoff, WFNode, Workflow } from '../shared/types.ts';
import { ancestors, builderBefore, descendants, edgeTaken, isFlow, missingFields, NAME_RE, nodeValues, phaseReport, pickBranch, resolved, validate } from '../shared/graph.ts';
import type { Running, Runner } from './agent.ts';
import { changesBetween, restoreCheckpoint, saveCheckpoint } from './checkpoints.ts';
import { approveDifferences, buildPhases, rulesVersion, signVerification } from './results.ts';
import type { Store } from './store.ts';

export class UserError extends Error {}
const now = () => new Date().toISOString();

export type Action =
  | { type: 'start' | 'continue'; mode: 'live' | 'dry' }
  | { type: 'pause' | 'resume' | 'stop' | 'reset' }
  | { type: 'runFrom' | 'runOnly'; nodeId: string; mode: 'live' | 'dry' }
  | { type: 'retry' | 'submit' | 'stopNode'; nodeId: string }
  | { type: 'approve'; nodeId: string; by: string; signoff?: Signoff }
  | { type: 'approveDifferences'; nodeId: string; by: string; items: DifferenceApproval[] }
  | { type: 'approvePhase'; nodeId: string; by: string; finish?: boolean }
  | { type: 'rebuildPhase'; nodeId: string; phase: number }
  | { type: 'sendBack'; nodeId: string; text: string }
  | { type: 'reply'; nodeId: string; text: string };

/** Problems with what the person asked for are theirs to read, not server errors. */
function asked(f: () => void) { try { f(); } catch (e) { throw new UserError((e as Error).message); } }

/** A stage to be started again in a new session. Build phases that are finished stay finished. */
const again = (r?: NodeRun, forced?: boolean): NodeRun => ({ status: 'idle', ...(forced && { forced }), ...(r?.phases && { phases: r.phases, phase: r.phase, costUsd: r.costUsd }) });
function fail(r: NodeRun, error: string) {
  Object.assign(r, { status: 'failed', waitReason: undefined, endedAt: now(), error });
  const p = r.phases?.[r.phase ?? -1];
  if (p) Object.assign(p, { status: 'failed', endedAt: now() });
}

/** Tells the agent which phase it builds, or that it only corrects what is built. */
function phaseFacts(name: string, r: NodeRun, fixing: boolean) {
  const all = r.phases!, p = all[r.phase!], report = phaseReport(name, p.n), before = all.slice(0, r.phase).filter((x) => x.status === 'done');
  const skipped = all.filter((x) => x.status === 'skipped').map((x) => x.n);
  if (fixing) return [
    'The build is finished. Make only the corrections the person asks for, whichever phase they belong to.',
    skipped.length && `Phases ${skipped.join(', ')} were left out on purpose: do not build them.`,
    `Add what you changed to ${report}.`,
  ].filter(Boolean).join('\n');
  return [
    `This session builds one phase of analysis/${name}/MODERNIZATION_BRIEF.md: Phase ${p.n}, ${p.name}.${p.modules ? ` Modules: ${p.modules}.` : ''} This takes precedence over any instruction to go on to other phases.`,
    'Build every module of this phase, repeating the command\'s steps for each one if it handles a single module. Build nothing that belongs to another phase.',
    before.length ? `Already built and approved: ${before.map((x) => `Phase ${x.n} (${phaseReport(name, x.n)})`).join(', ')}. Read those reports instead of redoing the work.` : '',
    before.length ? `${before.at(-1)!.approvedBy ?? 'A person'} released this phase in the workflow tool, also if the approval block of the brief covers only Phase 1.` : '',
    'An earlier attempt at this phase may have left files in modernized/. Check what is there and whether it is complete before you build on it.',
    `When the phase is built, write ${report}: what was built per module, which tests ran with their results, each exit criterion of the phase with met or not met, and what is open. Write it anew even if it exists. Then end with COMPLETE. The tool saves a checkpoint, and a person decides about the next phase.`,
  ].filter(Boolean).join('\n');
}

/** Schedules stages along the graph. Emits 'run' (RunState) and 'log' (workflowId, nodeId, LogEntry). */
export class Engine extends EventEmitter {
  private store: Store;
  private runners: { live: Runner; dry: Runner };
  private runs = new Map<string, RunState>();
  private procs = new Map<string, Running>();

  constructor(store: Store, runners: { live: Runner; dry: Runner }) {
    super();
    this.setMaxListeners(0);
    this.store = store;
    this.runners = runners;
  }

  run(id: string): RunState {
    let r = this.runs.get(id);
    if (!r) {
      r = this.store.getRun(id) ?? { workflowId: id, mode: 'live', status: 'idle', active: false, paused: false, nodes: {} };
      // Agents do not outlive the server, so anything still marked running was cut off.
      for (const n of Object.values(r.nodes)) if (n.status === 'running') fail(n, 'The tool was closed while this stage was running.');
      if (r.active) { r.active = false; r.status = 'stopped'; }
      this.runs.set(id, r);
    }
    return r;
  }
  forget(id: string) { this.runs.delete(id); }
  busy(id: string) { return Object.values(this.run(id).nodes).some((n) => n.status === 'running'); }

  private wf(id: string): Workflow {
    const wf = this.store.get(id);
    if (!wf) throw new UserError('This workflow no longer exists.');
    return wf;
  }
  private log(id: string, node: string, kind: LogEntry['kind'], text: string) {
    const e = { t: now(), kind, text };
    this.store.log(id, node, e);
    this.emit('log', id, node, e);
  }
  private publish(run: RunState) { this.store.saveRun(run); this.emit('run', run); }

  private checkLive(wf: Workflow) {
    const { name, source, sanitized } = wf.project;
    if (!sanitized) throw new UserError('Confirm that the legacy code is sanitized before running agents on it.');
    if (!NAME_RE.test(name)) throw new UserError('Set an application name (letters, digits, - and _) in the workflow settings.');
    if (!path.isAbsolute(source) || !fs.statSync(source, { throwIfNoEntry: false })?.isDirectory()) throw new UserError('Set the legacy source directory to an existing folder (absolute path).');
    const real = fs.realpathSync(source), ws = path.resolve(this.store.root);
    if (real === ws || ws.startsWith(real + path.sep)) throw new UserError('The legacy source directory must not contain this tool.');
    this.store.prepareWorkspace(wf);
  }

  /** Refuses a start that would let two dependent stages work at the same time, or plan without the client's rule answers. */
  private checkOrder(wf: Workflow, run: RunState, n: WFNode, mode: RunState['mode']) {
    const up = ancestors(wf.edges, n.id), down = descendants(wf.edges, n.id);
    const live = wf.nodes.find((x) => (up.has(x.id) || down.has(x.id)) && run.nodes[x.id]?.status === 'running');
    if (live) throw new UserError(up.has(live.id) ? `${live.data.title} is still running and ${n.data.title} builds on it. Wait until it finishes, or stop it first.` : `${live.data.title} is already working with the results of ${n.data.title}. Stop it first, then run it again afterwards.`);
    if (mode !== 'live' || n.data.stageType !== 'brief') return;
    const open = wf.nodes.find((x) => up.has(x.id) && x.data.stageType === 'rules-submit' && !x.data.skip && (run.mode !== 'live' || !['done', 'bypassed'].includes(run.nodes[x.id]?.status ?? 'idle')));
    if (open) throw new UserError(`${open.data.title} has not finished, so the plan would be written without the signed-off rules. Finish it first, or mark it as skipped to plan without them.`);
  }

  act(id: string, a: Action): RunState {
    const wf = this.wf(id);
    const run = this.run(id);
    const node = 'nodeId' in a ? wf.nodes.find((n) => n.id === a.nodeId) : undefined;
    if ('nodeId' in a && !node) throw new UserError('This stage no longer exists.');
    const nr = node && (run.nodes[node.id] ??= { status: 'idle' });

    if (node && ['runFrom', 'runOnly', 'retry', 'submit', 'reply'].includes(a.type)) this.checkOrder(wf, run, node, 'mode' in a ? a.mode : run.mode);
    if ('mode' in a) {
      if (this.busy(id)) throw new UserError('A stage is still running. Stop it first.');
      const err = validate(wf).find((i) => i.level === 'error');
      if (err) throw new UserError(err.message);
      if (a.mode === 'live') this.checkLive(wf);
      // Dry results must never count as real ones.
      if (a.type === 'start' || run.mode !== a.mode) { run.nodes = {}; this.store.clearLogs(id); this.emit('cleared', id); }
      Object.assign(run, { mode: a.mode, active: true, paused: false, only: undefined, endedAt: undefined });
      if (a.type === 'start' || !run.startedAt) run.startedAt = now();
    }

    switch (a.type) {
      case 'start': break;
      case 'continue':
        for (const [k, n] of Object.entries(run.nodes)) if (n.status === 'failed') run.nodes[k] = again(n);
        break;
      case 'pause': run.paused = true; break;
      case 'resume': run.paused = false; break;
      case 'stop':
        run.active = false;
        run.status = 'stopped';
        run.endedAt = now();
        for (const n of wf.nodes) this.kill(id, n.id);
        break;
      case 'reset':
        if (this.busy(id)) throw new UserError('A stage is still running. Stop it first.');
        Object.assign(run, { nodes: {}, active: false, paused: false, only: undefined, status: 'idle', startedAt: undefined, endedAt: undefined });
        this.store.clearLogs(id);
        this.emit('cleared', id);
        break;
      case 'runFrom':
        for (const x of descendants(wf.edges, node!.id)) run.nodes[x] = { status: 'idle' };
        this.settleBefore(wf, run, node!.id);
        run.nodes[node!.id] = { status: 'idle', forced: true };
        break;
      case 'runOnly':
        run.nodes[node!.id] = { status: 'idle', forced: true };
        run.only = node!.id;
        break;
      case 'retry':
        if (nr!.status === 'running') throw new UserError('This stage is already running.');
        if (run.mode === 'live') this.checkLive(wf);
        run.nodes[node!.id] = again(nr, true);
        Object.assign(run, { active: true, paused: false });
        break;
      case 'submit':
        if (nr!.status !== 'waiting' || nr!.waitReason !== 'input') throw new UserError('This stage is not waiting for its form.');
        if (missingFields(wf, node!).length) throw new UserError(`Still missing: ${missingFields(wf, node!).join(', ')}.`);
        run.nodes[node!.id] = again(nr, true);
        Object.assign(run, { active: true, paused: false });
        break;
      case 'stopNode': this.kill(id, node!.id); break;
      case 'approve':
        if (nr!.status !== 'waiting' || nr!.waitReason !== 'approval') throw new UserError('This stage is not waiting for approval.');
        if (!a.by.trim()) throw new UserError('Enter the name of the person approving.');
        if (run.mode === 'live' && node!.data.stageType === 'verify') asked(() => signVerification(this.store, wf, a.by.trim(), a.signoff ?? {}));
        Object.assign(nr!, { status: 'done', waitReason: undefined, approvedBy: a.by.trim(), approvedAt: now(), endedAt: now() });
        run.active = true;
        this.log(id, node!.id, 'user', `Approved by ${a.by.trim()}`);
        break;
      case 'approvePhase': {
        const p = nr!.phases?.[nr!.phase ?? -1];
        if (nr!.status !== 'waiting' || nr!.waitReason !== 'phase' || !p) throw new UserError('No build phase is waiting for approval.');
        if (!a.by?.trim()) throw new UserError('Enter the name of the person approving.');
        this.checkLive(wf);
        Object.assign(p, { status: 'done', approvedBy: a.by.trim(), approvedAt: now() });
        this.log(id, node!.id, 'user', `Phase ${p.n} approved by ${a.by.trim()}${a.finish ? '. The remaining phases are left out.' : ''}`);
        run.active = true;
        if (a.finish) {
          for (const x of nr!.phases!) if (x.status === 'idle') x.status = 'skipped';
          Object.assign(nr!, node!.data.approval ? { waitReason: 'approval' } : { status: 'done', waitReason: undefined });
        } else run.nodes[node!.id] = again(nr, true);
        break;
      }
      case 'rebuildPhase': {
        if (this.busy(id)) throw new UserError('A stage is still running. Stop it first.');
        const p = nr!.phases?.[a.phase];
        if (!p?.base) throw new UserError('This phase has no checkpoint to go back to.');
        this.checkLive(wf);
        let kept = '';
        asked(() => { kept = restoreCheckpoint(this.store, id, p.base!, `Back to the start of phase ${p.n}`); });
        this.log(id, node!.id, 'user', `Went back to the start of phase ${p.n}. The files as they were are kept as checkpoint ${kept.slice(0, 10)}.`);
        nr!.phases = nr!.phases!.map((x, i) => (i < a.phase ? x : { n: x.n, name: x.name, modules: x.modules, status: 'idle' }));
        for (const x of descendants(wf.edges, node!.id)) run.nodes[x] = { status: 'idle' };
        run.nodes[node!.id] = again(nr, true);
        Object.assign(run, { active: true, paused: false, only: undefined });
        break;
      }
      case 'approveDifferences':
        if (this.busy(id)) throw new UserError('A stage is still running. Stop it first.');
        if (!a.by?.trim()) throw new UserError('Enter the name of the person approving.');
        if (run.mode !== 'live') throw new UserError('The last run was a dry run. Run this stage for real first.');
        this.checkLive(wf);
        asked(() => approveDifferences(this.store, wf, a.by.trim(), a.items ?? []));
        this.log(id, node!.id, 'user', `${a.by.trim()} approved ${a.items.length} difference(s): ${a.items.map((i) => `${i.module} ${i.id}`).join(', ')}. Checking again.`);
        for (const x of descendants(wf.edges, node!.id)) run.nodes[x] = { status: 'idle' };
        run.nodes[node!.id] = { status: 'idle', forced: true };
        Object.assign(run, { active: true, paused: false, only: undefined });
        break;
      case 'sendBack': {
        if (this.busy(id)) throw new UserError('A stage is still running. Stop it first.');
        if (!a.text?.trim()) throw new UserError('Say what has to be fixed.');
        const to = builderBefore(wf, node!.id);
        if (!to) throw new UserError('There is no Code-Generation or Security-Fix stage before this one.');
        if (!run.nodes[to.id]?.sessionId) throw new UserError(`${to.data.title} has not run in this workflow yet. Open it and run it from there.`);
        this.checkLive(wf);
        for (const x of descendants(wf.edges, to.id)) run.nodes[x] = { status: 'idle' };
        Object.assign(run, { active: true, paused: false, only: undefined });
        this.launch(wf, run, to, a.text.trim());
        break;
      }
      case 'reply':
        if (nr!.status === 'running') throw new UserError('Wait for the agent to finish its turn.');
        if (!nr!.sessionId) throw new UserError('This stage has no agent session to reply to.');
        if (!a.text.trim()) throw new UserError('Write a reply first.');
        this.checkLive(wf);
        run.active = true;
        this.launch(wf, run, node!, a.text.trim());
        break;
    }
    this.tick(id);
    return run;
  }

  /** The workflow was edited: apply skips and drop stages that were deleted. */
  onSaved(wf: Workflow) {
    const run = this.run(wf.id);
    const nodes = new Map(wf.nodes.map((n) => [n.id, n]));
    for (const [nid, r] of Object.entries(run.nodes)) {
      const n = nodes.get(nid);
      if (!n) { this.kill(wf.id, nid); delete run.nodes[nid]; }
      else if (n.data.skip && ['waiting', 'failed'].includes(r.status)) run.nodes[nid] = { status: 'skipped' };
      else if (!n.data.skip && r.status === 'skipped' && ![...descendants(wf.edges, nid)].some((d) => (run.nodes[d]?.status ?? 'idle') !== 'idle')) run.nodes[nid] = { status: 'idle' };
    }
    if (run.active) this.tick(wf.id);
  }

  /** "Run from here": everything upstream that never ran counts as skipped, and branches point towards the target. */
  private settleBefore(wf: Workflow, run: RunState, target: string) {
    for (const a of ancestors(wf.edges, target)) {
      if (resolved(run.nodes[a]) && run.nodes[a].status !== 'bypassed') continue;
      const n = wf.nodes.find((x) => x.id === a)!;
      const towards = wf.edges.find((e) => e.source === a && (e.target === target || descendants(wf.edges, e.target).has(target)));
      run.nodes[a] = n.type === 'agent' ? { status: 'skipped' } : { status: 'done', chosen: n.type === 'branch' ? towards?.sourceHandle ?? 'else' : undefined };
    }
  }

  private kill(id: string, nodeId: string) {
    const key = `${id}/${nodeId}`, p = this.procs.get(key);
    if (!p) return;
    this.procs.delete(key);
    p.kill();
    const r = this.run(id).nodes[nodeId];
    if (r) fail(r, 'Stopped by you.');
    this.log(id, nodeId, 'error', 'Stopped by you.');
  }
  killAll() { for (const p of this.procs.values()) p.kill(); this.procs.clear(); }

  /** Final messages of the nearest stages that led here, looking through skipped stages and branches. */
  private upstream(wf: Workflow, run: RunState, id: string): string {
    const parts: string[] = [], seen = new Set<string>();
    const visit = (x: string) => {
      for (const e of wf.edges.filter((y) => y.target === x && edgeTaken(y, wf, run.nodes))) {
        if (seen.has(e.source)) continue;
        seen.add(e.source);
        const r = run.nodes[e.source];
        if (r.result) parts.push(r.result); else visit(e.source);
      }
    };
    visit(id);
    return parts.join('\n\n');
  }

  tick(id: string) {
    const wf = this.wf(id);
    const run = this.run(id);
    const flow = wf.nodes.filter(isFlow);
    let changed = run.active;
    while (changed) {
      changed = false;
      for (const n of flow) {
        if (run.only && n.id !== run.only) continue;
        const r = (run.nodes[n.id] ??= { status: 'idle' });
        if (r.status !== 'idle') continue;
        const incoming = wf.edges.filter((e) => e.target === n.id);
        if (n.type !== 'start' && !r.forced) {
          if (!incoming.length || !incoming.every((e) => resolved(run.nodes[e.source]))) continue;
          if (!incoming.some((e) => edgeTaken(e, wf, run.nodes))) { r.status = 'bypassed'; changed = true; continue; }
        }
        if (n.type === 'agent' && !n.data.skip) {
          if (run.paused) continue;
          this.begin(wf, run, n, r);
        } else if (n.type === 'agent') r.status = 'skipped';
        else {
          if (n.type === 'branch') {
            r.chosen = pickBranch(n.data.cases ?? [], (c) => {
              if (c.source === 'output') return this.upstream(wf, run, n.id);
              const f = this.store.resolve(id, c.path.replace(/\{\{name\}\}/g, wf.project.name));
              return f && fs.statSync(f).isFile() ? fs.readFileSync(f, 'utf8') : '';
            });
          }
          r.status = 'done';
        }
        changed = true;
      }
    }
    this.summarize(run, flow);
    this.publish(run);
  }

  private summarize(run: RunState, flow: WFNode[]) {
    const has = (s: NodeRun['status']) => flow.some((n) => run.nodes[n.id]?.status === s);
    if (has('running')) run.status = 'running';
    else if (!run.active) return;
    else if (has('waiting')) run.status = 'waiting';
    else if (has('failed')) run.status = 'failed';
    else if (run.paused) run.status = 'paused';
    else {
      const ended = flow.some((n) => n.type === 'end' && run.nodes[n.id]?.status === 'done');
      const open = flow.some((n) => (run.nodes[n.id]?.status ?? 'idle') === 'idle' && n.type !== 'start');
      const status = ended || !open ? 'completed' : run.only ? 'idle' : 'stopped';
      Object.assign(run, { active: false, only: undefined, endedAt: now(), status });
    }
  }

  private begin(wf: Workflow, run: RunState, n: WFNode, r: NodeRun) {
    const missing = run.mode === 'live' ? missingFields(wf, n) : [];
    if (missing.length) { Object.assign(r, { status: 'waiting', waitReason: 'input', missing }); return; }
    if (run.mode === 'live' && n.data.stageType === 'intent') fs.writeFileSync(path.join(this.store.workspace(wf.id), 'intent.md'), `# Intent\n\n${nodeValues(wf, n).intent}\n`);
    this.launch(wf, run, n);
  }

  /** Chooses the build phase to work on, saves the state before it, and returns what the agent has to know. */
  private enterPhase(wf: Workflow, n: WFNode, r: NodeRun, reply: boolean): string | undefined {
    if (!reply) {
      if (!r.phases) {
        const plan = buildPhases(this.store, wf, n);
        if (!plan.length) { this.log(wf.id, n.id, 'info', 'No phases could be read from the brief, so one session builds everything and there are no checkpoints.'); return undefined; }
        r.phases = plan;
      }
      const next = r.phases.findIndex((p) => p.status !== 'done' && p.status !== 'skipped');
      r.phase = next < 0 ? r.phases.length - 1 : next;
    }
    const p = r.phases?.[r.phase ?? -1];
    if (!p) return undefined;
    // A saved phase with nothing left to build: the reply asks for corrections.
    const fixing = reply && !!p.commit && !r.phases!.some((x) => x.status === 'idle');
    if (!reply) Object.assign(p, { startedAt: now(), sessionId: undefined });
    p.base ??= saveCheckpoint(this.store, wf.id, `Before phase ${p.n}: ${p.name}`);
    Object.assign(p, { status: 'running', endedAt: undefined });
    if (!reply) this.log(wf.id, n.id, 'info', `Phase ${p.n} of ${r.phases!.length > 1 ? `the plan (${r.phases!.map((x) => x.n).join(', ')})` : 'the plan'}: ${p.name}`);
    return phaseFacts(wf.project.name, r, fixing);
  }
  /** A phase counts as built only with a report written since it started. */
  private phaseReportMissing(wf: Workflow, p: PhaseRun): string[] {
    const rel = phaseReport(wf.project.name, p.n), f = this.store.outputReady(wf.id, rel) ? this.store.resolve(wf.id, rel) : undefined;
    return f && fs.statSync(f).mtimeMs >= Date.parse(p.startedAt!) ? [] : [f ? `${rel} (not updated in this phase)` : rel];
  }

  /** A continued brief session has read the rule answers before: say so when they changed since. */
  private rulesFacts(wf: Workflow, version: string, seen: string | undefined, reply: boolean): string | undefined {
    if (!reply || !version || version === seen) return undefined;
    return `The signed-off rule answers in analysis/${wf.project.name}/RULE_REVIEWS.json may have changed since you read them. Before anything else, read that file again and correct every part of the brief that relies on it: which rules count as confirmed, wrong or open, the blockers, and the open questions. Tell the person what changed.`;
  }

  private launch(wf: Workflow, run: RunState, n: WFNode, reply?: string) {
    const id = wf.id, key = `${id}/${n.id}`, prev = run.nodes[n.id];
    const r: NodeRun = (run.nodes[n.id] = { status: 'running', startedAt: now(), sessionId: reply ? prev.sessionId : undefined, costUsd: reply || prev.phases ? prev.costUsd : 0, phases: prev.phases, phase: prev.phase, rulesSeen: prev.rulesSeen });
    const rules = run.mode === 'live' && n.data.stageType === 'brief' ? rulesVersion(this.store, wf) : '';
    if (reply) this.log(id, n.id, 'user', reply);
    let proc: Running;
    try {
      const facts = run.mode === 'live' && n.data.stageType === 'codegen' ? this.enterPhase(wf, n, r, !!reply) : run.mode === 'live' && n.data.stageType === 'brief' ? this.rulesFacts(wf, rules, prev.rulesSeen, !!reply) : undefined;
      proc = this.runners[run.mode]({
        wf, node: n, workspace: this.store.workspace(id), upstream: this.upstream(wf, run, n.id), reply, sessionId: r.sessionId, facts,
        log: (kind, text) => this.log(id, n.id, kind, text),
        onSession: (s) => { r.sessionId = s; const p = r.phases?.[r.phase ?? -1]; if (p) p.sessionId = s; this.publish(run); },
      });
    } catch (e) {
      fail(r, (e as Error).message);
      this.log(id, n.id, 'error', r.error!);
      return;
    }
    this.procs.set(key, proc);
    proc.done.then((o) => {
      if (this.procs.get(key) !== proc) return; // stopped or deleted meanwhile
      this.procs.delete(key);
      Object.assign(r, { endedAt: now(), costUsd: (r.costUsd ?? 0) + o.costUsd, result: o.text });
      if (rules && o.status !== 'failed') r.rulesSeen = rules;
      const p = r.phases?.[r.phase ?? -1];
      if (p) Object.assign(p, { endedAt: now(), costUsd: (p.costUsd ?? 0) + o.costUsd });
      const absent = o.status === 'complete' && run.mode === 'live' ? this.store.outputs(wf, n).filter((p) => !this.store.outputReady(id, p)) : [];
      if (p && o.status === 'complete') absent.push(...this.phaseReportMissing(wf, p));
      let unsaved = '';
      if (p && o.status === 'complete' && !absent.length) try {
        p.commit = saveCheckpoint(this.store, id, `Phase ${p.n}: ${p.name}`);
        p.changed = changesBetween(this.store, id, p.base!, p.commit);
      } catch (e) { unsaved = (e as Error).message; }
      if (o.status === 'failed') Object.assign(r, { status: 'failed', error: o.error });
      else if (absent.length) Object.assign(r, { status: 'failed', error: `The agent said it finished, but these files are missing: ${absent.join(', ')}` });
      else if (unsaved) Object.assign(r, { status: 'failed', error: unsaved });
      else if (o.status === 'question') Object.assign(r, { status: 'waiting', waitReason: 'question' });
      else if (r.phases?.some((x) => x.status === 'idle')) Object.assign(r, { status: 'waiting', waitReason: 'phase' });
      else if (this.store.get(id)?.nodes.find((x) => x.id === n.id)?.data.approval) Object.assign(r, { status: 'waiting', waitReason: 'approval' });
      else r.status = 'done';
      if (p) p.status = r.status === 'failed' ? 'failed' : r.status === 'waiting' && r.waitReason !== 'approval' ? 'waiting' : 'done';
      if (r.error) this.log(id, n.id, 'error', r.error);
      else this.log(id, n.id, 'result', r.status === 'done' ? 'Stage finished' : r.waitReason === 'phase' ? `Phase ${p!.n} is built and saved. Waiting for approval.` : r.waitReason === 'approval' ? 'Finished. Waiting for approval.' : 'Waiting for your reply');
      this.tick(id);
    }).catch((e) => console.error('Stage bookkeeping failed:', e));
  }
}
