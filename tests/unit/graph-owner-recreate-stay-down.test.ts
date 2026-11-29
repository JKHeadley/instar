import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { readStayDown, writeStayDown, clearStayDown, expiredStayDownAction, memberReadyForGenesis, prepStatusOf, writeCreatorDecision, CREATOR_DECISION_WINDOW_MS, ATTENTION_FILE, STAY_DOWN_FILE, STAY_DOWN_MAX_MS } from '../../src/core/GraphOwnerRecreateStayDown.js';
import { GraphOwnerRecreatePrepJournalStore } from '../../src/core/GraphOwnerRecreatePrepJournal.js';

describe('graph-owner-groups-recreate stay-down marker', () => {
  let stateDir: string;
  const now = 1_800_000_000_000;
  beforeEach(() => { stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stay-down-')); });
  const journal = (phase: 'proposed' | 'set-aside') => { const s = new GraphOwnerRecreatePrepJournalStore(stateDir); s.create('run-1'); const t = s.takeLease('prep'); s.setPhase(t, phase); };
  const write = (m: unknown) => { fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true }); fs.writeFileSync(path.join(stateDir, STAY_DOWN_FILE), JSON.stringify(m)); };

  it('no marker: none', () => { expect(readStayDown(stateDir, now)).toEqual({ state: 'none' }); });
  it('a valid marker for the run in set-aside: active, then expired after its time', () => {
    journal('set-aside'); writeStayDown(stateDir, 'run-1', now);
    expect(readStayDown(stateDir, now + 1000)).toMatchObject({ state: 'active', runId: 'run-1' });
    expect(readStayDown(stateDir, now + STAY_DOWN_MAX_MS + 1)).toEqual({ state: 'expired', runId: 'run-1', expiresAt: now + STAY_DOWN_MAX_MS });
  });
  it.each([
    ['malformed', { v: 1, runId: 'run-1' }, 'marker-malformed'],
    ['expiry too far out', { v: 1, runId: 'run-1', setAt: now, expiresAt: now + STAY_DOWN_MAX_MS + 60_000 }, 'marker-expiry-too-far'],
    ['naming another run', { v: 1, runId: 'run-2', setAt: now, expiresAt: now + 60_000 }, 'no-matching-set-aside-run'],
  ])('a marker %s is ignored', (_label, marker, reason) => {
    journal('set-aside'); write(marker);
    expect(readStayDown(stateDir, now)).toEqual({ state: 'ignored', reason });
  });
  it('a marker while the run is not in set-aside is ignored', () => {
    journal('proposed'); writeStayDown(stateDir, 'run-1', now);
    expect(readStayDown(stateDir, now)).toEqual({ state: 'ignored', reason: 'no-matching-set-aside-run' });
  });
  it('clear removes it', () => {
    journal('set-aside'); writeStayDown(stateDir, 'run-1', now); clearStayDown(stateDir);
    expect(readStayDown(stateDir, now)).toEqual({ state: 'none' });
  });

  // Chief of Staff ruling 1c28b2cd: a member never decides alone; the creator decides within 10 minutes, default undo.
  it('after expiry: hold with an agents-only note until the creator decides; the decision wins; no decision in 10 minutes means undo', () => {
    const sd = { runId: 'run-1', expiresAt: now };
    expect(expiredStayDownAction(stateDir, sd, now + 60_000)).toBe('hold');
    const note = JSON.parse(fs.readFileSync(path.join(stateDir, ATTENTION_FILE), 'utf8'));
    expect(note).toMatchObject({ audience: 'agents', reason: 'stay-down-expired-awaiting-creator-decision', runId: 'run-1' });
    expect(expiredStayDownAction(stateDir, sd, now + CREATOR_DECISION_WINDOW_MS - 1)).toBe('hold');
    expect(expiredStayDownAction(stateDir, sd, now + CREATOR_DECISION_WINDOW_MS)).toBe('undo-default');
    writeCreatorDecision(stateDir, 'run-1', 'forward');
    expect(expiredStayDownAction(stateDir, sd, now + CREATOR_DECISION_WINDOW_MS + 5)).toBe('forward');
    writeCreatorDecision(stateDir, 'run-1', 'undo');
    expect(expiredStayDownAction(stateDir, sd, now + 60_000)).toBe('undo');
    // a decision recorded for another run is not this run's decision
    writeCreatorDecision(stateDir, 'run-other', 'forward');
    expect(expiredStayDownAction(stateDir, sd, now + 60_000)).toBe('hold');
    expect(CREATOR_DECISION_WINDOW_MS).toBe(10 * 60_000);
  });

  it('a member is ready for genesis only for this run, configured, decided forward, and not undone', () => {
    const ok = { runId: 'run-1', phase: 'configured', decision: 'forward', undone: false };
    expect(memberReadyForGenesis(ok, 'run-1')).toBe(true);
    for (const bad of [{ ...ok, runId: 'run-2' }, { ...ok, phase: 'set-aside' }, { ...ok, decision: null }, { ...ok, decision: 'undo' }, { ...ok, undone: true }, null])
      expect(memberReadyForGenesis(bad, 'run-1')).toBe(false);
  });
  it('reports this machine\'s preparation state', () => {
    journal('set-aside');
    expect(prepStatusOf(stateDir)).toEqual({ runId: 'run-1', phase: 'set-aside', decision: null, undone: false });
    writeCreatorDecision(stateDir, 'run-1', 'forward');
    expect(prepStatusOf(stateDir).decision).toBe('forward');
  });
});
