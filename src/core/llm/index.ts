import * as core from '@actions/core';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { generateObject } from 'ai';
import { z } from 'zod';
import type { BlastRadiusConfig } from '../../config/schema';
import type { Finding } from '../types';

const LLMFindingsSchema = z.object({
  findings: z.array(
    z.object({
      id: z.string(),
      severity: z.enum(['info', 'warning', 'error']),
      impactExplanation: z.string(),
      suggestedFix: z.string().optional(),
      alternatives: z.array(z.string()).optional(),
    }),
  ),
});

export async function enrichFindingsWithLLM(
  findings: Finding[],
  diffRaw: string,
  config: BlastRadiusConfig,
  apiKey?: string,
): Promise<Finding[]> {
  const providerConfig = config.llm;

  if (!providerConfig || !providerConfig.provider || !apiKey) {
    return findings;
  }

  let model;
  if (providerConfig.provider === 'openai') {
    const openai = createOpenAI({ apiKey });
    model = openai(providerConfig.model || 'gpt-4o');
  } else if (providerConfig.provider === 'anthropic') {
    const anthropic = createAnthropic({ apiKey });
    model = anthropic(providerConfig.model || 'claude-3-5-sonnet-latest');
  } else {
    core.warning(`Unsupported LLM provider: ${providerConfig.provider}`);
    return findings;
  }

  const payload = {
    diff: diffRaw.substring(0, 10000),
    staticFindings: findings.map((f) => ({
      id: f.id,
      ruleId: f.ruleId,
      severity: f.severity,
      message: f.message,
      location: f.location,
    })),
  };

  try {
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 60000);

    const { object } = await generateObject({
      model,
      schema: LLMFindingsSchema,
      prompt: `Analyze the following git diff and static analyzer findings.\nProvide an impact explanation, suggested fix, and alternatives for each finding using its exact ID.\nPayload: ${JSON.stringify(payload, null, 2)}`,
      maxTokens: providerConfig.max_tokens || 8000,
      abortSignal: abortController.signal,
    });

    clearTimeout(timeoutId);

    const enrichmentMap = new Map(object.findings.map((f) => [f.id, f]));

    for (const finding of findings) {
      const enrichment = enrichmentMap.get(finding.id);
      if (enrichment) {
        finding.severity = enrichment.severity;
        finding.impactExplanation = enrichment.impactExplanation;
        finding.suggestedFix = enrichment.suggestedFix;
        finding.alternatives = enrichment.alternatives;
      }
    }
  } catch (error) {
    core.warning(`LLM Enrichment failed, degrading gracefully to static findings. Error: ${error}`);
  }

  return findings;
}
