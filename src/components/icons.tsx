import { Bot, Bug, ClipboardList, Code, FileText, Gauge, GitBranch, ListChecks, Network, Play, Radar, Rocket, ShieldCheck, Square, StickyNote, Target, Upload, Wrench, type LucideIcon } from 'lucide-react';
import { stageDef } from '../../shared/stages.ts';
import type { WFNode } from '../../shared/types.ts';

const MAP: Record<string, LucideIcon> = {
  target: Target, clipboard: ClipboardList, gauge: Gauge, network: Network, list: ListChecks, upload: Upload, file: FileText,
  code: Code, shield: ShieldCheck, bug: Bug, radar: Radar, wrench: Wrench, rocket: Rocket,
  start: Play, end: Square, branch: GitBranch, note: StickyNote,
};
export function StageIcon({ name, size = 15 }: { name?: string; size?: number }) {
  const I = (name && MAP[name]) || Bot;
  return <I size={size} strokeWidth={1.75} aria-hidden />;
}
export const iconOf = (n: Pick<WFNode, 'type' | 'data'>) => (n.type === 'agent' ? stageDef(n.data.stageType)?.icon : n.type);
