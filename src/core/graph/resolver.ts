import * as fs from 'node:fs';
import * as path from 'node:path';
import type { DirectedGraph, ServiceNode } from '../types';

export function buildGraph(rootDir: string, nodes: ServiceNode[]): DirectedGraph {
  const graph: DirectedGraph = {
    nodes: new Map(),
    edges: new Map(), // edge from A -> B means A affects B (B depends on A)
  };

  // Populate nodes
  for (const node of nodes) {
    graph.nodes.set(node.name, node);
    graph.edges.set(node.name, []);
  }

  // Map package.json dependencies
  for (const node of nodes) {
    const pkgPath = path.join(rootDir, node.path, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;

    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const allDeps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
      ...(pkg.peerDependencies || {}),
    };

    // If node depends on depName, then depName affects node
    for (const depName of Object.keys(allDeps)) {
      if (graph.nodes.has(depName)) {
        // depName -> node
        const edges = graph.edges.get(depName);
        if (edges && !edges.includes(node.name)) {
          edges.push(node.name);
        }
      }
    }
  }

  // Ast resolving could be added here later using ts-morph.
  // For the MVP context, workspace dependencies establish the primary topological graph.

  return graph;
}

export function getAffectedServices(
  graph: DirectedGraph,
  sourceNodeId: string,
  depthLimit: number,
): string[] {
  if (!graph.nodes.has(sourceNodeId)) {
    return [];
  }

  const affected = new Set<string>();
  // BFS queue stores [nodeId, currentDepth]
  const queue: [string, number][] = [[sourceNodeId, 0]];
  const visited = new Set<string>([sourceNodeId]);

  while (queue.length > 0) {
    const [currentId, currentDepth] = queue.shift()!;

    if (currentDepth >= depthLimit) {
      continue;
    }

    const edges = graph.edges.get(currentId) || [];
    for (const neighbor of edges) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        affected.add(neighbor);
        queue.push([neighbor, currentDepth + 1]);
      }
    }
  }

  return Array.from(affected);
}
