/**
 * restart-lock-continuity part A: production wiring is alive. The census is taken
 * before the boot purge, the 15-minute notice is scheduled after it (both through
 * src/core/bootSessionCensusStartup.ts, one call each in startServer), and the
 * routes are served outside the resume-queue 503 guard.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');
const server = read('src/commands/server.ts');

describe('boot census wiring', () => {
  const startup = read('src/core/bootSessionCensusStartup.ts');

  it('captures the census before purgeDeadSessions', () => {
    const capture = server.indexOf('await captureBootSessionCensusAtStartup({ stateDir: config.stateDir, projectName: config.projectName, listSessions: () => state.listSessions() });');
    const purge = server.indexOf('await sessionManager.purgeDeadSessions();');
    expect(capture).toBeGreaterThan(0);
    expect(purge).toBeGreaterThan(capture);
    // Exactly one call site each, so the order above is the only order.
    expect(server.split('captureBootSessionCensusAtStartup(').length - 1).toBe(1);
    expect(server.split('purgeDeadSessions(').length - 1).toBe(1);
    // The helper captures from the records it is handed and registers the active census.
    expect(startup).toMatch(/census\.capture\(o\.listSessions\(\)\)/);
    expect(startup).toMatch(/setActiveBootSessionCensus\(census\)/);
  });

  it('has the thread map ready when startup cleanup emits sessionReaped', () => {
    const map = server.indexOf('const threadResumeMap = new ThreadResumeMap(');
    const listener = server.indexOf("sessionManager.on('sessionReaped'");
    const lookup = server.indexOf('threadResumeMap.getBySessionName(', listener);
    const purge = server.indexOf('await sessionManager.purgeDeadSessions();');
    expect(map).toBeGreaterThan(0);
    expect(listener).toBeGreaterThan(map);
    expect(lookup).toBeGreaterThan(listener);
    expect(purge).toBeGreaterThan(lookup);
  });

  it('schedules the once-per-boot open-work notice after the purge', () => {
    const purge = server.indexOf('await sessionManager.purgeDeadSessions();');
    const arm = server.indexOf('armBootSessionCensusNotice({ config, getObjects: () => ({ state, sessionManager, commitmentTracker, ownMachineId: _meshSelfId ?? undefined }) });');
    expect(arm).toBeGreaterThan(purge);
    expect(server.split('armBootSessionCensusNotice(').length - 1).toBe(1);
    // The tracker is declared later in startServer and read only inside the getObjects closure.
    expect(server.indexOf('const commitmentTracker = new CommitmentTracker(')).toBeGreaterThan(arm);
    expect(startup).toMatch(/buildOpenWorkNotice\(census\.classify\(file, deps\)\)/);
    expect(startup).toMatch(/if \(!census\.markNoticeSent\(\)\) return;/);
    expect(startup).toMatch(/BOOT_CENSUS_NOTICE_DELAY_MS = 15 \* 60 \* 1000/);
    expect(startup).toMatch(/timer\.unref\?\.\(\)/);
  });

  it('serves the census routes independently of the resume queue', () => {
    const routes = read('src/server/routes.ts');
    const census = routes.indexOf("router.get('/sessions/boot-census'");
    const rq = routes.indexOf("router.get('/sessions/resume-queue'");
    expect(census).toBeGreaterThan(0);
    expect(routes.slice(census, rq)).not.toMatch(/ctx\.resumeQueue/);
    expect(routes).toMatch(/router\.post\('\/sessions\/boot-census\/reviewed'/);
  });
});
