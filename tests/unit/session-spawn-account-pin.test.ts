/**
 * Unit — resolveSessionSpawnAccountPin (POST /sessions/spawn `accountId`).
 * 13 Dec 2026: two ladder helpers were placed on an account at 71-72% of its week because the
 * spawn route took no account. Both sides of every refusal boundary are covered here.
 */
import { describe, it, expect } from 'vitest';
import { resolveSessionSpawnAccountPin, type SpawnPinAccount } from '../../src/server/sessionSpawnAccountPin.js';

const pool: SpawnPinAccount[] = [
  { id: 'gearfinity3d', framework: 'claude-code', configHome: '/h/.claude-gear', status: 'active' },
  { id: 'adriana', framework: 'claude-code', configHome: '/h/.claude-adriana', status: 'active' },
  { id: 'codex-amrch', framework: 'codex-cli', configHome: '/h/.codex-amrch', status: 'active' },
  { id: 'signed-out', framework: 'claude-code', configHome: '/h/.claude-out', status: 'needs-reauth' },
  { id: 'drifted', framework: 'claude-code', configHome: '/h/.claude-drift', status: 'active', identityDrifted: true },
  { id: 'gem', framework: 'gemini-cli', configHome: '/h/.gem', status: 'active' },
];

describe('resolveSessionSpawnAccountPin', () => {
  it('no accountId: no pin, nothing refused (today\'s behaviour)', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: undefined, accounts: pool })).toEqual({ ok: true, pin: null });
    expect(resolveSessionSpawnAccountPin({ accountId: undefined, accounts: null })).toEqual({ ok: true, pin: null });
  });

  it('an active account of the right framework resolves to its login home', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: 'gearfinity3d', accounts: pool }))
      .toEqual({ ok: true, pin: { accountId: 'gearfinity3d', configHome: '/h/.claude-gear', framework: 'claude-code' } });
    expect(resolveSessionSpawnAccountPin({ accountId: 'codex-amrch', requestedFramework: 'codex-cli', accounts: pool }))
      .toEqual({ ok: true, pin: { accountId: 'codex-amrch', configHome: '/h/.codex-amrch', framework: 'codex-cli' } });
  });

  it('trims the id', () => {
    const r = resolveSessionSpawnAccountPin({ accountId: '  gearfinity3d ', accounts: pool });
    expect(r.ok && r.pin?.accountId).toBe('gearfinity3d');
  });

  it('refuses a malformed id', () => {
    for (const bad of [42, '', '   ', 'a b', 'x;rm', {}]) {
      const r = resolveSessionSpawnAccountPin({ accountId: bad, accounts: pool });
      expect(r).toMatchObject({ ok: false, status: 400, code: 'account-id-invalid' });
    }
  });

  it('refuses an unknown account instead of falling back to another', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: 'nobody', accounts: pool }))
      .toMatchObject({ ok: false, status: 404, code: 'account-not-found' });
  });

  it('refuses a mismatched framework (the named account is not the spawn\'s framework)', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: 'codex-amrch', requestedFramework: 'claude-code', accounts: pool }))
      .toMatchObject({ ok: false, status: 409, code: 'account-framework-mismatch' });
    expect(resolveSessionSpawnAccountPin({ accountId: 'gearfinity3d', requestedFramework: 'codex-cli', accounts: pool }))
      .toMatchObject({ ok: false, status: 409, code: 'account-framework-mismatch' });
  });

  it('refuses a framework that cannot be pinned', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: 'gem', accounts: pool }))
      .toMatchObject({ ok: false, status: 409, code: 'account-framework-unsupported' });
  });

  it('refuses an account that needs sign-in or whose identity drifted', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: 'signed-out', accounts: pool }))
      .toMatchObject({ ok: false, status: 409, code: 'account-not-usable' });
    expect(resolveSessionSpawnAccountPin({ accountId: 'drifted', accounts: pool }))
      .toMatchObject({ ok: false, status: 409, code: 'account-not-usable' });
  });

  it('refuses when combined with a remote target machine', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: 'gearfinity3d', targetMachineId: 'm_peer', accounts: pool }))
      .toMatchObject({ ok: false, status: 409, code: 'account-id-remote-unsupported' });
  });

  it('refuses when no pool is wired', () => {
    expect(resolveSessionSpawnAccountPin({ accountId: 'gearfinity3d', accounts: null }))
      .toMatchObject({ ok: false, status: 503, code: 'account-pool-unavailable' });
  });
});
