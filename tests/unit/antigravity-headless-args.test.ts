/**
 * Unit — antigravity-cli headless argv (jobs + review lane).
 *
 * The argv shapes asserted here were each RUN against agy 1.5.21 on the Studio
 * (2026-12-01) before being written down; the reasons are in agyHeadless.ts.
 * The stdin-wrapper test executes the real `/bin/sh` wrapper against a stand-in
 * binary, so "the prompt reaches stdin" is observed, not assumed.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  agyHeadlessEnvOverrides,
  agyScratchLogPath,
  agyStreamJsonUserMessage,
  AGY_SCRATCH_PREFIX,
  buildAgyHeadlessArgs,
  buildAgyHeadlessJobLaunch,
  AGY_JOB_WRAPPER_SCRIPT,
  agyIsolatedJobWrapperScript,
  AGY_NO_CREDIT_OVERFLOW_ARGS,
  AGY_NO_CREDIT_OVERFLOW_SETTINGS,
  agyJobOutputPath,
  wrapAgyStdin,
  writeAgyPromptFile,
} from '../../src/providers/adapters/antigravity-cli/transport/agyHeadless.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-headless-test-'));
afterAll(() => SafeFsExecutor.safeRmSync(tmpRoot, { recursive: true, force: true, operation: 'agy-headless-test-cleanup' }));

const base = { mode: 'plan' as const, timeoutSec: 120, logFile: '/tmp/agy.log', outputFormat: 'json' as const };

describe('buildAgyHeadlessArgs', () => {
  it('review shape: plan + sandbox + schema, timeout WITH its unit, prompt attached and LAST', () => {
    const args = buildAgyHeadlessArgs({ ...base, prompt: 'review', sandbox: true, model: 'gemini-4-neon-high', jsonSchema: '{"type":"object"}' });
    expect(args).toEqual([
      '--output-format', 'json',
      '--json-schema', '{"type":"object"}',
      '--mode', 'plan',
      // ONE --settings object: the review pins (D44) merged with the no-overflow pin.
      '--settings', '{"useG1Credits":false,"enableTerminalSandbox":true,"trustedWorkspaces":[]}',
      '--sandbox',
      '--model', 'gemini-4-neon-high',
      '--print-timeout', '120s',
      '--log-file', '/tmp/agy.log',
      '-p=review',
    ]);
  });

  it('a prompt that starts with "--" stays one attached value (agy refuses `-p --x`)', () => {
    const args = buildAgyHeadlessArgs({ ...base, prompt: '--note: hello' });
    expect(args[args.length - 1]).toBe('-p=--note: hello');
  });

  it('never emits --disable-slash-commands (it turns plan mode off)', () => {
    const args = buildAgyHeadlessArgs({ ...base, prompt: 'x', sandbox: true });
    expect(args).not.toContain('--disable-slash-commands');
  });

  it('refuses an unknown mode — agy itself only WARNS and runs unconfined', () => {
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', mode: 'plann' as never })).toThrow(/unknown mode/);
  });

  it('refuses a bad timeout, a relative log path, and a non-id model', () => {
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', timeoutSec: 1.5 })).toThrow(/timeoutSec/);
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', timeoutSec: -1 })).toThrow(/timeoutSec/);
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', logFile: 'agy.log' })).toThrow(/absolute/);
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', model: 'Gemini 4 Neon (High)' })).toThrow(/model id/);
  });

  it('0 seconds is allowed and rendered "0s" (wait for the turn)', () => {
    expect(buildAgyHeadlessArgs({ ...base, prompt: 'x', timeoutSec: 0 })).toContain('0s');
  });

  it('exactly one of prompt / promptFile', () => {
    expect(() => buildAgyHeadlessArgs({ ...base })).toThrow(/exactly one/);
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', promptFile: '/tmp/p', outputFormat: 'stream-json' })).toThrow(/exactly one/);
  });

  it('a prompt file reads stdin as stream-json, and requires stream-json output', () => {
    const args = buildAgyHeadlessArgs({ ...base, mode: 'accept-edits', promptFile: '/tmp/p', outputFormat: 'stream-json' });
    expect(args.slice(0, 2)).toEqual(['--input-format', 'stream-json']);
    expect(args[args.length - 1]).toBe('-p=');
    expect(() => buildAgyHeadlessArgs({ ...base, promptFile: '/tmp/p' })).toThrow(/stream-json/);
  });

  it('skipPermissions is job-lane only: refused with plan mode or the sandbox', () => {
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', skipPermissions: true })).toThrow(/job-lane only/);
    expect(() => buildAgyHeadlessArgs({ ...base, prompt: 'x', mode: 'accept-edits', sandbox: true, skipPermissions: true })).toThrow(/job-lane only/);
    expect(buildAgyHeadlessArgs({ ...base, prompt: 'x', mode: 'accept-edits', skipPermissions: true })).toContain('--dangerously-skip-permissions');
  });
});

describe('prompt file + stdin wrapper', () => {
  it('writes the measured stream-json user message, 0600, in a per-call mkdtemp dir', () => {
    const a = writeAgyPromptFile('hello "world"', tmpRoot);
    const b = writeAgyPromptFile('hello', tmpRoot);
    expect(a).not.toBe(b);
    expect(path.basename(path.dirname(a)).startsWith(AGY_SCRATCH_PREFIX)).toBe(true);
    expect(fs.statSync(a).mode & 0o777).toBe(0o600);
    const line = JSON.parse(fs.readFileSync(a, 'utf8').trim());
    expect(line).toEqual({ event: 'user', message: { role: 'user', content: [{ type: 'text', text: 'hello "world"' }] } });
    expect(agyScratchLogPath(a)).toBe(path.join(path.dirname(a), 'run.log'));
  });

  it('the /bin/sh wrapper really delivers the file on stdin and passes args verbatim', () => {
    const file = writeAgyPromptFile('payload; $(touch /nonexistent) `x`', tmpRoot);
    const fake = path.join(tmpRoot, 'fake-agy.sh');
    writeStandInScript(fake, '#!/bin/sh\nprintf "ARGS:"; printf "%s|" "$@"; echo; cat\n');
    const argv = wrapAgyStdin(fake, ['--mode', 'accept-edits', '-p=', 'a b'], file);
    expect(argv.slice(0, 3)).toEqual(['/bin/sh', '-c', 'exec "$@" < "$0"']);
    const out = execFileSync(argv[0]!, argv.slice(1), { encoding: 'utf8' });
    expect(out).toContain('ARGS:--mode|accept-edits|-p=|a b|');
    expect(out).toContain(agyStreamJsonUserMessage('payload; $(touch /nonexistent) `x`'));
  });
});

describe('buildAgyHeadlessJobLaunch — the job lane', () => {
  it('accept-edits + skip-permissions + stream-json, prompt never on argv', () => {
    const secret = 'summarise the deploy log for topic 44867';
    const job = buildAgyHeadlessJobLaunch({ binaryPath: '/opt/homebrew/bin/agy', prompt: secret, tmpRoot });
    expect(job.argv.join(' ')).not.toContain(secret);
    expect(job.argv[0]).toBe('/bin/sh');
    expect(job.argv[3]).toBe(job.promptFile);
    expect(job.argv[4]).toBe('/opt/homebrew/bin/agy');
    const args = job.argv.slice(5);
    // Measured: accept-edits ALONE auto-denies shell commands and still exits 0.
    expect(args).toContain('--dangerously-skip-permissions');
    expect(args[args.indexOf('--mode') + 1]).toBe('accept-edits');
    expect(args[args.indexOf('--output-format') + 1]).toBe('stream-json');
    expect(args[args.indexOf('--print-timeout') + 1]).toBe('0s');
    expect(args[args.indexOf('--log-file') + 1]).toBe(job.logFile);
    expect(args).not.toContain('--sandbox');
    expect(fs.readFileSync(job.promptFile, 'utf8')).toContain(secret);
    expect(job.argv[2]).toBe(agyIsolatedJobWrapperScript());
    expect(job.outputFile).toBe(agyJobOutputPath(job.promptFile));
  });

  it('passes a model id and a timeout through', () => {
    const job = buildAgyHeadlessJobLaunch({ binaryPath: 'agy', prompt: 'x', model: 'gemini-4-neon-medium', timeoutSec: 900, tmpRoot });
    expect(job.argv).toContain('gemini-4-neon-medium');
    expect(job.argv).toContain('900s');
  });

  it('CONTROL: no model flag when none is given (agy uses its own selection)', () => {
    const job = buildAgyHeadlessJobLaunch({ binaryPath: 'agy', prompt: 'x', tmpRoot });
    expect(job.argv).not.toContain('--model');
  });
});

describe('agyHeadlessEnvOverrides', () => {
  it('sets HOME to the signed-in home and CLEARS every forbidden variable (tmux merges -e)', () => {
    const env = agyHeadlessEnvOverrides('/h', ['GEMINI_API_KEY', 'GOOGLE_API_KEY']);
    expect(env).toEqual({ HOME: '/h', AGY_CLI_DISABLE_AUTO_UPDATE: 'true', GEMINI_API_KEY: '', GOOGLE_API_KEY: '' });
  });
});

describe('no paid AI-credit overflow on any launch', () => {
  it('every headless shape passes useG1Credits=false (review, plain, job)', () => {
    const shapes = [
      buildAgyHeadlessArgs({ ...base, prompt: 'r', sandbox: true, jsonSchema: '{}' }),
      buildAgyHeadlessArgs({ ...base, mode: 'accept-edits', prompt: 'x' }),
      buildAgyHeadlessJobLaunch({ binaryPath: 'agy', prompt: 'x', tmpRoot }).argv,
    ];
    for (const args of shapes) {
      const i = args.indexOf('--settings');
      expect(i).toBeGreaterThan(-1);
      expect(JSON.parse(args[i + 1]!).useG1Credits).toBe(false);
      expect(args.filter((a) => a === '--settings')).toHaveLength(1);
    }
  });

  it('only a plan + sandbox REVIEW launch carries the pinned review settings; nothing agy rejects is in them', () => {
    const settingsOf = (args: string[]) => JSON.parse(args[args.indexOf('--settings') + 1]!);
    expect(settingsOf(buildAgyHeadlessArgs({ ...base, prompt: 'r', sandbox: true }))).toEqual({ useG1Credits: false, enableTerminalSandbox: true, trustedWorkspaces: [] });
    expect(settingsOf(buildAgyHeadlessArgs({ ...base, prompt: 'r' }))).toEqual({ useG1Credits: false });
    expect(settingsOf(buildAgyHeadlessArgs({ ...base, mode: 'accept-edits', prompt: 'r', sandbox: true }))).toEqual({ useG1Credits: false });
    const review = settingsOf(buildAgyHeadlessArgs({ ...base, prompt: 'r', sandbox: true }));
    for (const k of ['plugins', 'enabledPlugins', 'mcpServers', 'disabledTools']) expect(review).not.toHaveProperty(k);
  });

  it('the setting is exactly the key agy 1.5.21 accepts (unknown keys exit 1, so a typo would fail loudly)', () => {
    expect(AGY_NO_CREDIT_OVERFLOW_SETTINGS).toBe('{"useG1Credits":false}');
    expect([...AGY_NO_CREDIT_OVERFLOW_ARGS]).toEqual(['--settings', '{"useG1Credits":false}']);
  });
});

describe('the job wrapper (real /bin/sh)', () => {
  function fakeAgy(body: string): string {
    const dir = fs.mkdtempSync(path.join(tmpRoot, 'wrap-'));
    const bin = path.join(dir, 'agy');
    writeStandInScript(bin, `#!/bin/sh\ncat >/dev/null\n${body}\n`);
    return bin;
  }
  function runWrapper(bin: string, env: NodeJS.ProcessEnv = {}): { code: number; promptFile: string } {
    const promptFile = writeAgyPromptFile('hello', tmpRoot);
    let code = 0;
    try {
      execFileSync('/bin/sh', ['-c', AGY_JOB_WRAPPER_SCRIPT, promptFile, bin, '-p='], { env: { PATH: process.env.PATH, ...env }, stdio: 'pipe' });
    } catch (e) {
      code = (e as { status: number }).status;
    }
    return { code, promptFile };
  }

  it('keeps agy\'s exit code through the tee and saves the output', () => {
    const r = runWrapper(fakeAgy(`echo '{"event":"result","result":{"status":"ERROR"}}'\necho 'AGY_ERROR: x' >&2\nexit 3`));
    expect(r.code).toBe(3);
    const out = fs.readFileSync(agyJobOutputPath(r.promptFile), 'utf8');
    expect(out).toContain('"status":"ERROR"');
    expect(out).toContain('AGY_ERROR: x');
    // Round 10: the 0600 prompt file is gone on exit (even a failed one); the output stays.
    expect(fs.existsSync(r.promptFile)).toBe(false);
  });

  it('a result with denied_actions is booked failed through $INSTAR_JOB_FAILURE_FILE (spec §4.2)', () => {
    const failFile = path.join(tmpRoot, `fail-${Date.now()}.txt`);
    const r = runWrapper(
      fakeAgy(`echo '{"event":"result","result":{"status":"SUCCESS","response":"","denied_actions":[{"action":"command"}]}}'\nexit 0`),
      { INSTAR_JOB_FAILURE_FILE: failFile },
    );
    expect(r.code).toBe(0);
    expect(fs.readFileSync(failFile, 'utf8')).toContain('denied_actions');
  });

  it('CONTROL: a clean success declares no failure', () => {
    const failFile = path.join(tmpRoot, `fail-ok-${Date.now()}.txt`);
    const r = runWrapper(
      fakeAgy(`echo '{"event":"result","result":{"status":"SUCCESS","response":"done","denied_actions":[]}}'\nexit 0`),
      { INSTAR_JOB_FAILURE_FILE: failFile },
    );
    expect(r.code).toBe(0);
    expect(fs.existsSync(failFile)).toBe(false);
  });
});
