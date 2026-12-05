/**
 * Reviewer round 1, B3 (helper A's wiring side; helper C's gate side is
 * antigravity-gates-not-ready.test.ts):
 *  - boot arms the gates (expectAgySpawnGates) BEFORE the scheduler or Telegram can spawn,
 *    so the window before wireAgyQuotaGate refuses instead of admitting "not configured";
 *  - the gate configuration sits in its own try, ahead of the credit watch and the reader,
 *    with configureAgySpawnGatesRefuseAll in its catch; the outer catch installs refuse-all
 *    too when the failure came before the gates were configured;
 *  - should-fix 2: localLiveRuns counts live Antigravity sessions as well as reservations.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { runAgySpawnGates, resetAgySpawnGatesForTests } from '../../src/providers/adapters/antigravity-cli/admission.js';
import { armAgySpawnGatesAtBoot, refuseAllAgySpawns, agyLocalLiveRuns } from '../../src/commands/antigravityWiring.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK } from '../../src/core/frameworkFacts.js';

afterEach(() => resetAgySpawnGatesForTests());

const SRC = path.join(__dirname, '..', '..', 'src', 'commands');
const server = fs.readFileSync(path.join(SRC, 'server.ts'), 'utf8');
const mod = fs.readFileSync(path.join(SRC, 'antigravityWiring.ts'), 'utf8');
const job = { account: null, lane: 'job' as const };

describe('B3: boot arming', () => {
  it('with Antigravity enabled, boot arming refuses every spawn until the gates are configured', async () => {
    await armAgySpawnGatesAtBoot({ enabledFrameworks: [ANTIGRAVITY_CLI_FRAMEWORK] } as never);
    expect(runAgySpawnGates(job)).toMatchObject({ admit: false, reason: 'antigravity-gates-not-ready' });
  });

  it('with Antigravity off, boot arming leaves the unit-context admit', async () => {
    await armAgySpawnGatesAtBoot({ enabledFrameworks: [CLAUDE_CODE_FRAMEWORK] } as never);
    expect(runAgySpawnGates(job)).toEqual({ admit: true });
  });

  it('server.ts arms the gates before the scheduler and Telegram start', () => {
    const arm = server.indexOf('agyWiring.armAgySpawnGatesAtBoot(config)');
    expect(arm).toBeGreaterThan(0);
    expect(arm).toBeLessThan(server.indexOf('scheduler.start();'));
    expect(arm).toBeLessThan(server.indexOf('await telegram.start();'));
  });
});

describe('B3: a configuration failure refuses, never admits', () => {
  it('refuseAllAgySpawns installs the refuse-all config, repairable by the agent', async () => {
    await refuseAllAgySpawns('test: build threw');
    expect(runAgySpawnGates(job)).toMatchObject({ admit: false, reason: 'antigravity-gates-not-ready', repairBy: 'agent' });
  });

  it('the gate configuration has its own try with refuse-all in the catch, before the credit watch and the reader', () => {
    const cfg = mod.indexOf('agyAdmissionForGate.configureAgySpawnGates(await agyWiringForGate.buildAgySpawnGatesConfig({');
    expect(cfg).toBeGreaterThan(0);
    const before = mod.slice(cfg - 300, cfg);
    expect(before).toMatch(/try \{\s*$/);
    const after = mod.slice(cfg, cfg + 1200);
    expect(after).toMatch(/\} catch \(err\) \{\s*await refuseAllAgySpawns\(/);
    expect(cfg).toBeLessThan(mod.indexOf('startAgyCreditWatch'));
    expect(cfg).toBeLessThan(mod.indexOf('Antigravity quota reader started'));
  });

  it('the outer catch installs refuse-all when the failure came before the gates were configured', () => {
    const outer = mod.indexOf('reader not started:');
    const tail = mod.slice(outer, outer + 400);
    expect(tail).toContain('if (!agySpawnGatesConfigured) await refuseAllAgySpawns(');
  });
});

describe('should-fix 2: local live runs include live sessions', () => {
  const sm = (sessions: Array<{ framework?: string; subscriptionAccountId?: string }>) => ({ listRunningSessions: () => sessions as never });
  it('adds live Antigravity sessions on the account to the gate reservations', () => {
    const live = sm([
      { framework: ANTIGRAVITY_CLI_FRAMEWORK, subscriptionAccountId: 'agy-1' },
      { framework: ANTIGRAVITY_CLI_FRAMEWORK, subscriptionAccountId: 'agy-2' },
      { framework: CLAUDE_CODE_FRAMEWORK, subscriptionAccountId: 'agy-1' },
    ]);
    expect(agyLocalLiveRuns('agy-1', 0, live)).toBe(1);
    expect(agyLocalLiveRuns('agy-1', 2, live)).toBe(3);
    expect(agyLocalLiveRuns('agy-3', 0, live)).toBe(0);
  });

  it('unreadable sessions count as busy (no verification run)', () => {
    expect(agyLocalLiveRuns('agy-1', 0, { listRunningSessions: () => { throw new Error('x'); } } as never)).toBe(1);
  });

  it('the coordinator and the hold route both use the session count', () => {
    expect(mod).toContain('localLiveRuns: (accountId) => (accountId ? agyLocalLiveRuns(');
    const routes = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'server', 'routes.ts'), 'utf8');
    const at = routes.indexOf('makeAgyCreditHoldHandlers({');
    expect(routes.slice(at, at + 800)).toContain('framework === ANTIGRAVITY_CLI_FRAMEWORK && s.subscriptionAccountId === id');
  });
});

describe('nits', () => {
  it('the tone-gate construction is guarded so a throw never aborts boot', () => {
    const at = server.indexOf('Round-9 D95/A19: ALWAYS built');
    expect(server.slice(at, at + 200)).toMatch(/\n\s*try \{/);
    expect(server).toContain('Messaging tone gate: not constructed');
  });

  it('the review attestation reads only the last 256 KB of the transcript', () => {
    const routes = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'server', 'routes.ts'), 'utf8');
    const at = routes.indexOf('toolNamesSinceLastUserTurn, turnOutsideContentFromToolNames');
    const block = routes.slice(at - 600, at);
    expect(block).toContain('Math.min(size, 256 * 1024)');
    expect(block).not.toContain('2 * 1024 * 1024');
  });
});
