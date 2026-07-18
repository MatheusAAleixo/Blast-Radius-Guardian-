import * as crypto from 'node:crypto';
import { Parser } from 'node-sql-parser';
import type { Analyzer, AnalyzerContext, Finding, Severity } from '../types';

export class DatabaseAnalyzer implements Analyzer {
  id = 'database';

  async analyze(context: AnalyzerContext): Promise<Finding[]> {
    const findings: Finding[] = [];
    const parser = new Parser();

    const dbFiles = context.diff.filter(
      (change) => change.file.endsWith('.sql') || change.file.endsWith('.prisma'),
    );

    for (const change of dbFiles) {
      const headContent = await context.getFileContent(context.headSha, change.file);
      if (!headContent) continue;

      let statements: unknown[] = [];
      const isPrisma = change.file.endsWith('.prisma');

      if (!isPrisma) {
        try {
          const ast = parser.astify(headContent);
          statements = Array.isArray(ast) ? ast : [ast];
        } catch (e) {
          console.warn(`Failed to parse SQL file ${change.file}: `, e);
          statements = this.regexFallbackParse(headContent);
        }
      } else {
        statements = this.regexFallbackParse(headContent);
      }

      for (const stmt of statements) {
        let ruleId = '';
        let severity: Severity = 'info';
        let message = '';

        if (isPrisma || typeof stmt === 'string') {
          const sql = typeof stmt === 'string' ? stmt.toUpperCase() : '';

          if (sql.includes('DROP TABLE')) {
            ruleId = 'db-drop-table';
            severity = 'error';
            message = 'Destructive DB change: DROP TABLE detected.';
          } else if (sql.includes('DROP COLUMN')) {
            ruleId = 'db-drop-column';
            severity = 'error';
            message = 'Destructive DB change: DROP COLUMN detected.';
          } else if (
            sql.includes('ALTER TABLE') &&
            sql.includes('ALTER COLUMN') &&
            sql.includes('TYPE')
          ) {
            ruleId = 'db-alter-type';
            severity = 'error';
            message = 'Destructive DB change: ALTER COLUMN TYPE detected.';
          } else if (sql.includes('RENAME')) {
            ruleId = 'db-rename';
            severity = 'warning';
            message = 'Potentially breaking DB change: RENAME detected.';
          } else if (sql.includes('CREATE TABLE') || sql.includes('ADD COLUMN')) {
            ruleId = 'db-add';
            severity = 'info';
            message = 'Non-breaking DB change: ADD TABLE/COLUMN.';
          }
        } else {
          // Type guard for AST nodes
          const astNode = stmt as Record<string, unknown>;
          if (astNode.type === 'alter') {
            const expr = (astNode.expr as unknown[]) || [];
            for (const eRaw of expr) {
              const e = eRaw as Record<string, unknown>;
              const col = e.column as Record<string, string>;
              if (e.action === 'drop' && e.resource === 'column') {
                ruleId = 'db-drop-column';
                severity = 'error';
                message = `Destructive DB change: DROP COLUMN ${col?.column}`;
              } else if (e.action === 'alter' && e.resource === 'column') {
                ruleId = 'db-alter-type';
                severity = 'error';
                message = `Destructive DB change: ALTER COLUMN TYPE ${col?.column}`;
              } else if (e.action === 'add' && e.resource === 'column') {
                ruleId = 'db-add-column';
                severity = 'info';
                message = 'Non-breaking DB change: ADD COLUMN.';
              }
            }
          } else if (astNode.type === 'drop') {
            const nameArr = astNode.name as Record<string, string>[];
            ruleId = `db-drop-${astNode.keyword}`;
            severity = 'error';
            message = `Destructive DB change: DROP ${astNode.keyword} ${nameArr?.[0]?.table || ''}`;
          } else if (astNode.type === 'rename') {
            ruleId = 'db-rename';
            severity = 'warning';
            message = 'Potentially breaking DB change: RENAME detected.';
          } else if (astNode.type === 'create') {
            ruleId = 'db-create';
            severity = 'info';
            message = 'Non-breaking DB change: CREATE detected.';
          }
        }

        if (ruleId) {
          const hash = crypto
            .createHash('md5')
            .update(change.file + ruleId + message)
            .digest('hex');
          let ownerService = change.file.split('/')[0];
          let matchedNode = null;
          for (const [name, node] of context.graph.nodes.entries()) {
            if (change.file.startsWith(node.path)) {
              matchedNode = node;
              ownerService = name;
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
              },
            });
          }
        }
      }
    }

    return findings;
  }

  private regexFallbackParse(content: string): string[] {
    return content
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}
