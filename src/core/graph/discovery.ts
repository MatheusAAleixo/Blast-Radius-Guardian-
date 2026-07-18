import * as fs from 'node:fs';
import * as path from 'node:path';
import fg from 'fast-glob';
import type { ServiceNode } from '../types';

export function discoverWorkspaces(rootDir: string): ServiceNode[] {
  const rootPkgPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(rootPkgPath)) {
    return [];
  }

  const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
  let workspaces: string[] = [];

  if (Array.isArray(rootPkg.workspaces)) {
    workspaces = rootPkg.workspaces;
  } else if (rootPkg.workspaces && Array.isArray(rootPkg.workspaces.packages)) {
    workspaces = rootPkg.workspaces.packages;
  } else if (rootPkg.workspaces) {
    // some pnpm configurations use pnpm-workspace.yaml, but for simplicity here we assume standard npm/yarn
    return [];
  }

  if (workspaces.length === 0) {
    return [];
  }

  const nodes: ServiceNode[] = [];

  const pkgPaths = fg.sync(
    workspaces.map((w) => `${w}/package.json`),
    { cwd: rootDir, onlyFiles: true },
  );

  for (const pkgPath of pkgPaths) {
    const fullPath = path.join(rootDir, pkgPath);
    const content = JSON.parse(fs.readFileSync(fullPath, 'utf8'));

    // Path relative to root
    const servicePath = path.dirname(pkgPath).replace(/\\\\/g, '/');

    nodes.push({
      name: content.name || servicePath,
      path: servicePath,
      entrypoints: [],
      contracts: {},
    });
  }

  return nodes;
}
