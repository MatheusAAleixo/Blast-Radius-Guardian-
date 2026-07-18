import * as core from '@actions/core';
import { describe, expect, it, vi } from 'vitest';
import { runPipeline } from '../../src/core/engine/pipeline';
import type { Analyzer, AnalyzerContext, Finding } from '../../src/core/types';

vi.mock('@actions/core', () => ({
  warning: vi.fn(),
}));

describe('Pipeline Engine', () => {
  const getContext = (filesCount: number): AnalyzerContext => {
    const diff = Array.from({ length: filesCount }).map((_, i) => ({
      file: 'file${i}.ts',
      addedLines: [],
      deletedLines: [],
      suppressedLines: [],
    }));
    return {
      diff,
      graph: { nodes: new Map(), edges: new Map() },
      githubToken: '',
      owner: '',
      repo: '',
      baseSha: '',
      headSha: '',
      getFileContent: async () => null,
    };
  };

  it('should run analyzers concurrently and return findings', async () => {
    const mockA: Analyzer = {
      id: 'a',
      analyze: async () => [
        {
          id: 'f1',
          ruleId: 'r1',
          severity: 'info',
          message: 'm1',
          sourceService: 's',
          affectedServices: [],
          location: { file: 'a' },
        },
      ],
    };
    const mockB: Analyzer = {
      id: 'b',
      analyze: async () => [
        {
          id: 'f2',
          ruleId: 'r2',
          severity: 'warning',
          message: 'm2',
          sourceService: 's',
          affectedServices: [],
          location: { file: 'b' },
        },
      ],
    };

    const findings = await runPipeline([mockA, mockB], getContext(2), 10);
    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.id).sort()).toEqual(['f1', 'f2']);
  });

  it('should degrade gracefully if one analyzer fails', async () => {
    const mockA: Analyzer = {
      id: 'a',
      analyze: async () => [
        {
          id: 'f1',
          ruleId: 'r1',
          severity: 'info',
          message: 'm1',
          sourceService: 's',
          affectedServices: [],
          location: { file: 'a' },
        },
      ],
    };
    const mockFail: Analyzer = {
      id: 'fail',
      analyze: async () => {
        throw new Error('Crash!');
      },
    };

    const findings = await runPipeline([mockA, mockFail], getContext(2), 10);
    expect(findings).toHaveLength(1);
    expect(findings[0].id).toBe('f1');
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining("Analyzer 'fail' failed gracefully"),
    );
  });

  it('should truncate files if maxFiles is exceeded', async () => {
    const mockA: Analyzer = {
      id: 'a',
      analyze: async (ctx) => {
        expect(ctx.diff).toHaveLength(5);
        return [];
      },
    };
    await runPipeline([mockA], getContext(10), 5);
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining('Diff exceeds max_files limit'),
    );
  });

  it('should deduplicate findings and keep highest severity', async () => {
    const mockA: Analyzer = {
      id: 'a',
      analyze: async () => [
        {
          id: 'dup',
          ruleId: 'r1',
          severity: 'warning',
          message: 'm1',
          sourceService: 's',
          affectedServices: ['A'],
          location: { file: 'a' },
        },
      ],
    };
    const mockB: Analyzer = {
      id: 'b',
      analyze: async () => [
        {
          id: 'dup',
          ruleId: 'r1',
          severity: 'error',
          message: 'm2',
          sourceService: 's',
          affectedServices: ['B'],
          location: { file: 'a' },
        },
      ],
    };

    const findings = await runPipeline([mockA, mockB], getContext(2), 10);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('error');
    expect(findings[0].message).toBe('m2');
    expect(findings[0].affectedServices.sort()).toEqual(['A', 'B']);
  });
});
