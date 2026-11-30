import { describe, it, expect } from 'vitest';
import { MomentumOutageRecorder, classifyJudgeError } from '../../src/core/MomentumOutageRecorder.js';
import { LlmQueueAdmissionError } from '../../src/monitoring/LlmQueue.js';

const MIN = 60_000;

describe('MomentumOutageRecorder', () => {
  it('opens after 3 consecutive transport errors or timeouts, and closes on the first answer', () => {
    const r = new MomentumOutageRecorder();
    expect(r.record('transport-error', 0)).toBeNull();
    expect(r.record('timeout', 1)).toBeNull();
    expect(r.record('transport-error', 2)).toEqual({ kind: 'opened', outageId: 1, at: 2 });
    expect(r.isOpen()).toBe(true);
    expect(r.record('answered', 10)).toEqual({ kind: 'closed', outageId: 1, at: 10, openedMs: 8 });
    expect(r.isOpen()).toBe(false);
  });
  it('admission refusals and unparseable answers neither count nor reset the streak', () => {
    const r = new MomentumOutageRecorder();
    r.record('transport-error', 0); r.record('transport-error', 1);
    r.record('admission-refused', 2); r.record('unparseable', 3);
    expect(r.isOpen()).toBe(false);
    expect(r.record('timeout', 4)?.kind).toBe('opened');
    const fresh = new MomentumOutageRecorder();
    for (let i = 0; i < 10; i++) fresh.record('admission-refused', i);
    expect(fresh.isOpen()).toBe(false);
  });
  it('an answer resets the streak', () => {
    const r = new MomentumOutageRecorder();
    r.record('timeout', 0); r.record('timeout', 1); r.record('answered', 2); r.record('timeout', 3);
    expect(r.isOpen()).toBe(false);
  });
  it('probes every 5 minutes while open', () => {
    const r = new MomentumOutageRecorder();
    for (let i = 0; i < 3; i++) r.record('timeout', 0);
    expect(r.probeDue(4 * MIN)).toBe(false);
    expect(r.probeDue(5 * MIN)).toBe(true);
    r.record('timeout', 5 * MIN, true);
    expect(r.probeDue(6 * MIN)).toBe(false);
  });
  it('self-judging: open allows all; frozen stops dones; after 4 hours dones and keep renewals stop', () => {
    const r = new MomentumOutageRecorder();
    expect(r.selfJudge(0)).toMatchObject({ allowed: false });
    for (let i = 0; i < 3; i++) r.record('timeout', 0);
    expect(r.selfJudge(MIN)).toMatchObject({ allowed: true, dones: true, renewKeeps: true, outageId: 1 });
    r.record('admission-refused', 5 * MIN, true);
    expect(r.selfJudge(6 * MIN)).toMatchObject({ allowed: true, dones: false, renewKeeps: true, why: 'outage-frozen' });
    r.record('timeout', 10 * MIN, true);
    expect(r.selfJudge(11 * MIN).dones).toBe(true);
    expect(r.selfJudge(240 * MIN)).toMatchObject({ allowed: true, dones: false, renewKeeps: false, why: 'outage-over-limit' });
  });
  it('round-trips through a snapshot', () => {
    const r = new MomentumOutageRecorder();
    for (let i = 0; i < 3; i++) r.record('timeout', 7);
    const r2 = new MomentumOutageRecorder(undefined, r.snapshot());
    expect(r2.isOpen()).toBe(true);
    expect(r2.snapshot().outageId).toBe(1);
  });
  it('classifies errors', () => {
    expect(classifyJudgeError(new LlmQueueAdmissionError('component-budget', 'x'))).toBe('admission-refused');
    const abort = new Error('x'); abort.name = 'AbortError';
    expect(classifyJudgeError(abort)).toBe('timeout');
    expect(classifyJudgeError(new Error('request timed out'))).toBe('timeout');
    expect(classifyJudgeError(new Error('ECONNRESET'))).toBe('transport-error');
  });
});
