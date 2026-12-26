// Shows one stage's activity log in a terminal and keeps following it. Read-only: closing it does not affect the agent.
import fs from 'node:fs';
import type { LogEntry } from '../shared/types.ts';

const [file, title = 'Stage'] = process.argv.slice(2);
const COLOR: Record<LogEntry['kind'], number> = { info: 90, tool: 90, text: 0, user: 36, error: 31, result: 32 };
// Agent output is untrusted: strip control characters so it cannot drive the terminal.
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
let offset = 0, rest = Buffer.alloc(0);

function pump() {
  const size = fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  if (size < offset) { offset = 0; rest = Buffer.alloc(0); console.log('\n--- new run ---\n'); }
  if (size === offset) return;
  const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(size - offset);
  offset += fs.readSync(fd, buf, 0, buf.length, offset);
  fs.closeSync(fd);
  rest = Buffer.concat([rest, buf]);
  for (let i; (i = rest.indexOf(10)) >= 0; rest = rest.subarray(i + 1)) {
    try {
      const e: LogEntry = JSON.parse(rest.subarray(0, i).toString());
      console.log(`\x1b[90m${new Date(e.t).toLocaleTimeString()}\x1b[0m \x1b[${COLOR[e.kind] ?? 0}m${clean(e.text)}\x1b[0m`);
    } catch { /* not a log line */ }
  }
}
console.log(`${clean(title)}: live activity. Close this window or press Ctrl-C to stop watching; the agent keeps running.\n`);
pump();
setInterval(pump, 400);
