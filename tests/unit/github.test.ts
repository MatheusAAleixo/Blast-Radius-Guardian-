import * as github from '@actions/github';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { upsertComment } from '../../src/output/github';
import { SUMMARY_SIGNATURE } from '../../src/output/summary';

vi.mock('@actions/github', () => ({
  getOctokit: vi.fn(),
}));

vi.mock('@actions/core', () => ({
  info: vi.fn(),
  warning: vi.fn(),
}));

describe('GitHub Output', () => {
  let mockListComments: any;
  let mockCreateComment: any;
  let mockUpdateComment: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockListComments = vi.fn().mockResolvedValue({ data: [] });
    mockCreateComment = vi.fn().mockResolvedValue({});
    mockUpdateComment = vi.fn().mockResolvedValue({});

    vi.mocked(github.getOctokit).mockReturnValue({
      rest: {
        issues: {
          listComments: mockListComments,
          createComment: mockCreateComment,
          updateComment: mockUpdateComment,
        },
      },
    } as any);
  });

  it('should create new comment if none exists', async () => {
    await upsertComment('token', 'owner', 'repo', 1, 'Body');
    expect(mockListComments).toHaveBeenCalledWith({
      owner: 'owner',
      repo: 'repo',
      issue_number: 1,
    });
    expect(mockCreateComment).toHaveBeenCalledWith({
      owner: 'owner',
      repo: 'repo',
      issue_number: 1,
      body: 'Body',
    });
    expect(mockUpdateComment).not.toHaveBeenCalled();
  });

  it('should update existing comment if signature found', async () => {
    mockListComments.mockResolvedValueOnce({
      data: [{ id: 42, body: `${SUMMARY_SIGNATURE} some old content` }],
    });

    await upsertComment('token', 'owner', 'repo', 1, 'New Body');
    expect(mockUpdateComment).toHaveBeenCalledWith({
      owner: 'owner',
      repo: 'repo',
      comment_id: 42,
      body: 'New Body',
    });
    expect(mockCreateComment).not.toHaveBeenCalled();
  });
});
