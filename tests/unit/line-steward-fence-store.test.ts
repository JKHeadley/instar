/**
 * Unit tests — fence records (spec docs/specs/test-machine-version-self-heal.md A2): two-phase
 * create and lift bound to the config by `fenceSetHash`, boot recovery of a half-written step,
 * the `unknown` posture for an unrecorded disable, the cap, and the lift authorization matrix.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  FenceStore, fenceSetHash, parseClearsWhen, mayLiftFence, sanitizeNote,
  type FenceConfigPort, type FenceRecord,
} from '../../src/localVerify/lineSteward/fenceStore.js';

class MemConfig implements FenceConfigPort {
  peerEnabled: boolean | undefined = true;
  fenceSetHash: string | undefined = undefined;
  writes = 0;
  failNextWrite = false;
  read() { return { peerEnabled: this.peerEnabled, fenceSetHash: this.fenceSetHash }; }
  write(next: { peerEnabled: boolean; fenceSetHash: string | null }) {
    if (this.failNextWrite) { this.failNextWrite = false; throw new Error('disk full'); }
    this.writes++;
    this.peerEnabled = next.peerEnabled;
    this.fenceSetHash = next.fenceSetHash ?? undefined;
  }
}

let tmp: string;
let cfg: MemConfig;
let audit: Array<Record<string, unknown>>;
let unknowns: number;

function store(now = () => Date.parse('2026-11-29T04:00:00Z')): FenceStore {
  return new FenceStore({
    stateDir: tmp, config: cfg, now, maxActiveFences: 3, noteMaxChars: 40, untilHorizonDays: 30,
    audit: (row) => audit.push(row), onUnknown: () => { unknowns++; },
  });
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-fence-'));
  cfg = new MemConfig();
  audit = [];
  unknowns = 0;
});
afterEach(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'lv-fence-test' }); });

const NOW = Date.parse('2026-11-29T04:00:00Z');

describe('FenceStore: create and lift are two-phase and bound to the config', () => {
  it('create writes pending → config (enabled=false + hash) → active, in one config write', () => {
    const s = store();
    const r = s.create({ by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: 'until:2026-11-30T04:00:00.000Z', note: 'M5\nmemory\u0000 check' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.record.state).toBe('active');
    expect(r.record.note).toBe('M5 memory check');
    expect(cfg.writes).toBe(1);
    expect(cfg.peerEnabled).toBe(false);
    expect(cfg.fenceSetHash).toBe(fenceSetHash([r.record]));
    const onDisk = JSON.parse(fs.readFileSync(path.join(tmp, 'state', 'local-verify', 'peer-fences.json'), 'utf-8')) as { records: FenceRecord[] };
    expect(onDisk.records).toHaveLength(1);
    expect(onDisk.records[0].state).toBe('active');
    expect((fs.statSync(path.join(tmp, 'state', 'local-verify', 'peer-fences.json')).mode & 0o777)).toBe(0o600);
    expect(s.posture().unknown).toBe(false);
  });

  it('several concurrent fences are valid at once; the hash covers all of them; the cap refuses the next', () => {
    const s = store();
    const a = s.create({ by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: 'manual' });
    const b = s.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'fingerprint-equals-lead' });
    const c = s.create({ by: 'person', reasonCode: 'memory', clearsWhen: 'manual' });
    expect([a.ok, b.ok, c.ok]).toEqual([true, true, true]);
    expect(s.active()).toHaveLength(3);
    expect(cfg.fenceSetHash).toBe(fenceSetHash(s.active()));
    const d = s.create({ by: 'person', reasonCode: 'other', clearsWhen: 'manual' });
    expect(d).toMatchObject({ ok: false, reason: 'too-many-active' });
    expect(audit.some((row) => row.event === 'peer-fence-refused')).toBe(true);
  });

  it('the same by+reason+clearsWhen already active is returned, not duplicated', () => {
    const s = store();
    const a = s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    const b = s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    expect(b).toMatchObject({ ok: true, alreadyActive: true });
    if (a.ok && b.ok) expect(b.record.id).toBe(a.record.id);
    expect(cfg.writes).toBe(1);
  });

  it('lifting the last record re-enables the peer and clears the hash; lifting one of several keeps enabled=false', () => {
    const s = store();
    const a = s.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'fingerprint-equals-lead' });
    const b = s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    if (!a.ok || !b.ok) throw new Error('setup');
    const l1 = s.lift(a.record.id, { kind: 'steward' }, true, 'line-steward');
    expect(l1).toMatchObject({ ok: true, peerEnabled: false, remainingActive: 1 });
    expect(cfg.peerEnabled).toBe(false);
    expect(cfg.fenceSetHash).toBe(fenceSetHash([b.record]));
    const l2 = s.lift(b.record.id, { kind: 'person', via: 'dashboard-pin' }, false, 'person');
    expect(l2).toMatchObject({ ok: true, peerEnabled: true, remainingActive: 0 });
    expect(cfg.peerEnabled).toBe(true);
    expect(cfg.fenceSetHash).toBeUndefined();
    expect(s.active()).toHaveLength(0);
    expect(audit.filter((row) => row.event === 'peer-fence-archived')).toHaveLength(2);
  });

  it('the authorization matrix: a manual record is lifted only by a person or the alarm session; a checkable one by anyone once it holds', () => {
    const manual = { id: 'f-0000000000000000', by: 'person', reasonCode: 'operator', at: '', clearsWhen: 'manual', state: 'active' } as FenceRecord;
    const checkable = { ...manual, clearsWhen: 'lead-version-equals' } as FenceRecord;
    expect(mayLiftFence({ kind: 'bearer' }, manual, false)).toBe(false);
    expect(mayLiftFence({ kind: 'steward' }, manual, true)).toBe(false);
    expect(mayLiftFence({ kind: 'person', via: 'paired-app' }, manual, false)).toBe(true);
    expect(mayLiftFence({ kind: 'alarm-session', machineId: 'm_x' }, manual, false)).toBe(true);
    expect(mayLiftFence({ kind: 'bearer' }, checkable, true)).toBe(true);
    expect(mayLiftFence({ kind: 'steward' }, checkable, true)).toBe(true);
    expect(mayLiftFence({ kind: 'bearer' }, checkable, false)).toBe(false);
    expect(mayLiftFence({ kind: 'person', via: 'dashboard-pin' }, checkable, false)).toBe(true);
    const s = store();
    const r = s.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'fingerprint-equals-lead' });
    if (!r.ok) throw new Error('setup');
    expect(s.lift(r.record.id, { kind: 'bearer' }, false, 'bearer')).toMatchObject({ ok: false, reason: 'predicate-not-met' });
    const m = s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    if (!m.ok) throw new Error('setup');
    expect(s.lift(m.record.id, { kind: 'steward' }, true, 'line-steward')).toMatchObject({ ok: false, reason: 'forbidden' });
    expect(cfg.peerEnabled).toBe(false);
  });

  it('a config write failure rolls the record back and reports write-failed; nothing is left pending', () => {
    const s = store();
    cfg.failNextWrite = true;
    const r = s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    expect(r).toMatchObject({ ok: false, reason: 'write-failed' });
    expect(s.all()).toHaveLength(0);
    expect(cfg.peerEnabled).toBe(true);
  });

  it('a concurrent config change between the read and the write fails the CAS', () => {
    let s!: FenceStore;
    const racing: FenceConfigPort = {
      read: () => { const v = cfg.read(); return v; },
      write: (n) => cfg.write(n),
    };
    s = new FenceStore({ stateDir: tmp, config: racing, maxActiveFences: 3, noteMaxChars: 40, untilHorizonDays: 30 });
    // Flip the config under the store after its first read (simulated by a read that changes the view once).
    let reads = 0;
    // create() reads the config three times: the posture check, the CAS "before" read and the CAS "after" read.
    racing.read = () => { reads++; if (reads === 3) cfg.peerEnabled = false; return cfg.read(); };
    expect(s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' })).toMatchObject({ ok: false, reason: 'cas-failed' });
    expect(s.all()).toHaveLength(0);
  });
});

describe('FenceStore: unknown posture and boot recovery', () => {
  it('peer.enabled=false with no record, or with a set that does not hash, is unknown and alarmed once', () => {
    cfg.peerEnabled = false;
    const s = store();
    const p1 = s.posture();
    expect(p1.unknown).toBe(true);
    expect(p1.unknownDetail).toContain('no active fence record');
    s.posture();
    expect(unknowns).toBe(1);
    expect(audit.filter((r) => r.event === 'peer-fence-unknown')).toHaveLength(1);
    // A record set whose hash the config does not carry is unknown too.
    cfg.peerEnabled = true;
    const r = store().create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    expect(r.ok).toBe(true);
    cfg.fenceSetHash = 'deadbeef';
    const p2 = store().posture();
    expect(p2.unknown).toBe(true);
    expect(p2.unknownDetail).toContain('does not hash');
  });

  it('a crash after the record write but before the config write: boot recovery rolls the pending record back', () => {
    const file = path.join(tmp, 'state', 'local-verify', 'peer-fences.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const pending: FenceRecord = { id: 'f-aaaaaaaaaaaaaaaa', by: 'person', reasonCode: 'operator', at: new Date(NOW).toISOString(), clearsWhen: 'manual', state: 'pending' };
    fs.writeFileSync(file, JSON.stringify({ version: 1, records: [pending] }));
    cfg.peerEnabled = true;
    const s = store();
    const rec = s.recoverAtBoot();
    expect(rec.rolledBack).toEqual(['f-aaaaaaaaaaaaaaaa']);
    expect(s.all()).toHaveLength(0);
    expect(s.posture().unknown).toBe(false);
  });

  it('a crash after the config write but before the record was marked active: boot recovery completes it', () => {
    const file = path.join(tmp, 'state', 'local-verify', 'peer-fences.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const pending: FenceRecord = { id: 'f-bbbbbbbbbbbbbbbb', by: 'person', reasonCode: 'operator', at: new Date(NOW).toISOString(), clearsWhen: 'manual', state: 'pending' };
    fs.writeFileSync(file, JSON.stringify({ version: 1, records: [pending] }));
    cfg.peerEnabled = false;
    cfg.fenceSetHash = fenceSetHash([{ ...pending, state: 'active' }]);
    const s = store();
    expect(s.recoverAtBoot().completed).toEqual(['f-bbbbbbbbbbbbbbbb']);
    expect(s.active()).toHaveLength(1);
    expect(s.posture().unknown).toBe(false);
  });

  it('a lifting record whose id the config no longer binds is archived at boot', () => {
    const file = path.join(tmp, 'state', 'local-verify', 'peer-fences.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const lifting: FenceRecord = { id: 'f-cccccccccccccccc', by: 'person', reasonCode: 'operator', at: new Date(NOW).toISOString(), clearsWhen: 'manual', state: 'lifting' };
    fs.writeFileSync(file, JSON.stringify({ version: 1, records: [lifting] }));
    cfg.peerEnabled = true;
    const s = store();
    s.recoverAtBoot();
    expect(s.all()).toHaveLength(0);
    expect(audit.some((r) => r.event === 'peer-fence-archived' && r.how === 'boot-recovery')).toBe(true);
  });

  it('a bearer or the steward cannot fence over an unknown disable; a person can', () => {
    cfg.peerEnabled = false;
    const s = store();
    expect(s.posture().unknown).toBe(true);
    expect(s.create({ by: 'bearer', reasonCode: 'other', clearsWhen: 'manual', principal: { kind: 'bearer' } })).toMatchObject({ ok: false, reason: 'unknown-posture' });
    expect(s.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'lead-version-equals', principal: { kind: 'steward' } })).toMatchObject({ ok: false, reason: 'unknown-posture' });
    expect(s.posture().unknown).toBe(true);
    const r = s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual', principal: { kind: 'person', via: 'dashboard-pin' } });
    expect(r.ok).toBe(true);
    expect(s.posture().unknown).toBe(false);
  });

  it('a malformed records file reads as empty and the disable is then unknown', () => {
    const file = path.join(tmp, 'state', 'local-verify', 'peer-fences.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{not json');
    cfg.peerEnabled = false;
    expect(store().posture().unknown).toBe(true);
  });

  it('archiveAllForEnable removes every active record (the PATCH /config enable path) and mintForDirectDisable records a manual fence', () => {
    const s = store();
    s.create({ by: 'person', reasonCode: 'operator', clearsWhen: 'manual' });
    s.create({ by: 'line-steward', reasonCode: 'version-skew', clearsWhen: 'lead-version-equals' });
    expect(s.archiveAllForEnable('person')).toHaveLength(2);
    expect(s.active()).toHaveLength(0);
    cfg.peerEnabled = true; cfg.fenceSetHash = undefined;
    const m = s.mintForDirectDisable();
    expect(m.ok).toBe(true);
    if (m.ok) { expect(m.record.by).toBe('config-patch'); expect(m.record.clearsWhen).toBe('manual'); }
    expect(cfg.peerEnabled).toBe(false);
  });
});

describe('clearsWhen and notes', () => {
  it('until: must parse, be in the future and within the horizon; the value is normalised to ISO', () => {
    expect(parseClearsWhen('manual', { now: NOW, untilHorizonDays: 30 })).toEqual({ ok: true, value: 'manual' });
    expect(parseClearsWhen('until:2026-11-30T04:00:00Z', { now: NOW, untilHorizonDays: 30 })).toEqual({ ok: true, value: 'until:2026-11-30T04:00:00.000Z' });
    expect(parseClearsWhen('until:2026-11-28T04:00:00Z', { now: NOW, untilHorizonDays: 30 })).toEqual({ ok: false, reason: 'until-in-the-past' });
    expect(parseClearsWhen('until:2027-06-01T00:00:00Z', { now: NOW, untilHorizonDays: 30 })).toEqual({ ok: false, reason: 'until-beyond-30-days' });
    expect(parseClearsWhen('until:tomorrow', { now: NOW, untilHorizonDays: 30 })).toEqual({ ok: false, reason: 'until-not-a-time' });
    expect(parseClearsWhen('when-i-say-so', { now: NOW, untilHorizonDays: 30 })).toEqual({ ok: false, reason: 'clears-when-unknown' });
  });

  it('notes are stripped of control characters and newlines and capped', () => {
    expect(sanitizeNote('a\u0007b\r\nc', 200)).toBe('a b c');
    expect(sanitizeNote('x'.repeat(300), 200)).toHaveLength(200);
    expect(sanitizeNote(42, 200)).toBeUndefined();
    expect(sanitizeNote('   ', 200)).toBeUndefined();
  });
});
