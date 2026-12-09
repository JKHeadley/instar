/**
 * One Decision Card, batch 3: remove the ask (server routes that self-approve or are dead).
 *
 * - The Agent Attention "restart" command uses the lifeline's sender rule (batch 2): with a
 *   Telegram allowlist set, only a listed sender can restart the server (it cuts through holds).
 * - D-031 (gate wording and hook) is covered in ExternalOperationGate.test.ts and the
 *   external-operation route tests; D-102 in the lease hand-back route tests.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { handleFixCommand, type FixCommandDeps } from '../../src/commands/server.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ATTENTION = 77;
const OWNER = 1001;
const STRANGER = 2002;

describe('Agent Attention "restart" checks the sender', () => {
  let stateDir: string;
  let sent: string[];

  const deps = (authorizedUserIds?: number[]): FixCommandDeps => ({
    state: { get: (key: string) => (key === 'agent-attention-topic' ? ATTENTION : undefined) },
    liveConfig: { get: () => '' },
    sessionManager: {},
    telegram: { sendToTopic: async (_topic: number, text: string) => { sent.push(text); return {}; } },
    config: {
      stateDir,
      projectDir: stateDir,
      messaging: [{ type: 'telegram', enabled: true, config: { authorizedUserIds } }],
    },
  }) as unknown as FixCommandDeps;

  const restartFile = () => path.join(stateDir, 'state', 'restart-requested.json');

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'odc-b3-restart-'));
    sent = [];
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/remove-asks-batch3.test.ts' });
  });

  it('refuses a sender who is not on the Telegram allowlist, and writes no restart request', async () => {
    const handled = await handleFixCommand(ATTENTION, 'restart', deps([OWNER]), STRANGER);
    expect(handled).toBe(true);
    expect(sent).toEqual(['Only the owner can restart the server.']);
    expect(fs.existsSync(restartFile())).toBe(false);
  });

  it('refuses an unverified sender (no id) when an allowlist is set', async () => {
    await handleFixCommand(ATTENTION, 'restart', deps([OWNER]), undefined);
    expect(sent).toEqual(['Only the owner can restart the server.']);
    expect(fs.existsSync(restartFile())).toBe(false);
  });
});
