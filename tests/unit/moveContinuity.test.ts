// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Unit tests for moveContinuity — the account-move proof, the source-cannot-serve
 * evidence check, the post-respawn result and the stranded-deferral counter
 * (docs/specs/account-move-continuity-repair.md §2, §3, §4).
 * Real temp files for the source transcript; every other environment touch is a
 * fake dependency so each decision is asserted on its own.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  proofBoundMs,
  prefixDigest,
  proveResumable,
  evidenceHolds,
  continuityAfterRespawn,
  StrandedDeferralCounter,
  type MoveContinuityDeps,
  type MoveSession,
  type CarrierTarget,
  type ProvedMove,
  type SourceCannotServe,
} from '../../src/core/moveContinuity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MB50 = 50 * 1024 * 1024;
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/moveContinuity.test.ts:cleanup' });
  }
  vi.restoreAllMocks();
});

function tmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'move-continuity-'));
  dirs.push(dir);
  return dir;
}

function writeSource(content = '{"type":"user"}\n{"type":"assistant"}\n'): string {
  const file = path.join(tmpDir(), 'source.jsonl');
  fs.writeFileSync(file, content);
  return file;
}

const sha = (s: string | Buffer): string => createHash('sha256').update(s).digest('hex');

const TG: CarrierTarget = { platform: 'telegram', topicId: 42 };
const SLACK: CarrierTarget = { platform: 'slack', routingKey: 'C123' };

function session(extra: Partial<MoveSession> = {}): MoveSession {
  return {
    sessionName: 'sess-1',
    framework: 'claude-code',
    liveId: 'live-id-1',
    sourceAccountId: 'acct-src',
    targetAccountId: 'acct-dst',
    ...extra,
  };
}

/**
 * Fake deps with a carrier that remembers what was saved. `sourceFile` is what
 * findSourceFile returns; homes are `/home/<account>`.
 */
function makeDeps(sourceFile: string | null, overrides: Partial<MoveContinuityDeps> = {}) {
  const carrier = new Map<string, string>();
  const ck = (t: CarrierTarget, fw: string) => `${t.platform}:${t.platform === 'telegram' ? t.topicId : t.routingKey}:${fw}`;
  const deps: MoveContinuityDeps = {
    accountHome: vi.fn((acct: string | null) => (acct ? `/home/${acct}` : null)),
    carrierRead: vi.fn((t: CarrierTarget, fw: string) => carrier.get(ck(t, fw)) ?? null),
    carrierSave: vi.fn((t: CarrierTarget, id: string, fw: string) => { carrier.set(ck(t, fw), id); return true; }),
    findSourceFile: vi.fn(async () => sourceFile),
    placeIntoTarget: vi.fn(async () => ({ ok: true, outcome: 'copied' })),
    recheckEvidence: vi.fn(() => false),
    answeredSince: vi.fn(async () => false),
    raiseLostResume: vi.fn(),
    launchedResumeId: vi.fn(async () => null),
    landedHomeHas: vi.fn(() => false),
    ...overrides,
  };
  return { deps, carrier, ck };
}

// ── proofBoundMs ─────────────────────────────────────────────────────────

describe('proofBoundMs — 10 s plus 1 s per started 50 MB, per pass', () => {
  it('an empty source gets exactly the 10 s floor regardless of passes', () => {
    expect(proofBoundMs(0, 1)).toBe(10_000);
    expect(proofBoundMs(0, 4)).toBe(10_000);
  });

  it('one byte counts as a whole started 50 MB block', () => {
    expect(proofBoundMs(1, 1)).toBe(11_000);
    expect(proofBoundMs(1, 4)).toBe(14_000);
  });

  it('exactly 50 MB is one block; one byte more is two', () => {
    expect(proofBoundMs(MB50, 4)).toBe(14_000);
    expect(proofBoundMs(MB50 + 1, 4)).toBe(18_000);
    expect(proofBoundMs(2 * MB50, 4)).toBe(18_000);
    expect(proofBoundMs(2 * MB50 + 1, 4)).toBe(22_000);
  });

  it('a negative size is clamped to 0 and passes below 1 count as 1', () => {
    expect(proofBoundMs(-5, 4)).toBe(10_000);
    expect(proofBoundMs(MB50, 0)).toBe(11_000);
    expect(proofBoundMs(MB50, -3)).toBe(11_000);
  });
});

// ── prefixDigest ─────────────────────────────────────────────────────────

describe('prefixDigest — sha256 of the first `size` bytes', () => {
  it('hashes only the prefix, so later appends do not change it', async () => {
    const file = writeSource('hello world');
    expect(await prefixDigest(file, 5)).toBe(sha('hello'));
    fs.appendFileSync(file, ' and more');
    expect(await prefixDigest(file, 5)).toBe(sha('hello'));
    expect(await prefixDigest(file, 11)).toBe(sha('hello world'));
    expect(await prefixDigest(file, 11)).not.toBe(sha('hello'));
  });

  it('size 0 (or below) is the empty digest without opening the file', async () => {
    expect(await prefixDigest('/definitely/not/here', 0)).toBe(sha(''));
    expect(await prefixDigest('/definitely/not/here', -1)).toBe(sha(''));
  });

  it('rejects when the file cannot be read and size > 0', async () => {
    await expect(prefixDigest(path.join(tmpDir(), 'missing'), 3)).rejects.toThrow();
  });
});

// ── proveResumable ───────────────────────────────────────────────────────

describe('proveResumable — Claude / Codex', () => {
  it('happy path: saves the live id to the carrier, digests the source, places into the target home', async () => {
    const content = '{"a":1}\n{"b":2}\n';
    const file = writeSource(content);
    const { deps } = makeDeps(file);
    const r = await proveResumable(deps, session(), TG);
    expect(r).toEqual({
      kind: 'proved',
      id: 'live-id-1',
      framework: 'claude-code',
      sourceFile: file,
      preStopSize: Buffer.byteLength(content),
      preStopSha256: sha(content),
      audienceKey: null,
    });
    expect(deps.findSourceFile).toHaveBeenCalledWith('claude-code', 'live-id-1', '/home/acct-src');
    expect(deps.carrierSave).toHaveBeenCalledWith(TG, 'live-id-1', 'claude-code', 'acct-src', 'sess-1');
    expect(deps.placeIntoTarget).toHaveBeenCalledWith('claude-code', 'live-id-1', '/home/acct-src', '/home/acct-dst');
  });

  it('falls back to the carrier id when the live id is absent (Codex)', async () => {
    const file = writeSource();
    const { deps, carrier, ck } = makeDeps(file);
    carrier.set(ck(SLACK, 'codex-cli'), 'thread-saved');
    const r = await proveResumable(deps, session({ framework: 'codex-cli', liveId: null }), SLACK);
    expect(r.kind).toBe('proved');
    expect((r as ProvedMove).id).toBe('thread-saved');
    expect(deps.findSourceFile).toHaveBeenCalledWith('codex-cli', 'thread-saved', '/home/acct-src');
  });

  it('no live id and nothing on the carrier → no-session-id, nothing looked up or placed', async () => {
    const { deps } = makeDeps(writeSource());
    const r = await proveResumable(deps, session({ liveId: null }), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'no-session-id' });
    expect(deps.findSourceFile).not.toHaveBeenCalled();
    expect(deps.carrierSave).not.toHaveBeenCalled();
    expect(deps.placeIntoTarget).not.toHaveBeenCalled();
  });

  it('source file not found in the session home → source-file-not-found, carrier untouched', async () => {
    const { deps } = makeDeps(null);
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'source-file-not-found', sourceLookup: null });
    expect(deps.carrierSave).not.toHaveBeenCalled();
  });

  it('a located path that no longer exists (stat fails) → source-file-not-found', async () => {
    const { deps } = makeDeps(path.join(tmpDir(), 'vanished.jsonl'));
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'source-file-not-found', detail: 'source file vanished' });
  });

  it('carrier save refused → resume-save-refused, nothing placed', async () => {
    const { deps } = makeDeps(writeSource(), { carrierSave: vi.fn(() => false) });
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'resume-save-refused' });
    expect(deps.placeIntoTarget).not.toHaveBeenCalled();
  });

  it('carrier save "succeeds" but the read-back returns another id → resume-save-refused', async () => {
    const { deps } = makeDeps(writeSource(), {
      carrierSave: vi.fn(() => true),
      carrierRead: vi.fn(() => 'some-other-id'),
    });
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'resume-save-refused' });
  });

  it('placement not ok → placement-error naming the outcome', async () => {
    const src = writeSource();
    const { deps } = makeDeps(src, { placeIntoTarget: vi.fn(async () => ({ ok: false, outcome: 'not-found' })) });
    const r = await proveResumable(deps, session(), TG);
    // A proof that got past the source lookup hands that lookup back (reused by the §3 evidence check).
    expect(r).toEqual({ kind: 'unproved', why: 'placement-error', detail: 'placement not-found', sourceLookup: src });
  });

  it('target home unknown → placement-error, placement never attempted', async () => {
    const { deps } = makeDeps(writeSource(), {
      accountHome: vi.fn((acct: string | null) => (acct === 'acct-src' ? '/home/acct-src' : null)),
    });
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'placement-error', detail: 'target account home unknown' });
    expect(deps.placeIntoTarget).not.toHaveBeenCalled();
  });

  it('a throwing dependency is a placement-error, never a throw', async () => {
    const { deps } = makeDeps(writeSource(), { placeIntoTarget: vi.fn(async () => { throw new Error('disk on fire'); }) });
    const r = await proveResumable(deps, session(), TG);
    expect(r).toEqual({ kind: 'unproved', why: 'placement-error', detail: 'disk on fire' });
  });

  it('a framework with no resumable id (gemini-cli) → placement-error', async () => {
    const { deps } = makeDeps(writeSource());
    const r = await proveResumable(deps, session({ framework: 'gemini-cli' }), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'placement-error' });
    expect(deps.findSourceFile).not.toHaveBeenCalled();
  });

  it('proof timeout: placement that ends past the bound (small file: 14 s) → proof-timeout', async () => {
    const file = writeSource('x'); // 1 byte → bound 10 s + 1 s × 4 passes = 14 000 ms
    let t = 1_000_000;
    const { deps } = makeDeps(file, {
      now: () => t,
      placeIntoTarget: vi.fn(async () => { t += 14_001; return { ok: true, outcome: 'copied' }; }),
    });
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'proof-timeout', detail: 'placement ran past its bound' });
  });

  it('proof bound boundary: elapsed exactly the bound is still proved', async () => {
    const file = writeSource('x');
    let t = 1_000_000;
    const { deps } = makeDeps(file, {
      now: () => t,
      placeIntoTarget: vi.fn(async () => { t += 14_000; return { ok: true, outcome: 'copied' }; }),
    });
    const r = await proveResumable(deps, session(), TG);
    expect(r.kind).toBe('proved');
  });

  it('proof timeout after the carrier save → proof-timeout before placement', async () => {
    const file = writeSource('x');
    let t = 0;
    const { deps } = makeDeps(file, {
      now: () => t,
      carrierSave: vi.fn(() => { t += 20_000; return true; }),
      carrierRead: vi.fn(() => 'live-id-1'),
    });
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'proof-timeout', detail: 'the proof ran past its bound' });
    expect(deps.placeIntoTarget).not.toHaveBeenCalled();
  });

  it('captures the audience key and saves under the audience lock', async () => {
    const file = writeSource();
    const order: string[] = [];
    const { deps } = makeDeps(file, {
      audience: {
        key: vi.fn(() => 'audience-v1'),
        withLock: vi.fn(async (_t: CarrierTarget, fn: () => Promise<unknown>) => { order.push('lock'); const v = await fn(); order.push('unlock'); return v; }) as unknown as NonNullable<MoveContinuityDeps['audience']>['withLock'],
      },
      carrierSave: vi.fn(() => { order.push('save'); return true; }),
      carrierRead: vi.fn(() => 'live-id-1'),
    });
    const r = await proveResumable(deps, session(), TG);
    expect(r.kind).toBe('proved');
    expect((r as ProvedMove).audienceKey).toBe('audience-v1');
    expect(order).toEqual(['lock', 'save', 'unlock']);
    expect(deps.audience!.withLock).toHaveBeenCalledWith(TG, expect.any(Function));
  });

  it('an audience change between capture and the locked save → resume-save-refused, no save', async () => {
    const keys = ['audience-v1', 'audience-v2'];
    const { deps } = makeDeps(writeSource(), {
      audience: {
        key: vi.fn(() => keys.shift() ?? 'audience-v2'),
        withLock: async <T>(_t: CarrierTarget, fn: () => Promise<T>) => fn(),
      },
    });
    const r = await proveResumable(deps, session(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'resume-save-refused' });
    expect(deps.carrierSave).not.toHaveBeenCalled();
  });
});

describe('proveResumable — Antigravity', () => {
  const agySession = () => session({ framework: 'antigravity-cli', liveId: null });

  it('uses the store id and preconditions; never touches the carrier or copies before the stop', async () => {
    const preconditions = vi.fn(() => ({ ok: true as const }));
    const { deps } = makeDeps(null, {
      agy: { resolveId: vi.fn(() => 'agy-conv-1'), preconditions },
      audience: { key: () => 'aud-k', withLock: async <T>(_t: CarrierTarget, fn: () => Promise<T>) => fn() },
    });
    const r = await proveResumable(deps, agySession(), TG);
    expect(r).toEqual({
      kind: 'proved', id: 'agy-conv-1', framework: 'antigravity-cli',
      sourceFile: null, preStopSize: null, preStopSha256: null, audienceKey: 'aud-k',
    });
    expect(preconditions).toHaveBeenCalledWith('sess-1', 'agy-conv-1', 'acct-src', 'acct-dst');
    expect(deps.carrierSave).not.toHaveBeenCalled();
    expect(deps.carrierRead).not.toHaveBeenCalled();
    expect(deps.placeIntoTarget).not.toHaveBeenCalled();
    expect(deps.findSourceFile).not.toHaveBeenCalled();
  });

  it('maps precondition failures: no-session-id and source-file-not-found keep their name, others are placement-error', async () => {
    for (const [why, expected] of [
      ['no-session-id', 'no-session-id'],
      ['source-file-not-found', 'source-file-not-found'],
      ['other-owner', 'placement-error'],
      ['target-not-writable', 'placement-error'],
      ['principal-unreadable', 'placement-error'],
    ] as const) {
      const { deps } = makeDeps(null, { agy: { resolveId: () => 'agy-conv-1', preconditions: () => ({ ok: false, why }) } });
      const r = await proveResumable(deps, agySession(), TG);
      expect(r).toMatchObject({ kind: 'unproved', why: expected, detail: `Antigravity precondition failed: ${why}` });
    }
  });

  it('store not wired → placement-error', async () => {
    const { deps } = makeDeps(null);
    const r = await proveResumable(deps, agySession(), TG);
    expect(r).toMatchObject({ kind: 'unproved', why: 'placement-error', detail: 'Antigravity store not wired' });
  });
});

// ── evidenceHolds ────────────────────────────────────────────────────────

describe('evidenceHolds — live re-check plus "answered since"', () => {
  const ev: SourceCannotServe = { kind: 'usage-wall', observedAt: '2026-12-01T10:00:00.000Z' };
  const obsMs = Date.parse(ev.observedAt);

  it('no evidence → false, predicate not consulted', async () => {
    const { deps } = makeDeps(null, { recheckEvidence: vi.fn(() => true) });
    expect(await evidenceHolds(deps, undefined, session(), '/f')).toBe(false);
    expect(deps.recheckEvidence).not.toHaveBeenCalled();
  });

  it('predicate re-check false → false, file never read', async () => {
    const { deps } = makeDeps(null, { recheckEvidence: vi.fn(() => false), answeredSince: vi.fn(async () => false) });
    expect(await evidenceHolds(deps, ev, session(), '/f')).toBe(false);
    expect(deps.recheckEvidence).toHaveBeenCalledWith(ev, 'acct-src');
    expect(deps.answeredSince).not.toHaveBeenCalled();
  });

  it('a throwing predicate counts as false', async () => {
    const { deps } = makeDeps(null, { recheckEvidence: vi.fn(() => { throw new Error('x'); }) });
    expect(await evidenceHolds(deps, ev, session(), '/f')).toBe(false);
  });

  it('predicate true but the session answered after the observation → false', async () => {
    const { deps } = makeDeps(null, { recheckEvidence: () => true, answeredSince: vi.fn(async () => true) });
    expect(await evidenceHolds(deps, ev, session(), '/f')).toBe(false);
    expect(deps.answeredSince).toHaveBeenCalledWith('claude-code', '/f', obsMs);
  });

  it('predicate true and no answer since → true', async () => {
    const { deps } = makeDeps(null, { recheckEvidence: () => true, answeredSince: async () => false });
    expect(await evidenceHolds(deps, ev, session(), '/f')).toBe(true);
  });

  it('predicate true and the file unreadable (null / throw / no file) → the predicate decides (true)', async () => {
    const a = makeDeps(null, { recheckEvidence: () => true, answeredSince: async () => null }).deps;
    expect(await evidenceHolds(a, ev, session(), '/f')).toBe(true);
    const b = makeDeps(null, { recheckEvidence: () => true, answeredSince: async () => { throw new Error('io'); } }).deps;
    expect(await evidenceHolds(b, ev, session(), '/f')).toBe(true);
    const c = makeDeps(null, { recheckEvidence: () => true, answeredSince: vi.fn(async () => true) }).deps;
    expect(await evidenceHolds(c, ev, session(), null)).toBe(true);
    expect(c.answeredSince).not.toHaveBeenCalled();
  });

  it('an unparseable observedAt → false even when the predicate holds', async () => {
    const { deps } = makeDeps(null, { recheckEvidence: () => true });
    expect(await evidenceHolds(deps, { kind: 'device-limit', observedAt: 'not a date' }, session(), '/f')).toBe(false);
  });
});

// ── continuityAfterRespawn ───────────────────────────────────────────────

describe('continuityAfterRespawn — the honest §4 result', () => {
  const proved: ProvedMove = {
    kind: 'proved', id: 'id-1', framework: 'claude-code', sourceFile: '/f',
    preStopSize: 1, preStopSha256: 'a', audienceKey: null,
  };

  it('launched with the proved id and the landed home has the file → pending', async () => {
    const { deps } = makeDeps(null, { launchedResumeId: vi.fn(async () => 'id-1'), landedHomeHas: vi.fn(() => true) });
    expect(await continuityAfterRespawn(deps, proved, 'claude-code', 'new-sess', 'acct-dst')).toBe('pending');
    expect(deps.landedHomeHas).toHaveBeenCalledWith('claude-code', 'id-1', 'acct-dst');
    expect(deps.launchedResumeId).toHaveBeenCalledWith('new-sess', 'claude-code');
  });

  it('launched with the proved id but the landed home lacks the file → unknown', async () => {
    const { deps } = makeDeps(null, { launchedResumeId: async () => 'id-1', landedHomeHas: () => false });
    expect(await continuityAfterRespawn(deps, proved, 'claude-code', 'new-sess', 'acct-dst')).toBe('unknown');
  });

  it('launched with no resume id → fresh', async () => {
    const { deps } = makeDeps(null, { launchedResumeId: async () => 'none', landedHomeHas: () => true });
    expect(await continuityAfterRespawn(deps, proved, 'claude-code', 'new-sess', 'acct-dst')).toBe('fresh');
  });

  it('launched with a different id → fresh', async () => {
    const { deps } = makeDeps(null, { launchedResumeId: async () => 'id-2', landedHomeHas: () => true });
    expect(await continuityAfterRespawn(deps, proved, 'claude-code', 'new-sess', 'acct-dst')).toBe('fresh');
  });

  it('launched id unreadable (null or throw) → unknown', async () => {
    const a = makeDeps(null, { launchedResumeId: async () => null, landedHomeHas: () => true }).deps;
    expect(await continuityAfterRespawn(a, proved, 'claude-code', 'new-sess', 'acct-dst')).toBe('unknown');
    const b = makeDeps(null, { launchedResumeId: async () => { throw new Error('ps'); }, landedHomeHas: () => true }).deps;
    expect(await continuityAfterRespawn(b, proved, 'claude-code', 'new-sess', 'acct-dst')).toBe('unknown');
  });

  it('no proof: fresh only when launched with none, otherwise unknown', async () => {
    const none = makeDeps(null, { launchedResumeId: async () => 'none' }).deps;
    expect(await continuityAfterRespawn(none, null, 'claude-code', 'new-sess', 'acct-dst')).toBe('fresh');
    const some = makeDeps(null, { launchedResumeId: async () => 'id-1', landedHomeHas: () => true }).deps;
    expect(await continuityAfterRespawn(some, null, 'claude-code', 'new-sess', 'acct-dst')).toBe('unknown');
  });

  it('Antigravity: the landed-home check is skipped (its copy is post-stop) → pending', async () => {
    const { deps } = makeDeps(null, { launchedResumeId: async () => 'id-1', landedHomeHas: vi.fn(() => false) });
    expect(await continuityAfterRespawn(deps, { ...proved, framework: 'antigravity-cli' }, 'antigravity-cli', 'new', 'acct-dst')).toBe('pending');
    expect(deps.landedHomeHas).not.toHaveBeenCalled();
  });

  it('a throwing landed-home check → unknown', async () => {
    const { deps } = makeDeps(null, { launchedResumeId: async () => 'id-1', landedHomeHas: () => { throw new Error('io'); } });
    expect(await continuityAfterRespawn(deps, proved, 'claude-code', 'new-sess', 'acct-dst')).toBe('unknown');
  });
});

// ── StrandedDeferralCounter ──────────────────────────────────────────────

describe('StrandedDeferralCounter — notify once at the third deferral', () => {
  it('counts, notifies exactly on the 3rd, then suppresses without notifying again', () => {
    const c = new StrandedDeferralCounter();
    expect(StrandedDeferralCounter.NOTICE_AT).toBe(3);
    expect(c.noteDeferral('s')).toBe('counted');
    expect(c.suppressed('s')).toBe(false);
    expect(c.noteDeferral('s')).toBe('counted');
    expect(c.suppressed('s')).toBe(false);
    expect(c.count('s')).toBe(2);
    expect(c.noteDeferral('s')).toBe('notify');
    expect(c.suppressed('s')).toBe(true);
    expect(c.noteDeferral('s')).toBe('counted');
    expect(c.noteDeferral('s')).toBe('counted');
    expect(c.count('s')).toBe(5);
    expect(c.suppressed('s')).toBe(true);
  });

  it('sessions are counted independently', () => {
    const c = new StrandedDeferralCounter();
    c.noteDeferral('a'); c.noteDeferral('a');
    expect(c.noteDeferral('b')).toBe('counted');
    expect(c.count('a')).toBe(2);
    expect(c.count('b')).toBe(1);
    expect(c.noteDeferral('a')).toBe('notify');
    expect(c.suppressed('b')).toBe(false);
  });

  it('reset clears the count and the suppression; a new run of three notifies again', () => {
    const c = new StrandedDeferralCounter();
    c.noteDeferral('s'); c.noteDeferral('s'); c.noteDeferral('s');
    expect(c.suppressed('s')).toBe(true);
    c.reset('s');
    expect(c.count('s')).toBe(0);
    expect(c.suppressed('s')).toBe(false);
    expect(c.noteDeferral('s')).toBe('counted');
    expect(c.noteDeferral('s')).toBe('counted');
    expect(c.noteDeferral('s')).toBe('notify');
  });

  it('forget removes the session; an unknown session reads as 0 and not suppressed', () => {
    const c = new StrandedDeferralCounter();
    c.noteDeferral('s'); c.noteDeferral('s'); c.noteDeferral('s');
    c.forget('s');
    expect(c.count('s')).toBe(0);
    expect(c.suppressed('s')).toBe(false);
    expect(c.count('never')).toBe(0);
    expect(c.suppressed('never')).toBe(false);
  });
});
