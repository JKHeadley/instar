import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createMockSessionManager, createTempProject } from '../helpers/setup.js';
import type { Session } from '../../src/core/types.js';

// Dark means no change (independent review, 2026-11-29): job-session attribution reaches
// the token ledger only for a job whose observation setting is on.

const cleanup: Array<() => void> = [];
afterEach(() => { for (const stop of cleanup.splice(0).reverse()) stop(); });

function setup(jobsConfig: Record<string, unknown> | null) {
  const project = createTempProject();
  cleanup.push(project.cleanup);
  if (jobsConfig) fs.writeFileSync(path.join(project.stateDir, 'config.json'), JSON.stringify({ jobs: jobsConfig }));
  const scheduler = new JobScheduler({ jobsFile: '', enabled: false, maxParallelJobs: 1,
    quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
  }, createMockSessionManager() as never, project.state, project.stateDir);
  const ledger = { recordJobSession: vi.fn(() => true), bindJobSessionTranscript: vi.fn() };
  scheduler.setTokenLedger(ledger as never);
  return { scheduler, ledger };
}

function session(jobSlug: string): Session {
  return { id: `native-${jobSlug}`, jobSlug, triggeredBy: 'scheduler:scheduled',
    startedAt: new Date(0).toISOString() } as unknown as Session;
}

describe('job ledger attribution gate', () => {
  it('records nothing for any job while the observation setting is absent', () => {
    const { scheduler, ledger } = setup(null);
    scheduler.bindTokenLedgerJobSession(session('overseer-development'), 'transcript-1');
    scheduler.bindTokenLedgerJobSession(session('health-check'), 'transcript-2');
    expect(ledger.recordJobSession).not.toHaveBeenCalled();
    expect(ledger.bindJobSessionTranscript).not.toHaveBeenCalled();
  });

  it('records nothing while the observation setting is anything but true', () => {
    const { scheduler, ledger } = setup({ observeEmptyDevelopmentReview: 'yes' });
    scheduler.bindTokenLedgerJobSession(session('overseer-development'), 'transcript-1');
    expect(ledger.recordJobSession).not.toHaveBeenCalled();
    expect(ledger.bindJobSessionTranscript).not.toHaveBeenCalled();
  });

  it('records the observed job, and only that job, once the setting is on', () => {
    const { scheduler, ledger } = setup({ observeEmptyDevelopmentReview: true });
    scheduler.bindTokenLedgerJobSession(session('overseer-development'), 'transcript-1');
    scheduler.bindTokenLedgerJobSession(session('health-check'), 'transcript-2');
    expect(ledger.recordJobSession).toHaveBeenCalledTimes(1);
    expect(ledger.recordJobSession.mock.calls[0]?.[1]).toBe('overseer-development');
    expect(ledger.bindJobSessionTranscript).toHaveBeenCalledTimes(1);
    expect(ledger.bindJobSessionTranscript).toHaveBeenCalledWith('native-overseer-development', 'transcript-1');
  });

  it('records the memory-hygiene trial job only while its trial setting names a mode', () => {
    for (const [mode, expected] of [[undefined, 0], ['off', 0], [true, 0], ['baseline', 1], ['without-project', 1]] as const) {
      const { scheduler, ledger } = setup(mode === undefined ? null : { memoryHygieneProjectIntegrationTrial: mode });
      scheduler.bindTokenLedgerJobSession(session('memory-hygiene'), 'transcript-m');
      scheduler.bindTokenLedgerJobSession(session('health-check'), 'transcript-h');
      expect(ledger.recordJobSession).toHaveBeenCalledTimes(expected);
      if (expected) expect(ledger.recordJobSession.mock.calls[0]?.[1]).toBe('memory-hygiene');
    }
  });

  it('records the session-continuity trial job only while its own trial setting names a mode', () => {
    for (const [cfg, expected] of [
      [null, 0], [{ sessionContinuityProjectIntegrationTrial: 'off' }, 0],
      [{ memoryHygieneProjectIntegrationTrial: 'baseline' }, 0],
      [{ sessionContinuityProjectIntegrationTrial: 'without-project' }, 1],
    ] as const) {
      const { scheduler, ledger } = setup(cfg as Record<string, unknown> | null);
      scheduler.bindTokenLedgerJobSession(session('session-continuity-check'), 'transcript-s');
      expect(ledger.recordJobSession).toHaveBeenCalledTimes(expected);
    }
  });

  it('records the state-integrity trial job only while its own trial setting names a mode', () => {
    for (const [cfg, expected] of [
      [null, 0], [{ stateIntegrityProjectIntegrationTrial: 'off' }, 0],
      [{ sessionContinuityProjectIntegrationTrial: 'baseline' }, 0],
      [{ stateIntegrityProjectIntegrationTrial: 'baseline' }, 1],
    ] as const) {
      const { scheduler, ledger } = setup(cfg as Record<string, unknown> | null);
      scheduler.bindTokenLedgerJobSession(session('state-integrity-check'), 'transcript-i');
      expect(ledger.recordJobSession).toHaveBeenCalledTimes(expected);
    }
  });
});
