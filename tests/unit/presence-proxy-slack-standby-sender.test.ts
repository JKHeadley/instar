// safe-fs-allow: test file — tmpdir stateDir only.

/**
 * One Decision Card D-067: the Slack wiring turned the Slack sender id ("U0123ABC")
 * into a number with parseInt, which gives 0. PresenceProxy.handleCommand checks the
 * sender against the numeric allowlist from getAuthorizedUserIds() (Telegram ids), so
 * whenever that list was non-empty every Slack standby command, "unstick" included,
 * was silently ignored. Slack's own fail-closed allowlist already ran before the
 * command reaches the proxy, so the wiring now says so with senderAuthorizedByChannel.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PresenceProxy } from '../../src/monitoring/PresenceProxy.js';

function mkProxy(authorizedIds: number[]) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-slack-standby-sender-'));
  const sent: string[] = [];
  const config: any = {
    stateDir,
    intelligence: null,
    agentName: 'echo',
    getProcessTree: () => [],
    isSessionAlive: () => true,
    getSessionForTopic: () => 'sess-1',
    captureSessionOutput: () => '',
    sendMessage: async (_topicId: number, text: string) => { sent.push(text); },
    getAuthorizedUserIds: () => authorizedIds,
  };
  return { proxy: new PresenceProxy(config), sent };
}

describe('Slack standby commands reach the presence proxy (D-067)', () => {
  it('before the fix: a Slack sender mapped to 0 is dropped by a non-empty numeric allowlist', async () => {
    const { proxy, sent } = mkProxy([123456789]);
    expect(await proxy.handleCommand(-42, 'restart', 0)).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('a sender the channel already authorized is handled even with a non-empty numeric allowlist', async () => {
    const { proxy, sent } = mkProxy([123456789]);
    expect(await proxy.handleCommand(-42, 'restart', 0, { senderAuthorizedByChannel: true })).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it('the numeric allowlist still refuses an unknown numeric sender without the flag', async () => {
    const { proxy, sent } = mkProxy([123456789]);
    expect(await proxy.handleCommand(-42, 'restart', 987654321)).toBe(false);
    expect(await proxy.handleCommand(-42, 'restart', 123456789)).toBe(true);
    expect(sent).toHaveLength(1);
  });
});
