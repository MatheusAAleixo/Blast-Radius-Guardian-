import * as core from '@actions/core';
import type { Analyzer, AnalyzerContext, Finding, Severity } from '../types';

export async function runPipeline(
  analyzers: Analyzer[],
  context: AnalyzerContext,
  maxFiles: number,
): Promise<Finding[]> {
  if (context.diff.length > maxFiles) {
    core.warning(
      `Diff exceeds max_files limit (${context.diff.length} > ${maxFiles}). Truncating analysis.`,
    );
    context.diff = context.diff.slice(0, maxFiles);
  }

  const promises = analyzers.map((a) => a.analyze(context));
  const results = await Promise.allSettled(promises);

  let rawFindings: Finding[] = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const analyzer = analyzers[i];

    if (result.status === 'fulfilled') {
      rawFindings = rawFindings.concat(result.value);
    } else {
      core.warning(`Analyzer '${analyzer.id}' failed gracefully: ${result.reason}`);
    }
  }

  const dedupMap = new Map<string, Finding>();

  const severityWeight: Record<Severity, number> = {
    info: 1,
    warning: 2,
    error: 3,
  };

  for (const f of rawFindings) {
    if (dedupMap.has(f.id)) {
      const existing = dedupMap.get(f.id)!;

      if (severityWeight[f.severity] > severityWeight[existing.severity]) {
        existing.severity = f.severity;
        existing.message = f.message;
      }

      const combinedServices = new Set([...existing.affectedServices, ...f.affectedServices]);
      existing.affectedServices = Array.from(combinedServices);
    } else {
      dedupMap.set(f.id, f);
    }
  }

  return Array.from(dedupMap.values());
}
