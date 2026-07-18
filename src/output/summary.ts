import type { Finding } from '../core/types';

export const SUMMARY_SIGNATURE = '<!-- blast-radius-guardian-summary -->';

export function generateSummaryMarkdown(findings: Finding[]): string {
  let md = `${SUMMARY_SIGNATURE}\n# 🛡️ Blast Radius Guardian Report\n\n`;

  if (findings.length === 0) {
    md += '✅ **No breaking changes or severe impact detected.**\n';
    return md;
  }

  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warning');

  md += `⚠️ Found **${errors.length} Errors** and **${warnings.length} Warnings**.\n\n`;

  md += '## 🗺️ Blast Radius Graph\n\n```mermaid\ngraph TD;\n';
  const nodesAdded = new Set<string>();
  let hasEdges = false;

  for (const finding of findings) {
    const src = finding.sourceService;
    nodesAdded.add(src);

    for (const affected of finding.affectedServices) {
      nodesAdded.add(affected);
      md += `  ${src} -->|Impacts| ${affected};\n`;
      hasEdges = true;
    }
  }

  if (!hasEdges) {
    for (const node of nodesAdded) {
      md += `  ${node};\n`;
    }
  }
  md += '```\n\n';

  md += '## 📝 Details\n\n';
  md += '| Severity | Rule | Service | File | Message | Fix & Alternatives |\n';
  md += '|---|---|---|---|---|---|\n';

  for (const f of findings.sort((a, b) => (a.severity === 'error' ? -1 : 1))) {
    const emoji = f.severity === 'error' ? '🔴' : f.severity === 'warning' ? '🟠' : '🔵';
    const fixText = f.suggestedFix ? `<br>**Fix:** ${f.suggestedFix}` : '';
    const altText = f.alternatives?.length ? `<br>**Alts:** ${f.alternatives.join(', ')}` : '';
    const desc = f.impactExplanation ? `<br>**Why:** ${f.impactExplanation}` : '';

    md += `| ${emoji} | \`${f.ruleId}\` | **${f.sourceService}** | \`${f.location.file}\` | ${f.message} ${desc} | ${fixText}${altText} |\n`;
  }

  return md;
}
