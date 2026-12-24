/**
 * A failing `onMessageLogged` subscriber must not take an inbound Slack message with it.
 *
 * In production that subscriber writes the searchable copy of the message to SQLite and nothing on the way
 * catches. A failed write escaped into `_handleMessage` / `_handleFileShared` before the message reached its
 * handler: the message was dropped, with no reply and no word why. From pull request #3263.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let stateDir: string;

/** An adapter whose network calls are faked; `handled` is what reached the message handler. */
function setup() {
  const handled: string[] = [];
  const adapter = new SlackAdapter({
    botToken: 'xoxb-test', appToken: 'xapp-test', authorizedUserIds: ['U_TEST'], workspaceMode: 'dedicated',
  } as never, stateDir);
  adapter.onMessage(async (msg) => { handled.push(msg.content); });
  const inner = adapter as unknown as {
    apiClient: { call: unknown };
    fileHandler: { downloadFile: unknown };
    _handleMessage(event: Record<string, unknown>): Promise<void>;
    _handleFileShared(event: Record<string, unknown>): Promise<void>;
  };
  inner.apiClient.call = vi.fn(async (method: string) => (method === 'files.info'
    ? { ok: true, file: { id: 'F1', name: 'report.pdf', mimetype: 'application/pdf', url_private: 'https://files.slack.com/files-pri/T/report.pdf', size: 8 } }
    : { ok: true, user: { id: 'U_TEST', name: 'testuser', real_name: 'Test User' } }));
  inner.fileHandler.downloadFile = vi.fn(async () => {
    const file = path.join(stateDir, 'report.pdf');
    fs.writeFileSync(file, 'fake-pdf');
    return file;
  });
  return { adapter, inner, handled };
}

const reports = () => DegradationReporter.getInstance().getEvents().filter((e) => e.feature === 'TopicMemory.dualWrite');

describe('a failing onMessageLogged subscriber', () => {
  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-logged-dispatch-'));
    DegradationReporter.resetForTesting();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    DegradationReporter.resetForTesting();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/slack-message-logged-dispatch-contained.test.ts:afterEach' });
  });

  // `null` too: reading `.message` off a thrown null would throw again, inside the guard.
  it.each([['an Error', new Error('SQLITE_READONLY')], ['null', null]])('that throws %s: the message still reaches its handler, and the failure is reported', async (_name, thrown) => {
    const { adapter, inner, handled } = setup();
    const subscriber = vi.fn(() => { throw thrown; });
    adapter.onMessageLogged = subscriber;
    await inner._handleMessage({ user: 'U_TEST', text: 'please still route me', channel: 'C_TEST', ts: '1774829441.000012' });
    expect(subscriber).toHaveBeenCalledTimes(1);
    expect(handled).toHaveLength(1);
    expect(handled[0]).toContain('please still route me');
    expect(reports()).toHaveLength(1);
  });

  it('a shared file still reaches its handler', async () => {
    const { adapter, inner, handled } = setup();
    const subscriber = vi.fn(() => { throw new Error('SQLITE_FULL'); });
    adapter.onMessageLogged = subscriber;
    await inner._handleFileShared({ file_id: 'F1', user_id: 'U_TEST', channel_id: 'C_TEST' });
    expect(subscriber).toHaveBeenCalledTimes(1);
    expect(handled).toHaveLength(1);
    expect(handled[0]).toContain('[document:');
    expect(reports()).toHaveLength(1);
  });

  it('a row logged by another part of the server: contained as before, and now reported', () => {
    const { adapter } = setup();
    adapter.onMessageLogged = () => { throw new Error('SQLITE_BUSY'); };
    expect(() => adapter.logMessage({ messageId: '1.000022', channelId: 'C_TEST', text: 'row', fromUser: false })).not.toThrow();
    expect(reports()).toHaveLength(1);
  });
});
