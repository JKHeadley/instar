import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { GraphOwnerRecreatePrepJournalStore, PrepFenced, isComplete, type PrepOp, type PrepPorts } from '../../src/core/GraphOwnerRecreatePrepJournal.js';

/** A small in-memory world: which sources exist, which backups verify, which configs read back. */
function world() {
  const sources = new Set<string>(), backups = new Set<string>(), configs = new Map<string, Record<string, unknown>>();
  /** Sources holding NEW data since their step (the machine started on the new config). */
  const fresh = new Set<string>(), asideFresh: string[] = [];
  const keyOf = (op: PrepOp) => op.kind === 'move-folder' ? op.source : op.kind === 'remove-secret' ? `secret:${op.secretKey}` : op.file;
  const ports: PrepPorts = {
    backupVerifies: (op) => op.kind !== 'write-config' && backups.has(op.backup),
    sourcePresent: (op) => sources.has(keyOf(op)),
    configReadsBack: (file, expected) => JSON.stringify(configs.get(file) ?? null) === JSON.stringify(expected),
    finishForward: (op) => { sources.delete(keyOf(op)); },
    reverse: (op) => { if (op.kind !== 'write-config' && backups.has(op.backup)) sources.add(keyOf(op)); }, // restore from backup, never delete it
    sourceMatchesBackup: (op) => fresh.has(keyOf(op)) === false && op.kind === 'remove-secret',
    setAsideFresh: (op, suffix) => { asideFresh.push(`${keyOf(op)}:${suffix}`); fresh.delete(keyOf(op)); sources.delete(keyOf(op)); },
  };
  return { sources, backups, configs, ports, fresh, asideFresh };
}

describe('graph-owner-groups-recreate preparation journal', () => {
  let stateDir: string;
  beforeEach(() => { stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recreate-prep-')); });
  const store = () => new GraphOwnerRecreatePrepJournalStore(stateDir);

  it('completion is per operation: a verified backup alone does not complete a secret removal', () => {
    const w = world(), op: PrepOp = { kind: 'remove-secret', secretKey: 'conversation_graph_owner_control', backup: '/b/s1' };
    w.sources.add('secret:conversation_graph_owner_control'); w.backups.add('/b/s1');
    expect(isComplete(op, w.ports)).toBe(false); // backup verifies, entry still present
    w.sources.delete('secret:conversation_graph_owner_control');
    expect(isComplete(op, w.ports)).toBe(true);
  });

  it('write-ahead: complete() refuses until the completion rule holds', () => {
    const w = world(), s = store(); s.create('run-1'); const t = s.takeLease('prep');
    const op: PrepOp = { kind: 'move-folder', source: '/g', backup: '/kept/g' };
    w.sources.add('/g');
    const seq = s.intent(t, op);
    expect(() => s.complete(t, seq, w.ports)).toThrow('graph-owner-recreate-prep-incomplete');
    w.backups.add('/kept/g'); w.sources.delete('/g');
    s.complete(t, seq, w.ports);
    expect(s.read()!.entries[0].state).toBe('complete');
  });

  it('crash between a secret export and its removal: reconcile finishes forward, never deletes the verified backup', () => {
    const w = world(), s = store(); s.create('run-1'); const t = s.takeLease('prep');
    const op: PrepOp = { kind: 'remove-secret', secretKey: 'k', backup: '/b/k' };
    w.sources.add('secret:k');
    s.intent(t, op);
    w.backups.add('/b/k'); // export done, then the crash, before removal
    const decision = s.reconcile(w.ports);
    expect(decision?.outcome).toBe('consistent');
    expect(w.backups.has('/b/k')).toBe(true);
    expect(w.sources.has('secret:k')).toBe(false);
    expect(s.read()!.entries[0].state).toBe('complete');
  });

  it('crash before the backup exists: reconcile reverses and records that an undo is required', () => {
    const w = world(), s = store(); s.create('run-1'); const t = s.takeLease('prep');
    w.sources.add('/g');
    s.intent(t, { kind: 'move-folder', source: '/g', backup: '/kept/g' });
    const decision = s.reconcile(w.ports);
    expect(decision?.outcome).toBe('undo-required');
    expect(w.sources.has('/g')).toBe(true);
    expect(s.read()!.entries[0].state).toBe('reversed');
  });

  // Named test (Chief of Staff 17579ee9; the PR's independent reviewer checks this one specifically).
  it('stay-down expiry with a paused preparation worker that later resumes: its mutations are refused by the fencing token, and the restart decision is persisted first', () => {
    const w = world(), s = store(); s.create('run-1');
    const workerToken = s.takeLease('prep');
    w.sources.add('/g'); w.sources.add('secret:k');
    // The worker finished one move, then paused before its next one.
    s.perform(workerToken, { kind: 'move-folder', source: '/g', backup: '/kept/g' }, w.ports, () => { w.sources.delete('/g'); w.backups.add('/kept/g'); });
    // The stay-down marker expires: the lifeline takes the lease and undoes every journaled step before any start.
    const recovery = s.takeLease('recovery');
    s.undoAll(recovery, w.ports);
    const after = s.read()!;
    expect(after.owner).toBe('recovery');
    expect(after.phase).toBe('undone');        // the restart decision, persisted before the server starts
    expect(w.sources.has('/g')).toBe(true);    // restored
    // The paused worker wakes and continues: the ACTUAL mutation never runs, and nothing is journaled.
    let moved = false;
    expect(() => s.perform(workerToken, { kind: 'remove-secret', secretKey: 'k', backup: '/b/k' }, w.ports, () => { moved = true; })).toThrow(PrepFenced);
    expect(moved).toBe(false);
    expect(w.sources.has('secret:k')).toBe(true);
    expect(() => s.setPhase(workerToken, 'configured')).toThrow(PrepFenced);
    expect(s.read()!.entries).toHaveLength(1);
  });

  it('a worker paused INSIDE a step holds the lock: recovery cannot take over (the server stays down), and a dead holder\'s lock is cleared', () => {
    const s = store(); s.create('run-1');
    const lock = path.join(stateDir, 'state', 'graph-owner-recreate', 'prep.lock');
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); // a live holder
    expect(() => s.takeLease('recovery')).toThrow('graph-owner-recreate-prep-busy');
    fs.writeFileSync(lock, JSON.stringify({ pid: 2 ** 22 + 12345, at: new Date().toISOString() })); // a holder that is gone
    expect(s.takeLease('recovery')).toBeGreaterThan(1);
  });

  it('undo restores a step even when a fenced worker\'s entry was left "reversed" with its source missing', () => {
    const w = world(), s = store(); s.create('run-1'); const t = s.takeLease('prep');
    w.sources.add('/g');
    s.perform(t, { kind: 'move-folder', source: '/g', backup: '/kept/g' }, w.ports, () => { w.sources.delete('/g'); w.backups.add('/kept/g'); });
    const j = s.read()!; j.entries[0].state = 'reversed'; fs.writeFileSync(path.join(stateDir, 'state', 'graph-owner-recreate', 'prep.json'), JSON.stringify(j));
    s.undoAll(s.takeLease('recovery'), w.ports);
    expect(w.sources.has('/g')).toBe(true);
  });

  it('after a machine started on the new config, undo refuses; only a rollback sets the fresh data aside first, never deleting it', () => {
    const w = world(), s = store(); s.create('run-1'); const t = s.takeLease('prep');
    w.sources.add('/g');
    s.perform(t, { kind: 'move-folder', source: '/g', backup: '/kept/g' }, w.ports, () => { w.sources.delete('/g'); w.backups.add('/kept/g'); });
    w.sources.add('/g'); w.fresh.add('/g'); // the started server wrote a fresh folder
    expect(() => s.undoAll(s.takeLease('recovery'), w.ports)).toThrow('graph-owner-recreate-undo-after-start');
    s.undoAll(s.takeLease('recovery'), w.ports, { rollback: true });
    expect(w.asideFresh).toEqual([expect.stringMatching(/^\/g:fresh-\d+$/)]);
    expect(w.sources.has('/g')).toBe(true);
    expect(s.read()!.phase).toBe('undone');
  });

  it('undo after a start refuses as a whole: no step is restored before the refusal', () => {
    const w = world(), s = store(); s.create('run-1'); const t = s.takeLease('prep');
    w.sources.add('/g'); w.sources.add('secret:k');
    s.perform(t, { kind: 'move-folder', source: '/g', backup: '/kept/g' }, w.ports, () => { w.sources.delete('/g'); w.backups.add('/kept/g'); });
    s.perform(t, { kind: 'remove-secret', secretKey: 'k', backup: '/b/k' }, w.ports, () => { w.backups.add('/b/k'); w.sources.delete('secret:k'); });
    w.sources.add('/g'); w.fresh.add('/g'); // the started server wrote a fresh folder; the secret was never recreated
    expect(() => s.undoAll(s.takeLease('recovery'), w.ports)).toThrow('graph-owner-recreate-undo-after-start');
    expect(w.sources.has('secret:k')).toBe(false); // the newer step was NOT restored first
    expect(s.read()!.phase).not.toBe('undone');
  });

  it('reconcile never deletes a folder whose source reappeared beside its backup (new data): it asks for an undo', () => {
    const w = world(), s = store(); s.create('run-1'); const t = s.takeLease('prep');
    w.sources.add('/g'); w.backups.add('/kept/g');
    s.intent(t, { kind: 'move-folder', source: '/g', backup: '/kept/g' });
    const removed: string[] = []; const ports = { ...w.ports, finishForward: (op: PrepOp) => { removed.push(op.kind); } };
    expect(s.reconcile(ports)?.outcome).toBe('undo-required');
    expect(removed).toEqual([]);
    expect(w.sources.has('/g')).toBe(true);
  });

  it('a second journal for the same machine is refused', () => {
    const s = store(); s.create('run-1');
    expect(() => s.create('run-2')).toThrow('graph-owner-recreate-prep-exists');
  });
});
