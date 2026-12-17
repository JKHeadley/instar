/**
 * Spawn-path credentials, the other callers (15 Dec 2026): the interactive pool and both headless transports run
 * `tmux new-session` from a private file, as SessionManager does, so the credential in their -e flags (and the
 * Codex prompt) never sits in a tmux client's argv. Each case runs the real caller with node's own child_process
 * against a fake tmux script that logs its argv and decodes the launch file it is given. This file is not on the
 * test opt-in list, so every launch takes the private file.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { InteractivePool } from '../../src/providers/adapters/anthropic-interactive-pool/pool.js';
import { configFromEnv } from '../../src/providers/adapters/anthropic-interactive-pool/config.js';
import { createAgenticSessionHeadless as createAnthropicHeadless } from '../../src/providers/adapters/anthropic-headless/transport/agenticSessionHeadless.js';
import { createAgenticSessionHeadless as createCodexHeadless } from '../../src/providers/adapters/openai-codex/transport/agenticSessionHeadless.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SECRET = 'sk-ant-oat01-CALLERS-TEST-NOT-A-REAL-TOKEN';
const PROMPT = 'CALLERS-TEST-PROMPT-MARKER';

let dir: string;
let fakeTmux: string;
let argvLog: string;
let decodedLog: string;
let savedTmp: string | undefined;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tmux-launch-callers-'));
  savedTmp = process.env.TMPDIR;
  process.env.TMPDIR = path.join(dir, 'tmp'); // launch files go to a folder private to this test
  fs.mkdirSync(process.env.TMPDIR, { mode: 0o700 });
  fakeTmux = path.join(dir, 'fake-tmux');
  argvLog = path.join(dir, 'argv.log');
  decodedLog = path.join(dir, 'decoded.log');
  // Logs its own argv; for `start-server ; source-file <file>` also decodes the file (single-quoted words, as sh
  // reads them) and records whether the file is private (mode 600).
  fs.writeFileSync(fakeTmux, [
    '#!/bin/sh',
    `echo "$@" >> '${argvLog}'`,
    'if [ "$1" = "start-server" ] && [ "$3" = "source-file" ]; then',
    `  ls -l "$4" | cut -c1-10 >> '${decodedLog}'`,
    `  eval "set -- $(cat "$4")"; echo "$@" >> '${decodedLog}'`,
    'fi',
    'exit 0',
  ].join('\n'), { mode: 0o755 });
});

afterEach(() => {
  if (savedTmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = savedTmp;
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/tmux-private-launch-callers.test.ts' });
});

function launchFilesLeft(): string[] {
  const launchDir = fs.readdirSync(process.env.TMPDIR!).find((n) => n.startsWith('instar-tmux-launch-'));
  return launchDir ? fs.readdirSync(path.join(process.env.TMPDIR!, launchDir)) : [];
}

function expectPrivateLaunch(...secrets: string[]): void {
  const argv = fs.readFileSync(argvLog, 'utf-8');
  const decoded = fs.readFileSync(decodedLog, 'utf-8');
  expect(argv).toContain('start-server ; source-file');
  expect(argv).not.toContain('new-session');
  for (const s of secrets) {
    expect(argv).not.toContain(s);
    expect(decoded).toContain(s);
  }
  expect(decoded).toContain('-rw-------');
  expect(decoded).toMatch(/^new-session -d -s /m);
  expect(launchFilesLeft()).toEqual([]);
}

describe('tmux new-session callers outside SessionManager use the private launch file', () => {
  it('interactive pool: the OAuth token reaches the session, never the client argv', async () => {
    const pool = new InteractivePool({ ...configFromEnv({}), poolSize: 1, canaryIntervalMs: 0, tmuxPath: fakeTmux, credential: SECRET });
    (pool as unknown as { waitForReady: () => Promise<boolean> }).waitForReady = async () => true;
    (pool as unknown as { canaryHasRunInCurrentLifetime: boolean }).canaryHasRunInCurrentLifetime = true;
    await (pool as unknown as { spawnOne: () => Promise<void> }).spawnOne();
    expectPrivateLaunch(`CLAUDE_CODE_OAUTH_TOKEN=${SECRET}`);
  });

  it('Anthropic headless transport: the credential and the prompt stay out of the client argv', async () => {
    const sess = createAnthropicHeadless({ claudePath: '/usr/bin/true', tmuxPath: fakeTmux, credential: SECRET, defaultWorkingDirectory: dir } as never);
    await sess.start({ prompt: PROMPT });
    expectPrivateLaunch(`CLAUDE_CODE_OAUTH_TOKEN=${SECRET}`, PROMPT);
  });

  it('Codex headless transport: the prompt stays out of the client argv', async () => {
    const sess = createCodexHeadless({
      codexPath: '/usr/bin/true', tmuxPath: fakeTmux, defaultModel: 'gpt-5.3-codex', defaultSandboxMode: 'workspace-write',
      defaultWorkingDirectory: dir, codexHome: path.join(dir, 'codex-home'),
    } as never);
    await sess.start({ prompt: PROMPT });
    expectPrivateLaunch(PROMPT);
  });

  it('a launch file that cannot be prepared refuses the pool spawn with today\'s error and runs no tmux', async () => {
    fs.chmodSync(process.env.TMPDIR!, 0o700);
    const launchDir = path.join(process.env.TMPDIR!, `instar-tmux-launch-${process.getuid!()}`);
    fs.mkdirSync(launchDir, { mode: 0o777 });
    fs.chmodSync(launchDir, 0o777); // open to others: refused
    const pool = new InteractivePool({ ...configFromEnv({}), poolSize: 1, canaryIntervalMs: 0, tmuxPath: fakeTmux, credential: SECRET });
    const err = await (pool as unknown as { spawnOne: () => Promise<void> }).spawnOne().catch((e) => e);
    expect((err as Error).message).toMatch(/^Failed to spawn pool session:/);
    expect((err as Error).message).not.toContain(SECRET);
    expect(fs.existsSync(argvLog)).toBe(false);
  });
});
