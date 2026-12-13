/**
 * Process failure evidence when the shared credential scrubber faults.
 *
 * FailureEvidence.captureProcessExit masks the step label, both output tails and the unhandled-error
 * messages through scrubForStore, which fails closed: an internal throw replaces the whole field with
 * `[REDACTED:scrub-error] (N chars withheld)`. This test forces that throw inside scrubForStore's own
 * try block, by spying on the `exec` of ONE existing DURABLE_SECRET_PATTERNS regex instance (never
 * RegExp.prototype), and only for inputs carrying the synthetic sentinel below. Nothing in the result
 * of scrubForStore is mocked. All data is synthetic and non-secret. The spy is restored in finally.
 */
import { describe, it, expect, vi } from 'vitest';
import { FailureEvidence } from '../../../src/localVerify/failureEvidence.js';
import { DURABLE_SECRET_PATTERNS } from '../../../src/core/durableSecretScrub.js';

const SENTINEL = 'SYNTHETIC-SCRUB-FAULT-SENTINEL-7Q';
const THROWN = 'synthetic scrubber fault thrown text 4K';
const withheld = (text: string): string => `[REDACTED:scrub-error] (${text.length} chars withheld)`;

describe('process failure evidence when credential masking throws', () => {
  it('withholds step, stdout, stderr and unhandled message, keeps exit metadata, and a clean capture works afterward', () => {
    const regex = DURABLE_SECRET_PATTERNS[0].regex;
    const prototypeExec = RegExp.prototype.exec;
    const ownBefore = Object.prototype.hasOwnProperty.call(regex, 'exec');
    expect(ownBefore).toBe(false);

    const step = `npm run build:${SENTINEL}`;
    const stdout = `building module one\n${SENTINEL} stdout line\ndone with stdout\n`;
    const stderr = `Error: synthetic build failure\n    at ${SENTINEL} (stderr frame)\n`;
    const message = `Unhandled rejection: ${SENTINEL} unhandled detail`;
    const reporterJson = JSON.stringify({ v: 1, unhandledErrors: 2, messages: [message] });

    const spy = vi.spyOn(regex, 'exec').mockImplementation(function (this: RegExp, input: string) {
      if (typeof input === 'string' && input.includes(SENTINEL)) throw new Error(THROWN);
      return prototypeExec.call(this, input);
    });
    let faulted: string;
    try {
      const evidence = new FailureEvidence();
      evidence.captureProcessExit({ step, status: 1, signal: null, stdout, stderr }, reporterJson);
      faulted = evidence.serialize();
      // The fault really happened inside scrubForStore, once for each of the four masked fields.
      const sentinelCalls = spy.mock.calls.filter(([input]) => typeof input === 'string' && input.includes(SENTINEL));
      expect(sentinelCalls.length).toBe(4);
      expect(spy.mock.results.filter(r => r.type === 'throw').length).toBe(4);
    } finally {
      spy.mockRestore();
      // vi.spyOn on an inherited method can leave an own property behind; remove it so the
      // instance reads RegExp.prototype.exec again, exactly as before the test.
      if (Object.prototype.hasOwnProperty.call(regex, 'exec')) delete (regex as unknown as { exec?: unknown }).exec;
    }
    expect(RegExp.prototype.exec).toBe(prototypeExec);
    expect(regex.exec).toBe(prototypeExec);
    expect(Object.prototype.hasOwnProperty.call(regex, 'exec')).toBe(false);

    const result = JSON.parse(faulted);
    expect(result.version).toBe(1);
    expect(result.truncated).toBe(false);
    expect(result.failures).toEqual([]);
    expect(result.processFailures).toHaveLength(1);
    const entry = result.processFailures[0];
    // The fail-closed marker of the real scrubber, with the original length of each field.
    expect(entry.step).toBe(withheld(step));
    expect(entry.stdout).toBe(withheld(stdout));
    expect(entry.stderr).toBe(withheld(stderr));
    expect(entry.unhandled).toEqual({ count: 2, messages: [withheld(message)] });
    // Exit metadata is not masked text and survives the fault.
    expect(entry.status).toBe(1);
    expect(entry.signal).toBeNull();
    // Nothing raw and nothing of the thrown text anywhere in the serialized evidence.
    expect(faulted).not.toContain(SENTINEL);
    expect(faulted).not.toContain(THROWN);
    expect(faulted).not.toContain('synthetic build failure');
    expect(faulted).not.toContain('stdout line');
    expect(faulted).not.toContain('unhandled detail');
    expect(faulted).not.toContain('build:');

    // After restore, a clean capture keeps its text verbatim through the same real scrubber.
    const clean = new FailureEvidence();
    clean.captureProcessExit(
      { step: 'npm ci', status: null, signal: 'SIGTERM', stdout: 'clean stdout line\n', stderr: 'clean stderr line\n' },
      JSON.stringify({ v: 1, unhandledErrors: 1, messages: ['clean unhandled message'] }),
    );
    const cleanText = clean.serialize();
    expect(cleanText).not.toContain('scrub-error');
    const cleanEntry = JSON.parse(cleanText).processFailures[0];
    expect(cleanEntry).toEqual({
      step: 'npm ci', status: null, signal: 'SIGTERM',
      stdout: 'clean stdout line\n', stderr: 'clean stderr line\n',
      unhandled: { count: 1, messages: ['clean unhandled message'] },
    });
  });
});
