import { describe, expect, it } from 'vitest';
import { cliOutcome } from '../helpers/cliOutcome.js';

const FAKE_URL = 'https://example.invalid/hook?token=fake-token-0000';
const FAKE_PATH = '/Users/someone/fake-secret.json';

function spawnError(code: string, message: string): NodeJS.ErrnoException {
  return Object.assign(new Error(message), { code });
}

describe('CLI outcome line (test helper)', () => {
  it('names a known spawn error code, the signal and numeric sizes only', () => {
    const line = cliOutcome({
      status: null, signal: 'SIGTERM', error: spawnError('ETIMEDOUT', `spawnSync ${FAKE_PATH} ETIMEDOUT`),
      stdout: `partial ${FAKE_URL}`, stderr: '',
    }, 5000.4);
    expect(line).toBe(`cli outcome: status=null signal=SIGTERM error=ETIMEDOUT elapsedMs=5000 stdoutBytes=${Buffer.byteLength(`partial ${FAKE_URL}`)} stderrBytes=0`);
    expect(line).not.toMatch(/example\.invalid|token|fake-secret|\/Users/);
  });

  it('reports an unknown error code as other and never echoes output text, a URL or a path', () => {
    const stderr = `failed to reach ${FAKE_URL} while reading ${FAKE_PATH}`;
    const line = cliOutcome({
      status: 1, signal: null, error: spawnError('EFAKE_PRIVATE', `${FAKE_URL} ${FAKE_PATH}`),
      stdout: FAKE_PATH, stderr,
    }, 12);
    expect(line).toBe(`cli outcome: status=1 signal=none error=other elapsedMs=12 stdoutBytes=${Buffer.byteLength(FAKE_PATH)} stderrBytes=${Buffer.byteLength(stderr)}`);
    expect(line).not.toMatch(/example\.invalid|token|fake-secret|\/Users|EFAKE/);
  });

  it('reports none when the CLI answered without a spawn error', () => {
    expect(cliOutcome({ status: 0, signal: null, error: undefined, stdout: 'Usage: instar', stderr: '' }, 3))
      .toBe('cli outcome: status=0 signal=none error=none elapsedMs=3 stdoutBytes=13 stderrBytes=0');
  });
});
