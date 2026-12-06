// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Unit tests for moveContinuityWiring — the server's MoveContinuityDeps
 * (docs/specs/account-move-continuity-repair.md §2–§4): the positive wall
 * reading, the live source-cannot-serve re-check per kind, "answered since"
 * read from a real transcript/rollout, resume ids parsed from argument lines,
 * the carrier read/save against a real TopicResumeMap and a fake Slack carrier,
 * and the Antigravity proof read from a real conversation store on disk.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  WALL_READING_MAX_AGE_MS,
  positiveWallReading,
  recheckSourceCannotServe,
  answeredSinceFromFile,
  resumeIdFromArgs,
  buildMoveContinuityDeps,
  buildAgyMoveDeps,
  type MoveContinuityWiringInput,
} from '../../src/core/moveContinuityWiring.js';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';
import type { CarrierTarget } from '../../src/core/moveContinuity.js';
import { TopicResumeMap } from '../../src/core/TopicResumeMap.js';
import { resetRolloutLookupState } from '../../src/providers/adapters/openai-codex/observability/sessionPaths.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { codexHomeOf, localPartitionOf, uuidV7At, writeRollout } from '../helpers/codexArchiveFixture.js';

const dirs: string[] = [];

beforeEach(() => {
  resetRolloutLookupState();
});

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/moveContinuityWiring.test.ts:cleanup' });
  }
  resetRolloutLookupState();
  vi.restoreAllMocks();
});

function tmpDir(prefix = 'move-continuity-wiring-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

const NOW = Date.parse('2026-12-01T12:00:00.000Z');
const iso = (ms: number): string => new Date(ms).toISOString();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

function account(extra: Partial<SubscriptionAccount> = {}): SubscriptionAccount {
  return {
    id: 'acct-src',
    nickname: 'src',
    email: 'src@example.com',
    provider: 'anthropic',
    framework: 'claude-code',
    configHome: '/nonexistent/acct-src',
    status: 'active',
    enrolledAt: iso(NOW - 30 * 24 * HOUR),
    version: 1,
    ...extra,
  };
}

function quota(extra: Partial<AccountQuotaSnapshot> = {}): AccountQuotaSnapshot {
  return { measuredAt: iso(NOW - 5 * MIN), ...extra };
}

// ── positiveWallReading ──────────────────────────────────────────────────

describe('positiveWallReading — fresh, provider-measured, at the limit, reset ahead', () => {
  const atWall = { utilizationPct: 100, resetsAt: iso(NOW + HOUR) };

  it('holds for a fresh reading with a window at 100% and its reset ahead', () => {
    const a = account({ lastQuota: quota({ fiveHour: atWall }) });
    expect(positiveWallReading(a, NOW)).toEqual({ holds: true, fetchedAt: iso(NOW - 5 * MIN) });
  });

  it('any of the three windows counts (sevenDay, fable), and > 100 counts too', () => {
    expect(positiveWallReading(account({ lastQuota: quota({ fiveHour: { utilizationPct: 10, resetsAt: iso(NOW + HOUR) }, sevenDay: atWall }) }), NOW).holds).toBe(true);
    expect(positiveWallReading(account({ lastQuota: quota({ fable: { utilizationPct: 104, resetsAt: iso(NOW + HOUR) } }) }), NOW).holds).toBe(true);
  });

  it('age boundary: exactly 30 min old still holds; one ms older does not', () => {
    expect(WALL_READING_MAX_AGE_MS).toBe(30 * MIN);
    const edge = account({ lastQuota: quota({ measuredAt: iso(NOW - 30 * MIN), fiveHour: atWall }) });
    expect(positiveWallReading(edge, NOW).holds).toBe(true);
    const stale = account({ lastQuota: quota({ measuredAt: iso(NOW - 30 * MIN - 1), fiveHour: atWall }) });
    expect(positiveWallReading(stale, NOW)).toEqual({ holds: false, fetchedAt: iso(NOW - 30 * MIN - 1) });
  });

  it('below the limit (99.9%) → false', () => {
    const a = account({ lastQuota: quota({ fiveHour: { utilizationPct: 99.9, resetsAt: iso(NOW + HOUR) } }) });
    expect(positiveWallReading(a, NOW).holds).toBe(false);
  });

  it('reset already passed (or exactly now, or unparseable) → false', () => {
    for (const resetsAt of [iso(NOW - 1), iso(NOW), '']) {
      const a = account({ lastQuota: quota({ fiveHour: { utilizationPct: 100, resetsAt } }) });
      expect(positiveWallReading(a, NOW).holds).toBe(false);
    }
    const ahead = account({ lastQuota: quota({ fiveHour: { utilizationPct: 100, resetsAt: iso(NOW + 1) } }) });
    expect(positiveWallReading(ahead, NOW).holds).toBe(true);
  });

  it('a synthesized reading (rollout read time) never counts', () => {
    const a = account({ lastQuota: quota({ fiveHour: atWall, measuredAtSynthesized: true }) });
    expect(positiveWallReading(a, NOW)).toEqual({ holds: false, fetchedAt: null });
  });

  it('no account, no quota, or no measuredAt → false', () => {
    expect(positiveWallReading(null, NOW).holds).toBe(false);
    expect(positiveWallReading(undefined, NOW).holds).toBe(false);
    expect(positiveWallReading(account(), NOW).holds).toBe(false);
    expect(positiveWallReading(account({ lastQuota: { fiveHour: atWall } }), NOW).holds).toBe(false);
  });
});

// ── recheckSourceCannotServe ─────────────────────────────────────────────

describe('recheckSourceCannotServe — usage-wall', () => {
  const observedAt = iso(NOW - 20 * MIN);
  const ev = { kind: 'usage-wall' as const, observedAt };
  const cause = () => null;

  it('a newer real reading below the limit → false (the wall cleared)', () => {
    const a = account({ lastQuota: quota({ measuredAt: iso(NOW - 5 * MIN), fiveHour: { utilizationPct: 40, resetsAt: iso(NOW + HOUR) } }) });
    expect(recheckSourceCannotServe(ev, a, NOW, cause)).toBe(false);
  });

  it('a newer real reading still at the wall with the reset ahead → true', () => {
    const a = account({ lastQuota: quota({ measuredAt: iso(NOW - 5 * MIN), fiveHour: { utilizationPct: 100, resetsAt: iso(NOW + HOUR) } }) });
    expect(recheckSourceCannotServe(ev, a, NOW, cause)).toBe(true);
  });

  it('no reading newer than the observation and a known reset ahead → true (even if that reading is old)', () => {
    const a = account({ lastQuota: quota({ measuredAt: iso(NOW - 2 * HOUR), sevenDay: { utilizationPct: 100, resetsAt: iso(NOW + HOUR) } }) });
    expect(recheckSourceCannotServe(ev, a, NOW, cause)).toBe(true);
  });

  it('no newer reading but the known reset has passed → false', () => {
    const a = account({ lastQuota: quota({ measuredAt: iso(NOW - 2 * HOUR), fiveHour: { utilizationPct: 100, resetsAt: iso(NOW - MIN) } }) });
    expect(recheckSourceCannotServe(ev, a, NOW, cause)).toBe(false);
  });

  it('no quota at all, no account, or an unparseable observation → false', () => {
    expect(recheckSourceCannotServe(ev, account(), NOW, cause)).toBe(false);
    expect(recheckSourceCannotServe(ev, null, NOW, cause)).toBe(false);
    const a = account({ lastQuota: quota({ measuredAt: iso(NOW - 2 * HOUR), fiveHour: { utilizationPct: 100, resetsAt: iso(NOW + HOUR) } }) });
    expect(recheckSourceCannotServe({ kind: 'usage-wall', observedAt: 'nope' }, a, NOW, cause)).toBe(false);
  });
});

describe('recheckSourceCannotServe — login-expired, device-limit, login-loss', () => {
  const at = iso(NOW - MIN);

  it('login-expired needs needs-reauth AND the observed cli-login-expired cause', () => {
    const cause = vi.fn(() => 'cli-login-expired-observed');
    expect(recheckSourceCannotServe({ kind: 'login-expired', observedAt: at }, account({ status: 'needs-reauth' }), NOW, cause)).toBe(true);
    expect(cause).toHaveBeenCalledWith('acct-src');
    expect(recheckSourceCannotServe({ kind: 'login-expired', observedAt: at }, account({ status: 'active' }), NOW, cause)).toBe(false);
    expect(recheckSourceCannotServe({ kind: 'login-expired', observedAt: at }, account({ status: 'needs-reauth' }), NOW, () => 'refresh-token-revoked')).toBe(false);
    expect(recheckSourceCannotServe({ kind: 'login-expired', observedAt: at }, account({ status: 'needs-reauth' }), NOW, () => null)).toBe(false);
  });

  it('device-limit follows isDeviceLimitBenched — a benched account with a fresh successful usage reading still holds', () => {
    const benched = account({
      framework: 'codex-cli', provider: 'openai', status: 'needs-reauth', statusCause: 'codex-device-limit',
      lastQuota: quota({ measuredAt: iso(NOW - MIN), fiveHour: { utilizationPct: 12, resetsAt: iso(NOW + HOUR) } }),
    });
    expect(recheckSourceCannotServe({ kind: 'device-limit', observedAt: at }, benched, NOW, () => null)).toBe(true);
    expect(recheckSourceCannotServe({ kind: 'device-limit', observedAt: at }, account({ status: 'needs-reauth' }), NOW, () => null)).toBe(false);
    expect(recheckSourceCannotServe({ kind: 'device-limit', observedAt: at }, account({ status: 'active', statusCause: 'codex-device-limit' }), NOW, () => null)).toBe(false);
  });

  it('login-loss follows requiresOwnerRelogin', () => {
    const drift = (repairState: 'planned' | 'owner-relogin-required', actualAccountId: string) => account({
      identityDrifted: true,
      identityDrift: { expectedAccountId: 'acct-src', actualAccountId, slot: 's1', detectedAt: at, lastConfirmedAt: at, repairState },
    });
    const ev = { kind: 'login-loss' as const, observedAt: at };
    expect(recheckSourceCannotServe(ev, drift('owner-relogin-required', 'acct-other'), NOW, () => null)).toBe(true);
    expect(recheckSourceCannotServe(ev, drift('planned', 'missing-local-login'), NOW, () => null)).toBe(true);
    expect(recheckSourceCannotServe(ev, drift('planned', 'acct-other'), NOW, () => null)).toBe(false);
    expect(recheckSourceCannotServe(ev, account(), NOW, () => null)).toBe(false);
  });
});

// ── answeredSinceFromFile ────────────────────────────────────────────────

describe('answeredSinceFromFile — has the session completed a turn after the observation?', () => {
  const OBS = Date.parse('2026-12-01T10:00:00.000Z');
  const at = (deltaMs: number) => iso(OBS + deltaMs);
  const jl = (...recs: unknown[]) => recs.map((r) => JSON.stringify(r)).join('\n') + '\n';
  function file(content: string): string {
    const f = path.join(tmpDir(), 'conv.jsonl');
    fs.writeFileSync(f, content);
    return f;
  }

  it('Claude: an assistant entry after the observation → true', async () => {
    const f = file(jl(
      { type: 'user', timestamp: at(-10_000) },
      { type: 'assistant', timestamp: at(5_000) },
    ));
    expect(await answeredSinceFromFile('claude-code', f, OBS)).toBe(true);
  });

  it('reads backwards across chunk boundaries: an answer well before the last 256 KB is still found', async () => {
    const filler = Array.from({ length: 3000 }, (_, i) => ({ type: 'progress', note: 'x'.repeat(200), i }));
    const f = file(jl({ type: 'user', timestamp: at(-10_000) }, { type: 'assistant', timestamp: at(5_000) }, ...filler));
    expect(fs.statSync(f).size).toBeGreaterThan(512 * 1024);
    expect(await answeredSinceFromFile('claude-code', f, OBS)).toBe(true);
  });

  it('a file with no trailing newline still has its last line read', async () => {
    const f = file(JSON.stringify({ type: 'user', timestamp: at(-10_000) }) + '\n' + JSON.stringify({ type: 'assistant', timestamp: at(5_000) }));
    expect(await answeredSinceFromFile('claude-code', f, OBS)).toBe(true);
  });

  it('beyond the byte bound the answer is not seen (bounded read) → false', async () => {
    const filler = Array.from({ length: 200 }, (_, i) => ({ type: 'progress', note: 'x'.repeat(200), i }));
    const f = file(jl({ type: 'assistant', timestamp: at(5_000) }, ...filler));
    expect(await answeredSinceFromFile('claude-code', f, OBS, 4096)).toBe(false);
  });

  it('Claude: an API-error assistant entry is skipped, so the older real answer decides → false', async () => {
    const f = file(jl(
      { type: 'user', timestamp: at(-20_000) },
      { type: 'assistant', timestamp: at(-5_000) },
      { type: 'assistant', isApiErrorMessage: true, timestamp: at(5_000) },
    ));
    expect(await answeredSinceFromFile('claude-code', f, OBS)).toBe(false);
  });

  it('Claude: only entries older than the observation → false; a newer user entry alone → false', async () => {
    expect(await answeredSinceFromFile('claude-code', file(jl(
      { type: 'user', timestamp: at(-20_000) },
      { type: 'assistant', timestamp: at(-10_000) },
    )), OBS)).toBe(false);
    expect(await answeredSinceFromFile('claude-code', file(jl(
      { type: 'assistant', timestamp: at(-10_000) },
      { type: 'user', timestamp: at(10_000) },
    )), OBS)).toBe(false);
  });

  it('Claude: an assistant entry at exactly the observation time is not "since" → false', async () => {
    expect(await answeredSinceFromFile('claude-code', file(jl({ type: 'assistant', timestamp: at(0) })), OBS)).toBe(false);
  });

  it('Codex: event_msg task_complete after the observation → true; before → false', async () => {
    const after = file(jl(
      { type: 'event_msg', timestamp: at(-5_000), payload: { type: 'task_started' } },
      { type: 'event_msg', timestamp: at(5_000), payload: { type: 'task_complete' } },
    ));
    expect(await answeredSinceFromFile('codex-cli', after, OBS)).toBe(true);
    const before = file(jl(
      { type: 'event_msg', timestamp: at(-5_000), payload: { type: 'task_complete' } },
      { type: 'event_msg', timestamp: at(3_000), payload: { type: 'task_started' } },
    ));
    expect(await answeredSinceFromFile('codex-cli', before, OBS)).toBe(false);
  });

  it('Codex ignores Claude-shaped assistant entries (framework decides the record kind)', async () => {
    const f = file(jl({ type: 'assistant', timestamp: at(5_000) }));
    expect(await answeredSinceFromFile('codex-cli', f, OBS)).toBe(false);
    expect(await answeredSinceFromFile('claude-code', f, OBS)).toBe(true);
  });

  it('an unreadable file → null; malformed lines are skipped', async () => {
    expect(await answeredSinceFromFile('claude-code', path.join(tmpDir(), 'missing.jsonl'), OBS)).toBeNull();
    const f = file(JSON.stringify({ type: 'assistant', timestamp: at(5_000) }) + '\n{not json\n');
    expect(await answeredSinceFromFile('claude-code', f, OBS)).toBe(true);
  });
});

// ── resumeIdFromArgs ─────────────────────────────────────────────────────

describe('resumeIdFromArgs — parse the launched resume id', () => {
  const ID = '0f1e2d3c-4b5a-4968-8776-655443322110';

  it('claude: --resume <id> and --resume=<id>; absent → none', () => {
    expect(resumeIdFromArgs(`claude --dangerously-skip-permissions --resume ${ID}`, 'claude-code')).toBe(ID);
    expect(resumeIdFromArgs(`/usr/local/bin/claude --resume=${ID} --model x`, 'claude-code')).toBe(ID);
    expect(resumeIdFromArgs('claude --dangerously-skip-permissions', 'claude-code')).toBe('none');
    expect(resumeIdFromArgs('claude --resume abc', 'claude-code')).toBe('none'); // too short to be an id
  });

  it('codex: resume <id>; absent → none', () => {
    expect(resumeIdFromArgs(`codex --yolo resume ${ID}`, 'codex-cli')).toBe(ID);
    expect(resumeIdFromArgs('codex --yolo', 'codex-cli')).toBe('none');
    expect(resumeIdFromArgs(`codex --resume=${ID}`, 'codex-cli')).toBe('none');
  });

  it('antigravity: --conversation=<id> or --conversation <id>; a claude flag is not one', () => {
    expect(resumeIdFromArgs(`agy --conversation=${ID}`, 'antigravity-cli')).toBe(ID);
    expect(resumeIdFromArgs(`agy --conversation ${ID}`, 'antigravity-cli')).toBe(ID);
    expect(resumeIdFromArgs(`agy --resume ${ID}`, 'antigravity-cli')).toBe('none');
  });
});

// ── buildMoveContinuityDeps ──────────────────────────────────────────────

function baseInput(extra: Partial<MoveContinuityWiringInput> = {}): MoveContinuityWiringInput {
  return {
    topicResumeMap: null,
    slack: null,
    getAccount: () => null,
    needsReauthCause: () => null,
    raiseLostResume: vi.fn(),
    tmuxPath: '/nonexistent/tmux',
    now: () => NOW,
    ...extra,
  };
}

describe('buildMoveContinuityDeps — Telegram carrier over a real TopicResumeMap', () => {
  function setup() {
    const stateDir = tmpDir('move-wiring-state-');
    const fakeHome = tmpDir('move-wiring-codexhome-');
    const codexHome = codexHomeOf(fakeHome);
    const when = new Date();
    const id = uuidV7At(when, 4242);
    writeRollout(fakeHome, id, localPartitionOf(when));
    const map = new TopicResumeMap(stateDir, tmpDir('move-wiring-project-'));
    map.setAccountHomeResolver((acct) => (acct === 'acct-src' ? codexHome : null));
    const deps = buildMoveContinuityDeps(baseInput({ topicResumeMap: map }));
    return { map, deps, id, codexHome };
  }
  const TG: CarrierTarget = { platform: 'telegram', topicId: 77 };

  it('carrierSave writes the framework slot and carrierRead returns it for that framework only', () => {
    const { deps, id } = setup();
    expect(deps.carrierRead(TG, 'codex-cli')).toBeNull();
    expect(deps.carrierSave(TG, id, 'codex-cli', 'acct-src', 'sess-tg')).toBe(true);
    expect(deps.carrierRead(TG, 'codex-cli')).toBe(id);
    expect(deps.carrierRead(TG, 'claude-code')).toBeNull();
    expect(deps.carrierRead({ platform: 'telegram', topicId: 78 }, 'codex-cli')).toBeNull();
  });

  it('a gated (refused) write returns false and leaves nothing to read', () => {
    const { map, deps, id } = setup();
    map.setWriteGate(() => ({ allowed: false, reason: 'pinned' }));
    expect(deps.carrierSave(TG, id, 'codex-cli', 'acct-src', 'sess-tg')).toBe(false);
    expect(deps.carrierRead(TG, 'codex-cli')).toBeNull();
  });

  it('no TopicResumeMap wired → read null, save false', () => {
    const deps = buildMoveContinuityDeps(baseInput());
    expect(deps.carrierRead(TG, 'claude-code')).toBeNull();
    expect(deps.carrierSave(TG, 'abc', 'claude-code', null, 's')).toBe(false);
  });

  it('landedHomeHas finds the Codex rollout in the landed account home, not elsewhere', () => {
    const { id, codexHome } = setup();
    const deps = buildMoveContinuityDeps(baseInput({
      getAccount: (acct) => (acct === 'acct-dst' ? account({ id: 'acct-dst', configHome: codexHome, framework: 'codex-cli' }) : null),
    }));
    expect(deps.landedHomeHas('codex-cli', id, 'acct-dst')).toBe(true);
    const other = tmpDir('move-wiring-empty-');
    const deps2 = buildMoveContinuityDeps(baseInput({
      getAccount: (acct) => (acct === 'acct-dst' ? account({ id: 'acct-dst', configHome: other, framework: 'codex-cli' }) : null),
    }));
    expect(deps2.landedHomeHas('codex-cli', id, 'acct-dst')).toBe(false);
  });
});

describe('buildMoveContinuityDeps — Slack carrier (legacy entries have no framework)', () => {
  function fakeSlack(initial?: { uuid: string; framework: string | null }) {
    const store = new Map<string, { uuid: string; framework: string | null }>();
    if (initial) store.set('C1', initial);
    return {
      store,
      peekChannelResume: vi.fn((k: string) => store.get(k) ?? null),
      saveChannelResume: vi.fn((k: string, uuid: string) => { store.set(k, { uuid, framework: store.get(k)?.framework ?? null }); }),
    };
  }
  const SL: CarrierTarget = { platform: 'slack', routingKey: 'C1' };

  it('a legacy (framework null) entry reads as claude-code and not as codex-cli', () => {
    const slack = fakeSlack({ uuid: 'legacy-uuid', framework: null });
    const deps = buildMoveContinuityDeps(baseInput({ slack }));
    expect(deps.carrierRead(SL, 'claude-code')).toBe('legacy-uuid');
    expect(deps.carrierRead(SL, 'codex-cli')).toBeNull();
    expect(deps.carrierRead({ platform: 'slack', routingKey: 'C2' }, 'claude-code')).toBeNull();
  });

  it('a tagged codex entry reads only for codex-cli', () => {
    const deps = buildMoveContinuityDeps(baseInput({ slack: fakeSlack({ uuid: 'th-1', framework: 'codex-cli' }) }));
    expect(deps.carrierRead(SL, 'codex-cli')).toBe('th-1');
    expect(deps.carrierRead(SL, 'claude-code')).toBeNull();
  });

  it('carrierSave passes id, session and account; true only when the read-back matches id and framework', () => {
    const slack = fakeSlack();
    const deps = buildMoveContinuityDeps(baseInput({ slack }));
    expect(deps.carrierSave(SL, 'new-uuid', 'claude-code', 'acct-src', 'sess-sl')).toBe(true);
    expect(slack.saveChannelResume).toHaveBeenCalledWith('C1', 'new-uuid', 'sess-sl', 'acct-src');
    // The fake stores framework null (legacy), which reads as claude-code — so a codex save is not proved.
    expect(deps.carrierSave(SL, 'th-2', 'codex-cli', null, 'sess-sl')).toBe(false);
    expect(slack.saveChannelResume).toHaveBeenLastCalledWith('C1', 'th-2', 'sess-sl', undefined);
  });

  it('a save the adapter silently dropped (gate) is reported as not kept', () => {
    const slack = fakeSlack({ uuid: 'old-uuid', framework: null });
    slack.saveChannelResume.mockImplementation(() => { /* gated: no write */ });
    const deps = buildMoveContinuityDeps(baseInput({ slack }));
    expect(deps.carrierSave(SL, 'new-uuid', 'claude-code', null, 's')).toBe(false);
  });

  it('a gated save that returns false is not kept even when the old entry already holds the same id', () => {
    const slack = fakeSlack({ uuid: 'same-uuid', framework: null });
    slack.saveChannelResume.mockImplementation(() => false);
    const deps = buildMoveContinuityDeps(baseInput({ slack }));
    expect(deps.carrierSave(SL, 'same-uuid', 'claude-code', null, 's')).toBe(false);
  });

  it('no Slack adapter → read null, save false', () => {
    const deps = buildMoveContinuityDeps(baseInput());
    expect(deps.carrierRead(SL, 'claude-code')).toBeNull();
    expect(deps.carrierSave(SL, 'x', 'claude-code', null, 's')).toBe(false);
  });
});

describe('buildMoveContinuityDeps — homes, evidence, audience', () => {
  it('accountHome expands ~ and is null for an unknown or null account', () => {
    const deps = buildMoveContinuityDeps(baseInput({
      getAccount: (acct) => (acct === 'acct-src' ? account({ configHome: '~/.claude-src' }) : null),
    }));
    expect(deps.accountHome('acct-src', 'claude-code')).toBe(path.join(os.homedir(), '.claude-src'));
    expect(deps.accountHome('acct-unknown', 'claude-code')).toBeNull();
    expect(deps.accountHome(null, 'claude-code')).toBeNull();
  });

  it('recheckEvidence reads the source account live and is false without a source account', () => {
    const getAccount = vi.fn(() => account({ status: 'needs-reauth', statusCause: 'codex-device-limit' as const }));
    const deps = buildMoveContinuityDeps(baseInput({ getAccount }));
    const ev = { kind: 'device-limit' as const, observedAt: iso(NOW - MIN) };
    expect(deps.recheckEvidence(ev, 'acct-src')).toBe(true);
    expect(getAccount).toHaveBeenCalledWith('acct-src');
    expect(deps.recheckEvidence(ev, null)).toBe(false);
  });

  it('audience is wired only when both the key and the lock are given; Telegram locks, Slack does not', async () => {
    expect(buildMoveContinuityDeps(baseInput({ audienceKeyForTopic: () => 'k' })).audience).toBeUndefined();
    const lockSpy = vi.fn(async (_ref: string, fn: () => Promise<unknown>) => fn());
    const withConversationLock = lockSpy as unknown as NonNullable<MoveContinuityWiringInput['withConversationLock']>;
    const deps = buildMoveContinuityDeps(baseInput({ audienceKeyForTopic: (t) => `aud-${t}`, withConversationLock }));
    expect(deps.audience).toBeDefined();
    expect(deps.audience!.key({ platform: 'telegram', topicId: 9 })).toBe('aud-9');
    expect(deps.audience!.key({ platform: 'slack', routingKey: 'C1' })).toBeNull();
    expect(await deps.audience!.withLock({ platform: 'telegram', topicId: 9 }, async () => 'tg')).toBe('tg');
    expect(lockSpy).toHaveBeenCalledTimes(1);
    expect(lockSpy).toHaveBeenCalledWith('telegram:9', expect.any(Function));
    expect(await deps.audience!.withLock({ platform: 'slack', routingKey: 'C1' }, async () => 'sl')).toBe('sl');
    expect(lockSpy).toHaveBeenCalledTimes(1);
  });

  it('agy is passed through only when given', () => {
    expect(buildMoveContinuityDeps(baseInput()).agy).toBeUndefined();
    const agy = { resolveId: () => null, preconditions: () => ({ ok: true as const }) };
    expect(buildMoveContinuityDeps(baseInput({ agy })).agy).toBe(agy);
  });
});

// ── buildAgyMoveDeps ─────────────────────────────────────────────────────

describe('buildAgyMoveDeps — reads the real Antigravity conversation store', () => {
  const CONV = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d';

  function setup(entries: Record<string, Record<string, unknown>>) {
    const stateDir = tmpDir('agy-state-');
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'agy-topic-sessions.json'), JSON.stringify(entries, null, 2));
    return stateDir;
  }
  function home(withConversation: string | null): string {
    const h = tmpDir('agy-home-');
    if (withConversation) {
      const conv = path.join(h, '.gemini', 'antigravity-cli', 'conversations');
      fs.mkdirSync(conv, { recursive: true });
      fs.writeFileSync(path.join(conv, `${withConversation}.db`), 'sqlite-bytes');
    }
    return h;
  }
  function entry(srcHome: string, extra: Record<string, unknown> = {}) {
    return {
      logFile: path.join(srcHome, 'missing-run.log'),
      home: srcHome,
      accountId: 'acct-src',
      sessionName: 'agy-sess',
      conversationId: CONV,
      updatedAt: iso(NOW),
      ...extra,
    };
  }

  it('resolveId returns the stored conversation id for the session, null for an unknown session', () => {
    const src = home(CONV);
    const agy = buildAgyMoveDeps({ stateDir: setup({ 'telegram:5': entry(src) }), targetConfigHome: () => home(null) });
    expect(agy.resolveId('agy-sess')).toBe(CONV);
    expect(agy.resolveId('other-sess')).toBeNull();
  });

  it('resolveId with no stored id and no readable log → null', () => {
    const src = home(CONV);
    const agy = buildAgyMoveDeps({ stateDir: setup({ 'telegram:5': entry(src, { conversationId: null }) }), targetConfigHome: () => home(null) });
    expect(agy.resolveId('agy-sess')).toBeNull();
  });

  it('preconditions hold: same owner, the conversation in the source home, a writable target', () => {
    const src = home(CONV);
    const target = home(null);
    const targetConfigHome = vi.fn(() => target);
    const agy = buildAgyMoveDeps({ stateDir: setup({ 'telegram:5': entry(src) }), targetConfigHome });
    expect(agy.preconditions('agy-sess', CONV, 'acct-src', 'acct-dst')).toEqual({ ok: true });
    expect(targetConfigHome).toHaveBeenCalledWith('acct-dst');
  });

  it('the conversation missing from the source home → source-file-not-found', () => {
    const src = home(null);
    const agy = buildAgyMoveDeps({ stateDir: setup({ 'telegram:5': entry(src) }), targetConfigHome: () => home(null) });
    expect(agy.preconditions('agy-sess', CONV, 'acct-src', 'acct-dst')).toEqual({ ok: false, why: 'source-file-not-found' });
  });

  it('no store entry for the session, or no conversation id → no-session-id', () => {
    const src = home(CONV);
    const agy = buildAgyMoveDeps({ stateDir: setup({ 'telegram:5': entry(src) }), targetConfigHome: () => home(null) });
    expect(agy.preconditions('other-sess', CONV, 'acct-src', 'acct-dst')).toEqual({ ok: false, why: 'no-session-id' });
    expect(agy.preconditions('agy-sess', null, 'acct-src', 'acct-dst')).toEqual({ ok: false, why: 'no-session-id' });
  });

  it('target home unknown or not a directory → target-not-writable', () => {
    const src = home(CONV);
    const stateDir = setup({ 'telegram:5': entry(src) });
    expect(buildAgyMoveDeps({ stateDir, targetConfigHome: () => null }).preconditions('agy-sess', CONV, 'acct-src', 'acct-dst'))
      .toEqual({ ok: false, why: 'target-not-writable' });
    const missingDir = path.join(tmpDir('agy-parent-'), 'does-not-exist');
    expect(buildAgyMoveDeps({ stateDir, targetConfigHome: () => missingDir }).preconditions('agy-sess', CONV, 'acct-src', 'acct-dst'))
      .toEqual({ ok: false, why: 'target-not-writable' });
  });

  it('different owners → other-owner; an unreadable principal → principal-unreadable', () => {
    const src = home(CONV);
    const stateDir = setup({ 'telegram:5': entry(src) });
    const target = home(null);
    const other = buildAgyMoveDeps({ stateDir, targetConfigHome: () => target, principalOf: (a) => (a === 'acct-dst' ? 'owner-b' : 'owner-a') });
    expect(other.preconditions('agy-sess', CONV, 'acct-src', 'acct-dst')).toEqual({ ok: false, why: 'other-owner' });
    const broken = buildAgyMoveDeps({ stateDir, targetConfigHome: () => target, principalOf: () => { throw new Error('no roster'); } });
    expect(broken.preconditions('agy-sess', CONV, 'acct-src', 'acct-dst')).toEqual({ ok: false, why: 'principal-unreadable' });
  });

  it('a null source account falls back to the entry account for the principal lookup', () => {
    const src = home(CONV);
    const principalOf = vi.fn((a: string | null) => (a === 'acct-src' || a === 'acct-dst' ? 'owner-a' : null));
    const agy = buildAgyMoveDeps({ stateDir: setup({ 'telegram:5': entry(src) }), targetConfigHome: () => home(null), principalOf });
    expect(agy.preconditions('agy-sess', CONV, null, 'acct-dst')).toEqual({ ok: true });
    expect(principalOf).toHaveBeenCalledWith('acct-src');
  });

  it('each call re-reads the store from disk (a fresh read per move)', () => {
    const src = home(CONV);
    const stateDir = setup({});
    const agy = buildAgyMoveDeps({ stateDir, targetConfigHome: () => home(null) });
    expect(agy.resolveId('agy-sess')).toBeNull();
    fs.writeFileSync(path.join(stateDir, 'state', 'agy-topic-sessions.json'), JSON.stringify({ 'telegram:5': entry(src) }));
    expect(agy.resolveId('agy-sess')).toBe(CONV);
  });
});
