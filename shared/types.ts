export type NodeKind = 'start' | 'agent' | 'branch' | 'note' | 'end';
export type Effort = '' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type PermissionMode = 'auto' | 'acceptEdits';

export interface BranchCase {
  id: string;
  label: string;
  /** 'output' = final message of the stage before; 'file' = a file in the workspace. */
  source: 'output' | 'file';
  path: string;
  op: 'contains' | 'not_contains' | 'equals';
  value: string;
}

export interface NodeData {
  title: string;
  description: string;
  /** Key into the stage catalog; 'custom' for agents the user designs. */
  stageType?: string;
  /** First message sent to the agent. May use {{name}}, {{targetStack}} and the stage's own field keys. */
  command?: string;
  /** Extra rules appended to the agent's system prompt. */
  instructions?: string;
  model?: string;
  effort?: Effort;
  permissionMode?: PermissionMode;
  maxBudgetUsd?: string;
  /** Pause for a named person after the agent finishes. */
  approval?: boolean;
  skip?: boolean;
  /** Files the stage must leave behind, relative to the workspace. */
  outputs?: string[];
  values?: Record<string, string>;
  cases?: BranchCase[];
  /** Laid out right-to-left (alternate rows of the snake layout). */
  flip?: boolean;
  [key: string]: unknown;
}

export interface WFNode { id: string; type: NodeKind; position: { x: number; y: number }; data: NodeData }
export interface WFEdge { id: string; source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null }

export interface Project {
  name: string;
  source: string;
  currentStack: string;
  targetStack: string;
  sanitized: boolean;
}

export interface Workflow {
  id: string;
  name: string;
  project: Project;
  nodes: WFNode[];
  edges: WFEdge[];
  autoArrange: boolean;
  updatedAt: string;
}

export type NodeStatus = 'idle' | 'running' | 'waiting' | 'done' | 'failed' | 'skipped' | 'bypassed';
export type WaitReason = 'input' | 'question' | 'approval';

export interface NodeRun {
  status: NodeStatus;
  waitReason?: WaitReason;
  missing?: string[];
  sessionId?: string;
  startedAt?: string;
  endedAt?: string;
  costUsd?: number;
  result?: string;
  error?: string;
  /** Output handle a branch chose. */
  chosen?: string;
  approvedBy?: string;
  approvedAt?: string;
  /** Start even though upstream did not lead here ("run from here"). */
  forced?: boolean;
}

export interface RunState {
  workflowId: string;
  mode: 'live' | 'dry';
  status: 'idle' | 'running' | 'paused' | 'waiting' | 'completed' | 'failed' | 'stopped';
  /** The scheduler may start further stages. */
  active: boolean;
  paused: boolean;
  /** When set, only this node may run. */
  only?: string;
  nodes: Record<string, NodeRun>;
  startedAt?: string;
  endedAt?: string;
}

export interface LogEntry { t: string; kind: 'info' | 'text' | 'tool' | 'user' | 'error' | 'result'; text: string }

export interface Field {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'richtext' | 'select' | 'file';
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: { value: string; label: string }[];
  accept?: string;
  /** Stored on the project rather than on the stage. */
  project?: 'name' | 'source' | 'currentStack' | 'targetStack';
}

export interface StageDef {
  type: string;
  title: string;
  description: string;
  icon: string;
  info: string;
  command: string;
  instructions: string;
  outputs: string[];
  approval: boolean;
  fields: Field[];
  /** Stage types whose results this one reads. */
  needs: string[];
}

export interface Issue { level: 'error' | 'warning'; nodeId?: string; message: string }
export interface Artifact { path: string; size: number; modified: string; declared: boolean }
