import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoverWorkspaces } from '../../src/core/graph/discovery';
import { buildGraph, getAffectedServices } from '../../src/core/graph/resolver';

describe('Dependency Graph Integration', () => {
  const fixturePath = path.join(__dirname, '../fixtures/monorepo');

  it('should discover workspaces', () => {
    const nodes = discoverWorkspaces(fixturePath);
    expect(nodes).toHaveLength(3);
    const names = nodes.map((n) => n.name).sort();
    expect(names).toEqual(['a', 'b', 'c']);
  });

  it('should build graph and traverse blast radius', () => {
    const nodes = discoverWorkspaces(fixturePath);
    const graph = buildGraph(fixturePath, nodes);

    // C affects B (since B depends on C)
    expect(graph.edges.get('c')).toContain('b');

    // B affects A (since A depends on B)
    expect(graph.edges.get('b')).toContain('a');

    // A affects nobody
    expect(graph.edges.get('a')).toEqual([]);

    // Full depth from C should reach B and A
    const affectedFromC = getAffectedServices(graph, 'c', 10);
    expect(affectedFromC).toHaveLength(2);
    expect(affectedFromC).toContain('b');
    expect(affectedFromC).toContain('a');

    // Depth 1 from C should only reach B
    const depth1FromC = getAffectedServices(graph, 'c', 1);
    expect(depth1FromC).toHaveLength(1);
    expect(depth1FromC).toContain('b');

    // Depth 0 should reach nobody
    const depth0FromC = getAffectedServices(graph, 'c', 0);
    expect(depth0FromC).toEqual([]);
  });
});
