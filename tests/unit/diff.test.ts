import { describe, expect, it } from 'vitest';
import { parseDiff } from '../../src/utils/diff';

describe('Diff Parser', () => {
  it('should handle empty diffs', () => {
    const diff = '';
    const result = parseDiff(diff);
    expect(result).toEqual([]);
  });

  it('should parse simple additions and track lines', () => {
    const diff = `diff --git a/src/index.ts b/src/index.ts
--- a/src/index.ts
+++ b/src/index.ts
@@ -10,3 +10,4 @@
 function test() {
   console.log('hello');
+  console.log('world');
 }`;
    const result = parseDiff(diff);
    expect(result).toHaveLength(1);
    expect(result[0].file).toBe('src/index.ts');
    expect(result[0].addedLines).toEqual([12]);
    expect(result[0].suppressedLines).toEqual([]);
  });

  it('should detect blast-radius-ignore in JS comments', () => {
    const diff = `diff --git a/src/index.ts b/src/index.ts
--- a/src/index.ts
+++ b/src/index.ts
@@ -10,3 +10,5 @@
 function test() {
+  // blast-radius-ignore
+  console.log('world');
 }`;
    const result = parseDiff(diff);
    expect(result[0].addedLines).toEqual([11, 12]);
    expect(result[0].suppressedLines).toEqual([11, 12]);
  });

  it('should detect blast-radius-ignore in context line', () => {
    const diff = `diff --git a/src/index.ts b/src/index.ts
--- a/src/index.ts
+++ b/src/index.ts
@@ -10,3 +10,4 @@
   // blast-radius-ignore
+  console.log('world');
 }`;
    const result = parseDiff(diff);
    expect(result[0].addedLines).toEqual([11]);
    expect(result[0].suppressedLines).toEqual([11]);
  });

  it('should ignore tag if it is not directly above the hunk', () => {
    const diff = `diff --git a/src/index.ts b/src/index.ts
--- a/src/index.ts
+++ b/src/index.ts
@@ -10,4 +10,5 @@
   // blast-radius-ignore
   console.log('hello');
+  console.log('world');
 }`;
    const result = parseDiff(diff);
    expect(result[0].addedLines).toEqual([12]);
    expect(result[0].suppressedLines).toEqual([]);
  });
});
