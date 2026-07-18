import * as core from '@actions/core';
import * as github from '@actions/github';
import { SUMMARY_SIGNATURE } from './summary';

export async function upsertComment(
  token: string,
  owner: string,
  repo: string,
  issueNumber: number,
  body: string,
): Promise<void> {
  const octokit = github.getOctokit(token);

  try {
    const comments = await octokit.rest.issues.listComments({
      owner,
      repo,
      issue_number: issueNumber,
    });

    const existing = comments.data.find((c) => c.body?.includes(SUMMARY_SIGNATURE));

    if (existing) {
      core.info(`Updating existing comment ${existing.id}...`);
      await octokit.rest.issues.updateComment({
        owner,
        repo,
        comment_id: existing.id,
        body,
      });
    } else {
      core.info('Creating new PR comment...');
      await octokit.rest.issues.createComment({
        owner,
        repo,
        issue_number: issueNumber,
        body,
      });
    }
  } catch (error) {
    if (error instanceof Error) {
      core.warning(`Failed to upsert PR comment: ${error.message}`);
    } else {
      core.warning('Failed to upsert PR comment with unknown error.');
    }
  }
}
