// safe-fs-allow: isolated fixture cleanup uses SafeFsExecutor.
/**
 * A swap for a Fable session never picks an account whose Fable window is full while another
 * account has Fable room. 2026-12-12: an exhausted-account swap put a Fable session on an account
 * at Fable 100% (weekly 83%), where it walled on its first call.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { QuotaAwareScheduler, selectAccount } from '../../src/core/QuotaAwareScheduler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'model window fixture cleanup' }); });

type Row = [id: string, weekly: number, fable: number | null];
function pool(rows: Row[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pick-model-')); dirs.push(dir);
  const p = new SubscriptionPool({ stateDir: dir });
  const now = Date.now();
  for (const [id, weekly, fable] of rows) {
    const home = path.join(dir, id); fs.mkdirSync(home);
    p.addFixture({ id, nickname: id, email: `${id}@example.test`, framework: 'claude-code', provider: 'anthropic', configHome: home });
    p.update(id, { lastQuota: { measuredAt: new Date(now).toISOString(), windowsListed: ['sevenDay'],
      sevenDay: { utilizationPct: weekly, resetsAt: new Date(now + 24 * 3_600_000).toISOString() },
      ...(fable === null ? {} : { fable: { utilizationPct: fable, resetsAt: new Date(now + 6 * 3_600_000).toISOString() } }) } });
  }
  return { p, now };
}
// The account with the soonest weekly reset and most room on the weekly figure has a full Fable window.
const ROWS: Row[] = [['walled', 100, 100], ['fable-full', 40, 100], ['fable-room', 70, 30]];

describe('selectAccount: the Fable window binds a Fable session on the plain path', () => {
  it('a Fable model skips an account whose Fable window is at or over the threshold', () => {
    const { p, now } = pool(ROWS);
    expect(selectAccount(p.list(), { nowMs: now, framework: 'claude-code', model: 'claude-fable-5-2' }, 'walled')?.id).toBe('fable-room');
  });
  it('a non-Fable model or an unknown model picks as before', () => {
    const { p, now } = pool(ROWS);
    const before = selectAccount(p.list(), { nowMs: now, framework: 'claude-code' }, 'walled')?.id;
    expect(selectAccount(p.list(), { nowMs: now, framework: 'claude-code', model: 'claude-opus-5-5' }, 'walled')?.id).toBe(before);
    expect(selectAccount(p.list(), { nowMs: now, framework: 'claude-code', model: null }, 'walled')?.id).toBe(before);
  });
  it('when no account has Fable room the pick is not emptied (same fallback as the ranked path)', () => {
    const { p, now } = pool([['walled', 100, 100], ['a', 40, 100], ['b', 50, 95]]);
    expect(selectAccount(p.list(), { nowMs: now, framework: 'claude-code', model: 'claude-fable-5-2' }, 'walled')).not.toBeNull();
  });
  it('an account with no Fable reading is not treated as full', () => {
    const { p, now } = pool([['walled', 100, 100], ['unread', 30, null]]);
    expect(selectAccount(p.list(), { nowMs: now, framework: 'claude-code', model: 'claude-fable-5-2' }, 'walled')?.id).toBe('unread');
  });
});

describe('QuotaAwareScheduler: the reactive swap reads the session model', () => {
  const run = async (sessionModel?: (s: string) => string | null) => {
    const { p } = pool(ROWS);
    const calls: Array<{ accountId: string }> = [];
    const refreshFn = vi.fn(async (o: { accountId: string }) => { calls.push(o); return { ok: true }; });
    const scheduler = new QuotaAwareScheduler({ listAccounts: () => p.list(), refreshFn: refreshFn as never, ...(sessionModel ? { sessionModel } : {}) });
    const r = await scheduler.onQuotaPressure({ sessionName: 'compass', exhaustedAccountId: 'walled', nowMs: Date.now(), framework: 'claude-code' });
    return { r, calls };
  };
  it('a Fable session lands on the account with Fable room', async () => {
    const { r, calls } = await run(() => 'claude-fable-5-2');
    expect(r.swapped).toBe(true);
    expect(calls[0].accountId).toBe('fable-room');
  });
  it('a throwing model reader falls back to the plain pick', async () => {
    const { r } = await run(() => { throw new Error('state unreadable'); });
    expect(r.swapped).toBe(true);
  });
  it('the server wires the session record model into the scheduler', () => {
    const server = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
    expect(server).toContain("sessionModel: (tmux) => state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === tmux)?.model ?? null,");
  });
});
