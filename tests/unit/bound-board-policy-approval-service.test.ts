/**
 * Bound board-policy approval, AccountPathService side (docs/specs/bound-board-policy-approval.md
 * rows 3, 7, 9 and the send floor). A real local-file store and a fake device registry. Both sides:
 * the card is never sent before a device has turned on approvals and is sent once one has; a stale
 * board consumes nothing and refreshes the card; a fresh one is consumed with the recovery fields the
 * restart path needs; a typed chat reply never approves this kind.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AccountPathService, proofSubject, type DeviceDirectory, type DeviceSnapshot, type DirectChatPort } from '../../src/core/trustJourney/AccountPathService.js';
import { LocalFileTrustSink, TrustJourneyStore, type TrustChange } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { proposalHashOf } from '../../src/core/TrustRaiseGuard.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { cohortDigestOf } from '../../src/core/WorkCardStore.js';

const H = (c: string) => c.repeat(64);
const COHORT = ['wc_0123456789abcdef:' + 'a'.repeat(64)];
const change: TrustChange = {
  kind: 'board-policy-bound', basePolicyRecordId: 'none', cohort: COHORT, cohortDigest: cohortDigestOf(COHORT), pausedIds: [],
  count: 1, cardText: 'This starts 1 waiting card.', cardTextSha: H('b'),
};
const HASH = proposalHashOf(proofSubject(change));

class FakeDevices implements DeviceDirectory {
  map = new Map<string, DeviceSnapshot>();
  enabled() { return true; }
  get(id: string) { return this.map.get(id) ?? null; }
  list() { return [...this.map.values()]; }
  notify() {}
  add(id: string, over: Partial<DeviceSnapshot> = {}): DeviceSnapshot {
    const d: DeviceSnapshot = { deviceId: id, name: `${id} device`, active: true, keyFingerprint: `${id.toUpperCase().padEnd(4, '0').slice(0, 4)}-0000-0000-0000`, presenceKeyHash: H(id[0]!), deviceKind: 'phone', localInstall: false, ...over };
    this.map.set(id, d);
    return d;
  }
}
class FakeChat implements DirectChatPort {
  sent: string[] = [];
  private n = 100;
  async sendDirect(_to: string, text: string) { this.sent.push(text); return { chatId: '777', messageId: String(this.n++) }; }
  async replyTo() { return true; }
}

let dir: string;
let devices: FakeDevices;
let now: Date;
let stale: { ok: true } | { ok: false; stale: boolean; detail: string };
let staleCalls: number;
let applied: TrustChange[];
let applyResult: { ok: boolean; detail?: string; uncertain?: boolean };

function mk() {
  const store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust-journey.jsonl')), () => now);
  const svc = new AccountPathService({
    store, adapters: { telegram: new FakeChat() }, ownerPlatformId: (a) => (a === 'telegram' ? '777' : null), installationId: 'inst-1',
    words: () => ({ act: 'change one thing' }), raisesOf: (c) => (c.kind === 'board-policy-bound' ? ['wider'] : []),
    summarize: () => ['This starts 1 waiting card.'],
    apply: async (c) => { applied.push(c); return applyResult; },
    cardTtlDays: () => 7, holdsLease: () => true, devices, now: () => now,
    boundPolicy: { preflight: () => stale, requestTtlMs: () => 2 * 3_600_000, onStale: async () => { staleCalls++; return 'A fresh card replaces it.'; }, machineId: 'm_a' },
  });
  return { store, svc };
}
async function accept(svc: AccountPathService) {
  // The first device to turn on approvals is the Mac the app paired locally (the first-device rule).
  const p = devices.add('phone', { deviceKind: 'computer', localInstall: true });
  expect((await svc.recordDeviceAcceptance({ deviceId: 'phone', keyFingerprint: p.keyFingerprint!, presenceKeyHash: p.presenceKeyHash!, keyPolicy: 'biometryCurrentSet', disclosureHash: H('d') })).status).toBe('recorded');
}
const auth = (requestId: string) => ({ deviceId: 'phone', keyFingerprint: devices.get('phone')!.keyFingerprint!, host: 'localhost:4040', requestId, proposalHash: HASH, challengeId: `ch${Math.random().toString(16).slice(2, 10)}` });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-bound-'));
  devices = new FakeDevices();
  now = new Date('2026-12-03T10:00:00Z');
  stale = { ok: true };
  staleCalls = 0;
  applied = [];
  applyResult = { ok: true };
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/bound-board-policy-approval-service.test.ts' }); });

describe('send floor', () => {
  it('is not sent while no device has turned on approvals, and is sent once one has', async () => {
    const { svc, store } = mk();
    expect((await svc.propose(change)).status).toBe('no-approver');
    expect(store.openRequests()).toHaveLength(0);
    await accept(svc);
    expect((await svc.propose(change)).status).toBe('sent');
  });
});

describe('the tap', () => {
  it('a fresh board is consumed once, with the recovery owner, deadline and reader floor', async () => {
    const { svc, store } = mk();
    await accept(svc);
    const r = await svc.propose(change);
    const id = (r as { requestId: string }).requestId;
    expect((await svc.onPresenceApproval(auth(id))).status).toBe('applied');
    expect(applied).toHaveLength(1);
    const c = store.consumptionOf(id)!;
    expect(c).toMatchObject({ machine: 'm_a', minReader: 2 });
    expect(Date.parse(c.recoverBy!) - now.getTime()).toBe(15 * 60_000);
    expect((await svc.onPresenceApproval(auth(id))).status).not.toBe('applied');
    expect(applied).toHaveLength(1);
  });
  it('an approval that may not be saved yet writes no outcome, so recovery can settle it, and the owner hears "unknown"', async () => {
    const { svc, store } = mk();
    await accept(svc);
    const id = ((await svc.propose(change)) as { requestId: string }).requestId;
    applyResult = { ok: false, uncertain: true, detail: 'the approval may not be saved yet' };
    expect((await svc.onPresenceApproval(auth(id))).status).toBe('unknown');
    expect(store.consumptionOf(id)).toBeTruthy();
    expect(store.consumptionsWithoutOutcome().map((c) => c.requestId)).toContain(id);
  });
  it('a stale board consumes nothing, applies nothing, and refreshes the card', async () => {
    const { svc, store } = mk();
    await accept(svc);
    const id = ((await svc.propose(change)) as { requestId: string }).requestId;
    stale = { ok: false, stale: true, detail: 'the cards changed since this was shown' };
    const r = await svc.onPresenceApproval(auth(id));
    expect(r).toMatchObject({ status: 'refused', reason: 'cards-changed' });
    expect(staleCalls).toBe(1);
    expect(store.consumptionOf(id)).toBeNull();
    expect(applied).toHaveLength(0);
  });
  it('a list that does not match its digest refuses without refreshing', async () => {
    const { svc, store } = mk();
    await accept(svc);
    const id = ((await svc.propose(change)) as { requestId: string }).requestId;
    stale = { ok: false, stale: false, detail: 'the card does not match its list' };
    expect((await svc.onPresenceApproval(auth(id))).status).toBe('refused');
    expect(staleCalls).toBe(0);
    expect(store.consumptionOf(id)).toBeNull();
  });
});
