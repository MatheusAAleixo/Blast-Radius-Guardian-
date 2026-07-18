import * as core from '@actions/core';

export interface ActionInputs {
  githubToken: string;
  configPath: string;
  llmProvider?: string;
  llmApiKey?: string;
}

export function getActionInputs(): ActionInputs {
  return {
    githubToken: core.getInput('github-token', { required: true }),
    configPath: core.getInput('config-path') || '.blast-radius.yml',
    llmProvider: core.getInput('llm-provider'),
    llmApiKey: core.getInput('llm-api-key'),
  };
}
