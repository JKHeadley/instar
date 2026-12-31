/**
 * Round-9 D95: the outbound tone gate is always built. An agent with no internal LLM
 * route (an Antigravity-only agent) gets a stand-in provider that always throws a
 * provider error, so the deterministic floor runs on every message.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { MessagingToneGate, buildDegradedToneResult } from '../../src/core/MessagingToneGate.js';
import { isCapacityUnavailable } from '../../src/core/SpawnCapIntelligenceProvider.js';
import { toneGateNoRouteProvider, ToneGateNoRouteError } from '../../src/core/toneGateNoRouteProvider.js';

describe('D95: tone gate with no intelligence route', () => {
  it('the stand-in always throws a provider error, never a capacity error', async () => {
    const p = toneGateNoRouteProvider();
    await expect(p.evaluate('x')).rejects.toBeInstanceOf(ToneGateNoRouteError);
    try { await p.evaluate('x'); } catch (err) { expect(isCapacityUnavailable(err)).toBe(false); }
  });

  it("a file-path message gets the floor's normal verdict; a clean message sends", async () => {
    const gate = new MessagingToneGate(toneGateNoRouteProvider());
    const text = 'see /Users/someone/.instar/config.json';
    const held = await gate.review(text, { channel: 'telegram' });
    const floor = buildDegradedToneResult(text, 0, 'provider-error');
    expect(held.degradedToDeterministic).toBe(true);
    expect(held.rule).toBe(floor.rule);
    expect(held.pass).toBe(floor.pass);
    const clean = await gate.review('I finished the report and it is ready to read.', { channel: 'telegram' });
    expect(clean.pass).toBe(true);
    expect(clean.degradedToDeterministic).toBe(true);
  });

  it('D107: with advisoryMigration on (as server.ts sets it with no provider) a CLI-command message is a nudge, not a permanent hold', async () => {
    const gate = new MessagingToneGate(toneGateNoRouteProvider(), { advisoryMigration: true });
    const r = await gate.review('To fix it, run `curl -X POST http://localhost:4042/updates/apply` in a terminal.', { channel: 'telegram' });
    const floor = buildDegradedToneResult('To fix it, run `curl -X POST http://localhost:4042/updates/apply` in a terminal.', 0, 'provider-error', true);
    expect(r.degradedToDeterministic).toBe(true);
    expect(r.rule).toBe(floor.rule);
    if (!r.pass) expect(r.advisory).toBe(true);
  });

  it('server.ts builds the gate unconditionally with the stand-in and records a degradation', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'server.ts'), 'utf8');
    // The stand-in lives in antigravityWiring.ts (server.ts is at the TS2563 limit).
    const mod = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'antigravityWiring.ts'), 'utf8');
    expect(mod).toContain("defaultProvider: (await import('../core/toneGateNoRouteProvider.js')).toneGateNoRouteProvider(),");
    expect(mod).toContain("const provider = new (await import('../core/IntelligenceRouter.js')).IntelligenceRouter({");
    expect(mod).toMatch(/feature: 'MessagingToneGate'/);
    expect(src).toContain('const toneGateProvider = sharedIntelligence ?? await agyWiring.toneGateStandInProvider(config);');
    expect(src).toContain('new MessagingToneGate(toneGateProvider,');
    // Without this line the correction question would ignore the agent's quota, and nothing would show it.
    expect(src).toContain("messagingToneGate.setCorrectionBrake(() => quotaTracker?.shouldSpawnSession('low').allowed !== false);");
    expect(src).not.toContain("Messaging tone gate: inactive (no IntelligenceProvider available)");
    expect(src).toContain('return sharedIntelligence ? resolved : { ...resolved, advisoryMigration: true, noProvider: true };');
  });
});
