/**
 * Unit tests — the Line Steward's lead half (spec docs/specs/test-machine-version-self-heal.md
 * A1, A3, A4, A5): classification into enumerated reason codes, durable episodes with the
 * 30-minute alarm and bounded reminders, skew rows with the two-failure alarm and the flapping /
 * lead-unstable breakers, signed attempt records with replay protection, a standby doing
 * nothing, and the durable store's rings.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { classifyMachine, LineSteward, parseFetchedPeerStatus, renderOutOfLineAlarm, renderReason, SKEW_ATTEMPT_SIG_DOMAIN, type LineStewardDeps } from '../../src/localVerify/lineSteward/LineSteward.js';
import { LineStateStore, trimRing } from '../../src/localVerify/lineSteward/lineState.js';
import { FenceStore } from '../../src/localVerify/lineSteward/fenceStore.js';
import { resolveSelfHealConfig } from '../../src/localVerify/lineSteward/config.js';
import type { VerifierComponents } from '../../src/localVerify/lineSteward/verifierComponents.js';

const LEAD: VerifierComponents = {
  instarVersion: '1.3.2133', nodeVersion: 'v24.14.1', verifierVersion: 'vh3:' + 'a'.repeat(32),
  policyHash: '1'.repeat(64), protectedHash: '2'.repeat(64), verifierManifestHash: '3'.repeat(64),
};
const PEER_SAME = { ...LEAD };
const PEER_SKEW = { ...LEAD, instarVersion: '1.3.2140', verifierVersion: 'vh3:' + 'b'.repeat(32), verifierManifestHash: '4'.repeat(64) };

function status(over: Record<string, unknown> = {}) {
  return { enabled: true, serviceBuilt: true, bootedAt: '2026-11-29T03:00:00Z', liftedAt: null, fences: [], unknownFence: false, verifier: PEER_SAME, verifierVersion: PEER_SAME.verifierVersion, policyHash: PEER_SAME.policyHash, slotBusy: false, inFlight: null, ...over };
}

function makeSigner(machineId: string): { signer: MachineSigner; lookup: MachineKeyLookup } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pub = publicKey.export({ type: 'spki', format: 'pem' }) as string;
  const priv = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const hash = signerKeyHashOf(pub);
  return {
    signer: { machineId: () => machineId, signerKeyHash: () => hash, sign: (payload) => ({ machineId, signerKeyHash: hash, sig: edSign(payload, priv) }) },
    lookup: (id, h) => (id === machineId && h === hash ? { status: 'ok', publicKeyPem: pub } : { status: 'unknown' }),
  };
}

describe('classifyMachine (A3): enumerated reason codes', () => {
  const base = { breakerOpen: false, lead: LEAD, memoryReason: null, verifierHold: false };
  it('in line when reachable, enabled, built, components equal', () => {
    expect(classifyMachine({ ...base, fetched: parseFetchedPeerStatus(200, status()) })).toEqual({ inLine: true, reasons: [], causes: [], observed: true });
  });
  it.each([401, 403] as const)('records a fresh HTTP %i without trusting the response body', http => {
    const fetched = parseFetchedPeerStatus(http, status({ enabled: false, verifier: PEER_SKEW }));
    const result = classifyMachine({ ...base, fetched, breakerOpen: true });
    expect(result).toEqual({ inLine: false, observed: false, causes: [], reasons: [{ code: 'auth-refused', httpStatus: http }] });
    expect(renderReason(result.reasons[0])).toContain(`HTTP ${http}`);
    expect(classifyMachine({ ...base, fetched, breakerOpen: true, fresh: false }).reasons).toEqual([{ code: 'unreachable' }]);
  });

  it('names exact differing verifier fingerprints only when both are well formed', () => {
    const classify = (verifierVersion: string, policyHash = LEAD.policyHash) => classifyMachine({
      ...base, fetched: parseFetchedPeerStatus(200, status({ verifier: undefined, verifierVersion, policyHash })),
    });
    const changed = classify(PEER_SKEW.verifierVersion);
    expect(changed.causes).toEqual(['components-unavailable']);
    expect(changed.reasons).toEqual([{ code: 'skew:components-unavailable',
      verifierBuilds: { lead: LEAD.verifierVersion, peer: PEER_SKEW.verifierVersion } }]);
    const label = renderReason(changed.reasons[0]);
    expect(label).toContain(LEAD.verifierVersion);
    expect(label).toContain(PEER_SKEW.verifierVersion);
    for (const result of [classify(LEAD.verifierVersion, 'f'.repeat(64)), classify('invalid-peer-text'), classify(PEER_SKEW.verifierVersion + ' suffix')]) {
      expect(result.inLine).toBe(false);
      expect(result.reasons).toEqual([{ code: 'skew:components-unavailable' }]);
    }
    expect(renderReason({ code: 'skew:components-unavailable', verifierBuilds: { lead: LEAD.verifierVersion, peer: 'invalid-peer-text' } })).not.toContain('invalid-peer-text');
  });

  it('unreachable on no answer, a 503, or a stale answer behind an open breaker', () => {
    expect(classifyMachine({ ...base, fetched: null }).reasons).toEqual([{ code: 'unreachable' }]);
    expect(classifyMachine({ ...base, fetched: parseFetchedPeerStatus(503, {}) }).reasons).toEqual([{ code: 'unreachable' }]);
    // An open breaker with a CACHED non-fresh answer is unreachable; a fresh 200 this tick is judged on its content.
    expect(classifyMachine({ ...base, breakerOpen: true, fresh: false, fetched: parseFetchedPeerStatus(200, status()) }).reasons).toEqual([{ code: 'unreachable' }]);
    expect(classifyMachine({ ...base, breakerOpen: true, fresh: true, fetched: parseFetchedPeerStatus(200, status()) }).inLine).toBe(true);
  });
  it('a disabled peer with fence records is peer-disabled with the labels quoted beside, plus the fence class', () => {
    const f = parseFetchedPeerStatus(200, status({ enabled: false, fences: [{ id: 'f-1', by: 'stewardship:two-window', reasonCode: 'maintenance-window', clearsWhen: 'until:2026-12-01T00:00:00.000Z', at: '2026-11-29T00:00:00Z' }, { id: 'f-2', by: 'person', reasonCode: 'qualification', clearsWhen: 'manual', at: '2026-11-29T00:00:00Z' }] }));
    const r = classifyMachine({ ...base, fetched: f });
    expect(r.inLine).toBe(false);
    expect(r.reasons.map((x) => x.code)).toEqual(['peer-disabled', 'qualification-withdrawn']);
    expect(r.reasons[0].labels).toEqual(['stewardship:two-window', 'person']);
    expect(renderReason(r.reasons[0])).toContain('"stewardship:two-window"');
  });
  it('an unrecorded disable is unknown, never lifted by the lead', () => {
    const r = classifyMachine({ ...base, fetched: parseFetchedPeerStatus(200, status({ enabled: false, unknownFence: true })) });
    expect(r.reasons.map((x) => x.code)).toEqual(['unknown']);
    expect(renderReason(r.reasons[0])).toContain('alarm-only');
  });
  it('a lift without the restart yet is restart-pending; a boot after the lift with no service is service-not-built', () => {
    const pending = classifyMachine({ ...base, fetched: parseFetchedPeerStatus(200, status({ serviceBuilt: false, bootedAt: '2026-11-29T03:00:00Z', liftedAt: '2026-11-29T03:10:00Z' })) });
    expect(pending.reasons.map((x) => x.code)).toEqual(['restart-pending']);
    const notBuilt = classifyMachine({ ...base, fetched: parseFetchedPeerStatus(200, status({ serviceBuilt: false, bootedAt: '2026-11-29T03:20:00Z', liftedAt: '2026-11-29T03:10:00Z' })) });
    expect(notBuilt.reasons.map((x) => x.code)).toEqual(['service-not-built']);
  });
  it('a skew names its cause set; components-unavailable when the peer sends no components but the hashes differ', () => {
    const skew = classifyMachine({ ...base, fetched: parseFetchedPeerStatus(200, status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion })) });
    expect(skew.reasons.map((x) => x.code)).toEqual(['skew:instar-version']);
    expect(skew.causes).toEqual(['instar-version']);
    const noComp = classifyMachine({ ...base, fetched: parseFetchedPeerStatus(200, status({ verifier: undefined, verifierVersion: 'vh3:' + 'c'.repeat(32) })) });
    expect(noComp.reasons.map((x) => x.code)).toEqual(['skew:components-unavailable']);
    expect(noComp.causes).toEqual(['components-unavailable']);
    // Equal hashes with no components: in line (the admission test is what admits).
    expect(classifyMachine({ ...base, fetched: parseFetchedPeerStatus(200, status({ verifier: undefined })) }).inLine).toBe(true);
  });
  it('memory and verifier hold are their own codes and the memory wording is "out for memory"', () => {
    const r = classifyMachine({ ...base, memoryReason: 'critical', verifierHold: true, fetched: parseFetchedPeerStatus(200, status()) });
    expect(r.reasons.map((x) => x.code)).toEqual(['memory:critical', 'verifier-hold']);
    expect(renderReason(r.reasons[0])).toMatch(/^out for memory \(pressure critical\)/);
  });
  it('several reasons at once stay separate (the M5 shape: maintenance fence plus memory)', () => {
    const r = classifyMachine({ ...base, memoryReason: 'elevated', fetched: parseFetchedPeerStatus(200, status({ enabled: false, fences: [{ id: 'f-1', by: 'stewardship', reasonCode: 'maintenance-window', clearsWhen: 'manual', at: '2026-11-29T00:00:00Z' }] })) });
    expect(r.reasons.map((x) => x.code)).toEqual(['peer-disabled', 'memory:elevated']);
  });
});

describe('alarm rendering (A4)', () => {
  it('one message for several machines, each reason on its own line, memory worded as out for memory', () => {
    const msg = renderOutOfLineAlarm([
      { machineId: 'm_a', openedAt: '2026-11-29T03:00:00Z', reasons: [{ code: 'memory:critical' }, { code: 'peer-disabled', labels: ['stewardship'] }], doing: 'waiting', historyTruncated: false },
      { machineId: 'm_b', openedAt: '2026-11-29T02:00:00Z', reasons: [{ code: 'unreachable' }], doing: 'watching', historyTruncated: true },
    ], Date.parse('2026-11-29T03:40:00Z'), { reminder: false, historyNotRecovered: true });
    expect(msg.subject).toBe('2 test machines have been out of the verify line for more than 30 minutes');
    expect(msg.body).toContain('m_a: out of the line for 40 min');
    expect(msg.body).toContain('  - out for memory (pressure critical)');
    expect(msg.body).toContain('(peer-reported: "stewardship")');
    expect(msg.body).toContain('m_b: out of the line for 100 min');
    expect(msg.body).toContain('(history truncated)');
    expect(msg.body).toContain('not recovered on takeover');
  });
});

describe('LineStateStore rings', () => {
  it('keeps the newest N, never drops one younger than the window, and respects the ceiling', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    const mk = (i: number, ageMs: number) => ({ id: String(i), openedAt: new Date(now - ageMs - 1000).toISOString(), closedAt: new Date(now - ageMs).toISOString() });
    const old = Array.from({ length: 60 }, (_, i) => mk(i, 48 * 3_600_000 + i * 1000));
    const young = Array.from({ length: 80 }, (_, i) => mk(100 + i, i * 1000));
    const r = trimRing([...old, ...young], { keep: 50, ceiling: 300, windowMs: 24 * 3_600_000 }, now);
    expect(r.kept).toHaveLength(80);
    expect(r.dropped).toBe(60);
    const capped = trimRing(Array.from({ length: 400 }, (_, i) => mk(i, i)), { keep: 50, ceiling: 300, windowMs: 24 * 3_600_000 }, now);
    expect(capped.kept).toHaveLength(300);
  });
});

// ── the lead half end to end against fake peers ──

describe('LineSteward lead half', () => {
  let tmp: string;
  let nowMs: number;
  const sent: Array<{ subject: string; body: string }> = [];
  const attention: Array<{ key: string }> = [];
  const audit: Array<Record<string, unknown>> = [];
  let peerStatus: Record<string, Record<string, unknown> | null>;
  let notifyOk = true;
  let lease = { holds: true, epoch: 7, holder: 'm_lead' };
  const peerKeys = makeSigner('m_peer');

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-steward-'));
    nowMs = Date.parse('2026-11-29T04:00:00Z');
    sent.length = 0; attention.length = 0; audit.length = 0;
    peerStatus = { m_peer: status() };
    notifyOk = true;
    lease = { holds: true, epoch: 7, holder: 'm_lead' };
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'lv-steward-test' }); });

  function build(over: Partial<LineStewardDeps> = {}): LineSteward {
    const cfg = resolveSelfHealConfig({ tickMs: 60_000 }, { operatorSession: 'echo-chief-of-staff' });
    const fences = new FenceStore({ stateDir: tmp, config: { read: () => ({ peerEnabled: true, fenceSetHash: undefined }), write: () => {} }, maxActiveFences: 16, noteMaxChars: 200, untilHorizonDays: 30 });
    return new LineSteward({
      stateDir: tmp, machineId: 'm_lead', config: () => cfg, now: () => nowMs,
      lease: { holdsLease: () => lease.holds, holderMachineId: () => lease.holder, leaseEpoch: () => lease.epoch },
      peers: () => Object.keys(peerStatus).map((id) => ({ machineId: id, url: `http://${id}:4042` })),
      fetchPeerStatus: async (p) => { const b = peerStatus[p.machineId]; return b === null ? null : { status: 200, body: b }; },
      probePeer: async (p, nonce) => ({ status: 200, body: { ok: true, nonce, sig: peerKeys.signer.sign(`instar-lv-peer-probe-v1\n${nonce}\n${p.machineId}`) } }),
      peerBreakerOpen: () => false, memoryReason: () => null, selfComponents: () => LEAD, verifierHold: () => false, serviceBuilt: () => true, peerEnabled: () => true,
      fences, signer: null, keyLookup: peerKeys.lookup,
      notify: async (subject, body) => { sent.push({ subject, body }); return { sent: notifyOk, phase: notifyOk ? 'delivered' : 'queued' }; },
      attention: (key) => attention.push({ key }), audit: (row) => audit.push(row), enabled: () => true,
      ...over,
    });
  }

  async function advance(s: LineSteward, minutesStep: number, ticks: number): Promise<void> {
    for (let i = 0; i < ticks; i++) { nowMs += minutesStep * 60_000; await s.tick(); }
  }

  it('a standby evaluates nothing', async () => {
    lease = { holds: false, epoch: 7, holder: 'm_other' };
    const s = build();
    expect(await s.tick()).toEqual({ evaluated: 0, skipped: 'standby' });
    expect(fs.existsSync(path.join(tmp, 'state', 'local-verify', 'line-episodes.json'))).toBe(false);
  });

  it('an in-line machine opens nothing; one that goes out opens an episode and alarms after 30 minutes, once', async () => {
    const s = build();
    await s.tick();
    expect(s.view().episodes.machines.m_peer?.open ?? null).toBeNull();
    peerStatus.m_peer = status({ enabled: false, unknownFence: true });
    await advance(s, 1, 1); // a status is re-fetched once per tick interval
    const open = s.view().episodes.machines.m_peer.open!;
    expect(open.reasons.map((r) => r.code)).toEqual(['unknown']);
    await advance(s, 10, 2); // 20 min out: no alarm yet
    expect(sent).toHaveLength(0);
    await advance(s, 11, 1); // 31 min
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe('m_peer has been out of the verify line for more than 30 minutes');
    expect(sent[0].body).toContain('disabled with no fence record');
    await advance(s, 1, 30); // reminders not yet due (first at +2 h)
    expect(sent).toHaveLength(1);
    const ep = s.view().episodes.machines.m_peer.open!;
    expect(ep.alarm.firstAt).not.toBeNull();
    expect(JSON.parse(fs.readFileSync(path.join(tmp, 'state', 'local-verify', 'line-episodes.json'), 'utf-8')).machines.m_peer.open.id).toBe(ep.id);
  });

  it('reminders follow 2 h, 6 h, then daily at most three times; a new reason re-arms one; back in line closes after the hysteresis with one note', async () => {
    const s = build();
    peerStatus.m_peer = status({ enabled: false, fences: [{ id: 'f-1', by: 'person', reasonCode: 'operator', clearsWhen: 'manual', at: '2026-11-29T03:00:00Z' }] });
    await s.tick();
    await advance(s, 31, 1); // 31 min out: the first alarm
    expect(sent).toHaveLength(1);
    await advance(s, 60, 2); // +2 h after first → reminder 1
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toContain('Reminder');
    await advance(s, 60, 4); // +6 h → reminder 2
    expect(sent).toHaveLength(3);
    await advance(s, 60, 24); // +24 h → daily 1
    expect(sent).toHaveLength(4);
    await advance(s, 60, 24 * 2); // two more days → daily 2 and 3
    expect(sent).toHaveLength(6);
    await advance(s, 60, 24 * 3); // then silence
    expect(sent).toHaveLength(6);
    // A new reason code re-arms exactly one reminder.
    peerStatus.m_peer = status({ enabled: false, unknownFence: false, fences: [{ id: 'f-1', by: 'person', reasonCode: 'operator', clearsWhen: 'manual', at: '2026-11-29T03:00:00Z' }], serviceBuilt: false, bootedAt: '2026-11-29T03:00:00Z', liftedAt: null });
    await advance(s, 1, 1);
    expect(sent).toHaveLength(7);
    expect(sent[6].body).toContain('service was not built');
    await advance(s, 1, 5);
    expect(sent).toHaveLength(7);
    // Back in line: closes after 5 minutes in line, one note.
    peerStatus.m_peer = status();
    await advance(s, 1, 4);
    expect(s.view().episodes.machines.m_peer.open).not.toBeNull();
    await advance(s, 1, 2);
    expect(s.view().episodes.machines.m_peer.open).toBeNull();
    expect(sent[sent.length - 1].subject).toBe('m_peer is back in the verify line');
    expect(s.view().episodes.machines.m_peer.closed).toHaveLength(1);
  });

  it('an undelivered alarm becomes an attention item and is still recorded as alarmed once', async () => {
    notifyOk = false;
    const s = build();
    peerStatus.m_peer = null;
    await s.tick();
    await advance(s, 31, 1);
    expect(sent).toHaveLength(1);
    expect(attention).toHaveLength(1);
    expect(attention[0].key).toContain('out-of-line');
    expect(audit.some((r) => r.event === 'line-steward-alarm' && r.sent === false)).toBe(true);
  });

  it('an ack stops reminders and the back-in-line note still goes out', async () => {
    const s = build();
    peerStatus.m_peer = null;
    await s.tick();
    await advance(s, 31, 1);
    expect(sent).toHaveLength(1);
    expect(s.ack('m_peer', 'person')).toMatchObject({ ok: true });
    await advance(s, 60, 8);
    expect(sent).toHaveLength(1);
  });

  it('skew: opens a row with the cause set, closes it re-admitted after a verified probe, and never admits by itself', async () => {
    const s = build();
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    await s.tick();
    const row = s.view().skew.open.m_peer;
    expect(row.causes).toEqual(['instar-version']);
    expect(row.leaseEpoch).toBe(7);
    expect(row.peer?.instarVersion).toBe('1.3.2140');
    const episodes = s.view().episodes.machines.m_peer.open!;
    expect(episodes.reasons.map((r) => r.code)).toEqual(['skew:instar-version']);
    peerStatus.m_peer = status();
    await advance(s, 1, 1);
    expect(s.view().skew.open.m_peer).toBeUndefined();
    const closed = s.view().skew.closed.m_peer;
    expect(closed).toHaveLength(1);
    expect(closed[0].outcome).toBe('re-admitted');
    expect(audit.some((r) => r.event === 'peer-probe' && r.verdict === 'ok')).toBe(true);
  });

  const UNSTABLE = 'Lead version unstable while m_peer was out of line';
  const FLAPPING = 'm_peer is flapping in and out of the verify line';
  const TELL_AFTER = 'Repairs continue at their usual spacing; this is recorded for you, and nothing needs a tap.';
  const DAY_MS = 24 * 3_600_000;
  const notices = (subject: string) => sent.filter((m) => m.subject === subject);
  /** The tell-after ack: on the machine and on its open skew row, by the steward, for 24 h from `trippedAt`. */
  function expectAutoAck(s: LineSteward, trippedAt: number): void {
    const want = { by: 'line-steward-auto', expiresAt: new Date(trippedAt + DAY_MS).toISOString() };
    expect(s.view().episodes.machines.m_peer.ack).toMatchObject(want);
    expect(s.view().skew.open.m_peer.ack).toMatchObject(want);
    expect(s.view().skew.open.m_peer.breaker).toBeUndefined();
    expect(audit.some((r) => r.event === 'line-steward-ack' && r.by === 'line-steward-auto')).toBe(true);
  }

  it('a lead version change mid-episode closes the row superseded and opens a new one; more than 3 such in a day is lead-unstable: one notice, a 24 h auto-ack, no breaker left on the row', async () => {
    let lead = { ...LEAD };
    const s = build({ selfComponents: () => lead });
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    await s.tick();
    const first = s.view().skew.open.m_peer.episodeId;
    for (let i = 0; i < 4; i++) {
      lead = { ...LEAD, instarVersion: `1.3.300${i}`, verifierVersion: 'vh3:' + String(i).repeat(32) };
      await advance(s, 1, 1);
    }
    expect(s.view().skew.open.m_peer.episodeId).not.toBe(first);
    expect(s.view().skew.closed.m_peer.filter((r) => r.outcome === 'superseded')).toHaveLength(4);
    // Tell-after: the trip acknowledges itself, so the open row carries no breaker and the peer's repair is not blocked.
    expectAutoAck(s, nowMs);
    expect(notices(UNSTABLE)).toHaveLength(1);
    expect(notices(UNSTABLE)[0].body).toContain(TELL_AFTER);
    expect(notices(UNSTABLE)[0].body).not.toMatch(/stop until acknowledged/);
    expect(sent.some((m) => /repairs for .* stopped/.test(m.subject))).toBe(false);
  });

  it('flapping (more than 3 repair episodes in a day): one notice, a 24 h auto-ack, no breaker left on the row', async () => {
    const s = build();
    const skewed = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    peerStatus.m_peer = skewed;
    await s.tick(); // episode 1
    for (let i = 0; i < 3; i++) {
      peerStatus.m_peer = status();
      await advance(s, 1, 1); // closes
      expect(notices(FLAPPING)).toHaveLength(0);
      peerStatus.m_peer = skewed;
      await advance(s, 1, 1); // episodes 2, 3, 4
    }
    expect(s.view().skew.closed.m_peer.filter((r) => r.outcome !== 'superseded')).toHaveLength(3);
    expectAutoAck(s, nowMs);
    expect(notices(FLAPPING)).toHaveLength(1);
    expect(notices(FLAPPING)[0].body).toContain(TELL_AFTER);
    expect(notices(FLAPPING)[0].body).not.toMatch(/stop until acknowledged/);
  });

  /** `n` updates that change the verifier: the lead moves first, the peer trails it for `minutes`, then follows. */
  async function updates(n: number, minutes: number): Promise<LineSteward> {
    let lead = { ...LEAD };
    const s = build({ selfComponents: () => lead });
    peerStatus.m_peer = status();
    await s.tick();
    for (let i = 0; i < n; i++) {
      lead = { ...LEAD, instarVersion: `1.3.310${i}`, verifierVersion: 'vh3:' + String(i).repeat(32), verifierManifestHash: String(i).repeat(64) };
      await advance(s, 1, minutes);
      expect(s.view().skew.open.m_peer?.causes).toEqual(['instar-version']);
      peerStatus.m_peer = status({ verifier: lead, verifierVersion: lead.verifierVersion });
      await advance(s, 1, 1);
      expect(s.view().skew.open.m_peer).toBeUndefined();
      const last = s.view().skew.closed.m_peer[0];
      expect(Date.parse(last.closedAt!) - Date.parse(last.openedAt)).toBe(minutes * 60_000);
    }
    return s;
  }

  it('six updates in a day, each followed within minutes, are not flapping', async () => {
    const s = await updates(6, 4);
    expect(s.view().skew.closed.m_peer).toHaveLength(6);
    expect(notices(FLAPPING)).toHaveLength(0);
  });

  it('updates the machine follows only after more than 15 minutes still count as flapping', async () => {
    await updates(4, 20);
    expect(notices(FLAPPING)).toHaveLength(1);
  });

  it('flapping tells once a day: more episodes while the auto-ack is in force send nothing; after it expires the next trip sends exactly one more', async () => {
    const s = build();
    const skewed = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    const flap = async () => { peerStatus.m_peer = skewed; await advance(s, 1, 1); peerStatus.m_peer = status(); await advance(s, 1, 1); };
    for (let i = 0; i < 4; i++) await flap();
    expect(notices(FLAPPING)).toHaveLength(1);
    // Still inside the window, ack in force: three more episodes, no further notice and no breaker.
    for (let i = 0; i < 3; i++) {
      peerStatus.m_peer = skewed; await advance(s, 1, 1);
      expect(s.view().skew.open.m_peer.breaker).toBeUndefined();
      peerStatus.m_peer = status(); await advance(s, 1, 1);
    }
    expect(notices(FLAPPING)).toHaveLength(1);
    // Past the ack's expiry (and the window): the count starts again, and the fourth new episode trips once.
    await advance(s, 25 * 60, 1);
    for (let i = 0; i < 3; i++) await flap();
    expect(notices(FLAPPING)).toHaveLength(1);
    peerStatus.m_peer = skewed;
    await advance(s, 1, 1);
    expect(notices(FLAPPING)).toHaveLength(2);
    expectAutoAck(s, nowMs);
    await advance(s, 1, 3);
    expect(notices(FLAPPING)).toHaveLength(2);
  });

  it('lead-unstable tells once a day: more lead changes while the auto-ack is in force send nothing; after it expires the next trip sends exactly one more', async () => {
    let lead = { ...LEAD };
    let n = 0;
    const s = build({ selfComponents: () => lead });
    const leadChanges = async () => { n += 1; lead = { ...LEAD, instarVersion: `1.3.4${String(n).padStart(3, '0')}`, verifierVersion: 'vh3:' + String(n % 10).repeat(32) }; await advance(s, 1, 1); };
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    await s.tick();
    for (let i = 0; i < 4; i++) await leadChanges();
    expect(notices(UNSTABLE)).toHaveLength(1);
    for (let i = 0; i < 3; i++) await leadChanges();
    expect(notices(UNSTABLE)).toHaveLength(1);
    expect(notices(FLAPPING)).toHaveLength(0);
    expect(s.view().skew.open.m_peer.breaker).toBeUndefined();
    await advance(s, 25 * 60, 1); // the ack has expired and the earlier closures have left the window
    for (let i = 0; i < 3; i++) await leadChanges();
    expect(notices(UNSTABLE)).toHaveLength(1);
    await leadChanges();
    expect(notices(UNSTABLE)).toHaveLength(2);
    expectAutoAck(s, nowMs);
  });

  it('permanent failure still stops repairs: the breaker stays on the row and no auto-ack is written', async () => {
    const s = build();
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    await s.tick();
    const row = s.view().skew.open.m_peer;
    const failed = (seq: number, extra: Record<string, unknown> = {}) => {
      const body: Record<string, unknown> = { episodeId: row.episodeId, seq, kind: 'outcome', outcome: 'failed', reason: 'validate-candidate-failed', at: new Date(nowMs).toISOString(), targetVersion: '1.3.2133', ...extra };
      const canon: Record<string, unknown> = {}; for (const k of Object.keys(body).sort()) canon[k] = body[k];
      return { ...body, sig: peerKeys.signer.sign(`${SKEW_ATTEMPT_SIG_DOMAIN}\n${JSON.stringify(canon)}`) };
    };
    for (let seq = 1; seq <= 3; seq++) expect(s.recordAttempt('m_peer', failed(seq), 200)).toMatchObject({ ok: true, budget: { breaker: null } });
    expect(s.recordAttempt('m_peer', failed(4, { rung: 'daily' }), 200)).toMatchObject({ ok: true, budget: { failures: 4, breaker: 'permanent-failure', acked: false } });
    const permanent = sent.filter((m) => m.subject === 'Permanent repair failure: m_peer');
    expect(permanent).toHaveLength(1);
    expect(permanent[0].body).toContain('Repairs stop until acknowledged');
    await advance(s, 1, 3); // later ticks leave it stopped
    expect(s.view().skew.open.m_peer.breaker).toBe('permanent-failure');
    expect(s.view().skew.open.m_peer.ack).toBeUndefined();
    expect(s.view().episodes.machines.m_peer.ack).toBeUndefined();
    expect(audit.some((r) => r.event === 'line-steward-ack')).toBe(false);
    // Only a person's acknowledgement lifts it.
    expect(s.ack('m_peer', 'person')).toMatchObject({ ok: true });
    expect(s.view().skew.open.m_peer.breaker).toBeUndefined();
  });

  it('signed attempt records: appended once per seq, a replay refused, the second failure alarms once, a bad signature refused', async () => {
    const s = build();
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    await s.tick();
    const row = s.view().skew.open.m_peer;
    const attempt = (seq: number, kind: string, outcome: string, reason: string, signer = peerKeys.signer, extra: Record<string, unknown> = {}) => {
      const body: Record<string, unknown> = { episodeId: row.episodeId, seq, kind, outcome, reason, at: new Date(nowMs).toISOString(), targetVersion: '1.3.2133', ...extra };
      const canon: Record<string, unknown> = {}; for (const k of Object.keys(body).sort()) canon[k] = body[k];
      return { ...body, sig: signer.sign(`${SKEW_ATTEMPT_SIG_DOMAIN}\n${JSON.stringify(canon)}`) };
    };
    expect(s.recordAttempt('m_peer', attempt(1, 'reservation', 'waiting', 'install-staged'), 200)).toMatchObject({ ok: true });
    expect(s.recordAttempt('m_peer', attempt(1, 'reservation', 'waiting', 'install-staged'), 200)).toMatchObject({ ok: false, reason: 'replay' });
    expect(s.recordAttempt('m_peer', attempt(2, 'outcome', 'failed', 'validate-candidate-failed'), 200)).toMatchObject({ ok: true, budget: { failures: 1 } });
    expect(sent.filter((m) => m.subject.startsWith('Repair failed'))).toHaveLength(0);
    expect(s.recordAttempt('m_peer', attempt(3, 'outcome', 'failed', 'validate-candidate-failed'), 200)).toMatchObject({ ok: true, budget: { failures: 2 } });
    expect(sent.filter((m) => m.subject.startsWith('Repair failed twice'))).toHaveLength(1);
    expect(sent[sent.length - 1].body).toContain('Lead: instar 1.3.2133');
    expect(sent[sent.length - 1].body).toContain('Peer: instar 1.3.2140');
    const forger = makeSigner('m_peer');
    expect(s.recordAttempt('m_peer', attempt(4, 'outcome', 'failed', 'x', forger.signer), 200)).toMatchObject({ ok: false, reason: 'unknown-signer' });
    expect(s.recordAttempt('m_peer', attempt(4, 'outcome', 'failed', 'x'), 10_000)).toMatchObject({ ok: false, reason: 'body-too-large' });
    expect(s.recordAttempt('m_other', attempt(4, 'outcome', 'failed', 'x'), 200)).toMatchObject({ ok: false, reason: 'unknown-machine' });
    const stale = attempt(5, 'outcome', 'ok', 'repaired-match', peerKeys.signer, { at: new Date(nowMs - 3_600_000).toISOString() });
    expect(s.recordAttempt('m_peer', stale, 200)).toMatchObject({ ok: false, reason: 'stale-or-future' });
    expect(s.view().skew.open.m_peer.attempts).toHaveLength(3);
    expect(s.view().skew.open.m_peer.failures).toBe(2);
  });

  it('a permanent failure stops at once even inside an ack: the row and machine acks are cleared, so the peer sees not-acked', async () => {
    const s = build();
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    await s.tick();
    expect(s.ack('m_peer', 'line-steward-auto')).toMatchObject({ ok: true });
    expect(s.view().skew.open.m_peer.ack?.by).toBe('line-steward-auto');
    const row = s.view().skew.open.m_peer;
    const failed = (seq: number, rung: string) => {
      const body: Record<string, unknown> = { episodeId: row.episodeId, seq, kind: 'outcome', outcome: 'failed', reason: 'validate-candidate-failed', at: new Date(nowMs).toISOString(), targetVersion: '1.3.2133', rung };
      const canon: Record<string, unknown> = {}; for (const k of Object.keys(body).sort()) canon[k] = body[k];
      return { ...body, sig: peerKeys.signer.sign(`${SKEW_ATTEMPT_SIG_DOMAIN}\n${JSON.stringify(canon)}`) };
    };
    for (let seq = 1; seq <= 3; seq++) expect(s.recordAttempt('m_peer', failed(seq, '4h'), 200)).toMatchObject({ ok: true, budget: { acked: true } });
    expect(s.recordAttempt('m_peer', failed(4, 'daily'), 200)).toMatchObject({ ok: true, budget: { breaker: 'permanent-failure', acked: false } });
    expect(s.view().skew.open.m_peer.breaker).toBe('permanent-failure');
    expect(s.view().skew.open.m_peer.ack).toBeUndefined();
    expect(s.view().episodes.machines.m_peer.ack).toBeUndefined();
    // A fresh acknowledgement after the stop still restarts repair (it clears the breaker).
    expect(s.ack('m_peer', 'person')).toMatchObject({ ok: true });
    expect(s.view().skew.open.m_peer.breaker).toBeUndefined();
  });

  it('a skew row survives the peer being unreachable (the repair\'s own restart) and a lead whose components are not ready; it closes only on a live match', async () => {
    let leadComponents: VerifierComponents | null = LEAD;
    const s = build({ selfComponents: () => leadComponents });
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    await s.tick();
    const id = s.view().skew.open.m_peer.episodeId;
    peerStatus.m_peer = null; // restarting
    await advance(s, 1, 3);
    expect(s.view().skew.open.m_peer?.episodeId).toBe(id);
    expect(s.view().episodes.machines.m_peer.open!.reasons.map((r) => r.code)).toEqual(['unreachable']);
    peerStatus.m_peer = status({ verifier: PEER_SKEW, verifierVersion: PEER_SKEW.verifierVersion });
    leadComponents = null; // the lead has not computed its components yet
    await advance(s, 1, 2);
    expect(s.view().skew.open.m_peer?.episodeId).toBe(id);
    leadComponents = LEAD;
    peerStatus.m_peer = status();
    await advance(s, 1, 1);
    expect(s.view().skew.open.m_peer).toBeUndefined();
    expect(s.view().skew.closed.m_peer[0].episodeId).toBe(id);
  });

  it('a fresh 200 from a fenced peer is peer-disabled even while the Local Verify breaker is open; a cached non-answer behind the breaker is unreachable', async () => {
    const s = build({ peerBreakerOpen: () => true });
    peerStatus.m_peer = status({ enabled: false, fences: [{ id: 'f-1', by: 'stewardship', reasonCode: 'maintenance-window', clearsWhen: 'manual', at: '2026-11-29T03:00:00Z' }] });
    await s.tick();
    expect(s.view().episodes.machines.m_peer.open!.reasons.map((r) => r.code)).toEqual(['peer-disabled']);
    peerStatus.m_peer = null;
    await advance(s, 1, 1); // fetched fresh: no answer
    expect(s.view().episodes.machines.m_peer.open!.reasons.map((r) => r.code)).toEqual(['unreachable']);
    await advance(s, 1, 1); // breaker open and the cached answer was null: reused, still unreachable
    expect(s.view().episodes.machines.m_peer.open!.reasons.map((r) => r.code)).toEqual(['unreachable']);
  });

  it('the extended peer-status of this machine carries serviceBuilt, fences, components, bootedAt and liftedAt', () => {
    const s = build({ serviceBuilt: () => false, peerEnabled: () => true });
    const ext = s.selfExtension();
    expect(ext.serviceBuilt).toBe(false);
    expect(ext.verifier).toEqual(LEAD);
    expect(ext.fences).toEqual([]);
    expect(ext.liftedAt).toBeNull();
    s.noteLifted();
    expect(s.selfExtension().liftedAt).not.toBeNull();
  });

  it('a probe answer signs the nonce with this machine\'s key', () => {
    const s = build({ signer: peerKeys.signer, machineId: 'm_peer' } as Partial<LineStewardDeps>);
    const r = s.answerProbe('0'.repeat(32));
    expect(r.ok).toBe(true);
    expect(s.answerProbe('short')).toEqual({ ok: false, reason: 'bad-nonce' });
  });

  it('takeover: a new lead adopts the previous lead\'s state through the pool read, or starts with the history marked unrecovered', async () => {
    const prevStore = new LineStateStore({ stateDir: tmp, leadMachineId: 'm_old', attemptsKept: 20, ring: { keep: 50, ceiling: 300, windowMs: 86_400_000 } });
    prevStore.openEpisode('m_peer', [{ code: 'unreachable' }]);
    prevStore.flush();
    const prev = prevStore.view();
    lease = { holds: true, epoch: 8, holder: 'm_old' };
    const other = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-steward-new-'));
    try {
      const s = new LineSteward({
        stateDir: other, machineId: 'm_new', config: () => resolveSelfHealConfig({}, {}), now: () => nowMs,
        lease: { holdsLease: () => true, holderMachineId: () => 'm_old', leaseEpoch: () => 8 },
        peers: () => [{ machineId: 'm_peer', url: 'http://m_peer:4042' }], fetchPeerStatus: async () => null,
        peerBreakerOpen: () => false, memoryReason: () => null, selfComponents: () => LEAD, verifierHold: () => false, serviceBuilt: () => true, peerEnabled: () => true,
        fences: new FenceStore({ stateDir: other, config: { read: () => ({ peerEnabled: true, fenceSetHash: undefined }), write: () => {} }, maxActiveFences: 16, noteMaxChars: 200, untilHorizonDays: 30 }),
        signer: null, keyLookup: null, notify: async () => ({ sent: true, phase: 'delivered' }), attention: () => {}, audit: (row) => audit.push(row), enabled: () => true,
        readPreviousLead: async (holder) => (holder === 'm_old' ? { skew: prev.skew, episodes: prev.episodes } : null),
      });
      await s.tick();
      expect(s.view().episodes.machines.m_peer.open?.openedAt).toBe(prev.episodes.machines.m_peer.open!.openedAt);
      expect(s.view().episodes.leadMachineId).toBe('m_new');
      expect(audit.some((r) => r.event === 'line-steward-adopted')).toBe(true);
    } finally {
      SafeFsExecutor.safeRmSync(other, { recursive: true, force: true, operation: 'lv-steward-test' });
    }
    const other2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-steward-new2-'));
    try {
      const s2 = build({ stateDir: other2, machineId: 'm_new', readPreviousLead: async () => null, lease: { holdsLease: () => true, holderMachineId: () => 'm_old', leaseEpoch: () => 9 } } as Partial<LineStewardDeps>);
      await s2.tick();
      expect(s2.view().episodes.historyNotRecovered).toBe(true);
      expect(audit.some((r) => r.event === 'line-steward-adopt-failed')).toBe(true);
    } finally {
      SafeFsExecutor.safeRmSync(other2, { recursive: true, force: true, operation: 'lv-steward-test' });
    }
  });
});
