import { describe, it } from 'vitest';
import * as path from 'node:path';
import { discoverWorkspaces } from '../../src/core/graph/discovery';
import { buildGraph } from '../../src/core/graph/resolver';
import { parseDiff } from '../../src/utils/diff';
import { OpenApiAnalyzer } from '../../src/core/analyzers/openapi';
import { DatabaseAnalyzer } from '../../src/core/analyzers/database';
import { runPipeline } from '../../src/core/engine/pipeline';
import { generateSummaryMarkdown } from '../../src/output/summary';
import type { AnalyzerContext } from '../../src/core/types';

describe('Sandbox Funcional Offline', () => {
  const fixturePath = path.join(__dirname, '../fixtures/monorepo');

  it('deve simular quebras de contrato e imprimir o relatório final do Guardian', async () => {
    const mockRawDiff = `diff --git a/packages/c/openapi.json b/packages/c/openapi.json
--- a/packages/c/openapi.json
+++ b/packages/c/openapi.json
@@ -10,5 +10,2 @@
- /users:
-   get:
-     responses:
-       200:
-         description: OK
diff --git a/packages/b/migration.sql b/packages/b/migration.sql
--- a/packages/b/migration.sql
+++ b/packages/b/migration.sql
@@ -1,2 +1,2 @@
-CREATE TABLE users (id INT);
+ALTER TABLE users DROP COLUMN age;`;

    const fileChanges = parseDiff(mockRawDiff);
    const nodes = discoverWorkspaces(fixturePath);
    const graph = buildGraph(fixturePath, nodes);

    const baseOpenApi = JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Service C API', version: '1.0.0' },
      paths: { '/users': { get: { responses: { '200': { description: 'OK' } } } } }
    });
    const headOpenApi = JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Service C API', version: '1.0.0' },
      paths: {}
    });

    const mockSql = 'ALTER TABLE users DROP COLUMN age;';

    const context: AnalyzerContext = {
      diff: fileChanges,
      graph,
      githubToken: 'mock-token',
      owner: 'mock-owner',
      repo: 'mock-repo',
      baseSha: 'base',
      headSha: 'head',
      getFileContent: async (sha, file) => {
        if (file === 'packages/c/openapi.json') {
          return sha === 'head' ? headOpenApi : baseOpenApi;
        }
        if (file === 'packages/b/migration.sql') {
          return mockSql;
        }
        return null;
      }
    };

    const analyzers = [
      new OpenApiAnalyzer(),
      new DatabaseAnalyzer()
    ];

    const findings = await runPipeline(analyzers, context, 50);
    const markdownReport = generateSummaryMarkdown(findings);

    console.log('\n=== RELATÓRIO DO GUARDIAN GERADO NO PR ===');
    console.log(markdownReport);
    console.log('==========================================\n');
  });
});
