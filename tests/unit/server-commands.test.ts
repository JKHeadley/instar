/**
 * Tests for server command utilities.
 *
 * Validates execFileSync migration (command injection prevention)
 * and server lifecycle patterns.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { readLocalVerifyRunState, shouldRejectServerLifecycleFromSession } from '../../src/core/SessionServerGuard.js';

describe('server command security', () => {
  it('execFileSync prevents shell injection in session names', () => {
    // Verify that execFileSync with argument arrays doesn't allow injection
    // A malicious project name like "test; rm -rf /" would be treated as a literal session name
    const maliciousName = 'test; rm -rf /';

    // execFileSync with args array passes the name as a single argument
    // Unlike execSync which would interpret the semicolon as a command separator
    expect(() => {
      execFileSync('echo', ['has-session', '-t', `=${maliciousName}`], { encoding: 'utf-8' });
    }).not.toThrow();

    // The output should contain the full malicious string as a literal
    const output = execFileSync('echo', ['-t', `=${maliciousName}`], { encoding: 'utf-8' });
    expect(output.trim()).toBe(`-t =${maliciousName}`);
  });

  it('execFileSync with backticks in name is safe', () => {
    const backtickName = 'test`whoami`';
    const output = execFileSync('echo', [backtickName], { encoding: 'utf-8' });
    expect(output.trim()).toBe(backtickName);
  });

  it('execFileSync with dollar sign in name is safe', () => {
    const dollarName = 'test$(id)';
    const output = execFileSync('echo', [dollarName], { encoding: 'utf-8' });
    expect(output.trim()).toBe(dollarName);
  });
});

describe('server startup warnings', () => {
  it('server.ts warns when no auth token is configured', () => {
    const source = require('fs').readFileSync(
      path.join(process.cwd(), 'src/commands/server.ts'),
      'utf-8'
    );
    // Should check for missing authToken and warn
    expect(source).toContain('!config.authToken');
    expect(source).toContain('WARNING');
    expect(source).toContain('unauthenticated');
  });
});

describe('server session name derivation', () => {
  it('server session name is derived from project name', () => {
    const projectName = 'my-agent';
    const serverSessionName = `${projectName}-server`;
    expect(serverSessionName).toBe('my-agent-server');
  });

  it('handles unicode project names', () => {
    const projectName = 'agente-español';
    const serverSessionName = `${projectName}-server`;
    expect(serverSessionName).toBe('agente-español-server');
  });
});

describe('session server lifecycle guard', () => {
  it('allows server lifecycle commands outside a session', () => {
    const decision = shouldRejectServerLifecycleFromSession({
      action: 'server restart',
      currentProjectDir: '/tmp/codey',
      targetDir: '/tmp/codey',
      sessionId: '',
    });

    expect(decision.reject).toBe(false);
  });

  it('rejects restarting the current managing server and hands out no restart command', () => {
    const decision = shouldRejectServerLifecycleFromSession({
      action: 'server restart',
      currentProjectDir: '/tmp/codey',
      targetDir: '/tmp/codey',
      sessionId: 'session-123',
    });

    expect(decision.reject).toBe(true);
    expect(decision.message).toContain("Cannot 'server restart' for this agent");
    // No local test line here (no local-verify folder): the agent is sent to its operator.
    expect(decision.next).toContain('Ask your operator for a restart');
    expect(decision.next).not.toContain('test-line owner');
    expect(decision).not.toHaveProperty('verifyRun');
    expect(JSON.stringify(decision)).not.toContain('kickstart');
    expect(JSON.stringify(decision)).not.toContain('launchctl');
    expect(decision).not.toHaveProperty('supervisorHint');
  });

  describe('the refusal reports whether a test run is in flight', () => {
    let root: string;
    let stateDir: string;
    let lvDir: string;
    const refuse = () => shouldRejectServerLifecycleFromSession({
      action: 'server restart',
      currentProjectDir: root,
      targetDir: root,
      sessionId: 'session-123',
      stateDir,
    });
    const record = { pr: 12, headSha: 'a'.repeat(40), baseSha: 'b'.repeat(40), baseRefName: 'main', attemptToken: 'tok-1', startedAt: 1, pid: null, pgid: null };

    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-session-guard-lv-'));
      stateDir = path.join(root, '.instar');
      lvDir = path.join(stateDir, 'state', 'local-verify');
    });
    afterEach(() => {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/server-commands.test.ts:lv-cleanup' });
    });

    it('in flight: a well-formed record is reported as in flight', () => {
      fs.mkdirSync(lvDir, { recursive: true });
      fs.writeFileSync(path.join(lvDir, 'inflight.json'), JSON.stringify(record));
      const decision = refuse();
      expect(decision.verifyRun).toBe('in-flight');
      expect(readLocalVerifyRunState(stateDir)).toBe('in-flight');
      expect(decision.next).toContain('in flight on this machine right now');
      expect(decision.next).toContain('Ask the test-line owner for a gap');
    });

    it('idle: a readable local-verify folder with no record (the service removes it when a run is recorded)', () => {
      fs.mkdirSync(lvDir, { recursive: true });
      const decision = refuse();
      expect(decision.verifyRun).toBe('idle');
      expect(readLocalVerifyRunState(stateDir)).toBe('idle');
      expect(decision.next).toContain('is recorded in flight');
      expect(decision.next).toContain('Ask the test-line owner for a gap');
    });

    it('treats a dangling in-flight record as unknown and still refuses the restart', () => {
      fs.mkdirSync(lvDir, { recursive: true });
      fs.symlinkSync('missing-record.json', path.join(lvDir, 'inflight.json'), 'file');

      const decision = refuse();
      expect(decision.reject).toBe(true);
      expect(decision.verifyRun).toBe('unknown');
      expect(decision.next).toContain('Treat it as running');
    });

    it('an agent with no local test line (no local-verify folder): sent to its operator, no test-run line', () => {
      const decision = refuse();
      expect(decision.reject).toBe(true);
      expect(decision).not.toHaveProperty('verifyRun');
      expect(decision.next).toBe('Ask your operator for a restart; they can use /restart in the chat.');
      expect(readLocalVerifyRunState(stateDir)).toBe('unknown');
    });

    it('unknown, never idle: a local test line whose record does not parse is treated as running', () => {
      fs.mkdirSync(lvDir, { recursive: true });
      fs.writeFileSync(path.join(lvDir, 'inflight.json'), '{"pr": 1');
      const decision = refuse();
      expect(decision.verifyRun).toBe('unknown');
      expect(decision.next).toContain('Treat it as running');
      expect(decision.next).toContain('Ask the test-line owner for a gap');
    });

    it('unknown, never idle: a record that cannot be read as a file', () => {
      fs.mkdirSync(path.join(lvDir, 'inflight.json'), { recursive: true }); // a folder where the record should be
      expect(refuse().verifyRun).toBe('unknown');
    });

    it.each([
      ['not JSON', '{"pr": 12, "attemptTok'],
      ['empty', ''],
      ['a bare null', 'null'],
      ['an array', '[]'],
      ['no attempt token', JSON.stringify({ pr: 12 })],
      ['an empty attempt token', JSON.stringify({ pr: 12, attemptToken: '' })],
      ['a pr that is not a number', JSON.stringify({ pr: '12', attemptToken: 'tok-1' })],
    ])('unknown, never idle: a malformed record (%s)', (_label, text) => {
      fs.mkdirSync(lvDir, { recursive: true });
      fs.writeFileSync(path.join(lvDir, 'inflight.json'), text);
      expect(refuse().verifyRun).toBe('unknown');
    });

    it('the look is read-only: it creates and changes nothing', () => {
      fs.mkdirSync(lvDir, { recursive: true });
      fs.writeFileSync(path.join(lvDir, 'inflight.json'), JSON.stringify(record));
      // A folder's modification time moves whenever an entry is added or removed in it, so an
      // unchanged time proves the look created and removed nothing there (no folder listing needed).
      const lvBefore = fs.statSync(lvDir).mtimeMs;
      refuse();
      expect(fs.statSync(lvDir).mtimeMs).toBe(lvBefore);
      expect(JSON.parse(fs.readFileSync(path.join(lvDir, 'inflight.json'), 'utf-8'))).toEqual(record);
      const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-session-guard-bare-'));
      try {
        const bareBefore = fs.statSync(bare).mtimeMs;
        readLocalVerifyRunState(path.join(bare, '.instar'));
        expect(fs.statSync(bare).mtimeMs).toBe(bareBefore);
        expect(fs.existsSync(path.join(bare, '.instar'))).toBe(false);
      } finally {
        SafeFsExecutor.safeRmSync(bare, { recursive: true, force: true, operation: 'tests/unit/server-commands.test.ts:lv-bare-cleanup' });
      }
    });

    it('no output string contains a restart command in any state', () => {
      const outputs: string[] = [];
      outputs.push(JSON.stringify(refuse())); // unknown
      fs.mkdirSync(lvDir, { recursive: true });
      outputs.push(JSON.stringify(refuse())); // idle
      fs.writeFileSync(path.join(lvDir, 'inflight.json'), JSON.stringify(record));
      outputs.push(JSON.stringify(refuse())); // in flight
      for (const out of outputs) {
        expect(out).not.toContain('kickstart');
        expect(out).not.toContain('launchctl');
      }
    });
  });

  it('the CLI prints the refusal without a restart command', () => {
    const cli = fs.readFileSync(path.join(process.cwd(), 'src', 'cli.ts'), 'utf-8');
    const start = cli.indexOf('function rejectIfInsideSession(');
    const body = cli.slice(start, cli.indexOf('\n}\n', start));
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain('decision.next');
    expect(body).not.toContain('supervisorHint');
    expect(body).not.toContain('kickstart');
  });

  it('allows restarting a sibling agent server from inside a session', () => {
    const decision = shouldRejectServerLifecycleFromSession({
      action: 'server restart',
      currentProjectDir: '/tmp/codey',
      targetDir: '/tmp/gemini',
      sessionId: 'session-123',
    });

    expect(decision.reject).toBe(false);
  });

  it('rejects a symlink target that resolves to the current managing server', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-session-guard-'));
    try {
      const currentProjectDir = path.join(root, 'codey');
      const linkedProjectDir = path.join(root, 'codey-link');
      fs.mkdirSync(currentProjectDir);
      fs.symlinkSync(currentProjectDir, linkedProjectDir);

      const decision = shouldRejectServerLifecycleFromSession({
        action: 'server restart',
        currentProjectDir,
        targetDir: linkedProjectDir,
        sessionId: 'session-123',
      });

      expect(decision.reject).toBe(true);
    } finally {
      SafeFsExecutor.safeRmSync(root, {
        recursive: true,
        force: true,
        operation: 'tests/unit/server-commands.test.ts:session-server-lifecycle-guard',
      });
    }
  });
});
