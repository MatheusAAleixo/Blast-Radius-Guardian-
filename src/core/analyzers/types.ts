import * as crypto from 'node:crypto';
import { Project, SyntaxKind } from 'ts-morph';
import type { Analyzer, AnalyzerContext, Finding, Severity } from '../types';

export class AstTypeAnalyzer implements Analyzer {
  id = 'ast-type';

  async analyze(context: AnalyzerContext): Promise<Finding[]> {
    const findings: Finding[] = [];
    const tsFiles = context.diff.filter(
      (change) => change.file.endsWith('.ts') && !change.file.endsWith('.test.ts'),
    );

    if (tsFiles.length === 0) return findings;

    const project = new Project({
      useInMemoryFileSystem: true,
      skipAddingFilesFromTsConfig: true,
    });

    for (const change of tsFiles) {
      const headContent = await context.getFileContent(context.headSha, change.file);
      if (!headContent) continue;

      try {
        const sourceFile = project.createSourceFile(change.file, headContent, { overwrite: true });

        const exportedDeclarations = sourceFile.getExportedDeclarations();

        for (const [name, declarations] of exportedDeclarations.entries()) {
          for (const decl of declarations) {
            const startLine = decl.getStartLineNumber();
            const endLine = decl.getEndLineNumber();

            const addedWithin = change.addedLines.filter((l) => l >= startLine && l <= endLine);
            const deletedWithin = change.deletedLines.filter((l) => l >= startLine && l <= endLine);

            if (addedWithin.length > 0 || deletedWithin.length > 0) {
              let ruleId = 'ast-export-changed';
              const severity: Severity = 'warning';
              let message = `Potentially breaking change in exported ${decl.getKindName()} '${name}'.`;
              const targetLine = addedWithin[0] || deletedWithin[0] || startLine;

              if (
                decl.getKind() === SyntaxKind.InterfaceDeclaration ||
                decl.getKind() === SyntaxKind.TypeAliasDeclaration
              ) {
                if (addedWithin.length > 0) {
                  ruleId = 'ast-interface-changed';
                  message = `Exported interface/type '${name}' was modified.`;
                }
              } else if (
                decl.getKind() === SyntaxKind.FunctionDeclaration ||
                decl.getKind() === SyntaxKind.MethodDeclaration
              ) {
                ruleId = 'ast-function-changed';
                message = `Signature or body of exported function '${name}' was modified.`;
              }

              const hash = crypto
                .createHash('md5')
                .update(change.file + ruleId + targetLine)
                .digest('hex');

              let ownerService = change.file.split('/')[0];
              let matchedNode = null;
              for (const [nodeName, node] of context.graph.nodes.entries()) {
                if (change.file.startsWith(node.path)) {
                  matchedNode = node;
                  ownerService = nodeName;
                  break;
                }
              }

              const affected = matchedNode ? context.graph.edges.get(matchedNode.name) || [] : [];

              if (!findings.find((f) => f.id === hash)) {
                findings.push({
                  id: hash,
                  ruleId,
                  severity,
                  message,
                  sourceService: ownerService,
                  affectedServices: affected,
                  location: {
                    file: change.file,
                    line: targetLine,
                  },
                });
              }
            }
          }
        }
      } catch (e) {
        console.warn(`Failed to parse AST for ${change.file}: `, e);
      }
    }

    return findings;
  }
}
