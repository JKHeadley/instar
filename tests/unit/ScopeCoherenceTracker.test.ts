/**
 * Unit tests for ScopeCoherenceTracker — implementation depth tracking, per session.
 *
 * Covers (docs/specs/scope-coherence-per-session.md):
 * - Recording implementation actions (Edit, Write, Bash), per session
 * - Scope document detection and depth reduction
 * - Grounding skill reset
 * - Checkpoint trigger logic (threshold, cooldown, session age), read-only
 * - Reset of one session, resetAt-authoritative cooldowns
 * - Query command filtering (the live hook's list is authoritative)
 * - Edge cases (no files, invalid ids, identity unavailable)
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ScopeCoherenceTracker } from '../../src/core/ScopeCoherenceTracker.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';

function createTmpState(): { stateDir: string; state: StateManager } {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-test-'));
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  return { stateDir, state: new StateManager(stateDir) };
}

describe('ScopeCoherenceTracker (per session)', () => {
  let stateDir: string;
  let state: StateManager;
  let now: number;
  let tracker: ScopeCoherenceTracker;
  const A = 'session-A';
  const B = 'session-B';

  beforeEach(() => {
    ({ stateDir, state } = createTmpState());
    now = Date.parse('2026-11-29T12:00:00Z');
    tracker = new ScopeCoherenceTracker(state, undefined, { now: () => now });
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ScopeCoherenceTracker.test.ts:afterEach' });
  });

  const edits = (sid: string, n: number) => {
    for (let i = 0; i < n; i++) tracker.recordAction(sid, 'Edit', { file_path: `src/f${i}.ts` });
  };
  const collectorPath = (sid: string) => path.join(stateDir, 'state', 'scope-coherence', 'local', `${sessionKey(sid)}.json`);
  const checkpointPath = (sid: string) => path.join(stateDir, 'state', 'scope-coherence', 'local', `${sessionKey(sid)}.checkpoint.json`);

  describe('recording actions', () => {
    it('Edit and Write increment depth and set sessionStart at the first counted action', () => {
      tracker.recordAction(A, 'Edit', { file_path: 'src/a.ts' });
      now += 1000;
      tracker.recordAction(A, 'Write', { file_path: 'src/b.ts' });
      const s = tracker.getState(A);
      expect(s.implementationDepth).toBe(2);
      expect(s.sessionStart).toBe('2026-11-29T12:00:00.000Z');
    });

    it('two sessions keep separate depths', () => {
      edits(A, 3);
      edits(B, 1);
      expect(tracker.getState(A).implementationDepth).toBe(3);
      expect(tracker.getState(B).implementationDepth).toBe(1);
    });

    it('Bash counts unless it is a query or short; curl -s and python3 -c now count (hook list is authoritative)', () => {
      tracker.recordAction(A, 'Bash', { command: 'git status' });
      tracker.recordAction(A, 'Bash', { command: 'ls' });
      expect(tracker.getState(A).exists).toBe(false);
      tracker.recordAction(A, 'Bash', { command: 'npm run build --workspace pkg' });
      tracker.recordAction(A, 'Bash', { command: 'curl -s http://localhost:4040/health' });
      tracker.recordAction(A, 'Bash', { command: 'python3 -c "print(1+1)"' });
      expect(tracker.getState(A).implementationDepth).toBe(3);
    });

    it('a scope-doc Read lowers depth by 10 for that session only, and records the doc', () => {
      edits(A, 12);
      edits(B, 12);
      tracker.recordAction(A, 'Read', { file_path: 'docs/specs/MY-SPEC.md' });
      expect(tracker.getState(A).implementationDepth).toBe(2);
      expect(tracker.getState(B).implementationDepth).toBe(12);
      const raw = JSON.parse(fs.readFileSync(collectorPath(A), 'utf-8'));
      expect(raw.sessionDocsRead).toEqual(['docs/specs/MY-SPEC.md']);
    });

    it('a design-document read before any file exists writes nothing', () => {
      tracker.recordAction(A, 'Read', { file_path: 'docs/specs/MY-SPEC.md' });
      expect(fs.existsSync(collectorPath(A))).toBe(false);
    });

    it('a grounding skill resets depth to zero', () => {
      edits(A, 8);
      tracker.recordAction(A, 'Skill', { skill: 'grounding' });
      expect(tracker.getState(A).implementationDepth).toBe(0);
    });

    it('refuses an invalid session id and writes nothing', () => {
      expect(tracker.recordAction('', 'Edit', {})).toEqual({ ok: false, reason: 'invalid-session-id' });
      expect(tracker.recordAction('x'.repeat(1025), 'Edit', {})).toEqual({ ok: false, reason: 'invalid-session-id' });
    });

    it('refuses to write when the identity file is unreadable', () => {
      fs.mkdirSync(path.join(stateDir, 'machine'), { recursive: true });
      fs.writeFileSync(path.join(stateDir, 'machine', 'identity.json'), '{not json');
      expect(tracker.recordAction(A, 'Edit', {})).toEqual({ ok: false, reason: 'identity-unavailable' });
      expect(tracker.resolve().resolver).toBe('identity-unreadable');
    });
  });

  describe('checkpoint evaluation (read-only)', () => {
    it('does not trigger below the threshold', () => {
      edits(A, 19);
      now += 10 * 60_000;
      expect(tracker.shouldTriggerCheckpoint(A)).toMatchObject({ trigger: false, skipReason: 'below_threshold' });
    });

    it('does not trigger within 5 minutes of the first counted action', () => {
      edits(A, 25);
      now += 4 * 60_000;
      expect(tracker.shouldTriggerCheckpoint(A)).toMatchObject({ trigger: false, skipReason: 'session_too_young' });
    });

    it('triggers past threshold and age; evaluating writes nothing', () => {
      edits(A, 25);
      now += 6 * 60_000;
      expect(tracker.shouldTriggerCheckpoint(A).trigger).toBe(true);
      expect(fs.existsSync(checkpointPath(A))).toBe(false);
      expect(tracker.shouldTriggerCheckpoint(A).trigger).toBe(true);
    });

    it('respects a cooldown written by the checkpoint hook, and ignores one older than resetAt', () => {
      edits(A, 25);
      now += 6 * 60_000;
      fs.writeFileSync(checkpointPath(A), JSON.stringify({ lastCheckpointPrompt: new Date(now - 60_000).toISOString(), checkpointsDismissed: 2 }));
      expect(tracker.shouldTriggerCheckpoint(A)).toMatchObject({ trigger: false, skipReason: 'cooldown', dismissals: 2 });

      // A reset interrupted after the collector rename: the old cooldown no longer applies.
      const c = JSON.parse(fs.readFileSync(collectorPath(A), 'utf-8'));
      c.resetAt = new Date(now).toISOString();
      fs.writeFileSync(collectorPath(A), JSON.stringify(c));
      expect(tracker.shouldTriggerCheckpoint(A)).toMatchObject({ trigger: true, dismissals: 0 });
    });

    it('one session\'s cooldown does not silence another', () => {
      edits(A, 25);
      edits(B, 25);
      now += 6 * 60_000;
      fs.writeFileSync(checkpointPath(A), JSON.stringify({ lastCheckpointPrompt: new Date(now).toISOString(), checkpointsDismissed: 1 }));
      expect(tracker.shouldTriggerCheckpoint(A).trigger).toBe(false);
      expect(tracker.shouldTriggerCheckpoint(B).trigger).toBe(true);
    });
  });

  describe('reset', () => {
    it('resets one session and leaves the other', () => {
      edits(A, 5);
      edits(B, 4);
      tracker.reset(A);
      const a = tracker.getState(A);
      expect(a.implementationDepth).toBe(0);
      expect(a.sessionStart).toBeNull();
      expect(a.resetAt).toBe(new Date(now).toISOString());
      expect(a.lastActivity).toBe(new Date(now).toISOString());
      expect(tracker.getState(B).implementationDepth).toBe(4);
    });

    it('a reset of a session with no files creates none', () => {
      expect(tracker.reset(A)).toEqual({ ok: true, reset: { collector: false, checkpoint: false } });
      expect(fs.existsSync(collectorPath(A))).toBe(false);
    });

    it('after a reset only a depth increase sets sessionStart (a plan read does not)', () => {
      edits(A, 3);
      tracker.reset(A);
      now += 60_000;
      tracker.recordAction(A, 'Read', { file_path: 'docs/specs/PLAN.md' });
      expect(tracker.getState(A).sessionStart).toBeNull();
      now += 6 * 60_000;
      tracker.recordAction(A, 'Edit', { file_path: 'src/x.ts' });
      expect(tracker.getState(A).sessionStart).toBe(new Date(now).toISOString());
    });
  });

  describe('scope document detection', () => {
    it.each([
      ['docs/guide.md', true],
      ['specs/x.ts', true],
      ['src/MY-SPEC.ts', true],
      ['ROADMAP.md', true],
      ['src/index.ts', false],
      ['', false],
    ])('%s -> %s', (p, expected) => {
      expect(tracker.isScopeDocument(p)).toBe(expected);
    });
  });
});
