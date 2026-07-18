import { describe, expect, it } from 'vitest';
import type { Finding } from '../../src/core/types';
import { SUMMARY_SIGNATURE, generateSummaryMarkdown } from '../../src/output/summary';

describe('Summary Markdown Generator', () => {
  it('should generate success message for empty findings', () => {
    const md = generateSummaryMarkdown([]);
    expect(md).toContain(SUMMARY_SIGNATURE);
    expect(md).toContain('No breaking changes');
  });

  it('should generate markdown with mermaid and tables', () => {
    const findings: Finding[] = [
      {
        id: '1',
        ruleId: 'test-rule',
        severity: 'error',
        message: 'A breaking change',
        sourceService: 'auth-api',
        affectedServices: ['web-client'],
        location: { file: 'auth/index.ts' },
        impactExplanation: 'Because it breaks',
        suggestedFix: 'Do not break it',
      },
    ];

    const md = generateSummaryMarkdown(findings);

    // Check Signature
    expect(md).toContain(SUMMARY_SIGNATURE);

    // Check Mermaid
    expect(md).toContain('```mermaid');
    expect(md).toContain('auth-api -->|Impacts| web-client;');

    // Check Table
    expect(md).toContain(
      '| 🔴 | `test-rule` | **auth-api** | `auth/index.ts` | A breaking change <br>**Why:** Because it breaks | <br>**Fix:** Do not break it |',
    );
  });
});
