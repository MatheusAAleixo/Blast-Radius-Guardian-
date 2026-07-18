import * as core from '@actions/core';
import * as ai from 'ai';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enrichFindingsWithLLM } from '../../src/core/llm';
import type { Finding } from '../../src/core/types';

vi.mock('ai', () => ({
  generateObject: vi.fn(),
}));

vi.mock('@actions/core', () => ({
  warning: vi.fn(),
}));

describe('LLM Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const getMockFindings = (): Finding[] => [
    {
      id: 'test-id-1',
      ruleId: 'test',
      severity: 'info',
      message: 'Base message',
      sourceService: 'a',
      affectedServices: [],
      location: { file: 'a.ts' },
    },
  ];

  const config = {
    language: 'en',
    timeout: 5,
    ignore: [],
    skip_label: '',
    graph_depth: 3,
    pr_limits: { max_files: 50 },
    llm: {
      provider: 'openai',
      model: 'gpt-4o',
      max_tokens: 1000,
    },
  };

  it('should bypass LLM if config is missing', async () => {
    const findings = await enrichFindingsWithLLM(
      getMockFindings(),
      '',
      { ...config, llm: undefined },
      'key',
    );
    expect(findings[0].impactExplanation).toBeUndefined();
    expect(ai.generateObject).not.toHaveBeenCalled();
  });

  it('should enrich findings when generateObject succeeds', async () => {
    vi.mocked(ai.generateObject).mockResolvedValueOnce({
      object: {
        findings: [
          {
            id: 'test-id-1',
            severity: 'error',
            impactExplanation: 'Mocked explanation',
            suggestedFix: 'Mocked fix',
          },
        ],
      },
    } as any);

    const findings = await enrichFindingsWithLLM(getMockFindings(), 'diff', config, 'key');
    expect(findings[0].severity).toBe('error');
    expect(findings[0].impactExplanation).toBe('Mocked explanation');
    expect(findings[0].suggestedFix).toBe('Mocked fix');
  });

  it('should degrade gracefully if LLM fails', async () => {
    vi.mocked(ai.generateObject).mockRejectedValueOnce(new Error('LLM Timeout'));

    const findings = await enrichFindingsWithLLM(getMockFindings(), 'diff', config, 'key');
    expect(findings[0].impactExplanation).toBeUndefined();
    expect(core.warning).toHaveBeenCalledWith(expect.stringContaining('LLM Enrichment failed'));
  });
});
