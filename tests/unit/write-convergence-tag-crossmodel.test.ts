// safe-git-allow: test-tmpdir-cleanup — afterEach removes per-test mkdtempSync tmpdir.
/**
 * Unit test for the cross-model-review frontmatter emission in
 * skills/spec-converge/scripts/write-convergence-tag.mjs (Step B §4).
 *
 * Verifies the tag writer:
 *   - writes `cross-model-review: "codex-cli:gpt-5.5"` when passed the available flag,
 *   - writes `cross-model-review: "unavailable"` + a `-reason` when unavailable,
 *   - is idempotent (re-run strips + rewrites the field, like the review-* chain),
 *   - omits the cross-model field entirely when no flag is passed (backwards-compat).
 *
 * Drives the real .mjs script via execFile (no real codex). Paths are absolute,
 * so the script's `path.resolve(ROOT, ...)` resolves to our tmp fixtures.
 */

import { writeReviewedRelatedWork } from '../fixtures/related-work.js';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(
  REPO_ROOT,
  'skills',
  'spec-converge',
  'scripts',
  'write-convergence-tag.mjs',
);

let tmpDir: string;
let specPath: string;
let reportPath: string;

const SPEC_BODY = `---
title: "Test spec"
slug: "test-spec"
author: "test"
---

# Test spec

## Problem statement
A thing.

## Proposed design
Another thing.

## Decision points touched
*(none)*

## Maturation plan

- **test-agent-live:** immediately
- **dev-agent-live:** after one clean soak day
- **fleet:** after operator review
- **graduation criterion:** stated
- **dark-window:** 14d
- **ladder:** monitoring.example
`;

// ELI16 companion must be >= 800 chars or the script refuses to tag.
const ELI16_BODY = 'x'.repeat(900);

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'convtag-test-'));
  specPath = path.join(tmpDir, 'test-spec.md');
  reportPath = path.join(tmpDir, 'test-spec-convergence.md');
  fs.writeFileSync(specPath, SPEC_BODY, 'utf-8');
  // sibling eli16 companion: <basename>.eli16.md
  fs.writeFileSync(path.join(tmpDir, 'test-spec.eli16.md'), ELI16_BODY, 'utf-8');
  writeReviewedRelatedWork(specPath, reportPath);
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function runTag(extraArgs: string[], count = '1'): void {
  execFileSync(
    process.execPath,
    [
      SCRIPT,
      '--spec',
      specPath,
      '--iterations',
      count,
      '--report',
      reportPath,
      ...extraArgs,
    ],
    { encoding: 'utf-8' },
  );
}

describe('write-convergence-tag.mjs cross-model-review field', () => {
  it('writes cross-model-review when passed the available flag', () => {
    runTag(['--cross-model-review', 'codex-cli:gpt-5.5']);
    const out = fs.readFileSync(specPath, 'utf-8');
    expect(out).toMatch(/cross-model-review:\s*"codex-cli:gpt-5\.5"/);
    expect(out).toMatch(/review-convergence:/);
  });

  it('writes cross-model-review: unavailable + a reason', () => {
    runTag([
      '--cross-model-review',
      'unavailable',
      '--cross-model-reason',
      'codex-not-installed',
    ]);
    const out = fs.readFileSync(specPath, 'utf-8');
    expect(out).toMatch(/cross-model-review:\s*"unavailable"/);
    expect(out).toMatch(/cross-model-review-reason:\s*"codex-not-installed"/);
  });

  it('quotes a degraded value containing a colon + parens so YAML stays valid', () => {
    runTag(['--cross-model-review', 'codex-cli:gpt-5.5 (degraded: timeout)']);
    const out = fs.readFileSync(specPath, 'utf-8');
    expect(out).toMatch(/cross-model-review:\s*"codex-cli:gpt-5\.5 \(degraded: timeout\)"/);
  });

  it('is idempotent — a second run rewrites, not duplicates, the field', () => {
    runTag(['--cross-model-review', 'unavailable', '--cross-model-reason', 'codex-not-installed']);
    runTag(['--cross-model-review', 'codex-cli:gpt-5.5']);
    const out = fs.readFileSync(specPath, 'utf-8');
    const occurrences = (out.match(/^cross-model-review:/gm) ?? []).length;
    expect(occurrences).toBe(1);
    expect(out).toMatch(/cross-model-review:\s*"codex-cli:gpt-5\.5"/);
    // the stale reason from the first run must be gone
    expect(out).not.toMatch(/cross-model-review-reason:/);
  });

  it('omits the cross-model field when no flag is passed (backwards-compat)', () => {
    runTag([]);
    const out = fs.readFileSync(specPath, 'utf-8');
    expect(out).not.toMatch(/cross-model-review:/);
    expect(out).toMatch(/review-convergence:/);
  });
});

it('refuses missing evidence or a spec changed after review', () => {
  const pathArgs = [SCRIPT, '--spec', specPath, '--report', reportPath, '--iterations', '1'];
  const valid = fs.readFileSync(specPath, 'utf8');
  fs.writeFileSync(specPath, SPEC_BODY);
  expect(() => execFileSync(process.execPath, pathArgs, { stdio: 'pipe' })).toThrow(/Related work/);
  fs.writeFileSync(specPath, valid + '\nEdited after review\n');
  expect(() => execFileSync(process.execPath, pathArgs, { stdio: 'pipe' })).toThrow(/report needs/);
});

describe('review limit on new tags', () => {
  it.each(['0', '3', '7', '11', '2.5', '1more'])('rejects %s even with a harm recorded', count => {
    fs.appendFileSync(reportPath, '\nFirst-review harm: Saving deletes the original file.\n');
    const before = fs.readFileSync(specPath, 'utf8');
    expect(() => runTag([], count)).toThrow(/Give --iterations once/);
    expect(fs.readFileSync(specPath, 'utf8')).toBe(before);
  });

  it('refuses a duplicate count', () => {
    expect(() => runTag(['--iterations', '1'])).toThrow(/Give --iterations once/);
  });

  it('requires the first review finding before recording a second look', () => {
    fs.appendFileSync(reportPath, '\nFirst-review harm:   \nAnother section.\n');
    const before = fs.readFileSync(specPath, 'utf8');
    expect(() => runTag([], '2')).toThrow(/First-review harm/);
    expect(fs.readFileSync(specPath, 'utf8')).toBe(before);
    fs.appendFileSync(reportPath, 'First-review harm: Saving deletes the original file.\n');
    runTag([], '2');
    expect(fs.readFileSync(specPath, 'utf8')).toContain('review-iterations: 2');
  });
});
