/**
 * Shared boot harness for the two telegram-origin notice e2e files.
 *
 * Why two files: every case boots the real origin runtime and then waits for one real read of its
 * settings after the start (every 0.25 s here, sourceReadIntervalMs; every 5 s in production).
 * Split across two files the local test line can run them in parallel
 * parts. The boot, its checks and the cleanup are moved here unchanged.
 */
import { afterEach, beforeAll, expect, vi } from 'vitest';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { bootTelegramOrigin } from '../../src/messaging/telegram-origin/TelegramOriginBoot.js';
import type { OriginNoticeDestinationPolicy } from '../../src/messaging/telegram-origin/OriginNoticePolicy.js';
import { RECORDING_OUTAGE_TEXT } from '../../src/messaging/telegram-origin/TelegramOriginOutageNotifier.js';
import { telegramFetch } from '../../src/messaging/telegram-egress.js';
import { compileOriginWorker, compileOriginConfigWorker, allowSlowOriginRecording } from './telegramOriginStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { migrateSecrets } from '../../src/core/SecretMigrator.js';
import type { OriginSourceHealth } from '../../src/messaging/telegram-origin/OriginDetectorHealth.js';
import type { OutageNoticeState } from '../../src/messaging/telegram-origin/TelegramOriginOutageNotifier.js';

/** Registers the worker compile and the per-case cleanup hooks; call once at module top level. */
export function originNoticeHarness() {
  let worker: URL, configWorker: URL;
  beforeAll(async () => { worker = await compileOriginWorker(); configWorker = await compileOriginConfigWorker(); });
  const cleanups: Array<() => Promise<void>> = [];
  // Real Boot teardown awaits native watcher closure on macOS.
  afterEach(async () => {
    try {
      for (const close of cleanups.splice(0).reverse()) await close();
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);
  async function boot(withAuthority: boolean, allowOrdinary = false, vault = false) {
    const root = await mkdtemp('/tmp/origin-notice-policy-');
    cleanups.push(async () => { await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:origin-notice-policy:cleanup' }); });
    const stateDir = path.join(root, '.instar'); await mkdir(path.join(stateDir, 'state'), { recursive: true });
    const config = { projectDir: root, stateDir, projectName: 'echo', port: 0,
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:notice-fixture', chatId: '-100123' } }] };
    await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
    await writeFile(path.join(stateDir, 'state/agent-attention-topic.json'), '7848');
    if (vault) migrateSecrets(path.join(stateDir, 'config.json'), stateDir);
    const now = Date.now();
    let policy: OriginNoticeDestinationPolicy | null = { destination: { accountId: '123', chatId: '-100123', topicId: '7848' },
      authorized: true, clientPreferences: 'telegram-managed', optedOut: false,
      observerHealthy: true, observedAt: now, validUntil: now + 30_000, version: 'fixture-observation' };
    let ownsLease = true;
    const noticeStates: OutageNoticeState[] = [];
    const current = await bootTelegramOrigin({ config: config as never, token: '123:notice-fixture', noticeOwner: true,
      workerUrl: worker, configWorkerUrl: configWorker, holdsLease: () => ownsLease, diagnoseUnknown: async () => undefined,
      sourceReadIntervalMs: 250, // the cases below wait for one real read after boot, not for the length of the pause
      // Append-only: `noticeMark()` is an index into this history, so nothing is ever dropped from it.
      onNoticeState: state => { noticeStates.push(state); },
      ...(withAuthority ? { readAlertDestinationPolicy: () => policy } : {}) });
    allowSlowOriginRecording(current.runtime.service);
    const bootReturnedAt = Date.now();
    let storageFailed = false;
    cleanups.push(async () => {
      // The deliberate permanent worker loss also prevents durable owner
      // retirement at shutdown; cleanup must report that exact failure.
      if (storageFailed) await expect(current.close()).rejects.toThrow('origin worker is closed/unavailable');
      else await current.close();
    });
    const wire = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      if (!allowOrdinary) expect(body.text).toContain(RECORDING_OUTAGE_TEXT);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 99, chat: { id: -100123 }, message_thread_id: body.message_thread_id } }));
    });
    vi.stubGlobal('fetch', wire);
    // These are outages after the observer is operating, not startup tests.
    // A first healthy snapshot can precede delayed startup watch events. Require
    // one successful real post-boot read, then validate the actual authorities.
    // This does not promise that later config invalidations cannot occur.
    expect(typeof current.runtime.options.readDetectorHealth).toBe('function');
    await vi.waitFor(() => {
      const sources = current.runtime.options.readDetectorHealth!().sources as { config: OriginSourceHealth };
      expect(sources.config).toMatchObject({ state: 'healthy', busy: false });
      expect(sources.config.succeededAt).toBeGreaterThan(bootReturnedAt);
      expect(current.runtime.options.display({ version: 1, transport: 'bot-api', accountId: '123', chatId: '-100123',
        topicId: '42', messageId: null, inlineMessageId: null, scheduledMessageId: null })).toBeDefined();
      expect(current.runtime.options.getAlertPolicy('operator-attention-hub')).toMatchObject({ authorized: true, optedOut: false });
      expect(current.runtime.notifier.getState('operator-attention-hub').notificationOutcome).toBe('reserved');
    }, { timeout: 20_000, interval: 50 });
    const failRecording = async () => {
      await current.runtime.store.close(); await current.runtime.spool.close();
      storageFailed = true;
      await expect(telegramFetch('https://api.telegram.org/bot123:notice-fixture/sendMessage', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: '-100123', message_thread_id: 42, text: 'Held ordinary message' }) }))
        .rejects.toMatchObject({ reason: 'all-durable-recording-sinks-unavailable' });
    };
    const diagnostics = () => JSON.stringify({ noticeStates, sources: current.runtime.options.readDetectorHealth!().sources,
      policy: current.runtime.options.getAlertPolicy('operator-attention-hub') });
    // Whether the notifier decided "suppressed" for the hub at any point since `since`, read from
    // the states it reported, with nothing attempted since then. For a destination that is still
    // listed but opted out or no longer owned, `suppressed` is not where the state rests while
    // recording is healthy: the next five-second maintenance pass clears the spent reservation
    // and records `unavailable` / `destination-policy`
    // (TelegramOriginOutageNotifier.recordingRecovered). Reading the current state there passed
    // only when a poll landed before that pass; on a loaded machine it landed after
    // (PRs 3126 and 3124 failed on it, 3107 was retried, 2026-11-13). When the policy is unreadable
    // or the credential was rotated the destination is not listed at all, nothing re-arms, and
    // `suppressed` is the resting state.
    const noticeMark = () => noticeStates.length;
    const suppressedSince = (since: number) => {
      const seen = noticeStates.slice(since);
      return { suppressed: seen.some(state => state.notificationOutcome === 'suppressed'),
        attempted: seen.some(state => state.notificationAttempted), outcomes: seen.map(state => `${state.notificationOutcome}:${state.reason}`) };
    };
    return { ...current, wire, failRecording, stateDir, config, diagnostics, noticeMark, suppressedSince, loseOwnership: () => { ownsLease = false; }, revoke: () => { policy = null; }, optOut: () => { policy = { ...policy!, optedOut: true }; } };
  }
  return boot;
}
