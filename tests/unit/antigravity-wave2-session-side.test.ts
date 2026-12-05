/**
 * Wave 2 (helper B): D91 pid + CLI corroboration before a log wall is published, D89 the
 * reviewer door passes `nextReviewerDoorMetered`, D82 the `framework` capability kind (the
 * D115 divisor's registry source), P23 run intervals merged before serving.
 */
import { describe, it, expect } from 'vitest';
import { agyLogQuotaWallRecord, agyLogRunPid, agyOwnLogRecords } from '../../src/providers/adapters/antigravity-cli/observability/sessionId.js';
import { agyCliUsageShowsExhausted, noteAgySessionLog } from '../../src/providers/adapters/antigravity-cli/transport/agySessionPlacement.js';
import { AntigravityQuotaGate, placeAntigravityWork } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { antigravityNextReviewerDoorMetered, detectAntigravityReviewer } from '../../src/core/crossModelReviewer.js';
import {
  AGY_ENABLED_CAPABILITY_ID,
  CapabilityRegistryReceiver,
  agyFrameworkCapabilityEntries,
  agyReadyMachinesFromReceiver,
  agyReadyMachinesFromRows,
  agySignedInCapabilityId,
  classifyProjection,
  validateProjection,
  type CapabilityProjection,
} from '../../src/core/CapabilityRegistry.js';
import { mergeAgyRunIntervals } from '../../src/providers/adapters/antigravity-cli/runIntervals.js';
import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const NOW = Date.parse('2026-12-02T06:00:00Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
function q(five: number, week: number): AccountQuotaSnapshot {
  const w = (rem: number, reset: number) => ({ utilizationPct: 100 - rem, resetsAt: iso(reset) });
  return { source: 'antigravity-usage-page', measuredAt: iso(NOW - 600_000), groups: { gemini: { fiveHour: w(five, NOW + 5 * HOUR), sevenDay: w(week, NOW + 7 * 24 * HOUR) } } } as AccountQuotaSnapshot;
}
function acct(id: string, lastQuota: AccountQuotaSnapshot | null): SubscriptionAccount {
  return { id, nickname: id, email: `${id}@example.com`, provider: 'google', framework: 'antigravity-cli', configHome: `/homes/${id}`, status: 'active', lastQuota, enrolledAt: iso(NOW - 1e9), version: 1 } as SubscriptionAccount;
}
const rec = (pid: number, src: string, msg: string, lvl = 'I') => `${lvl}1202 06:00:00.123456 ${String(pid).padStart(7)} ${src}] ${msg}`;
const RUN_PID = 831;
const head = `${rec(RUN_PID, 'main.go:10', 'agy starting')}\n${rec(RUN_PID, 'auth.go:20', 'applyAuthResult: email=a@example.com, ok')}\n`;
const wallLine = (pid: number) => rec(pid, 'server.go:88', 'request failed: status=RESOURCE_EXHAUSTED model out of quota', 'W');

describe('D91: log records carry their pid', () => {
  it('parses the pid from the glog prefix; the run pid is the first own record', () => {
    expect(agyOwnLogRecords(head).map((r) => r.pid)).toEqual([RUN_PID, RUN_PID]);
    expect(agyLogRunPid(head)).toBe(RUN_PID);
    expect(agyLogRunPid('no records here')).toBeNull();
    expect(agyLogQuotaWallRecord(`${head}${wallLine(4242)}\n`)).toEqual({ message: expect.stringContaining('RESOURCE_EXHAUSTED'), pid: 4242 });
  });
});

describe('D91/D116: a session-log wall is published only with pid match AND CLI agreement', () => {
  const cases: Array<[string, number, boolean, boolean]> = [
    ['pid matches + CLI agrees ⇒ publishable', RUN_PID, true, true],
    ['pid matches, no CLI agreement ⇒ local only', RUN_PID, false, false],
    ['another pid (forged prefix in tool output), CLI agrees ⇒ local only', 9999, true, false],
  ];
  for (const [name, pid, cliAgrees, publishable] of cases) {
    it(name, () => {
      const gate = new AntigravityQuotaGate();
      expect(noteAgySessionLog({ logText: `${head}${wallLine(pid)}\n`, accountId: 'agy-1', nowMs: NOW, gate, runPid: RUN_PID, cliAgrees })).toBe(true);
      expect(gate.wallUntil('agy-1', NOW)).not.toBeNull(); // always walls HERE
      expect(gate.load('agy-1').walls.gemini?.publishable).toBe(publishable);
    });
  }
  it('an unknown run pid never corroborates', () => {
    const gate = new AntigravityQuotaGate();
    noteAgySessionLog({ logText: `${wallLine(RUN_PID)}\n`, accountId: 'agy-1', nowMs: NOW, gate, runPid: null, cliAgrees: true });
    expect(gate.load('agy-1').walls.gemini?.publishable).toBe(false);
  });
});

describe('D91: CLI /usage corroboration helper', () => {
  const snap = (over: Partial<AccountQuotaSnapshot> & { util?: number; at?: number } = {}): AccountQuotaSnapshot => ({
    source: 'antigravity-cli-usage',
    measuredAt: new Date(over.at ?? NOW - 60_000).toISOString(),
    groups: { gemini: { fiveHour: { utilizationPct: over.util ?? 100, resetsAt: new Date(NOW + 3_600_000).toISOString() } } },
  } as unknown as AccountQuotaSnapshot);
  it('agrees only on a fresh CLI reading that shows the window spent', () => {
    expect(agyCliUsageShowsExhausted({ candidates: [snap()], group: 'gemini', nowMs: NOW })).toBe(true);
    expect(agyCliUsageShowsExhausted({ candidates: [snap({ util: 40 })], group: 'gemini', nowMs: NOW })).toBe(false);
    expect(agyCliUsageShowsExhausted({ candidates: [snap({ at: NOW - 2 * 3_600_000 })], group: 'gemini', nowMs: NOW })).toBe(false);
    expect(agyCliUsageShowsExhausted({ candidates: [snap()], group: 'gemini', nowMs: NOW, sinceMs: NOW })).toBe(false);
    expect(agyCliUsageShowsExhausted({ candidates: [{ ...snap(), source: 'antigravity-usage-page' } as AccountQuotaSnapshot], group: 'gemini', nowMs: NOW })).toBe(false);
    expect(agyCliUsageShowsExhausted({ candidates: [], group: 'gemini', nowMs: NOW })).toBe(false);
  });
});

describe('D89: the reviewer door passes nextReviewerDoorMetered into the gate peek', () => {
  const account = { id: 'agy-1', framework: 'antigravity-cli', status: 'active', configHome: '/tmp/agy-wave2-none', email: 'a@example.com' } as unknown as SubscriptionAccount;
  const run = (geminiApiConfigured: boolean) => {
    const seen: Array<Record<string, unknown> | undefined> = [];
    const gate = { peek: (_a: unknown, _s: unknown, _n: number, opts?: Record<string, unknown>) => { seen.push(opts); return { admit: false, reason: 'quota-reserve' }; } } as unknown as AntigravityQuotaGate;
    const r = detectAntigravityReviewer({
      enabledFrameworks: ['antigravity-cli'], agyPathDetected: process.execPath,
      antigravityAccounts: [account], antigravityGate: gate, nowMs: NOW,
      ...(geminiApiConfigured ? { geminiApiDoor: { configured: true, ready: true, baseUrl: 'http://127.0.0.1:4040' } } : {}),
    });
    return { r, seen };
  };
  it('metered next door (gemini-api configured) ⇒ the flag is passed', () => {
    const { r, seen } = run(true);
    expect(seen[0]).toEqual({ nextReviewerDoorMetered: true });
    expect(r).toMatchObject({ available: false, reason: 'antigravity-quota-reserve' });
  });
  it('subscription next door (gemini CLI) ⇒ no flag', () => {
    expect(run(false).seen[0]).toEqual({});
    expect(antigravityNextReviewerDoorMetered({})).toBe(false);
  });
  it('end to end with the real gate: under the reserve, a reviewer is admitted down to the wall only when the next door is metered', () => {
    const gate = new AntigravityQuotaGate({ peerStates: () => [] });
    const a = acct('agy-1', q(10, 90)); // 10 % five-hour left: under the 20 % reserve, above the wall
    expect(gate.peek(a, 'reviewer', NOW, { dryRun: true }).admit).toBe(false);
    expect(gate.peek(a, 'reviewer', NOW, { dryRun: true, nextReviewerDoorMetered: true }).admit).toBe(true);
  });
});

describe('D82: the framework capability kind', () => {
  const at = new Date(NOW).toISOString();
  const projection = (machineId: string, enabled: boolean, emails: string[]): CapabilityProjection => ({
    schemaVersion: 1, machineId, machineEpoch: 1, projectionSeq: 1, scanStampSecs: Math.floor(NOW / 1000), scanState: 'observed', truncated: false,
    entries: agyFrameworkCapabilityEntries({ machineId, enabled, signedInEmails: emails, observedAt: at }),
  });

  it('entries validate, carry no email, and say enabled + signed-in per account', () => {
    const p = validateProjection(projection('m1', true, ['A@Example.com', 'a@example.com', 'not-an-email']));
    expect(p.entries.map((e) => e.capabilityId)).toEqual([AGY_ENABLED_CAPABILITY_ID, agySignedInCapabilityId('a@example.com')]);
    expect(JSON.stringify(p)).not.toContain('example.com');
    expect(p.entries.every((e) => e.capabilityKind === 'framework')).toBe(true);
  });

  it('a disabled machine publishes enabled:negative and no sign-ins', () => {
    const p = projection('m2', false, ['a@example.com']);
    expect(p.entries).toHaveLength(1);
    expect(p.entries[0].probeOutcome).toBe('negative');
  });

  it('an entry of an unknown future kind is skipped, never a reason to refuse the projection', () => {
    const p = projection('m1', true, []);
    const raw = { ...p, entries: [...p.entries, { ...p.entries[0], capabilityKind: 'gadget', capabilityId: 'gadgets:x/y' }] };
    expect(validateProjection(raw).entries).toHaveLength(1);
  });

  it('ready machines = enabled AND this account signed in, both fresh; null when no readiness rows', () => {
    const rows = [
      ...classifyProjection(projection('m1', true, ['a@example.com']), NOW),
      ...classifyProjection(projection('m2', true, ['b@example.com']), NOW),
      ...classifyProjection(projection('m3', false, ['a@example.com']), NOW),
    ];
    expect(agyReadyMachinesFromRows(rows, 'a@example.com')).toEqual(['m1']);
    expect(agyReadyMachinesFromRows(rows, 'b@example.com')).toEqual(['m2']);
    expect(agyReadyMachinesFromRows([], 'a@example.com')).toBeNull();
    // A day-old readiness row is stale: it does not count.
    expect(agyReadyMachinesFromRows(classifyProjection(projection('m1', true, ['a@example.com']), NOW + 2 * 86_400_000), 'a@example.com')).toEqual([]);
  });

  it('through a real receiver (peer projections ingested)', () => {
    const r = new CapabilityRegistryReceiver();
    expect(r.ingestProjection('m1', projection('m1', true, ['a@example.com']), NOW, true).status).not.toBe('rejected');
    expect(r.ingestProjection('m2', projection('m2', true, ['a@example.com']), NOW, true).status).not.toBe('rejected');
    expect(agyReadyMachinesFromReceiver(r, ['m1', 'm2'], 'a@example.com', NOW)).toEqual(['m1', 'm2']);
  });

  it('D115 with the registry divisor: 12-point headroom, registry names 2 ready machines, 3-point jobs ⇒ at most 2 jobs here', () => {
    const a = acct('agy-1', q(32, 90)); // 32 − 20 reserve = 12 points of headroom
    const count = (gate: AntigravityQuotaGate) => {
      let n = 0;
      for (let i = 0; i < 6; i++) if (placeAntigravityWork([a], { lane: 'job', nowMs: NOW + i, gate }).kind === 'antigravity') n++;
      return n;
    };
    // No peer state and no registry: this machine alone takes the whole headroom.
    expect(count(new AntigravityQuotaGate({ peerStates: () => [] }))).toBe(4);
    // The registry says two machines are ready for this account: the share halves.
    expect(count(new AntigravityQuotaGate({ peerStates: () => [], selfMachineId: 'm-self', agyReadyMachines: () => ['m-self', 'm-peer'] }))).toBe(2);
  });
});

describe('P23: run intervals merged before serving', () => {
  const M = 60_000;
  it('merges overlapping and adjacent runs per lane; keeps lanes and real gaps apart', () => {
    const out = mergeAgyRunIntervals([
      { fromMs: 0, toMs: 5 * M, lane: 'job' },
      { fromMs: 5 * M + 10_000, toMs: 8 * M, lane: 'job' }, // 10 s after: one span
      { fromMs: 3 * M, toMs: 4 * M, lane: 'job' },          // inside: absorbed
      { fromMs: 20 * M, toMs: 21 * M, lane: 'job' },        // a real gap: its own span
      { fromMs: 1 * M, toMs: 2 * M, lane: 'reviewer' },     // another lane: untouched
    ]);
    expect(out).toEqual([
      { fromMs: 0, toMs: 8 * M, lane: 'job' },
      { fromMs: 1 * M, toMs: 2 * M, lane: 'reviewer' },
      { fromMs: 20 * M, toMs: 21 * M, lane: 'job' },
    ]);
  });
  it('a live run absorbs every later run of its lane and stays live', () => {
    expect(mergeAgyRunIntervals([{ fromMs: 0, toMs: null, lane: 'session' }, { fromMs: 9 * M, toMs: 10 * M, lane: 'session' }]))
      .toEqual([{ fromMs: 0, toMs: null, lane: 'session' }]);
  });
  it('merging never narrows coverage (every input instant stays covered)', () => {
    const runs = Array.from({ length: 40 }, (_, i) => ({ fromMs: i * 37_000, toMs: i * 37_000 + 20_000, lane: 'job' as const }));
    const merged = mergeAgyRunIntervals(runs);
    for (const r of runs) expect(merged.some((m) => m.fromMs <= r.fromMs && (m.toMs === null || m.toMs >= (r.toMs as number)))).toBe(true);
    expect(merged.length).toBeLessThan(runs.length);
  });
});
