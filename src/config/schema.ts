import { z } from 'zod';

export const ConfigSchema = z.object({
  language: z.string().default('en'),
  timeout: z.number().default(5),
  ignore: z.array(z.string()).default(['docs/**', '*.md', '**/*.test.ts']),
  skip_label: z.string().default('skip-blast-radius'),
  graph_depth: z.number().default(3),
  pr_limits: z
    .object({
      max_files: z.number().default(50),
    })
    .default({}),
  llm: z
    .object({
      provider: z.string().optional(),
      model: z.string().optional(),
      model_heavy: z.string().optional(),
      max_tokens: z.number().default(8000),
    })
    .optional(),
});

export type BlastRadiusConfig = z.infer<typeof ConfigSchema>;
