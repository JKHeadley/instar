/**
 * Fixture replay for the offline merged-worktree release report
 * (docs/specs/merged-worktree-release.md → Verification + Maturation plan).
 *
 * Runs the real CLI against controlled snapshots: eligible, recent, stale,
 * mismatched and missing evidence. Also proves the input file stays
 * byte-identical, the run leaves its working directory unchanged (report-only),
 * and a non-ISO evaluation time is refused.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const SCRIPT = path.resolve(__dirname, '../../../scripts/report-merged-worktrees.mjs');
const FIXTURES = path.resolve(__dirname, '../../fixtures/merged-worktrees');
const AT = '2026-12-06T08:00:00Z';
const ALL_HOLD_REASONS = [
  'checkout-generation-unverified', 'evidence-stale-or-unavailable', 'merged-pr-unverified',
  '24-hour-idle-unverified', 'registered-unverified', 'clean-unverified', 'unlocked-unverified',
  'ownerClear-unverified', 'noLiveUse-unverified', 'noDependencies-unverified',
  'noNestedCheckout-unverified',
];

function run(args: string[], cwd?: string) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8', timeout: 20_000 });
}

function report(fixture: string) {
  const result = run([path.join(FIXTURES, `${fixture}.json`), AT]);
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
}

function treeState(dir: string): string[] {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .map((entry) => {
      const full = path.join(entry.parentPath, entry.name);
      const stat = fs.statSync(full);
      const digest = entry.isFile() ? createHash('sha256').update(fs.readFileSync(full)).digest('hex') : 'dir';
      return `${path.relative(dir, full)} ${stat.mode} ${stat.size} ${stat.mtimeMs} ${digest}`;
    })
    .sort();
}

const tmpDirs: string[] = [];
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'report-merged-worktrees.test.ts:cleanup' });
  }
});

describe('report-merged-worktrees fixture replay', () => {
  it('reports an eligible checkout as would-release with no reasons', () => {
    const out = report('eligible');
    expect(out).toMatchObject({ host: 'fixture-host', evaluatedAt: '2026-12-06T08:00:00.000Z', mode: 'report-only' });
    expect(out.worktrees).toEqual([{
      path: '/fixture/eligible', head: '0123456789abcdef0123456789abcdef01234567',
      verdict: 'would-release', reasons: [], archiveNeeded: true,
    }]);
  });

  it('holds a checkout merged less than 24 hours ago', () => {
    const [row] = report('recent').worktrees;
    expect(row.verdict).toBe('hold');
    expect(row.reasons).toEqual(['merge-less-than-24-hours-ago']);
  });

  it('holds a checkout whose evidence has expired', () => {
    const [row] = report('stale').worktrees;
    expect(row.verdict).toBe('hold');
    expect(row.reasons).toEqual(['evidence-stale-or-unavailable']);
  });

  it('holds a checkout whose evidence names a different head', () => {
    const [row] = report('mismatched').worktrees;
    expect(row.verdict).toBe('hold');
    expect(row.reasons).toEqual(['checkout-generation-unverified']);
  });

  it('holds a checkout with no evidence, giving every reason', () => {
    const [row] = report('missing').worktrees;
    expect(row).toEqual({
      path: '/fixture/missing', head: '0123456789abcdef0123456789abcdef01234567',
      verdict: 'hold', reasons: ALL_HOLD_REASONS, archiveNeeded: null,
    });
  });

  it('leaves the input byte-identical and the working directory unchanged', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'merged-worktrees-'));
    tmpDirs.push(dir);
    for (const name of fs.readdirSync(FIXTURES)) {
      fs.copyFileSync(path.join(FIXTURES, name), path.join(dir, name));
    }
    const before = treeState(dir);
    for (const name of fs.readdirSync(dir)) {
      const result = run([name, AT], dir);
      expect(result.status, result.stderr).toBe(0);
      expect(JSON.parse(result.stdout).mode).toBe('report-only');
    }
    expect(treeState(dir)).toEqual(before);
  });

  it('only reads its input: no writes, processes or network in the source', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[0]);
    expect(imports).toEqual(["import { readFileSync } from 'node:fs';"]);
    // The single static import above is the only module access; no dynamic loading or network.
    expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(|\bfetch\s*\(|\bprocess\.binding\b/);
  });

  it.each([
    '2026-12-06', '1796544000000', 'Dec 6 2026', '2026-02-30T00:00:00Z',
    '2026-12-06T08:00:00+00:00', '2026-12-06T24:00:00Z', '2026-12-06T08:00Z',
    '2026-12-06T08:00:00.5Z', '2026-12-06T08:00:00.12Z',
  ])('refuses the non-ISO evaluation time %s', (time) => {
    const result = run([path.join(FIXTURES, 'eligible.json'), time]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim()).toBe('ISO_TIME must be a UTC timestamp such as 2026-12-06T08:00:00Z');
  });

  it('accepts an ISO time with milliseconds', () => {
    const result = run([path.join(FIXTURES, 'eligible.json'), '2026-12-06T08:00:00.000Z']);
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout).evaluatedAt).toBe('2026-12-06T08:00:00.000Z');
  });
});
