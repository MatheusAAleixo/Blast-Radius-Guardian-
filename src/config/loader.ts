import * as fs from 'node:fs';
import * as yaml from 'yaml';
import type { ActionInputs } from '../action/inputs';
import { type BlastRadiusConfig, ConfigSchema } from './schema';

export function loadConfig(inputs: ActionInputs): BlastRadiusConfig {
  let yamlData = {};

  try {
    if (fs.existsSync(inputs.configPath)) {
      const fileContent = fs.readFileSync(inputs.configPath, 'utf8');
      yamlData = yaml.parse(fileContent) || {};
    }
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to parse YAML config: ${error.message}`);
    }
    throw error;
  }

  // Merge yamlData into the schema to get defaults where yaml is missing
  const parsedConfig = ConfigSchema.parse(yamlData);

  // Override with action inputs if provided (they take precedence)
  if (inputs.llmProvider) {
    parsedConfig.llm = parsedConfig.llm || { max_tokens: 8000 };
    parsedConfig.llm.provider = inputs.llmProvider;
  }

  return parsedConfig;
}
