/**
 * CMT-2842: a Slack Socket Mode dial that outlasts its boot budget on a poor
 * link no longer fails the Slack start for the whole process life. The dial
 * keeps retrying in the background, the adapter is fully wired, and the late
 * connect is announced; a permanent error (bad or revoked token) still fails
 * the start and the abandoned dial is shut down.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Handlers = {
  onConnected: () => void;
  onDisconnected: (reason: string) => void;
  onError: (err: Error, permanent: boolean) => void;
};

const socketState: {
  handlers: Handlers | null;
  connect: () => Promise<void>;
  disconnect: ReturnType<typeof vi.fn>;
} = { handlers: null, connect: async () => {}, disconnect: vi.fn(async () => {}) };

vi.mock('../../src/messaging/slack/SocketModeClient.js', () => ({
  SocketModeClient: class {
    constructor(_api: unknown, handlers: Handlers) { socketState.handlers = handlers; }
    connect() { return socketState.connect(); }
    disconnect() { return socketState.disconnect(); }
    reconnect() { return Promise.resolve(); }
    get isConnected() { return false; }
  },
}));

const { connectWithinBootBudget, SlackAdapter, SLACK_BOOT_CONNECT_BUDGET_MS, SLACK_BOOT_DOWN_ALARM_MS, SLACK_NOT_CONNECTED_REASON } =
  await import('../../src/messaging/slack/SlackAdapter.js');
const { DegradationReporter } = await import('../../src/monitoring/DegradationReporter.js');
const { SafeFsExecutor } = await import('../../src/core/SafeFsExecutor.js');

describe('connectWithinBootBudget', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('returns connected when the dial finishes inside the budget, and leaves no timer behind', async () => {
    const out = await connectWithinBootBudget({
      connect: () => Promise.resolve(), permanentError: () => null, timeoutMs: 15_000, onLateError: vi.fn(),
    });
    expect(out).toBe('connected');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns pending when the dial outlasts the budget, and a later rejection goes to onLateError', async () => {
    let rejectDial!: (e: Error) => void;
    const onLateError = vi.fn();
    const p = connectWithinBootBudget({
      connect: () => new Promise<void>((_r, rej) => { rejectDial = rej; }),
      permanentError: () => null, timeoutMs: 15_000, onLateError,
    });
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(p).resolves.toBe('pending');
    rejectDial(new Error('dial broke late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(onLateError).toHaveBeenCalledTimes(1);
    expect((onLateError.mock.calls[0][0] as Error).message).toBe('dial broke late');
  });

  it('throws the permanent error when the dial resolved after reporting one (bad token)', async () => {
    const perm = new Error('invalid_auth');
    await expect(connectWithinBootBudget({
      connect: () => Promise.resolve(), permanentError: () => perm, timeoutMs: 15_000, onLateError: vi.fn(),
    })).rejects.toBe(perm);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('throws when the dial itself rejects inside the budget', async () => {
    await expect(connectWithinBootBudget({
      connect: () => Promise.reject(new Error('boom')), permanentError: () => null, timeoutMs: 15_000, onLateError: vi.fn(),
    })).rejects.toThrow('boom');
  });
});

describe('SlackAdapter.start on a poor link (CMT-2842)', () => {
  let dir: string;
  let adapter: InstanceType<typeof SlackAdapter>;
  let reportSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-boot-budget-'));
    socketState.disconnect = vi.fn(async () => {});
    adapter = new SlackAdapter({ botToken: 'xoxb-test', appToken: 'xapp-test', authorizedUserIds: ['U0PERSON1'] } as never, dir);
    (adapter as unknown as { apiClient: { call: unknown } }).apiClient.call = vi.fn(async (method: string) =>
      method === 'auth.test' ? { user_id: 'UBOT', team_id: 'T1' } : { ok: true, messages: [], channels: [] });
    DegradationReporter.getInstance().resolveFeature('Slack'); // isolate from earlier tests' reports
    reportSpy = vi.spyOn(DegradationReporter.getInstance(), 'report');
  });

  afterEach(async () => {
    await adapter.stop();
    reportSpy.mockRestore();
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/slack-boot-connect-budget.test.ts:cleanup' });
  });

  it('a dial that outlasts the budget still starts the adapter; the late connect clears the pending state, with no degradation', async () => {
    socketState.connect = () => new Promise<void>(() => { /* still retrying */ });
    const started = adapter.start();
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_CONNECT_BUDGET_MS);
    await expect(started).resolves.toBeUndefined();
    expect(adapter.bootConnectPending).toBe(true);
    expect(adapter.isConnected()).toBe(false);

    socketState.handlers!.onConnected();
    expect(adapter.bootConnectPending).toBe(false);
    expect(adapter.isConnected()).toBe(true);

    await vi.advanceTimersByTimeAsync(SLACK_BOOT_DOWN_ALARM_MS);
    expect(reportSpy.mock.calls.filter(([e]) => (e as { feature: string }).feature === 'Slack')).toHaveLength(0);
  });

  it('reports Slack down when the background retry has not connected within the alarm window', async () => {
    socketState.connect = () => new Promise<void>(() => {});
    const started = adapter.start();
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_CONNECT_BUDGET_MS);
    await started;
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_DOWN_ALARM_MS);
    const slack = reportSpy.mock.calls.map(([e]) => e as { feature: string; reason: string }).filter((e) => e.feature === 'Slack');
    expect(slack).toHaveLength(1);
    expect(slack[0].reason).toMatch(/not connected yet after a boot timeout/);
  });

  it('a permanent error during the boot dial fails the start and shuts the dial down', async () => {
    socketState.connect = async () => { socketState.handlers!.onError(new Error('invalid_auth'), true); };
    await expect(adapter.start()).rejects.toThrow('invalid_auth');
    expect(socketState.disconnect).toHaveBeenCalledTimes(1);
  });

  it('a permanent error after a boot timeout is reported, not left waiting', async () => {
    socketState.connect = () => new Promise<void>(() => {});
    const started = adapter.start();
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_CONNECT_BUDGET_MS);
    await started;
    socketState.handlers!.onError(new Error('token_revoked'), true);
    const slack = reportSpy.mock.calls.map(([e]) => e as { feature: string; reason: string }).filter((e) => e.feature === 'Slack');
    expect(slack).toHaveLength(1);
    expect(slack[0].reason).toMatch(/permanent error \(token_revoked\)/);
  });

  it('a dial inside the budget starts as before (no pending state)', async () => {
    socketState.connect = () => Promise.resolve();
    await adapter.start();
    expect(adapter.bootConnectPending).toBe(false);
  });

  it('review 1: a late connect after the alarm fired resolves the Slack-down report, so health no longer shows it', async () => {
    socketState.connect = () => new Promise<void>(() => {});
    const started = adapter.start();
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_CONNECT_BUDGET_MS);
    await started;
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_DOWN_ALARM_MS);
    const open = () => DegradationReporter.getInstance().getRecentEvents()
      .filter((e) => e.feature === 'Slack' && e.reason.startsWith(SLACK_NOT_CONNECTED_REASON));
    expect(open()).toHaveLength(1);
    socketState.handlers!.onConnected();
    expect(open()).toHaveLength(0);
    const history = DegradationReporter.getInstance().getEvents()
      .filter((e) => e.feature === 'Slack' && e.reason.startsWith(SLACK_NOT_CONNECTED_REASON));
    expect(history.length).toBeGreaterThanOrEqual(1);
    expect(history.every((e) => typeof e.resolvedAt === 'string')).toBe(true);
  });

  it('review 2: a permanent error after a boot timeout clears the pending state and the alarm (no later "still connecting")', async () => {
    socketState.connect = () => new Promise<void>(() => {});
    const started = adapter.start();
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_CONNECT_BUDGET_MS);
    await started;
    socketState.handlers!.onError(new Error('token_revoked'), true);
    expect(adapter.bootConnectPending).toBe(false);
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_DOWN_ALARM_MS * 2);
    const slack = reportSpy.mock.calls.map(([e]) => e as { feature: string; reason: string }).filter((e) => e.feature === 'Slack');
    expect(slack).toHaveLength(1);
    expect(slack[0].reason).toMatch(/permanent error/);
  });

  it('review 3: start() returns at the budget even when the identity read (auth.test) hangs', async () => {
    socketState.connect = () => new Promise<void>(() => {});
    (adapter as unknown as { apiClient: { call: unknown } }).apiClient.call = vi.fn((method: string) =>
      method === 'auth.test' ? new Promise(() => { /* hangs on the poor link */ }) : Promise.resolve({ ok: true, messages: [], channels: [] }));
    let done = false;
    const started = adapter.start().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_CONNECT_BUDGET_MS);
    await started;
    expect(done).toBe(true);
  });

  it('review 4: the first late connect runs the missed-message recovery and retries the identity read', async () => {
    socketState.connect = () => new Promise<void>(() => {});
    const calls: string[] = [];
    (adapter as unknown as { apiClient: { call: unknown } }).apiClient.call = vi.fn(async (method: string) => {
      calls.push(method);
      if (method === 'auth.test') throw new Error('ETIMEDOUT');
      return { ok: true, messages: [], channels: [] };
    });
    const recover = vi.spyOn(adapter as unknown as { _recoverMissedMessages: () => Promise<void> }, '_recoverMissedMessages').mockResolvedValue(undefined);
    const started = adapter.start();
    await vi.advanceTimersByTimeAsync(SLACK_BOOT_CONNECT_BUDGET_MS);
    await started;
    const authBefore = calls.filter((m) => m === 'auth.test').length;
    socketState.handlers!.onConnected();
    await vi.advanceTimersByTimeAsync(0);
    expect(recover).toHaveBeenCalledTimes(1);
    expect(calls.filter((m) => m === 'auth.test').length).toBe(authBefore + 1);
  });
});
