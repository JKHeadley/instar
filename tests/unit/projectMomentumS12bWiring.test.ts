/**
 * Project Momentum S12b server edges (src/server/projectMomentumS12bWiring.ts): the Chief of Staff recipient resolved by
 * ROLE at send time (and the operator-facing fallback), the pool session list for another machine's session, the
 * agent-message sender (type `request`), the wake admission, and the inventory readers (names only, never values).
 * Wiring integrity: every dep delegates to the handle it names.
 */
import { describe, it, expect, vi } from 'vitest';
import { buildS12bDeps, type S12bServerHandles } from '../../src/server/projectMomentumS12bWiring.js';

function handles(over: Partial<S12bServerHandles> = {}, remoteMomentum: boolean | null = true) {
  const sends: Array<{ to: Record<string, string>; type: string; subject: string; body: string }> = [];
  const injects: Array<{ session: string; topic: number; text: string }> = [];
  const fetches: string[] = [];
  const pool: Record<string, unknown> = { sessions: [{ name: 'echo-cos-renamed', tmuxSession: '', telegramTopicId: 141385, machineId: 'm-mini' }] };
  const fetchImpl = (async (url: string) => {
    fetches.push(url);
    if (url.endsWith('/sessions?scope=pool')) return { ok: true, json: async () => pool } as Response;
    if (url.includes('/playwright-profiles?view=accounts')) return url.includes('peer-down') ? ({ ok: false, json: async () => ({}) } as Response) : ({ ok: true, json: async () => ({ view: 'accounts', profiles: [{ id: 'p', accounts: [{ service: 'apple-developer', identity: 'justin@example.com' }] }] }) } as Response);
    if (url.endsWith('/playwright-profiles')) return { ok: true, json: async () => ({ profiles: [{ accounts: [{ service: 'apple-developer', vaultRefs: ['apple-password', 'apple-totp'] }] }] }) } as Response;
    if (url.endsWith('/work/projects/momentum/enrolled')) return remoteMomentum === null ? ({ ok: false, json: async () => ({}) } as Response) : ({ ok: true, json: async () => ({ enabled: remoteMomentum, keys: [] }) } as Response);
    if (url.endsWith('/capability-registry')) return { ok: true, json: async () => ({ capabilities: [{ capability: 'remote-desktop', state: 'available' }] }) } as Response;
    return { ok: false, json: async () => ({}) } as Response;
  }) as unknown as typeof fetch;
  const h: S12bServerHandles = {
    port: 4042, authToken: 't', projectName: 'echo', selfMachineId: 'm-studio',
    poolMachines: () => [{ machineId: 'm-studio' }, { machineId: 'm-win', lastKnownUrl: 'https://peer-down.local' }],
    peerUrls: () => [{ machineId: 'm-mini', url: 'https://mini.local', kind: 'lan' }],
    chiefOfStaffConversation: () => 'telegram:141385',
    operatorConversation: () => 'telegram:2',
    localSessionForTopic: (t) => (t === 2 ? 'echo-lifeline' : null),
    routerSend: async (_from, to, type, _priority, subject, body) => { sends.push({ to, type, subject, body }); return { delivered: true, phase: 'received', messageId: 'm1' }; },
    localInject: async (session, topic, text) => { injects.push({ session, topic, text }); return { delivered: true, dropped: null }; },
    subscriptionAccounts: () => [{ provider: 'anthropic', email: 'justin@example.com' }],
    fetchImpl, ...over,
  };
  return { deps: buildS12bDeps(h), sends, injects, fetches, pool };
}

describe('the Chief of Staff recipient, by role at send time', () => {
  it('maps the Chief of Staff conversation to whichever session and machine hold it now (after a rename and a move)', async () => {
    const { deps } = handles();
    expect(await deps.resolveChiefOfStaff()).toEqual({ conversationKey: 'telegram:141385', machineId: 'm-mini', session: 'echo-cos-renamed' });
  });
  it('an agent with no Chief of Staff falls back to its operator-facing conversation', async () => {
    const { deps } = handles({ chiefOfStaffConversation: () => null });
    expect(await deps.resolveChiefOfStaff()).toEqual({ conversationKey: 'telegram:2', machineId: 'm-studio', session: 'echo-lifeline' });
  });
  it('no session holds it: null (a failed send, retried and then the daily note)', async () => {
    const { deps } = handles({ chiefOfStaffConversation: () => 'telegram:999', operatorConversation: () => null });
    expect(await deps.resolveChiefOfStaff()).toBeNull();
  });
});

describe('the agent-message route and the wake admission', () => {
  it('a request goes out as type `request` to the resolved session and machine', async () => {
    const { deps, sends } = handles();
    const r = await deps.sendRequest({ conversationKey: 'telegram:141385', machineId: 'm-mini', session: 'echo-cos-renamed' }, { subject: 's', body: 'b' });
    expect(r).toMatchObject({ delivered: true });
    expect(sends[0]).toMatchObject({ type: 'request', to: { agent: 'echo', session: 'echo-cos-renamed', machine: 'm-mini' } });
  });
  it('accepts a local request once when the router saves it with a pending notice', async () => {
    const routerSend = vi.fn(async () => ({ phase: 'received', messageId: 'm1', notice: 'No session holds this conversation right now.' }));
    const { deps } = handles({ routerSend });
    const result = await deps.sendRequest({ conversationKey: 'telegram:2', machineId: 'm-studio', session: 'echo-lifeline' }, { subject: 's', body: 'b' });
    expect(result).toEqual({ delivered: true, messageId: 'm1' });
    expect(routerSend).toHaveBeenCalledTimes(1);
  });
  it('a failed delivery reads as not delivered', async () => {
    const { deps } = handles({ routerSend: async () => ({ delivered: false, phase: 'failed', failureReason: 'peer-down' }) });
    expect(await deps.sendRequest({ conversationKey: 'telegram:2', machineId: 'm-studio', session: 'echo-lifeline' }, { subject: 's', body: 'b' })).toEqual({ delivered: false, reason: 'peer-down' });
  });
  it('S5: a wake the local gate drops (a turn is running, or a duplicate) is not sent, and is retried next pass', async () => {
    const { deps } = handles({ localInject: async () => ({ delivered: false, dropped: 'turn-running' }) });
    expect(await deps.wake('telegram:2', 'x', 'fix-wake')).toEqual({ sent: false, reason: 'turn-running' });
  });
  it('S5: a remote wake counts only when really delivered; a bare `received` phase with no `delivered` does not', async () => {
    const bare = handles({ routerSend: async () => ({ phase: 'received', messageId: 'm1' }) });
    expect((await bare.deps.wake('telegram:141385', 'x', 'release-wake')).sent).toBe(false);
    const accepted = handles({ routerSend: async () => ({ phase: 'received', delivered: true, messageId: 'm1' }) });
    expect((await accepted.deps.wake('telegram:141385', 'x', 'release-wake')).sent).toBe(true);
    const injected = handles({ routerSend: async () => ({ phase: 'delivered', messageId: 'm1' }) });
    expect((await injected.deps.wake('telegram:141385', 'x', 'release-wake')).sent).toBe(true);
  });
  it('S6: a wake for another machine\'s session goes out only when that machine has Project Momentum on', async () => {
    const off = handles({}, false);
    expect(await off.deps.wake('telegram:141385', 'x', 'release-wake')).toEqual({ sent: false, reason: 'remote-momentum-off' });
    expect(off.sends).toHaveLength(0);
    const unreadable = handles({}, null);
    expect((await unreadable.deps.wake('telegram:141385', 'x', 'release-wake')).sent).toBe(false);
  });
  it('a wake for a local session goes through the local inject gate; another machine\'s session through the agent-message route', async () => {
    const a = handles();
    expect(await a.deps.wake('telegram:2', 'x [momentum-wake 0123456789abcdef]', 'fix-wake')).toEqual({ sent: true });
    expect(a.injects).toHaveLength(1);
    expect(a.sends).toHaveLength(0);
    const b = handles();
    expect(await b.deps.wake('telegram:141385', 'x', 'release-wake')).toEqual({ sent: true });
    expect(b.injects).toHaveLength(0);
    expect(b.sends[0]?.to).toMatchObject({ session: 'echo-cos-renamed', machine: 'm-mini' });
  });
});

describe('the peer address policy', () => {
  it.each(['selected', 'last-known'] as const)('skips a refused %s peer on both reads', async (source) => {
    const url = 'https://unlisted.example.test';
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      new Response(JSON.stringify(String(input).includes('/sessions?') ? {
        sessions: [{ name: 'test-peer', telegramTopicId: 141385, machineId: 'm-mini' }],
      } : { profiles: [] })));
    const { deps, sends } = handles({
      fetchImpl,
      peerUrls: () => source === 'selected' ? [{ machineId: 'm-mini', url, kind: 'cloudflare' }] : [],
      poolMachines: () => [{ machineId: 'm-mini', lastKnownUrl: source === 'last-known' ? url : null }],
    });
    expect(await deps.inventoryReaders.profileListings()).toContainEqual(
      expect.objectContaining({ machineId: 'm-mini', ok: false, items: [] }));
    expect(await deps.wake('telegram:141385', 'x', 'fix-wake')).toMatchObject({ sent: false });
    expect(sends).toHaveLength(0);
    expect(fetchImpl.mock.calls.every(([input]) => String(input).startsWith('http://127.0.0.1:'))).toBe(true);
  });

  it('uses the configured peer allowlist and treats redirects as unavailable', async () => {
    const url = 'https://peer.example.test';
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).startsWith(url) ? new Response(null, { status: 302 }) : new Response('{"profiles":[]}'));
    const { deps } = handles({
      fetchImpl, peerUrlAllowlist: ['example.test'],
      peerUrls: () => [{ machineId: 'm-mini', url, kind: 'cloudflare' }],
      poolMachines: () => [{ machineId: 'm-mini' }],
    });
    expect(await deps.inventoryReaders.profileListings()).toContainEqual(
      expect.objectContaining({ machineId: 'm-mini', ok: false }));
    expect(fetchImpl).toHaveBeenCalledWith(`${url}/playwright-profiles?view=accounts`,
      expect.objectContaining({ redirect: 'manual' }));
  });
});

describe('the inventory readers (§0): names only', () => {
  it('reads every pool machine\'s accounts listing; an unreadable machine is marked so', async () => {
    const { deps } = handles();
    const l = await deps.inventoryReaders.profileListings();
    expect(l.find((x) => x.machineId === 'm-studio')).toMatchObject({ ok: true, items: [{ source: 'profile', service: 'apple-developer', name: 'j***@example.com', machineId: 'm-studio' }] });
    expect(l.find((x) => x.machineId === 'm-win')).toMatchObject({ ok: false, items: [] });
  });
  it('vault reference NAMES, the capability registry and the held subscriptions', async () => {
    const { deps } = handles();
    expect((await deps.inventoryReaders.vaultItemNames())!.map((i) => i.name)).toEqual(['apple-password', 'apple-totp']);
    expect(await deps.inventoryReaders.capabilityRegistry()).toEqual([{ source: 'capability', service: 'remote-desktop', name: 'available' }]);
    expect(await deps.inventoryReaders.accessHeld()).toEqual([{ source: 'access', service: 'anthropic', name: 'j***@example.com' }]); // S7: masked
  });
});

it('routes diagnosis through the configured internal conversation only', async () => {
  const { deps, sends } = handles({ chiefOfStaffConversation: () => 'telegram:704', localSessionForTopic: t => t === 703 ? 'diagnostics' : 'other' });
  expect(await deps.resolveAlarm!('diagnosis')).toBeNull();
  expect(await deps.resolveAlarm!('diagnosis', 'telegram:2')).toBeNull();
  expect(await deps.resolveAlarm!('diagnosis', 'telegram:704')).toBeNull();
  const to = await deps.resolveAlarm!('diagnosis', 'telegram:703');
  expect(to).toMatchObject({ conversationKey: 'telegram:703', session: 'diagnostics' });
  await deps.sendRequest(to!, { subject: 'Review', body: 'Inspect the repair.' });
  expect(sends).toMatchObject([{ to: { session: 'diagnostics' }, type: 'request' }]);
  expect(await handles({ chiefOfStaffConversation: () => null }).deps.resolveAlarm!('chief')).toBeNull();
});

describe('internal assessment letters', () => {
  it('keeps a remote relay pending and never substitutes the operator for the Chief', async () => {
    const { deps, sends, injects, pool } = handles({ chiefOfStaffConversation: () => null });
    pool.sessions = [{ name: 'garden', tmuxSession: '', telegramTopicId: 77, machineId: 'm-mini' }];
    const letters = deps.assessmentLetters!;
    expect(letters).toBeDefined();
    expect(await letters.send('telegram:77', 'owner', 3, () => true)).toMatchObject({ phase: 'received', messageId: 'm1' });
    expect(sends[0].body).toContain('could not be completed');
    expect(sends[0].body).not.toMatch(/failed|stalled/);
    expect(await letters.send('telegram:77', 'chief', 4, () => true)).toMatchObject({ phase: 'missing' });
    expect(await letters.send('telegram:2', 'owner', 3, () => true)).toMatchObject({ phase: 'missing' });
    expect(await letters.send('telegram:77', 'owner', 3, () => false)).toMatchObject({ phase: 'cancelled' });
    expect(sends).toHaveLength(1);
    expect(injects).toEqual([]);
  });
});
