/**
 * takeover-witness: the 2026-12-24 power cut. Both machines that may lead are gone; a third one may
 * lead only with a witness, or when Telegram shows that nobody fetches messages. Real Ed25519 leases.
 */
import { afterEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FencedLease } from '../../src/core/FencedLease.js';
import { LeaseCoordinator, type LeaseTransport } from '../../src/core/LeaseCoordinator.js';
import { LocalLeaseStore } from '../../src/core/LocalLeaseStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { resolveTakeoverWitness, UnfetchedMessagesWatch } from '../../src/core/TakeoverWitness.js';
import type { LeaseRecord } from '../../src/core/types.js';

const TTL = 180_000;
const MIN = 60_000;
const KEYS = Object.fromEntries(['studio', 'windows'].map((id) => [id, crypto.generateKeyPairSync('ed25519')]));
const lease = (self: string) => new FencedLease({
  selfMachineId: self,
  sign: (c) => crypto.sign(null, Buffer.from(c), KEYS[self].privateKey).toString('base64'),
  verify: (c, sig, holder) => !!KEYS[holder] && crypto.verify(null, Buffer.from(c), KEYS[holder].publicKey, Buffer.from(sig, 'base64')),
}, { leaseTtlMs: TTL, failoverThresholdMs: 15 * MIN });

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'TakeoverWitness-test-cleanup' }); });

function rig(on = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'takeover-witness-'));
  dirs.push(dir);
  const clock = { t: 1_798_000_000_000 };
  const start = clock.t;
  let seen: LeaseRecord | null = null;
  const answers = new Map<string, { lease: LeaseRecord | null; observedAtMs: number }>();
  const state = { waiting: 0 as number | null, onAsk: () => {}, logs: [] as string[] };
  const studioLease = (nonce: number, released = false) => lease('studio').signLease(100, new Date(start).toISOString(), new Date(clock.t + (released ? 0 : TTL)).toISOString(), nonce, released); // a lead given up expires at once
  const observe = (l: LeaseRecord) => { seen = l; };
  const answer = (peer: string, l: LeaseRecord | null) => answers.set(peer, { lease: l, observedAtMs: clock.t });
  const watch = new UnfetchedMessagesWatch(async () => { state.onAsk(); return state.waiting; }, () => clock.t);
  const tunnel: LeaseTransport = {
    broadcast: async () => false,
    observed: () => ({ lease: seen, lastNonceByHolder: seen ? { [seen.holder]: seen.nonce } : {} }),
    isReachable: () => false,
    knownPeerIds: () => ['studio', 'm5'],
    observedByPeer: () => new Map(answers),
  };
  const lc = new LeaseCoordinator({
    lease: lease('windows'),
    store: new LocalLeaseStore({ filePath: path.join(dir, 'lease.json') }),
    tunnel,
    presumedDeadHolders: () => new Set(),
    now: () => clock.t,
    monotonicNow: () => clock.t - start,
    takeoverWitness: () => resolveTakeoverWitness({ multiMachine: { takeoverReadyPool: { takeoverWitness: { enabled: on } } } }),
    unfetchedMessagesSince: () => watch.since(),
    logger: (m) => state.logs.push(m),
  });
  observe(studioLease(1));
  return { lc, clock, state, answer, observe, studioLease };
}

/** One attempt a minute; answers the minutes until the first claim, or null. */
async function minutesToClaim(r: ReturnType<typeof rig>, minutes: number, each: (minute: number) => void = () => {}): Promise<number | null> {
  for (let m = 1; m <= minutes; m++) {
    r.clock.t += MIN;
    each(m);
    if (await r.lc.acquireIfEligible()) return m;
  }
  return null;
}

describe('takeover-witness', () => {
  it('is off unless set, and off with the project switch', () => {
    expect(resolveTakeoverWitness(undefined).enabled).toBe(false);
    expect(resolveTakeoverWitness({ multiMachine: { takeoverReadyPool: { takeoverWitness: {} } } }).enabled).toBe(false);
    expect(resolveTakeoverWitness({ multiMachine: { takeoverReadyPool: { enabled: false, takeoverWitness: { enabled: true } } } }).enabled).toBe(false);
  });

  it('switch off: takes over as soon as the lead has lapsed, although nobody answers (today)', async () => {
    expect(await minutesToClaim(rig(false), 10)).toBe(3);
  });

  it('a third machine answers and knows no leader: takes over after two minutes', async () => {
    const r = rig();
    expect(await minutesToClaim(r, 10, () => r.answer('m5', null))).toBe(5);
    expect(r.lc.currentHolder()).toBe('windows');
    expect(r.lc.currentEpoch()).toBe(101);
  });

  it('a third machine names a live leader: stays out', async () => {
    const r = rig();
    expect(await minutesToClaim(r, 20, () => r.answer('m5', r.studioLease(9)))).toBeNull();
    expect(r.state.logs.some((l) => l.includes('claim held (live-leader-named)'))).toBe(true);
  });

  it('its own line is cut (nobody answers, no message waits): stays out', async () => {
    const r = rig();
    expect(await minutesToClaim(r, 60)).toBeNull();
    expect(r.state.logs.some((l) => l.includes('claim held (nobody-answers)'))).toBe(true);
  });

  it('Telegram does not answer either: stays out', async () => {
    const r = rig();
    r.state.waiting = null;
    expect(await minutesToClaim(r, 60)).toBeNull();
  });

  it('the whole house is out: takes over once messages have waited five minutes', async () => {
    const r = rig();
    r.state.waiting = 2;
    expect(await minutesToClaim(r, 20)).toBe(8); // lapsed at 3, waiting from 3 to 8
  });

  it('a living reader empties the queue in between: the five minutes start over', async () => {
    const r = rig();
    expect(await minutesToClaim(r, 60, (m) => { r.state.waiting = m % 4 === 0 ? 0 : 1; })).toBeNull();
  });

  it('the main machine comes back as the first to answer: it leads again, the reserve does not', async () => {
    const r = rig();
    const claimed = await minutesToClaim(r, 30, (m) => {
      if (m < 12) return;
      r.answer('studio', m < 13 ? null : r.studioLease(m)); // up at 12, leads again at 13
      if (m >= 13) r.observe(r.studioLease(m));
    });
    expect(claimed).toBeNull();
    expect(r.lc.currentHolder()).toBe('studio');
  });

  it('a lead given up on purpose is waited for as well', async () => {
    const r = rig();
    r.observe(r.studioLease(2, true));
    expect(await minutesToClaim(r, 10, () => r.answer('m5', null))).toBe(3); // free at once, first answer at 1, two minutes for the stand-in
  });

  it('a witness that comes and goes does not add up', async () => {
    const r = rig();
    expect(await minutesToClaim(r, 40, (m) => { if (m % 3 === 0) r.answer('m5', null); })).toBeNull();
  });

  it('an answer older than a minute is no witness', async () => {
    const r = rig();
    r.answer('m5', null);
    expect(await minutesToClaim(r, 20)).toBeNull();
  });

  it('the leader renews while Telegram is being asked: no claim', async () => {
    const r = rig();
    r.state.waiting = 1;
    expect(await minutesToClaim(r, 10, (m) => { if (m === 8) r.state.onAsk = () => r.observe(r.studioLease(2)); })).toBeNull();
    expect(r.lc.currentHolder()).toBe('studio');
  });
});

describe('the server hands the rule its parts', () => {
  it('passes the switch and the count of the Telegram adapter', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
    expect(src).toContain('takeoverWitness: () => resolveTakeoverWitness(config)');
    expect(src).toContain('unfetchedMessagesSince: () => _unfetchedMessagesWatch.since()');
    expect(src).toContain('_unfetchedMessageCount = () => adapter.unfetchedMessageCount()');
  });
});
