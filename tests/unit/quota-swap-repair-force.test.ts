// safe-fs-allow: isolated fixture cleanup uses SafeFsExecutor.
/**
 * Operator force reaches the refresh only on an exact-target (repair) swap.
 * 2026-12-12: a session walled at 100% kept a stale subagent count, and the repair swap was
 * refused session-busy every minute for 33 minutes with no way to force it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { QuotaAwareScheduler } from '../../src/core/QuotaAwareScheduler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'repair force fixture cleanup' }); });

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repair-force-')); dirs.push(dir);
  const pool = new SubscriptionPool({ stateDir: dir });
  const now = Date.now();
  for (const [id, util] of [['walled', 100], ['spare', 20]] as const) {
    const home = path.join(dir, id); fs.mkdirSync(home);
    pool.addFixture({ id, nickname: id, email: `${id}@example.test`, framework: 'claude-code', provider: 'anthropic', configHome: home });
    pool.update(id, { lastQuota: { measuredAt: new Date(now).toISOString(), windowsListed: ['sevenDay'],
      sevenDay: { utilizationPct: util, resetsAt: new Date(now + 48 * 3_600_000).toISOString() } } });
  }
  const calls: Array<Record<string, unknown>> = [];
  const refreshFn = vi.fn(async (o: Record<string, unknown>) => { calls.push(o); return { ok: true }; });
  const scheduler = new QuotaAwareScheduler({ listAccounts: () => pool.list(), refreshFn: refreshFn as never });
  return { scheduler, calls };
}

describe('QuotaAwareScheduler repair force', () => {
  it('a repair swap with force passes force:true with the interactive-refresh class', async () => {
    const x = fixture();
    const r = await x.scheduler.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'walled', nowMs: Date.now(), framework: 'claude-code', repairTargetAccountId: 'spare', force: true });
    expect(r.swapped).toBe(true);
    expect(x.calls[0]).toMatchObject({ accountId: 'spare', callerClass: 'interactive-refresh', force: true });
  });
  it('force is ignored on an automatic swap: no force reaches the refresh', async () => {
    const x = fixture();
    await x.scheduler.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'walled', nowMs: Date.now(), framework: 'claude-code', force: true });
    expect(x.calls).toHaveLength(1);
    expect(x.calls[0]).not.toHaveProperty('force');
    expect(x.calls[0].callerClass).toBe('reactive-swap');
  });
  it('a repair swap without force carries no force', async () => {
    const x = fixture();
    await x.scheduler.onQuotaPressure({ sessionName: 's', exhaustedAccountId: 'walled', nowMs: Date.now(), framework: 'claude-code', repairTargetAccountId: 'spare' });
    expect(x.calls[0]).not.toHaveProperty('force');
  });
  it('the server refresh wrapper hands force on to SessionRefresh', () => {
    const server = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
    expect(server).toContain("...(o.force === true ? { force: true } : {}),");
  });
});
