import type { FileChange } from '../../utils/diff';

export type Severity = 'info' | 'warning' | 'error';

export interface FileLocation {
  file: string; // Relative to repo root
  line?: number;
  endLine?: number;
}

export interface Finding {
  id: string; // Deterministic hash
  ruleId: string;
  severity: Severity;
  message: string;
  location: FileLocation;
  sourceService: string;
  affectedServices: string[];
  impactExplanation?: string;
  suggestedFix?: string;
  alternatives?: string[];
}

export interface ServiceNode {
  name: string; // e.g. 'service-auth'
  path: string; // Relative to root e.g. 'packages/auth'
  entrypoints: string[];
  contracts: {
    openapi?: string[];
    db?: string[];
  };
}

export interface AnalyzerContext {
  diff: FileChange[];
  graph: DirectedGraph;
  githubToken: string;
  owner: string;
  repo: string;
  baseSha: string;
  getFileContent(sha: string, path: string): Promise<string | null>;
  headSha: string;
}

export interface Analyzer {
  id: string;
  analyze(context: AnalyzerContext): Promise<Finding[]>;
}
export interface DirectedGraph {
  nodes: Map<string, ServiceNode>;
  // edges.get('A') returns an array of services that depend on A (A is consumed by B)
  // i.e., A -> B means a change in A affects B.
  edges: Map<string, string[]>;
}
