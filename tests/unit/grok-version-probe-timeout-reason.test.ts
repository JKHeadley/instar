/**
 * The grok `--version` probe names its own timeout. Before, a probe killed at 5 s warned
 * "Command failed: ... --version", which reads like a broken CLI (grok-build-adapter-policy
 * failed that way under load, then passed alone).
 */
import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { versionProbeFailureReason } from '../../src/providers/adapters/grok-build/policy.js';

const failureOf = (cmd: string, args: string[], timeout: number) =>
  new Promise<unknown>((resolve) => execFile(cmd, args, { timeout }, (err) => resolve(err)));

describe('versionProbeFailureReason', () => {
  it('says a probe ended by its own timeout timed out', async () => {
    expect(versionProbeFailureReason(await failureOf('sleep', ['5'], 50), 50)).toBe('timed out after 50 ms (killed by SIGTERM)');
  });
  it('keeps the message of a probe that failed by itself', async () => {
    const reason = versionProbeFailureReason(await failureOf('sh', ['-c', 'exit 3'], 5_000), 5_000);
    expect(reason).toContain('Command failed');
    expect(reason).not.toContain('timed out');
  });
});
