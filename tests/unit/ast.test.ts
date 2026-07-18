import { describe, expect, it } from 'vitest';
import { AstTypeAnalyzer } from '../../src/core/analyzers/types';
import type { AnalyzerContext, DirectedGraph } from '../../src/core/types';

describe('AST Type Analyzer', () => {
  const mockGraph: DirectedGraph = {
    nodes: new Map([
      [
        'shared-lib',
        { name: 'shared-lib', path: 'packages/shared-lib', entrypoints: [], contracts: {} },
      ],
    ]),
    edges: new Map([['shared-lib', ['app-consumer']]]),
  };

  const getContext = (file: string, content: string, addedLines: number[]): AnalyzerContext => ({
    diff: [{ file, addedLines, deletedLines: [], suppressedLines: [] }],
    graph: mockGraph,
    githubToken: 'fake',
    owner: 'org',
    repo: 'repo',
    baseSha: 'base',
    headSha: 'head',
    getFileContent: async (sha, f) => (f === file && sha === 'head' ? content : null),
  });

  it('should detect changes in exported interfaces', async () => {
    const analyzer = new AstTypeAnalyzer();
    const tsCode = `
      export interface UserPayload {
        id: string;
        name: string;
        age: number; // Added line
      }
      
      function internalHelper() {
        return true;
      }
    `;

    // Simulate diff where line 5 (age: number) was added
    const context = getContext('packages/shared-lib/types.ts', tsCode, [5]);

    const findings = await analyzer.analyze(context);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('warning');
    expect(findings[0].ruleId).toBe('ast-interface-changed');
    expect(findings[0].location.line).toBe(5);
    expect(findings[0].affectedServices).toContain('app-consumer');
  });

  it('should ignore changes in non-exported functions', async () => {
    const analyzer = new AstTypeAnalyzer();
    const tsCode = `
      export interface UserPayload {
        id: string;
      }
      
      function internalHelper() {
        console.log('changed'); // Added line
        return true;
      }
    `;

    // Simulate diff where line 7 was added inside an unexported function
    const context = getContext('packages/shared-lib/types.ts', tsCode, [7]);

    const findings = await analyzer.analyze(context);
    expect(findings).toHaveLength(0); // Should not flag internal changes
  });
});
