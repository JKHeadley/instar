/**
 * Enforce-path wiring (Phase 1): when the permission observer is ENFORCING, a
 * non-allow verdict sends the conversational reply and blocks processing; observe-only
 * never blocks. Dark by default (enforcing=false).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import type { SlackPermissionObserver } from '../../src/permissions/SlackPermissionObserver.js';

function makeVerdict(decision: string, message: string) {
  return {
    decision,
    basis: decision === 'allow' ? 'within-authority' : 'floor-no-grant',
    message,
    principal: { userId: 'u', name: 'U', slackUserId: 'U_TEST', role: 'member', registered: true },
    intent: { action: 'prod-deploy', tier: 4, confidence: 0.9, directed: true },
    evaluatedAt: new Date().toISOString(),
  };
}

function harness(tmp: string, observer: any) {
  const messages: string[] = [];
  const sends: Array<{ ch: string; txt: string }> = [];
  const ephemerals: Array<{ ch: string; user: string; txt: string }> = [];
  const adapter = new SlackAdapter(
    { botToken: 'xoxb-test', appToken: 'xapp-test', authorizedUserIds: ['U_TEST'], workspaceMode: 'dedicated' } as any,
    tmp,
  );
  // No network: the allow path resolves the sender's name via users.info. Left real, that is
  // an HTTP call to slack.com with a fake token, and its latency decided whether this test
  // finished inside 10s on a loaded CI shard (run 41934715219 timed out at 10000ms).
  const apiCalls: string[] = [];
  (adapter as any).apiClient = {
    call: async (method: string) => {
      apiCalls.push(method);
      if (method === 'users.info') return { ok: true, user: { id: 'U_TEST', name: 'tester' } };
      throw new Error(`unexpected Slack API call in test: ${method}`);
    },
  };
  adapter.onMessage(async (m) => { messages.push(m.content); });
  (adapter as any).sendToChannel = async (ch: string, txt: string) => { sends.push({ ch, txt }); return 'ts'; };
  (adapter as any).postEphemeral = async (ch: string, user: string, txt: string) => { ephemerals.push({ ch, user, txt }); return undefined; };
  (adapter as any).botUserId = 'UBOT';
  adapter.setPermissionObserver(observer as SlackPermissionObserver);
  const handle = (adapter as any)._handleMessage.bind(adapter);
  return { handle, messages, sends, ephemerals };
}

describe('SlackAdapter enforce path', () => {
  let tmp: string;
  beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-enforce-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/slack-permission-enforce.test.ts' }); });

  it('enforce + refuse → sends the conversational reply and blocks processing', async () => {
    const observer = { enforcing: true, observe: async () => makeVerdict('refuse', "I can't run a production deploy on a member's request.") };
    const { handle, messages, sends } = harness(tmp, observer);
    await handle({ user: 'U_TEST', text: 'deploy to prod', channel: 'D_TEST', ts: '1.1' });
    expect(sends).toHaveLength(1);
    expect(sends[0].txt).toMatch(/production deploy/);
    expect(messages).toHaveLength(0); // blocked — not handed to the session
  });

  it('unauthorized ordinary channel chatter is refused silently and never handed on', async () => {
    const observer = { enforcing: true, observe: async () => makeVerdict('refuse', 'should not run') };
    const { handle, messages, sends, ephemerals } = harness(tmp, observer);
    await handle({ user: 'OUTSIDER', text: 'ordinary chatter', channel: 'C_PUBLIC', ts: '1.2' });
    expect(ephemerals).toHaveLength(0);
    expect(sends).toHaveLength(0);
    expect(messages).toHaveLength(0);
  });

  it('unauthorized mention, DM, and known command each get one refusal notice', async () => {
    const observer = { enforcing: true, observe: async () => makeVerdict('refuse', 'not allowed') };
    const { handle, messages, sends, ephemerals } = harness(tmp, observer);
    await handle({ user: 'OUTSIDER', text: '<@UBOT> do this', channel: 'C_PUBLIC', ts: '1.3' });
    await handle({ user: 'OUTSIDER', text: 'do this', channel: 'D_TEST', ts: '1.4' });
    await handle({ user: 'OUTSIDER', text: '!conversations', channel: 'C_PUBLIC', ts: '1.5' });
    expect(ephemerals).toHaveLength(3);
    expect(sends).toHaveLength(0);
    expect(messages).toHaveLength(0);
  });

  it('enforce + allow → proceeds to the handler, no gate reply', async () => {
    const observer = { enforcing: true, observe: async () => makeVerdict('allow', '') };
    const { handle, messages, sends } = harness(tmp, observer);
    await handle({ user: 'U_TEST', text: 'summarize the thread', channel: 'D_TEST', ts: '2.1' });
    expect(sends).toHaveLength(0);
    expect(messages).toHaveLength(1);
  });

  it('observe-only (enforcing=false) → never blocks, even on a refuse verdict', async () => {
    const observer = { enforcing: false, observe: async () => makeVerdict('refuse', 'would refuse') };
    const { handle, messages, sends } = harness(tmp, observer);
    await handle({ user: 'U_TEST', text: 'deploy to prod', channel: 'D_TEST', ts: '3.1' });
    expect(sends).toHaveLength(0); // observe-only does not send an enforce reply
    expect(messages).toHaveLength(1); // proceeds normally
  });
  it('an allowed person keeps the existing ordinary-message path', async () => {
    const observer = { enforcing: true, observe: async () => makeVerdict('allow', '') };
    const { handle, messages, sends, ephemerals } = harness(tmp, observer);
    await handle({ user: 'U_TEST', text: 'ordinary chatter', channel: 'C_PUBLIC', ts: '1.6' });
    expect(ephemerals).toHaveLength(0);
    expect(sends).toHaveLength(0);
    expect(messages).toHaveLength(1);
  });

});
