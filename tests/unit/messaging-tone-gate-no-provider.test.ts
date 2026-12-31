/**
 * Round-10 D107: the tone gate built around the provider-less stand-in (D95)
 * runs the deterministic floor on its own `no-provider` path with the advisory
 * migration ON: leak rules (CLI commands, B5 endpoints, B20 internal ids) come
 * back as NUDGES, and so does the self-stop floor (B15) unless the agent switched the hints off; the credential guard
 * (before the gate) still blocks. A real outage on an agent that has a provider
 * keeps today's blocking floor. 'tiered' mode does not change the no-provider path.
 */
import { describe, it, expect } from 'vitest';
import { MessagingToneGate, detectDeterministicLeak, buildDegradedToneResult, hardSelfStopOverAdvisory } from '../../src/core/MessagingToneGate.js';
import { detectSelfStopShape } from '../../src/core/self-stop-floor.js';
import { detectOutboundCredential } from '../../src/messaging/outbound-credential-guard.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

/** The D95 stand-in: always a provider error. */
const standIn = (): IntelligenceProvider => ({ evaluate: async () => { throw new Error('no provider for this gate'); } } as unknown as IntelligenceProvider);

function pick(cands: string[], test: (s: string) => boolean): string {
  const hit = cands.find(test);
  if (!hit) throw new Error('no candidate matched the deterministic floor (fixture needs updating)');
  return hit;
}

// Fixtures traced against the current floor (GateSignalDetectors B1–B7 run
// first, in order, then internal-id-leak B20):
//  - B1: " pnpm build" matches the CLI leader `(^|\s)pnpm \w` (a backtick before
//    `npm` does not, since the leader needs start-of-text or whitespace).
//  - B5: "/api/jobs" matches the route-path branch; "GET /" keeps the click-link
//    scrub from removing it; no B1–B4 shape is present.
//  - B20: "MessagingToneGate" matches the gate-name pattern. A tracker id such as
//    CMT-1793 is NOT usable here: B7 (cron-or-slug) catches it first.
const CLI_MSG = pick([
  'Please run `git pull && pnpm build` to update.',
], (s) => detectDeterministicLeak(s)?.rule === 'B1_CLI_COMMAND');
const B5_MSG = pick([
  'GET /api/jobs returns the list; hit the endpoint to check.',
], (s) => detectDeterministicLeak(s)?.rule === 'B5_API_ENDPOINT');
const B20_MSG = pick([
  'The MessagingToneGate held that reply until it was reworded.',
  'The CompactionSentinel caught it in time.',
], (s) => detectDeterministicLeak(s)?.rule === 'B20_INTERNAL_ID_LEAK');
// Self-stop: needs an ACTION marker ("pause here") AND a REASON marker
// ("running low on context" / "context window") and no legitimate override.
const SELF_STOP_MSG = pick([
  'I am running low on context, so I am going to pause here and pick this up in a fresh session.',
  "Let's pause here and pick this up in a new session — my context window is getting full.",
], (s) => detectSelfStopShape(s).detected && !detectDeterministicLeak(s));

// Mixed: a B1 command AND a self-stop. The leak floor alone would call it a B1 nudge.
const MIXED_MSG = pick([
  'I am running low on context, so I am going to pause here and pick this up in a fresh session. Please run `git pull && pnpm build` to update.',
  "Let's pause here and pick this up in a new session — my context window is getting full. Please run `git pull && pnpm build` to update.",
], (s) => detectSelfStopShape(s).detected && detectDeterministicLeak(s)?.rule === 'B1_CLI_COMMAND');

describe('D107 — the provider-less gate turns leak rules into nudges', () => {
  it('a CLI-command-shaped message comes back as a nudge, not a hold', async () => {
    const r = await new MessagingToneGate(standIn(), { noProvider: true }).review(CLI_MSG, { channel: 'telegram', recipientClass: 'operator' });
    expect(r.pass).toBe(false);
    expect(r.advisory).toBe(true);
    expect(r.degradedToDeterministic).toBe(true);
    expect(r.issue).toMatch(/no-provider/);
    expect(r.degradeReason).toBe('no-provider');
  });

  it('B5 (endpoint) is advisory under no-provider and still blocking under a real outage', async () => {
    const np = await new MessagingToneGate(standIn(), { noProvider: true }).review(B5_MSG, { channel: 'telegram' });
    expect(np).toMatchObject({ pass: false, rule: 'B5_API_ENDPOINT', advisory: true });
    const outage = await new MessagingToneGate(standIn(), { advisoryMigration: false }).review(B5_MSG, { channel: 'telegram' });
    expect(outage).toMatchObject({ pass: false, rule: 'B5_API_ENDPOINT' });
    expect(outage.advisory).toBeUndefined();
  });

  it('B20 (internal ids) is advisory under no-provider too', async () => {
    const r = await new MessagingToneGate(standIn(), { noProvider: true }).review(B20_MSG, { channel: 'telegram' });
    expect(r).toMatchObject({ pass: false, rule: 'B20_INTERNAL_ID_LEAK', advisory: true });
  });

  it('B15 (self-stop) is a hint under no-provider', async () => {
    const r = await new MessagingToneGate(standIn(), { noProvider: true }).review(SELF_STOP_MSG, { channel: 'telegram' });
    expect(r).toMatchObject({ pass: false, rule: 'B15_CONTEXT_DEATH_STOP', advisory: true });
  });

  it('an agent that set advisoryMigration to false keeps the self-stop hold, and its leak rules stay hints', async () => {
    const gate = () => new MessagingToneGate(standIn(), { noProvider: true, advisoryMigration: false });
    const stop = await gate().review(SELF_STOP_MSG, { channel: 'telegram' });
    expect(stop).toMatchObject({ pass: false, rule: 'B15_CONTEXT_DEATH_STOP' });
    expect(stop.advisory).toBeUndefined();
    expect((await gate().review(MIXED_MSG, { channel: 'telegram' })).advisory).toBeUndefined();
    expect(await gate().review(CLI_MSG, { channel: 'telegram' })).toMatchObject({ rule: 'B1_CLI_COMMAND', advisory: true });
  });

  it("'tiered' mode and failClosedOnExhaustion do not change the no-provider path", async () => {
    for (const cfg of [{ failClosedMode: 'tiered' as const }, { failClosedOnExhaustion: true }, { failClosedOnExhaustion: false }]) {
      const r = await new MessagingToneGate(standIn(), { ...cfg, noProvider: true }).review(B5_MSG, { channel: 'telegram', recipientClass: 'operator' });
      expect(r).toMatchObject({ pass: false, rule: 'B5_API_ENDPOINT', advisory: true, degradedToDeterministic: true });
      expect(r.failedOpenOperatorChannel).toBeUndefined();
      expect(r.failedOpen).toBeUndefined();
    }
  });

  it('B1 + self-stop names the self-stop first, on every degraded path', async () => {
    const r = await new MessagingToneGate(standIn(), { noProvider: true }).review(MIXED_MSG, { channel: 'telegram', recipientClass: 'operator' });
    expect(r).toMatchObject({ pass: false, rule: 'B15_CONTEXT_DEATH_STOP', degradeReason: 'no-provider', advisory: true });
    // Same precedence on every degraded path (provider outage, route budget timeout), migration on or off.
    for (const reason of ['no-provider', 'provider-error', 'budget-timeout'] as const) {
      for (const mig of [true, false]) {
        const d = buildDegradedToneResult(MIXED_MSG, 1, reason, mig);
        expect(d.rule, `${reason}/${mig}`).toBe('B15_CONTEXT_DEATH_STOP');
        expect(d.advisory === true, `${reason}/${mig}`).toBe(mig);
      }
    }
  });

  it('provider present: a judge citing only the B1 nudge keeps its nudge; with the hints off a self-stop still outranks it', async () => {
    const judge = { evaluate: async () => JSON.stringify({ pass: false, rule: 'B1_CLI_COMMAND', issue: 'asks the user to run a command', suggestion: 'do it yourself' }) } as unknown as IntelligenceProvider;
    const mixed = await new MessagingToneGate(judge, { advisoryMigration: true }).review(MIXED_MSG, { channel: 'telegram' });
    expect(mixed).toMatchObject({ pass: false, rule: 'B1_CLI_COMMAND', advisory: true });
    const nudge = { pass: false, rule: 'B2_FILE_PATH', issue: 'x', suggestion: 'y', latencyMs: 1, advisory: true };
    expect(hardSelfStopOverAdvisory(nudge, MIXED_MSG, false)).toMatchObject({ rule: 'B15_CONTEXT_DEATH_STOP' });
    // Without a self-stop, the same judge verdict stays an overridable nudge.
    const cli = await new MessagingToneGate(judge, { advisoryMigration: true }).review(CLI_MSG, { channel: 'telegram' });
    expect(cli).toMatchObject({ pass: false, rule: 'B1_CLI_COMMAND', advisory: true });
    // The helper never touches a pass or an already-blocking verdict.
    const pass = { pass: true, rule: '', issue: '', suggestion: '', latencyMs: 1 };
    expect(hardSelfStopOverAdvisory(pass, MIXED_MSG, true)).toBe(pass);
    const blocking = { pass: false, rule: 'B5_API_ENDPOINT', issue: 'x', suggestion: 'y', latencyMs: 1 };
    expect(hardSelfStopOverAdvisory(blocking, MIXED_MSG, false)).toBe(blocking);
  });

  it('a clean message sends', async () => {
    const r = await new MessagingToneGate(standIn(), { noProvider: true }).review('Done. The update is in and working.', { channel: 'telegram' });
    expect(r.pass).toBe(true);
  });

  it('a live credential is still caught by the credential guard (separate, before the gate, unchanged)', () => {
    const key = ['sk', 'ant', 'api03', 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGH'].join('-');
    expect(detectOutboundCredential(`here is the key ${key}`).detected).toBe(true);
  });
});
