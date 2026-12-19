/**
 * The folder-scanner list stays complete (src/localVerify/shortRun.ts). A test that walks a whole
 * repository folder a tests-and-documents change can touch must always run in a short run, so
 * every test file the scanner rule matches has to be on FOLDER_SCANNERS (or, after a read, on
 * NOT_FOLDER_SCANNERS). Adding a new folder-walking test without listing it fails here.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FOLDER_SCANNERS, NOT_FOLDER_SCANNERS, looksLikeFolderScanner } from '../../../src/localVerify/shortRun.js';

const ROOT = process.cwd();

function testFiles(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) { if (entry.name !== 'node_modules') testFiles(rel, out); }
    else if (entry.name.endsWith('.test.ts')) out.push(rel);
  }
}

describe('the short run folder-scanner list', () => {
  const all: string[] = [];
  testFiles('tests', all);

  it('names every test that walks a repository folder', () => {
    const listed = new Set([...FOLDER_SCANNERS, ...NOT_FOLDER_SCANNERS]);
    const missing = all.filter((f) => looksLikeFolderScanner(fs.readFileSync(path.join(ROOT, f), 'utf-8')) && !listed.has(f));
    expect(missing, 'add each to FOLDER_SCANNERS in src/localVerify/shortRun.ts (or, after reading it, to NOT_FOLDER_SCANNERS)').toEqual([]);
  });

  it('lists only test files that exist, once each', () => {
    const files = new Set(all);
    for (const f of [...FOLDER_SCANNERS, ...NOT_FOLDER_SCANNERS]) expect(files.has(f), f).toBe(true);
    expect(new Set(FOLDER_SCANNERS).size).toBe(FOLDER_SCANNERS.length);
    expect(FOLDER_SCANNERS.filter((f) => NOT_FOLDER_SCANNERS.includes(f))).toEqual([]);
  });
});
