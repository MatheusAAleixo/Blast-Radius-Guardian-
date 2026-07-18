import { describe, expect, it } from 'vitest';
import { DatabaseAnalyzer } from '../../src/core/analyzers/database';
import type { AnalyzerContext, DirectedGraph } from '../../src/core/types';

describe('Database Analyzer', () => {
  const mockGraph: DirectedGraph = {
    nodes: new Map([
      ['db-service', { name: 'db-service', path: 'services/db', entrypoints: [], contracts: {} }],
    ]),
    edges: new Map([['db-service', ['backend-app']]]),
  };

  const getContext = (file: string, content: string): AnalyzerContext => ({
    diff: [{ file, addedLines: [], deletedLines: [], suppressedLines: [] }],
    graph: mockGraph,
    githubToken: 'fake',
    owner: 'org',
    repo: 'repo',
    baseSha: 'base',
    headSha: 'head',
    getFileContent: async (sha, f) => (f === file && sha === 'head' ? content : null),
  });

  it('should detect DROP COLUMN in SQL as an error', async () => {
    const analyzer = new DatabaseAnalyzer();
    const sql = 'ALTER TABLE users DROP COLUMN age;';
    const context = getContext('services/db/migrations/001.sql', sql);

    const findings = await analyzer.analyze(context);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('error');
    expect(findings[0].ruleId).toBe('db-drop-column');
    expect(findings[0].affectedServices).toContain('backend-app');
  });

  it('should treat ADD COLUMN in SQL as info', async () => {
    const analyzer = new DatabaseAnalyzer();
    const sql = 'ALTER TABLE users ADD COLUMN name VARCHAR(255);';
    const context = getContext('services/db/migrations/002.sql', sql);

    const findings = await analyzer.analyze(context);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('info');
    expect(findings[0].ruleId).toBe('db-add-column');
  });

  it('should fallback to regex for Prisma and detect DROP COLUMN', async () => {
    const analyzer = new DatabaseAnalyzer();
    const prisma = `
      model User {
        id Int @id
        // Other fields
      }
      // PR removed age column
      // We simulate a fallback regex hit by a comment or basic matching if implemented, 
      // but here we just test if regex catches raw text.
      // DROP COLUMN 
    `;
    const context = getContext('services/db/schema.prisma', prisma);

    const findings = await analyzer.analyze(context);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('error');
    expect(findings[0].ruleId).toBe('db-drop-column');
  });
});
