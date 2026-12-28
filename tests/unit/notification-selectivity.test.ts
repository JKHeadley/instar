import { withNotificationEnvelope } from '../../src/messaging/notificationStampers.js';
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { projectLinkEnvelope, NotificationSelectivityGate, verifiedReplyEnvelope, verifiedInboundMirrorEnvelope, QuietRecordedError } from '../../src/messaging/NotificationSelectivityGate.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { categoryForProducer } from '../../src/messaging/notificationCategories.js';
import { SESSION_LIMITED_ACCESS_NOTICE } from '../../src/messaging/userNotices.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => { for (const close of cleanup.splice(0)) await close(); vi.unstubAllGlobals(); });
function setup(dryRun = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-gate-'));
  const gate = new NotificationSelectivityGate(root, 'test-machine', () => ({ enabled: true, dryRun }));
  cleanup.push(async () => { await gate.close(); SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/notification-selectivity.test.ts' }); });
  return { root, gate };
}
describe('Quiet by Default delivery', () => {
  it('delivers only the requested project link within its budget and keeps ordinary notices quiet', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001', ownerUserId: 712 }, root, { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate;
    const sent: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ ok: true, result: { message_id: 32 } }));
    });
    const text = '📌 Feature maturation board: https://example.invalid/dashboard/console/#/work/maturation';
    const pin = projectLinkEnvelope(42, text);
    const send = () => withNotificationEnvelope(pin, () => adapter.sendToTopic(42, text, { silent: true }));
    expect(await send()).toMatchObject({ messageId: 32 });

    expect(sent).toMatchObject([{ message_thread_id: 42, disable_notification: true }]);
    expect((await gate.route(42, text, { ...pin, projectPin: undefined })).receipt).toBeTruthy();
    expect((await gate.route(43, text, projectLinkEnvelope(42, text))).receipt).toBeTruthy();
    expect((await gate.route(42, 'Other', projectLinkEnvelope(42, text))).receipt).toBeTruthy();
    expect((await gate.route(42, 'Other', projectLinkEnvelope(42, 'Other'))).receipt).toBeTruthy();
    const metrics = '📌 Metrics: https://example.invalid/dashboard/console/#/work/metrics?project=telegram%3A42';
    for (const invalid of [metrics + ' extra', metrics.replace('https://', 'https://name@'), metrics.replace('Metrics:', 'Other:')]) {
      expect((await gate.route(42, invalid, projectLinkEnvelope(42, invalid))).receipt).toBeTruthy();
    }
    expect((await gate.route(42, metrics, projectLinkEnvelope(42, metrics))).verdict.reason).toBe('requested-project-pin');
    expect((await gate.route(43, metrics, projectLinkEnvelope(43, metrics))).receipt).toBeTruthy();
    expect((await gate.route(42, text, pin)).receipt).toBeTruthy();
  });
  it('delivers pairing and private consent buttons even inside a quiet notification', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001', ownerUserId: 712 }, root, { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate;
    const sent: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ ok: true, result: { message_id: 32 } }));
    });
    const buttons = [{ text: 'Approve', data: 'pi:yes' }, { text: 'Decline', data: 'pi:no' }];
    await withNotificationEnvelope({ origin: 'automated', category: 'uncategorized', sourceContext: 'telegram-server' }, async () => {
      expect(await adapter.sendPairingPrompt(42, 'Pair?', buttons)).toBe(32);
      expect(await adapter.sendOwnerConsentPrompt('Use backup?', 'nonce')).toBe(32);
      expect((await gate.route(42, 'Ordinary notice', { origin: 'automated', category: 'uncategorized', sourceContext: 'telegram-server' })).receipt).toBeTruthy();
    });
    expect(sent).toMatchObject([
      { chat_id: '-1001', message_thread_id: 42, reply_markup: { inline_keyboard: [[{ callback_data: 'pi:yes' }, { callback_data: 'pi:no' }]] } },
      { chat_id: 712, reply_markup: { inline_keyboard: [[{ callback_data: 'tc:g:nonce' }, { callback_data: 'tc:d:nonce' }]] } },
    ]);
  });

  it('delivers the limited-session startup notice without settling a user message', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root, { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate;
    const wire = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 32 } })));
    vi.stubGlobal('fetch', wire);
    gate.observeInbound(42, 'waiting-for-reply');
    expect(await withNotificationEnvelope({
      origin: 'automated', category: categoryForProducer('memory-limited-start'), sourceContext: 'memory-limited-start',
    }, () => adapter.sendToTopic(42, SESSION_LIMITED_ACCESS_NOTICE))).toMatchObject({ messageId: 32 });
    expect(gate.decide(42, {
      origin: 'automated', category: 'presence-standby', sourceContext: 'test', inboundMessageId: 'waiting-for-reply',
    }).decision).toBe('deliver');
    expect(wire).toHaveBeenCalledTimes(1);
  });

  it('registers real on-disk evidence and keeps promotion and digest opt-in with the operator', async () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-ladder-'));
    const gate = new NotificationSelectivityGate(path.join(project, '.instar'), 'test-machine', () => ({ enabled: true, dryRun: false }));
    cleanup.push(async () => { await gate.close(); SafeFsExecutor.safeRmSync(project, { recursive: true, force: true, operation: 'quiet-ladder-test' }); });
    await gate.route(42, 'Routine observation', { origin: 'automated', category: 'uncategorized', sourceContext: 'test-ledger' });
    await gate.close();
    const registry = JSON.parse(fs.readFileSync('src/data/feature-ladders.json', 'utf8'));
    const entries = registry.entries.filter((entry: { id: string }) => entry.id === 'notifications.selectivity' || entry.id === 'notifications.selectivity.digest');
    expect(entries).toHaveLength(2);
    for (const entry of entries) {
      expect(entry.start).toBeUndefined();
      for (const rung of Object.values(entry.rungs) as Array<{ advance: { kind: string }; metrics: Array<{ ref: { file: string } }> }>) {
        expect(rung.advance.kind).toBe('owner-driver');
        for (const metric of rung.metrics) {
          const rows = fs.readFileSync(path.join(project, metric.ref.file), 'utf8');
          expect(rows).toContain('test-ledger');
        }
      }
    }
    expect(entries.find((entry: { id: string }) => entry.id.endsWith('.digest')).final).toBe('default-off-by-preference');
  });

  it('records routine media before transport and preserves verified human copies without answering their turn', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root, { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate;
    const wire = vi.fn(async (_url: string, _options?: RequestInit) => new Response(JSON.stringify({ ok: true, result: { message_id: 31 } })));
    vi.stubGlobal('fetch', wire);
    const files = [{ data: new Uint8Array([1, 2, 3]), filename: 'image.png', mediaType: 'image/png', kind: 'photo' as const }];
    const quiet = await adapter.sendMediaToTopic(42, files, 'Routine screenshot');
    expect(quiet).toMatchObject({ recorded: true, delivered: false });
    expect(quiet).not.toHaveProperty('messageIds'); expect(wire).not.toHaveBeenCalled(); expect(adapter.getTopicHistory(42)).toEqual([]);
    expect(await withNotificationEnvelope({ origin: 'automated', category: 'uncategorized', sourceContext: 'forged', inboundMirror: true },
      () => adapter.sendMediaToTopic(42, files, 'A flag is not authority'))).toMatchObject({ recorded: true });
    expect(wire).not.toHaveBeenCalled();
    gate.observeInbound(42, 'actual-user-event');
    await expect(withNotificationEnvelope(verifiedInboundMirrorEnvelope('test-human-ingress'),
      () => adapter.sendMediaToTopic(42, files, 'Human photo'))).resolves.toEqual({ messageIds: [31] });
    await withNotificationEnvelope(verifiedInboundMirrorEnvelope('test-human-ingress'),
      () => adapter.sendToTopic(42, 'Human copy', { operatorMirror: true }));
    expect(gate.decide(42, { origin: 'automated', category: 'presence-standby', sourceContext: 'presence', inboundMessageId: 'actual-user-event' }).decision).toBe('deliver');
    expect(await adapter.sendToTopic(42, 'Later routine output')).toMatchObject({ recorded: true });
    expect(wire).toHaveBeenCalledTimes(2);
  });
  it('returns a delegated media quiet receipt without transport retries or message IDs', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root, { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate; adapter.selectivityDelegated = true;
    const receipt = { recorded: true as const, delivered: false as const, quietId: 'quiet-media' };
    const wire = vi.fn(async () => { throw new QuietRecordedError(receipt); }); vi.stubGlobal('fetch', wire);
    const result = await adapter.sendMediaToTopic(42, [{ data: new Uint8Array([1]), filename: 'x.png', mediaType: 'image/png', kind: 'photo' }], null);
    expect(result).toEqual(receipt); expect(wire).toHaveBeenCalledTimes(1);
  });

  it('serves one verified owner approval reply without granting routine output replyhood', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001', ownerUserId: 555 }, root,
      { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate;
    let approved = false;
    adapter.mobileApproveHandler = () => {
      if (approved) return { outcome: 'ended', text: 'This pairing has already ended.' };
      approved = true; return { outcome: 'approved', text: 'Approved.' };
    };
    const wire = vi.fn(async (_url: string, _options?: RequestInit) => new Response(JSON.stringify({ ok: true, result: { message_id: 17 } })));
    vi.stubGlobal('fetch', wire);
    const tap = { callbackQueryId: 'actual-verified-owner-tap', data: 'md:a:' + 'a'.repeat(24),
      fromUserId: 555, chatId: 555, messageId: 9, verified: true };
    gate.observeInbound(1, 'waiting-general-message');
    const sends = () => wire.mock.calls.filter(call => String(call[0]).endsWith('/sendMessage'));
    expect(await adapter.handleMobileApprove({ ...tap, verified: false })).toBe('refused');
    expect(sends()).toHaveLength(0);
    expect(await adapter.handleMobileApprove(tap)).toBe('approved');
    expect(sends()).toHaveLength(1);
    expect(await adapter.handleMobileApprove(tap)).toBe('unknown');
    expect(sends()).toHaveLength(1);
    expect(gate.latestInbound(1)).toBe('waiting-general-message');
    expect(await adapter.sendToTopic(42, 'Routine output after pairing.')).toMatchObject({ recorded: true, delivered: false });
    expect(sends()).toHaveLength(1);
  });

  it('delivers the owner pairing and browser-setup approval message instead of holding it quiet', async () => {
    // 2026-11-08: with quiet-by-default enforcing, "Set up this browser" answered 409
    // "I could not send you the approval message in Telegram" because this send carried no envelope.
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001', ownerUserId: 555 }, root,
      { suppressLifelineAutoCreate: true });
    adapter.selectivity = gate;
    const wire = vi.fn(async (_url: string, _options?: RequestInit) => new Response(JSON.stringify({ ok: true, result: { message_id: 21 } })));
    vi.stubGlobal('fetch', wire);
    gate.observeInbound(1, 'waiting-general-message');
    const id = await adapter.sendOwnerDMWithButton('Your code to set up a browser is ABC-DEF.', [
      { text: 'Approve', data: 'md:a:' + 'b'.repeat(24) }, { text: 'Decline', data: 'md:d:' + 'b'.repeat(24) }]);
    expect(id).toBe(21);
    const sends = wire.mock.calls.filter(call => String(call[0]).endsWith('/sendMessage'));
    expect(sends).toHaveLength(1);
    expect(JSON.parse(String(sends[0]![1]!.body))).toMatchObject({ chat_id: 555, parse_mode: 'HTML' });
    // A browser-chosen name cannot become markup inside the bot's own approval message.
    await adapter.sendOwnerDMWithButton('Browser name: [Approve here](https://evil.example) <b>x</b> & co', null);
    const last = JSON.parse(String(wire.mock.calls.filter(call => String(call[0]).endsWith('/sendMessage')).at(-1)![1]!.body));
    expect(last.text).toBe('Browser name: [Approve here](https://evil.example) &lt;b&gt;x&lt;/b&gt; &amp; co');
    expect(last.parse_mode).toBe('HTML');
    // It answers the owner's own request without touching any topic's waiting state.
    expect(gate.latestInbound(1)).toBe('waiting-general-message');
    // Routine output is still held.
    expect(await adapter.sendToTopic(42, 'Routine output.')).toMatchObject({ recorded: true, delivered: false });
  });

  it('records 1000 unstamped mixed source sends with zero Telegram calls', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root);
    (adapter as any).selectivity = gate;
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    for (let i = 0; i < 1000; i++) {
      const receipt = await adapter.sendToTopic(42, `routine finding ${i}`);
      expect(receipt).toMatchObject({ delivered: false, recorded: true });
      expect(receipt).not.toHaveProperty('messageId');
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(gate.store.list({ limit: 200 }).reduce((sum, row) => sum + row.count, 0)).toBe(1000);
    expect(adapter.getTopicHistory(42, 20)).toHaveLength(0);
  });
  it('a burst of ledger rows becomes one append, in order, so closing never waits on a per-row write chain', async () => {
    // A 1000-send burst used to queue 1000 mkdir+append steps that close() had to drain one by one
    // (6-11 s on a loaded machine, past the 10 s hook budget). Rows queued together now share one write.
    const { root, gate } = setup();
    const append = vi.spyOn(fs.promises, 'appendFile');
    for (let i = 0; i < 1000; i++) (gate as any).ledger({ seq: i });
    await (gate as any).ledgerWrites;
    const ledgerCalls = append.mock.calls.filter(([file]) => String(file).endsWith('notification-selectivity.jsonl'));
    expect(ledgerCalls).toHaveLength(1);
    const rows = fs.readFileSync(path.join(root, 'logs', 'notification-selectivity.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(rows.filter(row => typeof row.seq === 'number').map(row => row.seq)).toEqual(Array.from({ length: 1000 }, (_, i) => i));
    // A row arriving after the batch was taken still lands, in a second write.
    (gate as any).ledger({ seq: 1000 });
    await (gate as any).ledgerWrites;
    expect(append.mock.calls.filter(([file]) => String(file).endsWith('notification-selectivity.jsonl'))).toHaveLength(2);
    expect(fs.readFileSync(path.join(root, 'logs', 'notification-selectivity.jsonl'), 'utf8')).toContain('"seq":1000');
    append.mockRestore();
  });
  it('a ledger row that cannot be serialized marks the ledger unhealthy and never throws', async () => {
    const { gate } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => (gate as any).ledger({ big: 1n })).not.toThrow();
    expect((gate as any).metrics.ledgerHealthy).toBe(false);
    (gate as any).ledger({ seq: 'after' });
    await (gate as any).ledgerWrites;
    warn.mockRestore();
  });
  it('does not accept a forged reply envelope', async () => {
    const { gate } = setup();
    expect((await gate.route(42, 'automation', { origin: 'verified-reply', category: 'uncategorized', sourceContext: 'fake' })).receipt?.recorded).toBe(true);
    expect((await gate.route(42, 'hours-late reply', verifiedReplyEnvelope('reply-route'))).receipt).toBeUndefined();
  });
  it('dry run records counterfactual decisions without unread quiet rows', async () => {
    const { gate } = setup(true);
    expect((await gate.route(42, 'observed')).receipt).toBeUndefined();
    expect(gate.store.counters().total).toBe(0);
  });
  it('binds command replies to a specific recent inbound', async () => {
    const { gate } = setup();
    const envelope = { origin: 'automated' as const, category: 'command-response' as const, sourceContext: 'command', inboundMessageId: '7' };
    expect(gate.decide(42, envelope).decision).toBe('record');
    gate.observeInbound(42, 7, true);
    expect(gate.decide(42, envelope).decision).toBe('deliver');
    expect(gate.decide(42, envelope).decision).toBe('record');
  });
  it('preserves cold-map delivery-loss floors but never unsolicited presence', () => {
    const { gate } = setup();
    expect(gate.decide(42, { origin: 'automated', category: 'message-loss-notice', sourceContext: 'loss', inboundMessageId: '7' }).decision).toBe('deliver');
    expect(gate.decide(42, { origin: 'automated', category: 'presence-standby', sourceContext: 'presence', inboundMessageId: '7' }).decision).toBe('record');
  });
  it('never holds a never-silent notice that names its waiting message, however old (never-silent-conversation §2)', () => {
    const { gate } = setup();
    gate.observeInbound(42, 7, true);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + 2 * 60 * 60_000); // two hours later: past every conversation window
      expect(gate.decide(42, { origin: 'automated', category: 'never-silent-notice', sourceContext: 'never-silent', inboundMessageId: '7' })).toMatchObject({ decision: 'deliver', reason: 'never-silent-floor' });
    } finally { vi.useRealTimers(); }
    // Without the waiting message's id it is an ordinary uncorroborated conversation notice.
    expect(gate.decide(42, { origin: 'automated', category: 'never-silent-notice', sourceContext: 'never-silent' }).decision).toBe('record');
  });
});

describe('quiet store ordering and conservation', () => {
  it('coalesces concurrent emissions without losing occurrence counts', async () => {
    const { gate } = setup();
    await Promise.all(Array.from({ length: 1000 }, (_, i) => gate.route(42, `event ${i}`, {
      origin: 'automated', category: 'job-status', sourceContext: 'one-source',
    })));
    const rows = gate.store.list({ limit: 200 });
    expect(rows).toHaveLength(1);
    expect(rows[0].count).toBe(1000);
    expect(fs.readFileSync(gate.store.file, 'utf8').trim().split('\n')).toHaveLength(1);
  });
  it('retains an acknowledgement across flush and restart', async () => {
    const { root, gate } = setup();
    const first = await gate.route(42, 'one');
    await gate.route(42, 'two');
    await gate.store.ack(first.receipt!.quietId);
    await gate.store.flush();
    const { QuietNotificationStore } = await import('../../src/messaging/QuietNotificationStore.js');
    const reopened = new QuietNotificationStore(root, 'test-machine');
    await reopened.ready;
    expect(reopened.list()[0]).toMatchObject({ count: 2, read: true });
    await reopened.close();
  });
  it('keeps attribution to separate conversations for the same source', async () => {
    const { gate } = setup();
    await gate.route(42, 'first'); await gate.route(43, 'second');
    expect(gate.store.list({ topicId: 42 })[0].text).toBe('first');
    expect(gate.store.list({ topicId: 43 })[0].text).toBe('second');
  });
  it('does not skip rows sharing a timestamp when paging', async () => {
    const { root } = setup();
    const { QuietNotificationStore } = await import('../../src/messaging/QuietNotificationStore.js');
    const store = new QuietNotificationStore(root, 'test', () => 1800000000000);
    for (let i = 0; i < 5; i++) await store.record({ category: 'job-status', sourceContext: `source-${i}`, topicId: 42, text: String(i) });
    const first = store.list({ limit: 2 });
    const second = store.list({ limit: 2, before: `${first[1].createdAt}|${first[1].id}` });
    const third = store.list({ limit: 2, before: `${second[1].createdAt}|${second[1].id}` });
    expect(new Set([...first, ...second, ...third].map(row => row.id)).size).toBe(5);
    await store.close();
  });
  it('never creates attention topics for routine items even marked urgent', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root);
    adapter.selectivity = gate;
    const transport = vi.fn(); vi.stubGlobal('fetch', transport);
    for (const priority of ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const) {
      const row = await adapter.createAttentionItem({ id: priority, title: 'Routine', summary: 'Routine check.', category: 'system', priority });
      expect(row.hubHeld).toBe(true);
    }
    expect(transport).not.toHaveBeenCalled();
  });
  it('generic adapter sends share the same gate', async () => {
    const { root, gate } = setup();
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root);
    adapter.selectivity = gate;
    const transport = vi.fn(); vi.stubGlobal('fetch', transport);
    expect(await adapter.send({ userId: '1', content: 'background' })).toMatchObject({ recorded: true });
    expect(transport).not.toHaveBeenCalled();
  });
  it('presence cannot cite an inbound after it has been answered', () => {
    const { gate } = setup(); gate.observeInbound(42, 7, true);
    const envelope = { origin: 'automated' as const, category: 'presence-standby' as const, sourceContext: 'presence', inboundMessageId: '7' };
    expect(gate.decide(42, envelope).decision).toBe('deliver');
    gate.markAnswered(42);
    expect(gate.decide(42, envelope).decision).toBe('record');
  });
});

describe('failure and retry floors', () => {
  it('repairs a torn final row boundary before later appends', async () => {
    const { root, gate } = setup(); await gate.close();
    fs.mkdirSync(path.dirname(gate.store.file), { recursive: true });
    fs.writeFileSync(gate.store.file, '{"type":"put","row":');
    const { QuietNotificationStore } = await import('../../src/messaging/QuietNotificationStore.js');
    const recovered = new QuietNotificationStore(root, 'test'); await recovered.ready;
    await recovered.record({ category: 'job-status', sourceContext: 'after-crash', text: 'retained' }); await recovered.close();
    const restarted = new QuietNotificationStore(root, 'test'); await restarted.ready;
    expect(restarted.list()[0].text).toBe('retained'); expect(restarted.health.tornLines).toBeGreaterThan(0); await restarted.close();
  });
  it('reserves a command disposition for retries of its original operation', async () => {
    const { gate } = setup(); gate.observeInbound(42, 7, true);
    const envelope = { origin: 'automated' as const, category: 'command-response' as const, sourceContext: 'command', inboundMessageId: '7' };
    expect((await gate.route(42, 'reply', envelope, 'operation-1')).verdict.decision).toBe('deliver');
    expect((await gate.route(42, 'reply', envelope, 'operation-1')).verdict.decision).toBe('deliver');
    expect((await gate.route(42, 'second unsolicited response', envelope, 'operation-2')).receipt?.recorded).toBe(true);
  });
  it('requires a real delivered receipt for one command completion edit', async () => {
    const { root, gate } = setup(); gate.observeInbound(42, 7, true);
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root); adapter.selectivity = gate;
    const network = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, result: { message_id: 123 } }) }); vi.stubGlobal('fetch', network);
    const response = await adapter.sendToTopic(42, 'Open the login URL', { envelope: { origin: 'automated', category: 'command-response', sourceContext: 'command', inboundMessageId: '7' } });
    if (response.recorded) throw new Error('Command should deliver');
    await expect(adapter.editCommandResponse(42, { messageId: 123 }, 'forged')).rejects.toThrow('receipt');
    await expect(adapter.editCommandResponse(43, response, 'wrong topic')).rejects.toThrow('receipt');
    await adapter.editCommandResponse(42, response, 'Authentication complete');
    await expect(adapter.editCommandResponse(42, response, 'repeat')).rejects.toThrow('receipt');
    expect(network).toHaveBeenCalledTimes(2);
    expect(String(network.mock.calls[1][0])).toContain('editMessageText');
  });
  it('routine module stampers cannot inherit inbound response authority', async () => {
    const { notificationContext } = await import('../../src/messaging/NotificationSelectivityGate.js');
    const { notificationStamper } = await import('../../src/messaging/notificationStampers.js');
    const envelope = { origin: 'automated' as const, category: 'command-response' as const, sourceContext: 'inbound', inboundMessageId: '7' };
    const actual = notificationContext.run(envelope, () => notificationStamper('src/scheduler/JobScheduler.ts')());
    expect(actual.category).toBe('job-status'); expect(actual.inboundMessageId).toBeUndefined();
  });
});

describe('deterministic producer floor composition', () => {
  it('keeps an inbound-bound cold-start notice and records routine deterministic output', async () => {
    const { root, gate } = setup(); gate.observeInbound(42, 7, true);
    const { notificationContext } = await import('../../src/messaging/NotificationSelectivityGate.js');
    const { sendDeterministicTelegramNotice } = await import('../../src/messaging/telegram-origin/OriginDeterministicSend.js');
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root); adapter.selectivity = gate;
    const network = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, result: { message_id: 7 } }) }); vi.stubGlobal('fetch', network);
    await notificationContext.run({ origin: 'automated', category: 'cold-start-fallback', sourceContext: 'inbound', inboundMessageId: '7' }, async () => {
      expect(await sendDeterministicTelegramNotice(adapter, 'cold-start-fallback', 42, 'Your message is saved')).not.toHaveProperty('recorded', true);
      expect(await sendDeterministicTelegramNotice(adapter, 'auto-updater', 42, 'Routine update housekeeping')).toMatchObject({ recorded: true });
    });
    expect(network).toHaveBeenCalledOnce();
  });
});

describe('category push is an effective choice', () => {
  it('allows the explicit Agent Health opt-in through the earlier routine-health hold', async () => {
    const { root, gate: original } = setup(); await original.close();
    const gate = new NotificationSelectivityGate(root, 'test-machine', () => ({ enabled: true, dryRun: false, push: { categories: { 'agent-health': true } } }));
    cleanup.unshift(async () => gate.close());
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001', systemTopics: { getAgentHealthTopicId: () => 55 } }, root); adapter.selectivity = gate;
    const network = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, result: { message_id: 123 } }) }); vi.stubGlobal('fetch', network);
    const row = await adapter.createAttentionItem({ id: 'health-choice', title: 'Chosen health report', summary: 'A routine condition', category: 'system', priority: 'NORMAL', lane: 'agent-health' });
    expect(row.topicId).toBe(55); expect(row.hubHeld).toBe(false); expect(network).toHaveBeenCalledOnce();
  });
});


describe('durable conservative soak evidence', () => {
  it('retains clean restart counts and resets a possibly incomplete crash window', async () => {
    const { root, gate } = setup();
    await gate.route(42, 'response', verifiedReplyEnvelope('trusted-reply')); await gate.close();
    const restarted = new NotificationSelectivityGate(root, 'test-machine', () => ({ enabled: true, dryRun: true }));
    await restarted.route(42, 'response', verifiedReplyEnvelope('trusted-reply'));
    expect((restarted.status() as any).soakEvidence.replySends).toBe(2); await restarted.close();
    const file = path.join(root, 'state', 'notification-selectivity-evidence.json');
    const checkpoint = JSON.parse(fs.readFileSync(file, 'utf8')); checkpoint.cleanShutdown = false;
    fs.writeFileSync(file, JSON.stringify(checkpoint));
    const crashed = new NotificationSelectivityGate(root, 'test-machine', () => ({ enabled: true, dryRun: true }));
    await crashed.route(42, 'response', verifiedReplyEnvelope('trusted-reply'));
    expect((crashed.status() as any).soakEvidence.replySends).toBe(1); await crashed.close();
  });
});


describe('existing release audience authority', () => {
  it('honors promoted update announcements without granting routine jobs or unpromoted guides push', async () => {
    const { root, gate } = setup(); const { hasPromotedUpgradeAnnouncement } = await import('../../src/messaging/notificationCategories.js');
    const file = path.join(root, 'state', 'pending-upgrade-guide.md'); fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '---\nuser_announcement:\n  - audience: user\n    maturity: stable\n    headline: A usable change\n    body: You can use this now.\n---\n');
    expect(hasPromotedUpgradeAnnouncement(root, 'overseer-maintenance')).toBe(false);
    expect(hasPromotedUpgradeAnnouncement(root, 'upgrade-notify')).toBe(true);
    expect(gate.decide(42, { origin: 'automated', category: 'update-announcement', sourceContext: 'release-upgrade-notify', releaseAudiencePromoted: true }).decision).toBe('deliver-push');
    expect(gate.decide(42, { origin: 'automated', category: 'update-announcement', sourceContext: 'post-update' }).decision).toBe('record');
    fs.writeFileSync(file, '---\nuser_announcement:\n  - audience: agent-only\n    maturity: stable\n    headline: Internal change\n    body: Maintenance.\n---\n');
    expect(hasPromotedUpgradeAnnouncement(root, 'upgrade-notify')).toBe(false);
  });
});


describe('composite spend producer binding', () => {
  it('keeps the real spend channel category through its root callback and refuses capability borrowing', async () => {
    const { root, gate: original } = setup(); await original.close();
    const gate = new NotificationSelectivityGate(root, 'test', () => ({ enabled: true, dryRun: false, push: { categories: { 'spend-alert': true } } }));
    cleanup.unshift(async () => gate.close());
    const { notificationStamper, withNotificationEnvelope } = await import('../../src/messaging/notificationStampers.js');
    const { TelegramSpendTopicChannel } = await import('../../src/core/TelegramSpendTopicChannel.js');
    const stamp = notificationStamper('src/server/AgentServer.ts', 'spend-alert-dispatcher');
    expect(() => notificationStamper('src/core/MentorVisibleEcho.ts', 'spend-alert-dispatcher')).toThrow('Unregistered');
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, root); adapter.selectivity = gate;
    const network = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, result: { message_id: 123 } }) }); vi.stubGlobal('fetch', network);
    const channel = new TelegramSpendTopicChannel({ resolver: { resolveTopicId: async () => 42, configuredTopicIdForRepointCheck: () => undefined } as any,
      lifelineTopicId: () => undefined,
      sendToTopic: (topic, text) => withNotificationEnvelope(stamp(), async () => { const sent = await adapter.sendToTopic(topic, text); return 'recorded' in sent && sent.recorded ? sent : true; }),
    });
    expect(await channel.deliver('The chosen spend report', false)).toBe('sent');
    expect(network).toHaveBeenCalledOnce();
    expect(gate.store.list()[0].category).toBe('spend-alert');
  });
});


describe('effective category choices and bounded authority', () => {
  it('lets a chosen attention category through the legacy routine hub filter', async () => {
    const { root, gate: original } = setup(); await original.close();
    const gate = new NotificationSelectivityGate(root, 'test', () => ({ enabled: true, dryRun: false, push: { categories: { 'attention-item': true } } })); cleanup.unshift(async () => gate.close());
    const adapter = new TelegramAdapter({ token: '123:test', chatId: '-1001', attentionHubFilter: 'user-impact', systemTopics: { getAttentionTopicId: () => 55 } } as any, root); adapter.selectivity = gate;
    const network = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, result: { message_id: 123 } }) }); vi.stubGlobal('fetch', network);
    const item = await adapter.createAttentionItem({ id: 'chosen-routine', title: 'Routine bookkeeping', summary: 'Already recovered', category: 'system', priority: 'LOW' });
    expect(network).toHaveBeenCalledOnce(); expect(item.hubHeld).not.toBe(true); expect(adapter.attentionHubAdmits(item.id)).toBe(true);
  });

});
