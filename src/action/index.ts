import * as core from '@actions/core';
import * as github from '@actions/github';
import { loadConfig } from '../config/loader';
import { DatabaseAnalyzer } from '../core/analyzers/database';
import { OpenApiAnalyzer } from '../core/analyzers/openapi';
import { AstTypeAnalyzer } from '../core/analyzers/types';
import { runPipeline } from '../core/engine/pipeline';
import { discoverWorkspaces } from '../core/graph/discovery';
import { buildGraph } from '../core/graph/resolver';
import { enrichFindingsWithLLM } from '../core/llm';
import type { AnalyzerContext } from '../core/types';
import { upsertComment } from '../output/github';
import { generateSummaryMarkdown } from '../output/summary';
import { parseDiff } from '../utils/diff';
import { getActionInputs } from './inputs';

async function run(): Promise<void> {
  try {
    core.info('🚀 Starting Blast Radius Guardian...');

    const inputs = getActionInputs();
    const config = loadConfig(inputs);
    core.info('✅ Configuration loaded.');

    const context = github.context;
    const isPR = !!context.payload.pull_request;

    if (!isPR) {
      core.info('Not a pull request event. Skipping.');
      return;
    }

    const pr = context.payload.pull_request!;
    const owner = context.repo.owner;
    const repo = context.repo.repo;
    const issueNumber = pr.number;
    const baseSha = pr.base.sha;
    const headSha = pr.head.sha;

    core.info(`Analyzing PR #${issueNumber} (${baseSha} -> ${headSha})`);

    const octokit = github.getOctokit(inputs.githubToken);

    const diffResponse = await octokit.rest.pulls.get({
      owner,
      repo,
      pull_number: issueNumber,
      mediaType: { format: 'diff' },
    });

    const rawDiff = diffResponse.data as unknown as string;
    const fileChanges = parseDiff(rawDiff);
    core.info(`✅ Parsed diff. Found ${fileChanges.length} changed files.`);

    const workspaceDir = process.env.GITHUB_WORKSPACE || process.cwd();
    const nodes = discoverWorkspaces(workspaceDir);
    const graph = buildGraph(workspaceDir, nodes);
    core.info(`✅ Built dependency graph (${graph.nodes.size} nodes).`);

    const analyzerContext: AnalyzerContext = {
      diff: fileChanges,
      graph,
      githubToken: inputs.githubToken,
      owner,
      repo,
      baseSha,
      headSha,
      getFileContent: async (sha: string, file: string) => {
        try {
          const res = await octokit.rest.repos.getContent({
            owner,
            repo,
            path: file,
            ref: sha,
          });
          if ('content' in res.data) {
            return Buffer.from(res.data.content, 'base64').toString('utf8');
          }
        } catch (e) {
          // File might not exist in base or head
        }
        return null;
      },
    };

    const analyzers = [new OpenApiAnalyzer(), new DatabaseAnalyzer(), new AstTypeAnalyzer()];

    core.info('⏳ Running Static Analyzers...');
    const staticFindings = await runPipeline(
      analyzers,
      analyzerContext,
      config.pr_limits.max_files || 50,
    );
    core.info(`✅ Found ${staticFindings.length} static findings.`);

    let finalFindings = staticFindings;
    if (config.llm?.provider) {
      core.info('⏳ Enriching findings via LLM...');
      finalFindings = await enrichFindingsWithLLM(
        staticFindings,
        rawDiff,
        config,
        inputs.llmApiKey,
      );
      core.info('✅ LLM enrichment complete.');
    }

    const markdown = generateSummaryMarkdown(finalFindings);
    await upsertComment(inputs.githubToken, owner, repo, issueNumber, markdown);
    core.info('✅ Comment posted successfully.');

    const errors = finalFindings.filter((f) => f.severity === 'error');
    if (errors.length > 0) {
      core.setFailed(`Blast Radius Guardian detected ${errors.length} breaking changes.`);
    }
  } catch (error) {
    if (error instanceof Error) {
      core.setFailed(error.message);
    } else {
      core.setFailed(String(error));
    }
  }
}

run();
