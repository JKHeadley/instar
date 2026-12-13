/**
 * Harm: merging the PR that delivers a promise left the promise open, so done
 * work buried what is really owed (triage 2026-12-08: 133 of 968 open were done).
 * A pr-merged promise closes on MERGED only; open/closed-unmerged/unreadable stay open.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Pr = { state: string; mergedAt: string | null } | null;

describe('CommitmentTracker — pr-merged promises', () => {
  let stateDir: string;
  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'commit-pr-merged-'));
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ sessions: { maxSessions: 3 } }));
  });
  afterEach(() => SafeFsExecutor.safeRmSync(stateDir, {
    recursive: true, force: true, operation: 'tests/unit/CommitmentTracker-pr-merged.test.ts',
  }));

  const make = (prs: Record<string, Pr | Error>) => new CommitmentTracker({
    stateDir,
    liveConfig: new LiveConfig(stateDir),
    readPrState: async (ref) => {
      const v = prs[ref];
      if (v instanceof Error) throw v;
      return v ?? null;
    },
  });
  const promise = (t: CommitmentTracker, ref: string) => t.record({
    type: 'one-time-action', verificationMethod: 'pr-merged', verificationPath: ref,
    userRequest: `ship ${ref}`, agentResponse: 'PR open',
  });

  it('delivers on merge with the PR as evidence; keeps open, closed-unmerged and unreadable PRs open', async () => {
    const t = make({
      'o/r#1': { state: 'MERGED', mergedAt: '2026-12-08T10:00:00Z' },
      'o/r#2': { state: 'OPEN', mergedAt: null },
      'o/r#3': { state: 'CLOSED', mergedAt: null },
      'o/r#4': null,
      'o/r#5': new Error('gh timed out'),
    });
    const [merged, open, closed, unknown, failing] = ['o/r#1', 'o/r#2', 'o/r#3', 'o/r#4', 'o/r#5'].map(r => promise(t, r));

    expect(await t.closeMergedPrPromises()).toEqual([merged.id]);
    const done = t.get(merged.id)!;
    expect(done.status).toBe('delivered');
    expect(done.resolution).toContain('o/r#1 merged');
    for (const c of [open, closed, unknown, failing]) expect(t.get(c.id)!.status).toBe('pending');
  });

  it('the synchronous sweep never violates or closes a pr-merged promise', () => {
    const t = make({});
    const c = promise(t, 'o/r#9');
    t.verify();
    expect(t.get(c.id)!.status).toBe('pending');
    expect(t.get(c.id)!.verificationCount).toBe(0);
  });

  it('refuses pr-merged without an owner/repo#N reference', () => {
    const t = make({});
    expect(() => promise(t, '#4204')).toThrow(/verificationMethod must be/);
    expect(() => promise(t, '')).toThrow(/verificationMethod must be/);
  });
});
