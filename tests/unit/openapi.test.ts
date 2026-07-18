import { describe, expect, it } from 'vitest';
import { OpenApiAnalyzer } from '../../src/core/analyzers/openapi';
import type { AnalyzerContext, DirectedGraph } from '../../src/core/types';

describe('OpenAPI Analyzer', () => {
  it('should detect breaking changes in OpenAPI specs', async () => {
    const analyzer = new OpenApiAnalyzer();

    const mockGraph: DirectedGraph = {
      nodes: new Map([
        [
          'api-service',
          { name: 'api-service', path: 'services/api', entrypoints: [], contracts: {} },
        ],
      ]),
      edges: new Map([['api-service', ['frontend-app']]]),
    };

    const baseSpec = JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {
        '/users': {
          get: {
            responses: { '200': { description: 'OK' } },
          },
        },
      },
    });

    const headSpec = JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Test API', version: '1.0.0' },
      paths: {}, // Removed /users path (breaking change)
    });

    const context: AnalyzerContext = {
      diff: [
        {
          file: 'services/api/openapi.json',
          addedLines: [],
          deletedLines: [],
          suppressedLines: [],
        },
      ],
      graph: mockGraph,
      githubToken: 'fake',
      owner: 'org',
      repo: 'repo',
      baseSha: 'base',
      headSha: 'head',
      getFileContent: async (sha, file) => {
        if (file === 'services/api/openapi.json') {
          return sha === 'head' ? headSpec : baseSpec;
        }
        return null;
      },
    };

    const findings = await analyzer.analyze(context);

    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('error');
    expect(findings[0].ruleId).toBe('openapi-path.remove');
    expect(findings[0].sourceService).toBe('api-service');
    expect(findings[0].affectedServices).toContain('frontend-app');
    expect(findings[0].location.file).toBe('services/api/openapi.json');
  });
});
