/**
 * D122: the hold handshake for an AI-credit override verification run — the holder-side
 * route handlers, the mount, and the run-side ackFromHolders / releaseHolders, alone
 * and end to end against beginAgyCreditVerificationHold.
 */
import { describe, it, expect, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  activeAgyCreditVerificationHold,
  beginAgyCreditVerificationHold,
  placeAgyCreditHoldForPeer,
  recordAgyCreditVerification,
  resetAgyIdentityCacheForTests,
} from '../../src/providers/adapters/antigravity-cli/admission.js';
import {
  AGY_CREDIT_HOLD_PATH,
  AGY_CREDIT_RELEASE_PATH,
  makeAgyCreditHoldHandlers,
  makeAgyHolderAckFns,
  mountAgyCreditHoldRoutes,
  type AgyPeerPost,
} from '../../src/providers/adapters/antigravity-cli/creditVerificationHoldRoute.js';
import { makeSignedInAgyHome } from '../helpers/fakeAgy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-credit-hold-'));
afterAll(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'agy-credit-hold-test-cleanup' }));
afterEach(() => resetAgyIdentityCacheForTests());

let seq = 0;
const CD = 'c'.repeat(40);
const NOW = 1_900_000_000_000;
/** A machine's copy of the account: its pool row and its work home. */
function machineCopy(email = 'owner@example.com'): { row: { id: string; email: string; framework: string; configHome: string }; work: string } {
  const work = makeSignedInAgyHome(path.join(root, `m-${++seq}`), 'work');
  return { row: { id: `row-${seq}`, email, framework: 'antigravity-cli', configHome: path.dirname(work) }, work };
}
const wire = (over: Record<string, unknown> = {}) => ({ holdId: 'run-1', email: 'Owner@Example.com', accountId: 'row-elsewhere', cdHash: CD, mode: 'headless', expiresAtMs: NOW + 20 * 60_000, fromMachineId: 'studio', ...over });

describe('holder side: POST hold / release (D122)', () => {
  it('places a durable hold under the RUN\'s hold id, matched by email, and reports live runs; release ends it', () => {
    const { row, work } = machineCopy();
    let live = 0;
    const h = makeAgyCreditHoldHandlers({ accounts: () => [row], liveRuns: () => live, now: () => NOW });
    expect(h.hold(wire())).toEqual({ status: 200, body: { held: true, liveRuns: 0, expiresAtMs: NOW + 20 * 60_000 } });
    const hold = activeAgyCreditVerificationHold(work, NOW);
    expect(hold).toMatchObject({ holdId: 'run-1', accountId: row.id, mode: 'headless', authority: { kind: 'peer-hold', ref: 'studio' } });
    // durable: it is a file, so a fresh read (a restart) still finds it
    resetAgyIdentityCacheForTests();
    expect(activeAgyCreditVerificationHold(work, NOW)?.holdId).toBe('run-1');
    // idempotent for the same id; live runs are reported (the run side then refuses)
    live = 2;
    expect(h.hold(wire())).toMatchObject({ status: 200, body: { held: true, liveRuns: 2 } });
    // a holder never records a result under a peer's hold
    expect(recordAgyCreditVerification({ home: work, holdId: 'run-1', machineDir: path.join(root, 'md'), overflowSettingAtTest: 'on', runOutcome: 'quota-error', before: 1, after: 1, nowMs: NOW })).toEqual({ verified: false, why: 'hold-mismatch' });
    expect(h.release({ ...wire(), holdId: 'other' })).toEqual({ status: 200, body: { released: false } });
    expect(h.release(wire())).toEqual({ status: 200, body: { released: true } });
    expect(activeAgyCreditVerificationHold(work, NOW)).toBeNull();
  });

  it('answers notHeldHere for an account this machine does not hold; refuses a different live hold and a bad request', () => {
    const { row, work } = machineCopy();
    const h = makeAgyCreditHoldHandlers({ accounts: () => [row], liveRuns: () => 0, now: () => NOW });
    expect(h.hold(wire({ email: 'someone@else.com' }))).toEqual({ status: 200, body: { held: false, liveRuns: 0, notHeldHere: true } });
    expect(h.hold(wire({ holdId: '' }))).toMatchObject({ status: 400 });
    expect(h.hold(wire({ fromMachineId: '' }))).toMatchObject({ status: 400 });
    expect(h.hold(wire({ cdHash: 'nothex' }))).toMatchObject({ status: 400, body: { held: false, why: 'bad-request' } });
    expect(h.hold(wire({ mode: 'other' }))).toMatchObject({ status: 400 });
    expect(h.hold(wire({ expiresAtMs: NOW - 1 }))).toMatchObject({ status: 400 });
    expect(h.hold(wire())).toMatchObject({ status: 200, body: { held: true } });
    expect(h.hold(wire({ holdId: 'run-2' }))).toEqual({ status: 409, body: { held: false, liveRuns: 0, why: 'held-by-other' } });
    expect(activeAgyCreditVerificationHold(work, NOW)?.holdId).toBe('run-1');
  });

  it('caps the expiry at 30 minutes, and an unknown live-run count is never reported as zero', () => {
    const { row, work } = machineCopy();
    const h = makeAgyCreditHoldHandlers({ accounts: () => [row], liveRuns: () => { throw new Error('gate down'); }, now: () => NOW });
    expect(h.hold(wire({ expiresAtMs: NOW + 5 * 3_600_000 }))).toMatchObject({ status: 200, body: { held: true, liveRuns: 1, expiresAtMs: NOW + 30 * 60_000 } });
    expect(activeAgyCreditVerificationHold(work, NOW + 30 * 60_000)).toBeNull();
    // after the first hold expired, a new one may be placed; a negative count reads as zero
    const later = NOW + 31 * 60_000;
    expect(placeAgyCreditHoldForPeer({ home: work, holdId: 'x', fromMachineId: 'm', accountId: null, cdHash: CD, mode: 'interactive', expiresAtMs: later + 1_000, liveRuns: -3, nowMs: later })).toMatchObject({ held: true, liveRuns: 0 });
  });

  it('mountAgyCreditHoldRoutes puts the caller\'s guard in front of each handler', () => {
    const { row } = machineCopy();
    const mounted: Record<string, Array<(req: { body?: unknown }, res: { status: (n: number) => { json: (b: unknown) => unknown } }) => unknown>> = {};
    const guardHold = vi.fn();
    const guardRelease = vi.fn();
    mountAgyCreditHoldRoutes({ post: (p, ...hs) => { mounted[p] = hs; } }, { accounts: () => [row], liveRuns: () => 0, now: () => NOW }, { hold: guardHold, release: guardRelease });
    expect(Object.keys(mounted).sort()).toEqual([AGY_CREDIT_HOLD_PATH, AGY_CREDIT_RELEASE_PATH].sort());
    expect(mounted[AGY_CREDIT_HOLD_PATH]![0]).toBe(guardHold);
    expect(mounted[AGY_CREDIT_RELEASE_PATH]![0]).toBe(guardRelease);
    const out: Array<[number, unknown]> = [];
    const res = { status: (n: number) => ({ json: (b: unknown) => { out.push([n, b]); return b; } }) };
    mounted[AGY_CREDIT_HOLD_PATH]![1]!({ body: wire() }, res);
    mounted[AGY_CREDIT_RELEASE_PATH]![1]!({ body: wire() }, res);
    expect(out).toEqual([[200, { held: true, liveRuns: 0, expiresAtMs: NOW + 20 * 60_000 }], [200, { released: true }]]);
  });
});

describe('run side: ackFromHolders / releaseHolders (D122)', () => {
  const req = { holdId: 'run-9', accountId: 'acct-1', cdHash: CD, mode: 'headless' as const, expiresAtMs: NOW + 60_000 };

  it('maps each peer answer: notHeldHere is not a holder; 404 or a thrown call is unreachable; a refusal is reachable with no durable hold', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const answers: Record<string, () => Promise<{ ok: boolean; status?: number; json: Record<string, unknown> }>> = {
      'https://a': async () => ({ ok: true, status: 200, json: { held: false, liveRuns: 0, notHeldHere: true } }),
      'https://b': async () => ({ ok: true, status: 200, json: { held: true, liveRuns: 0 } }),
      'https://c': async () => ({ ok: false, status: 404, json: {} }),
      'https://d': async () => { throw new Error('ECONNREFUSED'); },
      'https://e': async () => ({ ok: false, status: 409, json: { held: false, liveRuns: 0, why: 'held-by-other' } }),
      'https://f': async () => ({ ok: true, status: 200, json: { held: true, liveRuns: 3 } }),
    };
    const post: AgyPeerPost = async (url, body) => {
      calls.push({ url, body: body as Record<string, unknown> });
      const base = url.slice(0, url.indexOf('/subscription-pool'));
      return answers[base]!();
    };
    const fns = makeAgyHolderAckFns({
      selfMachineId: 'studio',
      peers: () => ['a', 'b', 'c', 'd', 'e', 'f', 'self'].map((m) => ({ machineId: m === 'self' ? 'studio' : m, url: `https://${m}/` })),
      post,
      accountEmail: (id) => (id === 'acct-1' ? 'owner@example.com' : null),
    });
    const acks = await fns.ackFromHolders(req);
    expect(acks).toEqual([
      { machineId: 'b', reachable: true, holdDurable: true, liveRuns: 0 },
      { machineId: 'c', reachable: false, detail: 'no hold route (older release)' },
      { machineId: 'd', reachable: false, detail: 'ECONNREFUSED' },
      { machineId: 'e', reachable: true, holdDurable: false, liveRuns: 0 },
      { machineId: 'f', reachable: true, holdDurable: true, liveRuns: 3 },
    ]);
    expect(calls.every((c) => c.url.endsWith(AGY_CREDIT_HOLD_PATH) && !c.url.includes('//subscription'))).toBe(true);
    expect(calls.some((c) => c.url.startsWith('https://self'))).toBe(false); // never asks itself
    expect(calls[0]!.body).toEqual({ holdId: 'run-9', email: 'owner@example.com', accountId: 'acct-1', cdHash: CD, mode: 'headless', expiresAtMs: NOW + 60_000, fromMachineId: 'studio' });
    calls.length = 0;
    await fns.releaseHolders('run-9');
    expect(calls.map((c) => c.url).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f'].map((m) => `https://${m}${AGY_CREDIT_RELEASE_PATH}`).sort());
    calls.length = 0;
    await fns.releaseHolders('run-9'); // once only
    expect(calls).toEqual([]);
  });

  it('end to end: the run begins only when every holder holds with zero live runs; a busy holder refuses and its hold is released', async () => {
    const local = machineCopy();
    const peer = machineCopy();
    let peerLive = 0;
    const peerHandlers = makeAgyCreditHoldHandlers({ accounts: () => [peer.row], liveRuns: () => peerLive, now: () => NOW });
    const post: AgyPeerPost = async (url, body) => {
      const r = url.endsWith(AGY_CREDIT_HOLD_PATH) ? peerHandlers.hold(body) : peerHandlers.release(body);
      return { ok: r.status === 200, status: r.status, json: r.body as Record<string, unknown> };
    };
    const fns = makeAgyHolderAckFns({ selfMachineId: 'studio', peers: () => [{ machineId: 'mini', url: 'https://mini' }], post, accountEmail: () => 'owner@example.com' });
    const begin = () => beginAgyCreditVerificationHold({
      home: local.work, accountId: local.row.id, cdHash: CD, mode: 'headless', nowMs: NOW,
      authority: { kind: 'standing-spend-grant', ref: 'grant' }, wall: { atWall: true, observedAtMs: NOW, source: 'reader' },
      overflowSetting: 'on', localLiveRuns: 0, ...fns,
    });
    // a run is live on the peer: refused, and both holds are gone again
    peerLive = 1;
    expect(await begin()).toMatchObject({ ok: false, why: 'holder-not-quiet', detail: 'mini' });
    expect(activeAgyCreditVerificationHold(local.work, NOW)).toBeNull();
    expect(activeAgyCreditVerificationHold(peer.work, NOW)).toBeNull();
    // quiet: held on both machines under the same id
    peerLive = 0;
    const r = await begin();
    if (!r.ok) throw new Error(r.why);
    expect(activeAgyCreditVerificationHold(local.work, NOW)?.holdId).toBe(r.holdId);
    expect(activeAgyCreditVerificationHold(peer.work, NOW)?.holdId).toBe(r.holdId);
    await fns.releaseHolders(r.holdId);
    expect(activeAgyCreditVerificationHold(peer.work, NOW)).toBeNull();
  });
});
