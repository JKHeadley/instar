import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { OriginSessionRegistry } from '../../../src/messaging/telegram-origin/OriginSessionRegistry.js';

describe('OriginSessionRegistry scoped persistent verifiers', () => {
  let directory: string;
  const launch = { sessionId: 'session', harnessId: 'codex-cli' as const, projectDir: '/fixture', configuredModel: 'requested' };
  beforeEach(async () => { directory = await mkdtemp(path.join(os.tmpdir(), 'origin-registry-')); });
  afterEach(async () => { await SafeFsExecutor.safeRm(directory, { recursive: true, force: true, operation: 'test:origin-session-registry:cleanup' }); });
  const create = (stateDir: string, machineId = 'host', isSessionLive: () => boolean = () => true) =>
    new OriginSessionRegistry({ stateDir, machineId, agentId: 'agent', isSessionLive });
  it('persists only a hash and restores the same live incarnation across main restart', async () => {
    const registry = create(directory); await registry.initialize();
    const token = await registry.issue(launch);
    const result = registry.verify(token);
    expect(result.ok).toBe(true);
    const contents = await readFile(path.join(directory, (await readdir(directory))[0]), 'utf8');
    expect(contents).not.toContain(token);
    const restarted = create(directory); await restarted.initialize();
    expect(restarted.verify(token)).toEqual(result);
  });
  it('replaces incarnations, revokes immediately and does not revive a revoked token', async () => {
    const registry = create(directory); await registry.initialize();
    const old = await registry.issue(launch);
    const current = await registry.issue(launch);
    expect(registry.verify(old).ok).toBe(false);
    expect(registry.verify(current).ok).toBe(true);
    const pending = registry.revoke(launch.sessionId);
    expect(registry.verify(current).ok).toBe(false);
    await pending;
    const restarted = create(directory); await restarted.initialize();
    expect(restarted.verify(current).ok).toBe(false);
  });
  it('keeps the credential a session still holds, never one of another session or an earlier one', async () => {
    const registry = create(directory); await registry.initialize();
    const first = await registry.issue(launch);
    const before = registry.getBinding('session')!;
    expect(await registry.issue({ ...launch, configuredModel: 'later' }, first)).toBe(first);
    const kept = registry.verify(first);
    expect(kept).toMatchObject({ ok: true, binding: { configuredModel: 'later' } });
    expect(registry.getBinding('session')!.sessionIncarnation).not.toBe(before.sessionIncarnation);
    expect(await registry.issue({ ...launch, sessionId: 'other' }, first)).not.toBe(first);
    const second = await registry.issue(launch);
    expect(await registry.issue(launch, first)).not.toBe(first);
    expect(registry.verify(first).ok).toBe(false);
    expect(registry.verify(second).ok).toBe(false);
    await registry.revoke('session');
    expect(await registry.issue(launch, second)).not.toBe(second);
  });
  it('attributes a pre-restart credential digest to its live session for labelling only, never for authority', async () => {
    let live = true;
    const registry = create(directory, 'host', () => live); await registry.initialize();
    const digestOf = (t: string) => createHash('sha256').update(t).digest('hex');
    const first = await registry.issue(launch);
    const second = await registry.issue(launch);
    expect(registry.verify(first).ok).toBe(false);
    expect(registry.attributeVerifier(digestOf(first))?.sessionId).toBe('session');
    expect(registry.attributeVerifier(digestOf(second))?.sessionId).toBe('session');
    const restarted = create(directory, 'host', () => live); await restarted.initialize();
    expect(restarted.attributeVerifier(digestOf(first))?.sessionId).toBe('session');
    // Bounded history: only the last four re-issues stay attributable.
    for (let n = 0; n < 4; n++) await registry.issue(launch);
    expect(registry.attributeVerifier(digestOf(first))).toBeUndefined();
    expect(registry.attributeVerifier('f'.repeat(64))).toBeUndefined();
    expect(registry.attributeVerifier('not-a-digest')).toBeUndefined();
    live = false;
    expect(registry.attributeVerifier(digestOf(second))).toBeUndefined();
    live = true;
    await registry.revoke(launch.sessionId);
    expect(registry.attributeVerifier(digestOf(second))).toBeUndefined();
  });
  it('rejects wrong host, missing lifecycle authority, ended sessions and arbitrary bearer tokens', async () => {
    const registry = create(directory); await registry.initialize();
    const token = await registry.issue(launch);
    const other = create(directory, 'other'); await other.initialize();
    expect(other.verify(token).ok).toBe(false);
    const ended = create(directory, 'host', () => false); await ended.initialize();
    expect(ended.verify(token)).toEqual({ ok: false, reason: 'session-not-live' });
    const unbound = new OriginSessionRegistry({ stateDir: directory, machineId: 'host', agentId: 'agent' }); await unbound.initialize();
    expect(unbound.verify(token)).toEqual({ ok: false, reason: 'session-liveness-unavailable' });
    expect(registry.verify('generic-agent-bearer').ok).toBe(false);
    expect(registry.verify(token.slice(0, -1) + '!').ok).toBe(false);
  });
  it('caps enrollment and never exposes mutable internal binding state', async () => {
    const registry = new OriginSessionRegistry({ stateDir: directory, machineId: 'host', agentId: 'agent', maxSessions: 1, isSessionLive: () => true });
    await registry.initialize(); const token = await registry.issue(launch);
    const result = registry.verify(token); if (result.ok) result.binding.machineId = 'forged';
    expect(registry.getBinding('session')?.machineId).toBe('host');
    await expect(registry.issue({ ...launch, sessionId: 'second' })).rejects.toThrow('capacity');
  });
});
