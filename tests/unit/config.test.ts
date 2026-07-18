import { fs, vol } from 'memfs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionInputs } from '../../src/action/inputs';
import { loadConfig } from '../../src/config/loader';

// Mock node:fs with memfs
vi.mock('node:fs', () => {
  return { ...fs };
});

describe('Config Loader', () => {
  beforeEach(() => {
    vol.reset();
  });

  it('should load default config when YAML file is missing', () => {
    const inputs: ActionInputs = {
      githubToken: 'fake-token',
      configPath: '.blast-radius.yml',
    };

    const config = loadConfig(inputs);
    expect(config.language).toBe('en');
    expect(config.timeout).toBe(5);
    expect(config.graph_depth).toBe(3);
    expect(config.ignore).toContain('docs/**');
  });

  it('should merge YAML config with defaults', () => {
    vol.fromJSON({
      '.blast-radius.yml': `
language: pt-BR
timeout: 10
graph_depth: 5
llm:
  model: "gpt-4"
`,
    });

    const inputs: ActionInputs = {
      githubToken: 'fake-token',
      configPath: '.blast-radius.yml',
    };

    const config = loadConfig(inputs);
    expect(config.language).toBe('pt-BR');
    expect(config.timeout).toBe(10);
    expect(config.graph_depth).toBe(5);
    expect(config.ignore).toContain('docs/**'); // From default
    expect(config.llm?.model).toBe('gpt-4');
  });

  it('should let Action inputs override YAML config', () => {
    vol.fromJSON({
      '.blast-radius.yml': `
language: es
llm:
  provider: openai
`,
    });

    const inputs: ActionInputs = {
      githubToken: 'fake-token',
      configPath: '.blast-radius.yml',
      llmProvider: 'anthropic', // Override
    };

    const config = loadConfig(inputs);
    expect(config.language).toBe('es');
    expect(config.llm?.provider).toBe('anthropic');
  });

  it('should throw clear Zod errors on invalid YAML schema', () => {
    vol.fromJSON({
      '.blast-radius.yml': `
timeout: "not-a-number"
`,
    });

    const inputs: ActionInputs = {
      githubToken: 'fake-token',
      configPath: '.blast-radius.yml',
    };

    expect(() => loadConfig(inputs)).toThrow(/expected number, received string/i);
  });
});
