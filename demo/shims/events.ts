type Fn = (...a: any[]) => void;
/** The parts of node:events the engine uses. */
export class EventEmitter {
  private fns = new Map<string, Set<Fn>>();
  setMaxListeners() { return this; }
  on(e: string, f: Fn) { if (!this.fns.has(e)) this.fns.set(e, new Set()); this.fns.get(e)!.add(f); return this; }
  off(e: string, f: Fn) { this.fns.get(e)?.delete(f); return this; }
  emit(e: string, ...a: unknown[]) { for (const f of [...(this.fns.get(e) ?? [])]) f(...a); return true; }
}
