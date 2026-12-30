import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SingleInstanceLock } from '../../src/core/SingleInstanceLock.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { ConversationGraphDefault, GRAPH_DEFAULT_REPORT_WINDOW_MS } from '../../src/server/ConversationGraphDefault.js';

/**
 * The real shared-conversations object writes through the real reporter into the real fault list on disk. The warning is
 * raised by calling the object's own report step; no second machine is paired here.
 */
interface Reports {
  report(reason: string, detail?: string): void;
  reportDiscovery(failures: ReadonlyArray<{ machineId: string; refused: boolean }>): void;
}
const PIN = 'owned-custody-member-pin-pending';
const DAY = 24 * 60 * 60_000;

describe('a repeated shared-conversations warning leaves room in the fault list', () => {
  let stateDir: string; let graph: ConversationGraphDefault; let reports: Reports; let now: number;
  const listed = (): Array<{ feature: string; reason: string; impact: string }> => JSON.parse(fs.readFileSync(path.join(stateDir, 'degradations.json'), 'utf8'));
  // Two reports in one millisecond share the list's key, so the calendar clock moves with every step.
  const step = (ms: number): void => { now += ms; vi.setSystemTime(1_800_000_000_000 + now); };

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-report-throttle-'));
    now = 0;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    step(0);
    DegradationReporter.resetForTesting();
    DegradationReporter.getInstance().configure({ stateDir, agentName: 'echo', instarVersion: '0.0.0-test' });
    graph = new ConversationGraphDefault({ stateDir, agentId: 'echo', instanceLock: new SingleInstanceLock({ stateDir }), secrets: new SecretStore({ stateDir, forceFileKey: true }) });
    reports = graph as unknown as Reports;
  });
  afterEach(async () => {
    await graph.close();
    DegradationReporter.resetForTesting();
    vi.restoreAllMocks();
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'graph-report-throttle-cleanup' });
  });

  it('the 2026-12-23 flood (1212 in 98 minutes) keeps another fault listed', () => {
    DegradationReporter.getInstance().report({ feature: 'Other.fault', primary: 'a', fallback: 'b', reason: 'other', impact: 'c' });
    for (let i = 0; i < 1212; i++) { step(4_851); reports.report(PIN); }
    const rows = listed();
    expect(rows.filter((row) => row.feature === 'Other.fault')).toHaveLength(1);
    expect(rows.filter((row) => row.reason === PIN)).toHaveLength(1);
  });

  it('a repeat waits for the next day; a new cause or a new machine in the detail does not', () => {
    const seen = (): string[] => listed().map((row) => `${row.reason}|${row.impact.match(/\((.*)\)/)?.[1] ?? ''}`);
    reports.report(PIN);
    step(1); reports.report(PIN);
    expect(seen()).toEqual([`${PIN}|`]);
    step(1); reports.report('owned-custody-background-pending');
    step(1); reports.report(PIN, 'machine m_a');
    step(1); reports.report(PIN, 'machine m_b');
    expect(seen()).toEqual([`${PIN}|`, 'owned-custody-background-pending|', `${PIN}|machine m_a`, `${PIN}|machine m_b`]);
    step(DAY - 5); reports.report(PIN);
    expect(seen()).toHaveLength(4);
    step(1); reports.report(PIN);
    expect(seen()).toHaveLength(5);
  });

  it('a cause that comes back after the graph was ready is put off for the short window at most, never for the day', () => {
    const inside = graph as unknown as { runtimeValue: { isReady(): boolean } | null; noteReadiness(): void };
    const told = (): number => listed().filter((row) => row.reason === PIN).length;
    let ready = false;
    inside.runtimeValue = { isReady: () => ready };
    try {
      reports.report(PIN);
      ready = true; inside.noteReadiness();
      ready = false; inside.noteReadiness(); step(60_000); reports.report(PIN);
      expect(told()).toBe(1);
      step(GRAPH_DEFAULT_REPORT_WINDOW_MS - 60_000); reports.report(PIN);
      expect(told()).toBe(2);
      // Later than the short window it is told at once.
      step(GRAPH_DEFAULT_REPORT_WINDOW_MS); reports.report(PIN);
      expect(told()).toBe(2);
      ready = true; inside.noteReadiness(); reports.report(PIN);
      expect(told()).toBe(3);
      // Staying ready is not a new recovery, so a cause that lasts beside it keeps to once a day.
      inside.noteReadiness(); step(GRAPH_DEFAULT_REPORT_WINDOW_MS); reports.report(PIN);
      expect(told()).toBe(3);
    } finally { inside.runtimeValue = null; }
  });

  it('the discovery round still tells machines and refused from unconfirmed at once', () => {
    reports.reportDiscovery([{ machineId: 'm_a', refused: false }]);
    step(1); reports.reportDiscovery([{ machineId: 'm_a', refused: false }]);
    step(1); reports.reportDiscovery([{ machineId: 'm_a', refused: true }]);
    step(1); reports.reportDiscovery([{ machineId: 'm_b', refused: false }]);
    expect(listed()).toHaveLength(3);
  });
});
