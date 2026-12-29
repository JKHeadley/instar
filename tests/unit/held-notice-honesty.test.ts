/** Direct replies can resume only on their original machine. Forwarded replies
 * use the existing recovery schedule. Check the wording at the actual call site. */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const SRC = path.join(
  path.dirname(url.fileURLToPath(import.meta.url)),
  '..', '..', 'src', 'commands', 'server.ts',
);
const source = fs.readFileSync(SRC, 'utf-8');

describe('held-reply notice tells the truth about retrying', () => {
  it('explains the bounded retry and the handback when the lease stays away', () => {
    const branch = source.split('input.awaitsLeaseReturn')[1].split('\n')[1];
    expect(branch).toContain('retry it if the lease returns here within 30 minutes of writing it');
    expect(branch).toContain('return it to the session for review');
    expect(branch).not.toContain('is NOT retried');
  });

  it('the direct-path branch says it cannot be forwarded, and why', () => {
    const branch = source.slice(source.indexOf('input.awaitsLeaseReturn'));
    expect(branch).toMatch(/sealed to this machine/);
    expect(branch).toMatch(/cannot be forwarded/i);
  });

  it('the direct-path branch names the lease as the only way it can still be sent', () => {
    const branch = source.slice(source.indexOf('input.awaitsLeaseReturn'));
    expect(branch).toMatch(/if the lease returns here/);
  });

  it('the forwarded branch still promises the retry it genuinely performs', () => {
    expect(source).toContain('retried on the recovery schedule');
  });

  it('the two branches are different text, not the same sentence twice', () => {
    const i = source.indexOf('input.awaitsLeaseReturn');
    const branch = source.slice(i, i + 1200);
    const directNamesBound = /within 30 minutes of writing it/.test(branch);
    const forwardedSaysRetried = /retried on the recovery schedule/.test(branch);
    expect(directNamesBound && forwardedSaysRetried).toBe(true);
  });

  it('exactly one call site claims the direct path', () => {
    const hits = source.match(/awaitsLeaseReturn:\s*true/g) ?? [];
    expect(hits).toHaveLength(1);
  });

  it('that call site is the direct-path observer, not the forward path', () => {
    const marker = source.indexOf('awaitsLeaseReturn: true');
    const observer = source.lastIndexOf('onLeaseHoldObserved', marker);
    const forwardPath = source.lastIndexOf('outcome.noticeDelivered', marker);
    expect(observer).toBeGreaterThan(-1);
    // the nearest preceding handler must be the direct-path observer
    expect(observer).toBeGreaterThan(forwardPath);
  });
});
