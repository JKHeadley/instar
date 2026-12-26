import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildEmergencyStopJudge, pickStopJudgeAccount } from '../../src/core/emergencyStopJudge.js';
import { CodexCliIntelligenceProvider } from '../../src/core/CodexCliIntelligenceProvider.js';
import type { JudgmentProvenanceLog } from '../../src/core/JudgmentProvenanceLog.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

vi.mock('../../src/core/SecretStore.js', () => ({
  SecretStore: class {
    get() { return 'test-key'; }
  },
}));

const ACCOUNT = { accountId: 'codex-a', configHome: '/unused/codex-a' };

function setup(probability: number, lunaAnswer: string, pickAccount: () => typeof ACCOUNT | null = () => ACCOUNT) {
  const jev = vi.fn(async () => new Response(JSON.stringify({
    model: 'jev-1.13.0', answers: { decision: { noul: probability } },
  })));
  vi.stubGlobal('fetch', jev);
  const evaluate = vi.fn(async () => lunaAnswer);
  const recordDecisionFlushed = vi.fn(async () => 'decision-id');
  const judge = buildEmergencyStopJudge({
    stateDir: '/unused-in-test',
    luna: { evaluate },
    pickAccount,
    provenance: () => ({ recordDecisionFlushed } as unknown as JudgmentProvenanceLog),
  });
  return { judge, jev, evaluate, recordDecisionFlushed };
}

afterEach(() => vi.unstubAllGlobals());

describe('emergency-stop model routing', () => {
  it.each(['no', '', 'yes'])('keeps the missing Jev answer visible unless the backup says yes (%s)', async backup => {
    const { judge, jev, evaluate } = setup(0.3, backup);
    jev.mockRejectedValue(new Error('synthetic transport failure'));
    expect(await judge('Kill it. Now.')).toBe(backup === 'yes' ? true : null);
    expect(jev).toHaveBeenCalledOnce();
    expect(evaluate).toHaveBeenCalledOnce();
  });

  it('uses and records a clear Jev judgment without calling Luna', async () => {
    const { judge, jev, evaluate, recordDecisionFlushed } = setup(0.99, 'no');
    expect(await judge('Stop everything now')).toBe(true);
    expect(jev).toHaveBeenCalledTimes(1);
    expect(evaluate).not.toHaveBeenCalled();
    expect(recordDecisionFlushed).toHaveBeenCalledWith(expect.objectContaining({
      decisionPoint: 'emergency-stop-intent', decision: 'yes', model: 'jev-1.13.0',
    }));
  });

  it('acts on a likely stop by itself instead of leaving it to the backup', async () => {
    const { judge, evaluate, recordDecisionFlushed } = setup(0.47, 'no');
    expect(await judge('Kill it. Now.')).toBe(true);
    expect(evaluate).not.toHaveBeenCalled();
    expect(recordDecisionFlushed).toHaveBeenCalledWith(expect.objectContaining({ decision: 'yes', model: 'jev-1.13.0' }));
  });

  it('lets a clear no pass without a stop and without the backup', async () => {
    const { judge, evaluate } = setup(0.25, 'yes');
    expect(await judge('The bus stop is on the left')).toBe(false);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('routes uncertain Jev results to the exact Luna model and records its decision', async () => {
    const { judge, evaluate, recordDecisionFlushed } = setup(0.3, 'no');
    expect(await judge('Stop asking me')).toBe(false);
    expect(evaluate).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      strictModelPin: true, requiredRoute: { framework: 'codex-cli', modelId: 'gpt-6-luna' },
      accountOverride: ACCOUNT,
    }));
    expect(recordDecisionFlushed).toHaveBeenCalledWith(expect.objectContaining({ decision: 'no', model: 'gpt-6-luna' }));
  });

  it('gives the backup the time that Jev leaves of the eight seconds', async () => {
    const limits = vi.spyOn(AbortSignal, 'timeout');
    try {
      const { judge, evaluate } = setup(0.3, 'no');
      await judge('Stop asking me');
      expect(evaluate).toHaveBeenCalledOnce();
      expect(limits).toHaveBeenCalledWith(6_300);
    } finally { limits.mockRestore(); }
  });

  it('returns no decision if Luna provides no valid verdict', async () => {
    const { judge } = setup(0.3, 'I cannot tell.');
    expect(await judge('stop')).toBeNull();
  });

  it('makes no backup call and gives no decision when no Codex account is available', async () => {
    const { judge, evaluate } = setup(0.3, 'yes', () => null);
    expect(await judge('stop')).toBeNull();
    expect(evaluate).not.toHaveBeenCalled();
  });
});

describe('emergency-stop backup against the real Codex provider account rule', () => {
  let dir: string;
  let calls: string;
  let binary: string;
  let prevExecJson: string | undefined;
  let prevProbeScale: string | undefined;

  beforeAll(() => {
    prevExecJson = process.env.INSTAR_CODEX_EXEC_JSON;
    process.env.INSTAR_CODEX_EXEC_JSON = '0';
    prevProbeScale = process.env.INSTAR_CODEX_VERSION_PROBE_SCALE;
    process.env.INSTAR_CODEX_VERSION_PROBE_SCALE = '10';
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'estop-codex-'));
    calls = path.join(dir, 'calls');
    binary = path.join(dir, 'fake-codex');
    fs.writeFileSync(binary, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "codex-cli 0.200.0"; exit 0; fi\necho "$CODEX_HOME" >> "${calls}"\necho yes\n`, { mode: 0o755 });
  });

  afterAll(() => {
    if (prevExecJson === undefined) delete process.env.INSTAR_CODEX_EXEC_JSON;
    else process.env.INSTAR_CODEX_EXEC_JSON = prevExecJson;
    if (prevProbeScale === undefined) delete process.env.INSTAR_CODEX_VERSION_PROBE_SCALE;
    else process.env.INSTAR_CODEX_VERSION_PROBE_SCALE = prevProbeScale;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/emergency-stop-judge-routing.test.ts:afterAll' });
  });

  function judgeOn(pickAccount?: () => { accountId: string; configHome: string } | null) {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      model: 'jev-1.13.0', answers: { decision: { noul: 0.3 } },
    }))));
    const luna = new CodexCliIntelligenceProvider({ codexPath: binary, resolveExecJson: () => false });
    return buildEmergencyStopJudge({ stateDir: '/unused-in-test', luna, pickAccount, provenance: () => null });
  }

  it('the provider refuses the required route without an account, before spawning (why the old backup never judged)', async () => {
    const provider = new CodexCliIntelligenceProvider({ codexPath: binary, resolveExecJson: () => false });
    await expect(provider.evaluate('judge', {
      model: 'gpt-6-luna' as 'fast', strictModelPin: true,
      requiredRoute: { framework: 'codex-cli', modelId: 'gpt-6-luna' },
    })).rejects.toThrow('required subscription account missing');
    expect(fs.existsSync(calls)).toBe(false);
  });

  it('with no account to pick the judge makes no call and gives no decision', async () => {
    expect(await judgeOn(() => null)('Stop everything now')).toBeNull();
    expect(fs.existsSync(calls)).toBe(false);
  });

  it('with a picked account the backup runs on that account and its verdict is used', async () => {
    const home = path.join(dir, 'codex-home');
    fs.mkdirSync(home, { recursive: true });
    expect(await judgeOn(() => ({ accountId: 'codex-a', configHome: home }))('Stop everything now')).toBe(true);
    expect(fs.readFileSync(calls, 'utf8').trim()).toBe(home);
  });
});

describe('pickStopJudgeAccount', () => {
  const account = (id: string, extra: Partial<SubscriptionAccount> = {}): SubscriptionAccount => ({
    id, framework: 'codex-cli', provider: 'openai', configHome: `/homes/${id}`, status: 'active',
    ...extra,
  } as unknown as SubscriptionAccount);

  it('picks a signed-in Codex account and skips suspected, benched and non-Codex ones', () => {
    const accounts = [
      account('suspected', { deviceLimitSuspectedAt: '2026-12-21T00:00:00Z' }),
      account('claude', { framework: 'claude-code', provider: 'anthropic' } as Partial<SubscriptionAccount>),
      account('good'),
    ];
    expect(pickStopJudgeAccount(accounts, Date.parse('2026-12-21T12:00:00Z'))).toEqual({ accountId: 'good', configHome: '/homes/good' });
  });

  it('returns null when the only Codex account is suspected', () => {
    expect(pickStopJudgeAccount([account('suspected', { deviceLimitSuspectedAt: '2026-12-21T00:00:00Z' })], Date.now())).toBeNull();
  });

  it('returns null when the only Codex account is benched for a device limit', () => {
    const benched = account('benched', { status: 'needs-reauth', statusCause: 'codex-device-limit' } as Partial<SubscriptionAccount>);
    expect(pickStopJudgeAccount([benched], Date.now())).toBeNull();
  });
});
