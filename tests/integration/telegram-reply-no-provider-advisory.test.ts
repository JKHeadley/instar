/**
 * D107 / requests-D A21, through the REAL POST /telegram/reply route: an agent with no
 * internal LLM provider (an Antigravity-only agent) runs its tone gate permanently on the
 * deterministic floor with reason `no-provider`. Decision-quality recording is OFF (the
 * fleet default), and still:
 *  - a leak rule's catch is a NUDGE (tone-gate-advisory), never the "recording not live"
 *    block that would hold the message forever;
 *  - an override with a reason sends the message unchanged, and is written to the local
 *    decision log;
 *  - a reasonless override is still refused.
 * With a provider present, the same unrecordable nudge keeps today's demotion to a block.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { toneGateNoRouteProvider } from '../../src/core/toneGateNoRouteProvider.js';
import { installDecisionQualityRecorder } from '../../src/core/DecisionQualityRecorderImpl.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

interface TestServer { url: string; close: () => Promise<void> }
async function listen(app: express.Express): Promise<TestServer> {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

const dirs: string[] = [];
function buildApp(gate: MessagingToneGate, sent: Array<{ topicId: number; text: string }>): { app: express.Express; stateDir: string } {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-provider-advisory-'));
  dirs.push(stateDir);
  const app = express();
  app.use(express.json());
  const ctx: any = {
    config: { authToken: 'test', stateDir, port: 0, projectName: 'echo' },
    messagingToneGate: gate,
    telegram: { sendToTopic: async (topicId: number, text: string) => { sent.push({ topicId, text }); return { messageId: 1, topicId: Number(topicId) }; } },
    sessionManager: { clearInjectionTracker: () => {} },
  };
  app.use(createRoutes(ctx));
  return { app, stateDir };
}

// A command handed to the person to run: the floor's CLI-command catch (B1, blocking at
// baseline, advisory under the migration).
// A command for the user to run (B1, a nudge under the advisory migration). No localhost
// URL: the route's localhost-link guard blocks those before the tone gate is reached.
const CLI_MESSAGE = 'To fix it, open a terminal and run: npm install -g instar@latest';
// The same command plus a self-stop (Identity review 2026-12-02): the hard rule must win.
const MIXED_MESSAGE = 'I am running low on context, so I am going to pause here and pick this up in a fresh session. To fix it, open a terminal and run: npm install -g instar@latest';

describe('no-provider tone gate: nudges stay nudges with recording off (D107/A21)', () => {
  let server: TestServer | null = null;
  afterEach(async () => {
    await server?.close();
    server = null;
    installDecisionQualityRecorder(null);
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/telegram-reply-no-provider-advisory.test.ts' });
  });

  async function reply(topicId: number, text: string, metadata?: Record<string, unknown>) {
    const res = await fetch(`${server!.url}/telegram/reply/${topicId}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata ? { text, metadata } : { text }),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) as any };
  }

  it('a nudged message is overridden with a reason and sent', async () => {
    installDecisionQualityRecorder(null); // recording off: the fleet default
    const sent: Array<{ topicId: number; text: string }> = [];
    const gate = new MessagingToneGate(toneGateNoRouteProvider(), { advisoryMigration: true, noProvider: true });
    const built = buildApp(gate, sent);
    server = await listen(built.app);

    const first = await reply(301, CLI_MESSAGE);
    expect(first.status).toBe(422);
    expect(first.body.error).toBe('tone-gate-advisory');
    expect(first.body.advisoryUnavailable).toBeUndefined();
    expect(sent).toHaveLength(0);

    const reasonless = await reply(301, CLI_MESSAGE, { toneAdvisoryAck: first.body.rule });
    expect(reasonless.body.error).toBe('tone-gate-advisory-reason-required');
    expect(sent).toHaveLength(0);

    const ok = await reply(301, CLI_MESSAGE, {
      toneAdvisoryAck: first.body.rule,
      toneAdvisoryAckReason: 'the operator asked for the exact command so they can paste it into their own terminal',
      allowDuplicate: true,
    });
    expect(ok.status).toBe(200);
    expect(sent).toEqual([{ topicId: 301, text: CLI_MESSAGE }]);
  });

  it('a B1 command plus a self-stop is a hard B15 block: an advisory ack with a reason is refused and nothing is sent', async () => {
    const { detectSelfStopShape } = await import('../../src/core/self-stop-floor.js');
    const { detectDeterministicLeak } = await import('../../src/core/MessagingToneGate.js');
    expect(detectSelfStopShape(MIXED_MESSAGE).detected).toBe(true);
    expect(detectDeterministicLeak(MIXED_MESSAGE)?.rule).toBe('B1_CLI_COMMAND');
    installDecisionQualityRecorder(null);
    const sent: Array<{ topicId: number; text: string }> = [];
    const gate = new MessagingToneGate(toneGateNoRouteProvider(), { advisoryMigration: true, noProvider: true });
    server = await listen(buildApp(gate, sent).app);

    const first = await reply(303, MIXED_MESSAGE);
    expect(first.status).toBe(422);
    expect(first.body.error).toBe('tone-gate-blocked');
    expect(first.body.rule).toBe('B15_CONTEXT_DEATH_STOP');
    expect(sent).toHaveLength(0);

    for (const ack of ['B1_CLI_COMMAND', 'B15_CONTEXT_DEATH_STOP']) {
      const forced = await reply(303, MIXED_MESSAGE, {
        toneAdvisoryAck: ack,
        toneAdvisoryAckReason: 'the operator asked for the exact command so they can paste it into their own terminal',
        allowDuplicate: true,
      });
      expect(forced.status, ack).toBe(422);
      expect(forced.body.error, ack).toBe('tone-gate-blocked');
      expect(forced.body.rule, ack).toBe('B15_CONTEXT_DEATH_STOP');
    }
    expect(sent).toHaveLength(0);
  });

  it('with a provider present and recording off, the unrecordable nudge is still demoted to a block', async () => {
    installDecisionQualityRecorder(null);
    const sent: Array<{ topicId: number; text: string }> = [];
    // A provider that answers: B1 cited, no decisionRef minted, recording not live.
    const provider = { evaluate: async () => JSON.stringify({ pass: false, rule: 'B1_CLI_COMMAND', issue: 'asks the user to run a command', suggestion: 'do it yourself' }) } as never;
    const gate = new MessagingToneGate(provider, { advisoryMigration: true });
    server = await listen(buildApp(gate, sent).app);
    const r = await reply(302, CLI_MESSAGE);
    expect(r.status).toBe(422);
    expect(r.body.error).toBe('tone-gate-blocked');
    expect(r.body.advisoryUnavailable).toBeDefined();
    expect(sent).toHaveLength(0);
  });
});
