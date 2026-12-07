// safe-fs-allow: test file — tmpdir only.

/**
 * One Decision Card, Tier 1 (asks that never arrive or cannot be answered):
 * two messages offered a reply that nothing handles.
 *   D-067  Slack "restart" asked for "yes restart"; no handler reads that reply.
 *   D-074  The Threadline loop-pause notice said 'Say "re-engage"'; no handler.
 * Each test pins both sides: the dead offer is gone, and what remains still
 * points at something real.
 */
import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PresenceProxy } from '../../src/monitoring/PresenceProxy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
const tmp = (p: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), p)); dirs.push(d); return d; };
afterEach(() => {
  while (dirs.length) SafeFsExecutor.safeRmSync(dirs.pop()!, { recursive: true, force: true, operation: 'tests/unit/one-decision-card-dead-reply-offers.test.ts' });
});

describe('D-067: Slack restart never asks for a reply nothing handles', () => {
  function mkProxy() {
    const sent: string[] = [];
    const proxy = new PresenceProxy({
      stateDir: tmp('odc-pp-'),
      intelligence: null,
      agentName: 'echo',
      getProcessTree: () => [],
      isSessionAlive: () => true,
      getSessionForTopic: () => 'sess-1',
      captureSessionOutput: () => '',
      sendMessage: async (_t: number, text: string) => { sent.push(text); },
      getAuthorizedUserIds: () => [],
    } as any);
    return { proxy, sent };
  }

  it('answers "restart" without promising a "yes restart" confirmation', async () => {
    const { proxy, sent } = mkProxy();
    expect(await proxy.handleCommand(-101, 'restart', 1)).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toMatch(/yes restart/i);
    expect(sent[0]).not.toMatch(/to confirm/i);
  });

  it('points at "unstick", a command the same handler does accept', async () => {
    const { proxy, sent } = mkProxy();
    await proxy.handleCommand(-101, 'restart', 1);
    expect(sent[0]).toContain('"unstick"');
    // "yes restart" itself is still not a command (the reply really has no handler).
    expect(await proxy.handleCommand(-101, 'yes restart', 1)).toBe(false);
  });
});

describe('D-074: the loop-pause notice offers no phrase nothing handles', () => {
  it('the server source no longer tells the owner to say "re-engage"', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf-8');
    expect(src).toContain("title: 'Conversation loop paused'");
    expect(src).not.toMatch(/Say "re-engage"/);
  });
});
