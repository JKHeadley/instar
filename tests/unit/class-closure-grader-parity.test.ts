/**
 * Unit (Tier 1) — PARITY: scripts/lib/class-closure-grader.mjs ≡ the exported
 * StandardsEnforcementAuditor grader (classifyFileGuard + gradeGuardCitation).
 *
 * The .mjs is a self-contained MIRROR (the CI lint runs on a fresh checkout with
 * no build step and cannot import the TS from dist/). This test pins the two
 * implementations byte-equal for the same inputs over the REAL repo checkout, so
 * they cannot silently drift (Structure > Willpower — the grader's own comment
 * names this test).
 */

import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  classifyFileGuard as tsClassify,
  gradeGuardCitation as tsGrade,
} from '../../src/core/StandardsEnforcementAuditor.js';
// @ts-expect-error — .mjs script, no type declarations; runtime import is fine under vitest
import { classifyFileGuard as mjsClassify, gradeGuardCitation as mjsGrade } from '../../scripts/lib/class-closure-grader.mjs';

const REPO = process.cwd();

const FILE_REFS = [
  'tests/unit/class-closure-grader.test.ts',
  'src/core/DefectClassRegistry.ts',
  'scripts/lint-guard-manifest.js',
  'scripts/class-closure-lint.mjs',
  'docs/specs/class-closure-gate.md',
  'docs/defect-classes.json',
  'no-direct-thing.js',
  'src/server/routes.ts',
  '.husky/pre-commit',
];

const CITATIONS = [
  'src/core/DefectClassRegistry.ts',
  'docs/specs/class-closure-gate.md',
  'scripts/does-not-exist.mjs',
  'tests/unit/class-closure-grader.test.ts',
  'GET /guards',
  'POST /nonexistent-route-xyz',
  'validateRegistry',
  'aSymbolThatDefinitelyDoesNotExistAnywhere12345',
];

describe('grader parity — classifyFileGuard', () => {
  for (const ref of FILE_REFS) {
    it(`agrees on "${ref}"`, () => {
      expect(mjsClassify(ref)).toBe(tsClassify(ref));
    });
  }
});

describe('grader parity — gradeGuardCitation (over the real repo checkout)', () => {
  for (const citation of CITATIONS) {
    it(`agrees on "${citation}"`, () => {
      expect(mjsGrade(REPO, citation)).toEqual(tsGrade(REPO, citation));
    });
  }
});

describe('grader parity — a source tree over the reading limit', () => {
  // The fault: both readers stopped at their limit without a word, so a guard named only in the unread files was
  // graded as missing. Our own src/ was two MiB short of that limit.
  it('says once that files were left unread, and stays quiet when the name was found before', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'grader-limit-'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      fs.mkdirSync(path.join(root, 'src', 'b'), { recursive: true });
      fs.writeFileSync(path.join(root, 'src', 'a.ts'), 'export const EarlyGuard = 1;\n');
      fs.writeFileSync(path.join(root, 'src', 'b', 'c.ts'), 'export const LateGuard = 1;\n');
      fs.writeFileSync(path.join(root, 'src', 'd.ts'), 'export const OtherGuard = 1;\n');
      for (const grade of [tsGrade, mjsGrade]) {
        expect(grade(root, 'EarlyGuard', 10).resolved).toBe(true);
        expect(warn).not.toHaveBeenCalled();
        expect(grade(root, 'LateGuard', 10).resolved).toBe(false);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain('stopped reading src/');
        warn.mockClear();
        expect(grade(root, 'LateGuard').resolved).toBe(true); // the ordinary limit reads all of it
        expect(warn).not.toHaveBeenCalled();
      }
    } finally {
      warn.mockRestore();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/class-closure-grader-parity.test.ts' });
    }
  });
});
