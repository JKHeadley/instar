import { execFile } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { jobFailureNotice } from '../../src/messaging/userNotices.js';
import { scriptFailureNoticeCause } from '../../src/scheduler/JobScheduler.js';

/** The real error of a real shell script, as the script runner gets it. */
const run = (script: string, options: { timeout?: number; maxBuffer?: number } = {}) =>
  new Promise<{ error: Error | null; output: string }>((resolve) => {
    execFile('/bin/sh', ['-c', script], { encoding: 'utf-8', ...options }, (error, stdout, stderr) =>
      resolve({ error, output: [stdout, stderr].filter(Boolean).join('\n') }));
  });
const notice = async (script: string, options?: { timeout?: number; maxBuffer?: number }) => {
  const { error, output } = await run(script, options);
  expect(error).not.toBeNull();
  return jobFailureNotice('Nightly check', 3, scriptFailureNoticeCause(error, output));
};

describe('the cause named for a failed script job', () => {
  it('is no sign-in only because the script holds the word AUTH', async () => {
    expect(await notice('AUTH=x; exit 1')).toContain('could not start or finish');
  });

  it('is a sign-in when the script itself says so', async () => {
    expect(await notice('echo "authentication failed: token expired" >&2; exit 1')).toContain('signed in again');
  });

  it('is the time when the timer ended the script', async () => {
    expect(await notice('echo restarted; exec sleep 30', { timeout: 500 })).toContain('longer than allowed');
  });

  it('is neither a time-out nor a start failure because of a word in the script or its output', async () => {
    expect(await notice('echo "restarted, nothing timed out"; exit 1')).toContain('could not start or finish');
    expect(await notice('echo unauthorized; exit 1')).toContain('could not start or finish');
  });

  it('is no time-out when the output was too large', async () => {
    expect(await notice('while :; do echo 0123456789; done', { maxBuffer: 1000, timeout: 20_000 })).toContain('could not start or finish');
  });
});
