/**
 * A cross-model review waits for a host spawn-cap slot as long as its own review
 * budget, unless the operator set the slot wait (CMT-5202). Every other caller keeps
 * the ordinary 5000 ms window. Offline: the factory is stubbed, no reviewer runs.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { BuildIntelligenceProviderOptions } from '../../src/core/intelligenceProviderFactory.js';

const built: BuildIntelligenceProviderOptions[] = [];
vi.mock('../../src/core/intelligenceProviderFactory.js', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/core/intelligenceProviderFactory.js')>();
  return {
    ...orig,
    buildIntelligenceProvider: (options: BuildIntelligenceProviderOptions = {}) => {
      built.push(options);
      return { evaluate: async () => 'Verdict: CLEAN\nLooks good.' };
    },
  };
});

const { runCrossModelReview, REVIEW_TIMEOUT_MS, reviewSlotWaitMs } = await import('../../src/core/crossModelReviewer.js');
// The real standalone script's config loader (its main() runs only when executed as a script).
const { loadReviewerConfig } = await import('../../skills/spec-converge/scripts/cross-model-review.mjs');
const { SpawnCapIntelligenceProvider } = await import('../../src/core/SpawnCapIntelligenceProvider.js');
const { _resetHostSpawnSemaphoreForTest, configureHostSpawnSemaphore } = await import('../../src/core/hostSpawnSemaphore.js');

const inner = { evaluate: async () => 'ok' };
const windowOf = (deps?: ConstructorParameters<typeof SpawnCapIntelligenceProvider>[1]) =>
  (new SpawnCapIntelligenceProvider(inner, deps) as unknown as { acquireMs: number }).acquireMs;

let tmpDir: string;
const savedEnv = process.env.INSTAR_SPAWN_ACQUIRE_MS;
beforeEach(() => {
  built.length = 0;
  delete process.env.INSTAR_SPAWN_ACQUIRE_MS;
  _resetHostSpawnSemaphoreForTest();
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-slot-wait-'));
});
afterEach(() => {
  if (savedEnv === undefined) delete process.env.INSTAR_SPAWN_ACQUIRE_MS;
  else process.env.INSTAR_SPAWN_ACQUIRE_MS = savedEnv;
  _resetHostSpawnSemaphoreForTest();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/cross-model-review-slot-wait.test.ts' });
});

function codexInputs() {
  const p = path.join(tmpDir, 'auth.json');
  fs.writeFileSync(p, JSON.stringify({ tokens: { access_token: 'oauth-access-token-value' } }), 'utf-8');
  return { codexPathDetected: '/usr/bin/codex', authJsonPath: p, env: {} };
}
const assembled = { promptText: 'PROMPT', truncated: false, bytes: 6 };

describe('the review hands its resolved budget to the factory as the slot wait', () => {
  it('default: the family budget (120 s)', async () => {
    const r = await runCrossModelReview({ assembled, config: {}, detectInputs: codexInputs() });
    expect(r.status).toBe('ok');
    expect(built).toHaveLength(1);
    expect(built[0]).toMatchObject({ framework: 'codex-cli', spawnCapFallbackAcquireMs: REVIEW_TIMEOUT_MS });
  });

  it('a configured family value: that family budget, not the default', async () => {
    const config = { specConverge: { reviewers: { timeoutMs: { default: 200_000, byFramework: { 'codex-cli': 30_000 } } } } };
    await runCrossModelReview({ assembled, config: config as never, detectInputs: codexInputs() });
    expect(built[0].spawnCapFallbackAcquireMs).toBe(30_000);
  });

  it('an explicit caller budget (the script --timeout-ms): that value', async () => {
    await runCrossModelReview({ assembled, config: {}, detectInputs: codexInputs(), timeoutMs: 600_000 });
    expect(built[0].spawnCapFallbackAcquireMs).toBe(600_000);
  });
});

describe("a standalone script run carries the operator's configured slot wait", () => {
  const writeConfig = (cfg: unknown): string => {
    const p = path.join(tmpDir, 'config.json');
    fs.writeFileSync(p, JSON.stringify(cfg), 'utf-8');
    return p;
  };

  it('the script loader projects intelligence.spawnCap.acquireMs from the config file', () => {
    const { config } = loadReviewerConfig(writeConfig({ intelligence: { spawnCap: { acquireMs: 9000, maxConcurrent: 4 } } }));
    expect(config.intelligence).toEqual({ spawnCap: { acquireMs: 9000 } });
  });

  it.each([
    ['absent', {}],
    ['a string', { intelligence: { spawnCap: { acquireMs: '9000' } } }],
    ['negative', { intelligence: { spawnCap: { acquireMs: -1 } } }],
  ])('the script loader leaves it out when it is %s', (_label, cfg) => {
    expect(loadReviewerConfig(writeConfig(cfg)).config.intelligence).toBeUndefined();
  });

  it('end to end: the loaded config makes the review ask for the configured 9000 ms, not its 120 s budget', async () => {
    const { config } = loadReviewerConfig(writeConfig({ intelligence: { spawnCap: { acquireMs: 9000 } } }));
    await runCrossModelReview({ assembled, config, detectInputs: codexInputs() });
    expect(built[0].spawnCapFallbackAcquireMs).toBe(9000);
  });

  it('the configured value wins over an explicit review budget too', async () => {
    const { config } = loadReviewerConfig(writeConfig({ intelligence: { spawnCap: { acquireMs: 9000 } } }));
    await runCrossModelReview({ assembled, config, detectInputs: codexInputs(), timeoutMs: 600_000 });
    expect(built[0].spawnCapFallbackAcquireMs).toBe(9000);
  });

  it('reviewSlotWaitMs: configured value, else the budget', () => {
    expect(reviewSlotWaitMs({ timeoutMs: 120_000 })).toBe(120_000);
    expect(reviewSlotWaitMs({ timeoutMs: 120_000, reviewerConfig: { intelligence: { spawnCap: { acquireMs: 0 } } } })).toBe(0);
    expect(reviewSlotWaitMs({ timeoutMs: 120_000, reviewerConfig: { intelligence: { spawnCap: { acquireMs: Number.NaN } } } })).toBe(120_000);
  });
});

describe('the spawn-cap window: fallback only when the operator set none', () => {
  it('no fallback (every other caller): the ordinary 5000 ms', () => {
    expect(windowOf()).toBe(5000);
    expect(windowOf({})).toBe(5000);
  });

  it('a fallback with nothing set: the fallback', () => {
    expect(windowOf({ fallbackAcquireMs: 30_000 })).toBe(30_000);
  });

  it('an existing environment setting wins over the fallback', () => {
    process.env.INSTAR_SPAWN_ACQUIRE_MS = '7000';
    expect(windowOf({ fallbackAcquireMs: 30_000 })).toBe(7000);
  });

  it('a configured window wins over the fallback', () => {
    configureHostSpawnSemaphore({ acquireMs: 9000 });
    expect(windowOf({ fallbackAcquireMs: 30_000 })).toBe(9000);
  });

  it('an explicit acquireMs wins over everything', () => {
    process.env.INSTAR_SPAWN_ACQUIRE_MS = '7000';
    expect(windowOf({ acquireMs: 1234, fallbackAcquireMs: 30_000 })).toBe(1234);
  });

  it('a malformed fallback is ignored', () => {
    expect(windowOf({ fallbackAcquireMs: Number.NaN })).toBe(5000);
    expect(windowOf({ fallbackAcquireMs: -1 })).toBe(5000);
  });
});
