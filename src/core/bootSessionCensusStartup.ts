/**
 * Startup wiring for the boot session census (docs/specs/restart-lock-continuity.md,
 * part A). Kept out of `startServer` so that giant function gains one call per
 * step instead of the whole block (TS2563 flow-chain budget; Chief 12 Dec 08:45:
 * new server wiring goes in its own module).
 *
 * Order contract (server.ts): `await captureBootSessionCensusAtStartup(...)` runs
 * BEFORE `sessionManager.purgeDeadSessions()`, and `armBootSessionCensusNotice(...)`
 * runs AFTER it. Both helpers isolate their own errors: a census failure never
 * stops the server from starting.
 */
import { DegradationReporter, type DegradationEvent } from '../monitoring/DegradationReporter.js';
import { activeAutonomousJobs } from './AutonomousSessions.js';
import { resolveDevAgentGate } from './devAgentGate.js';
import { timedTick } from './eventLoopSpans.js';
import type { InstarConfig, Session } from './types.js';

type CensusModule = typeof import('./BootSessionCensus.js');
type Report = (event: Omit<DegradationEvent, 'timestamp' | 'reported' | 'alerted'>) => void;

/** The notice waits this long after start for sessions to come back. */
export const BOOT_CENSUS_NOTICE_DELAY_MS = 15 * 60 * 1000;

const loadCensusModule = (): Promise<CensusModule> => import('./BootSessionCensus.js');
const defaultReport: Report = (event) => DegradationReporter.getInstance().report(event);

/**
 * Take this boot's census from the session records as they are BEFORE the boot
 * purge rewrites them, register it as the active census, and prune reviewed files.
 * Must be awaited before `purgeDeadSessions()`. Never throws.
 */
export async function captureBootSessionCensusAtStartup(o: {
  stateDir: string;
  projectName: string;
  listSessions: () => Session[];
  /** Test seams; production reads the OS boot time and reports a degradation. */
  bootAt?: number | null;
  report?: Report;
  load?: () => Promise<CensusModule>;
}): Promise<void> {
  try {
    const { BootSessionCensus, readBootAt, setActiveBootSessionCensus } = await (o.load ?? loadCensusModule)();
    const census = new BootSessionCensus({ stateDir: o.stateDir, bootAt: o.bootAt !== undefined ? o.bootAt : readBootAt() });
    setActiveBootSessionCensus(census);
    const captured = census.capture(o.listSessions());
    console.log(`[boot-census] ${captured.written ? 'written' : 'not written'}: ${captured.reason}`);
    const pruned = census.prune();
    if (pruned.backlog) {
      (o.report ?? defaultReport)({
        feature: `boot-census.unreviewed-backlog:${o.projectName}`,
        primary: 'Boot census files are reviewed by the daily stewardship pass and then removed after 30 days',
        fallback: 'All unreviewed census files are kept; nothing is dropped',
        reason: `${pruned.unreviewed} unreviewed boot census files (limit 200)`,
        impact: 'The list of sessions ended by restarts is growing unread',
      });
    }
  } catch (err) {
    console.warn(`[boot-census] census unavailable: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** The server objects the notice reads. Built lazily, when the notice runs. */
export type BootCensusNoticeObjects = Pick<
  Parameters<CensusModule['bootCensusDeps']>[0],
  'state' | 'sessionManager' | 'commitmentTracker' | 'ownMachineId'
>;

/**
 * The once-per-boot open-work check (A.5). Reports at most once per OS boot: the
 * sent mark is persisted in the census file, so a second server start in the
 * same boot sees it and stays quiet. Never throws.
 */
export async function checkBootSessionCensusNotice(o: {
  config: Pick<InstarConfig, 'stateDir' | 'projectName' | 'monitoring' | 'developmentAgent'>;
  getObjects: () => BootCensusNoticeObjects;
  serverStartedAt: number;
  report?: Report;
  load?: () => Promise<CensusModule>;
  now?: () => number;
}): Promise<void> {
  try {
    const { getActiveBootSessionCensus, bootCensusDeps, buildOpenWorkNotice } = await (o.load ?? loadCensusModule)();
    const census = getActiveBootSessionCensus();
    const file = census?.current();
    if (!census || !file || file.noticeSentAt) return;
    const livCfg = o.config.monitoring?.autonomousLivenessReconciler ?? {};
    const deps = bootCensusDeps({
      ...o.getObjects(),
      activeAutonomousTopics: () => new Set(activeAutonomousJobs(o.config.stateDir).filter((j) => j.active && j.topic).map((j) => String(j.topic))),
      reconcilerEnabled: resolveDevAgentGate(livCfg.enabled, o.config) && livCfg.dryRun === false,
      serverStartedAt: o.serverStartedAt,
      ...(o.now ? { now: o.now } : {}),
    });
    const notice = buildOpenWorkNotice(census.classify(file, deps));
    if (!notice) return;
    if (!census.markNoticeSent()) return;
    (o.report ?? defaultReport)({
      feature: `boot-census.open-work-ended:${o.config.projectName}:${file.bootAt}`,
      primary: 'Sessions with open work continue after a restart',
      fallback: 'They resume when their topic gets its next message',
      reason: notice,
      impact: 'Work that was in progress when the machine restarted is waiting',
    });
  } catch (err) {
    console.warn(`[boot-census] notice check failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Arm the notice check 15 minutes after start. Call AFTER `purgeDeadSessions()`.
 * `getObjects` is read only when the timer fires, so it may close over server
 * objects declared later in `startServer` (the commitment tracker). The timer is
 * unref'd so it never holds the process open.
 */
export function armBootSessionCensusNotice(o: {
  config: Pick<InstarConfig, 'stateDir' | 'projectName' | 'monitoring' | 'developmentAgent'>;
  getObjects: () => BootCensusNoticeObjects;
  delayMs?: number;
  report?: Report;
  load?: () => Promise<CensusModule>;
}): ReturnType<typeof setTimeout> {
  const serverStartedAt = Date.now();
  const timer = setTimeout(timedTick('server:bootCensusNotice', () => {
    void checkBootSessionCensusNotice({ config: o.config, getObjects: o.getObjects, serverStartedAt, report: o.report, load: o.load });
  }), o.delayMs ?? BOOT_CENSUS_NOTICE_DELAY_MS);
  timer.unref?.();
  return timer;
}
