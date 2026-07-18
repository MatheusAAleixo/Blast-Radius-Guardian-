export interface FileChange {
  file: string;
  addedLines: number[];
  deletedLines: number[];
  suppressedLines: number[];
}

export function parseDiff(rawDiff: string): FileChange[] {
  const fileChanges: FileChange[] = [];
  let currentFile: FileChange | null = null;
  let currentLine = 0;
  let ignorePending = false;

  const lines = rawDiff.split('\n');

  for (const line of lines) {
    if (line.startsWith('+++ b/')) {
      currentFile = {
        file: line.substring(6),
        addedLines: [],
        deletedLines: [],
        suppressedLines: [],
      };
      fileChanges.push(currentFile);
      ignorePending = false;
      continue;
    }

    if (!currentFile) continue;

    if (line.startsWith('@@ ')) {
      // Parse hunk header @@ -start,count +start,count @@
      const match = line.match(/@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (match) {
        currentLine = Number.parseInt(match[1], 10);
      }
      ignorePending = false;
      continue;
    }

    if (line.startsWith(' ') || line.startsWith('-') || line.startsWith('+')) {
      const isAddition = line.startsWith('+');
      const isDeletion = line.startsWith('-');
      const isContext = line.startsWith(' ');

      // Check for suppression tag
      if (line.includes('blast-radius-ignore')) {
        ignorePending = true;
      }

      if (isAddition) {
        currentFile.addedLines.push(currentLine);
        if (ignorePending) {
          currentFile.suppressedLines.push(currentLine);
          // Don't reset ignorePending immediately, allow it to suppress a whole block of additions
        }
        currentLine++;
      } else if (isContext) {
        if (!line.includes('blast-radius-ignore')) {
          // If we see normal context without the tag, reset suppression
          ignorePending = false;
        }
        currentLine++;
      } else if (isDeletion) {
        // Deletions don't increment the 'new file' line counter
        // For simplicity, we track deleted lines by an internal logic if needed,
        // but typically suppression acts on the additions.
        currentFile.deletedLines.push(currentLine);
      }
    }
  }

  return fileChanges;
}
