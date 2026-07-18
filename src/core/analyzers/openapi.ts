import * as crypto from 'node:crypto';
import OpenApiDiff from 'openapi-diff';
import type { Analyzer, AnalyzerContext, Finding, Severity } from '../types';

export class OpenApiAnalyzer implements Analyzer {
  id = 'openapi';

  async analyze(context: AnalyzerContext): Promise<Finding[]> {
    const findings: Finding[] = [];

    // Filter files that could be OpenAPI specs
    const specFiles = context.diff.filter(
      (change) =>
        change.file.endsWith('.yaml') ||
        change.file.endsWith('.yml') ||
        change.file.endsWith('.json'),
    );

    for (const change of specFiles) {
      // Fetch head content to check if it's actually an OpenAPI spec
      const headContent = await context.getFileContent(context.headSha, change.file);
      if (!headContent) continue;

      if (
        !headContent.includes('openapi:') &&
        !headContent.includes('swagger:') &&
        !headContent.includes('"openapi"') &&
        !headContent.includes('"swagger"')
      ) {
        continue; // Not an OpenAPI spec
      }

      // Fetch base content for diffing
      const baseContent = (await context.getFileContent(context.baseSha, change.file)) || '';

      const format = change.file.endsWith('.json') ? 'json' : 'yaml';

      try {
        const diffResult = await OpenApiDiff.diffSpecs({
          sourceSpec: {
            content: baseContent,
            location: change.file,
            format: headContent.includes('swagger') ? 'swagger2' : 'openapi3',
          },
          destinationSpec: {
            content: headContent,
            location: change.file,
            format: headContent.includes('swagger') ? 'swagger2' : 'openapi3',
          },
        });

        // Translate breaking differences
        if ('breakingDifferences' in diffResult && diffResult.breakingDifferencesFound) {
          for (const diff of diffResult.breakingDifferences) {
            const ruleId = `openapi-${diff.code}`;
            const severity: Severity = 'error';
            const message = `Breaking API change: ${diff.action} ${diff.entity} (${diff.sourceSpecEntityDetails[0]?.location || 'unknown'})`;

            // Generate deterministic ID
            const hash = crypto
              .createHash('md5')
              .update(change.file + ruleId)
              .digest('hex');

            // Find owner service (assume nearest parent dir with package.json, or just the file dir)
            let ownerService = change.file.split('/')[0]; // Simplify for MVP: root dir is service name

            // Map affected services via graph
            // In a real scenario, we'd map the file path to the graph nodes
            // Here we do a simplified matching: if node.path is a prefix of change.file
            let matchedNode = null;
            for (const [name, node] of context.graph.nodes.entries()) {
              if (change.file.startsWith(node.path)) {
                matchedNode = node;
                ownerService = name;
                break;
              }
            }

            const affected = matchedNode ? context.graph.edges.get(matchedNode.name) || [] : [];

            findings.push({
              id: hash,
              ruleId,
              severity,
              message,
              sourceService: ownerService,
              affectedServices: affected,
              location: {
                file: change.file,
              },
            });
          }
        }
      } catch (e) {
        // Log warning and continue (graceful degradation)
        console.warn(`Failed to parse/diff OpenAPI spec ${change.file}: `, e);
      }
    }

    return findings;
  }
}
