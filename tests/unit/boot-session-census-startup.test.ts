/**
 * restart-lock-continuity part A: the startup helpers that startServer calls
 * (src/core/bootSessionCensusStartup.ts). Capture before purge, isolated errors,
 * lazy server objects, an unref'd timer, and one notice per OS boot across
 * server restarts.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getActiveBootSessionCensus, setActiveBootSessionCensus } from '../../src/core/BootSessionCensus.js';
import {
  captureBootSessionCensusAtStartup, checkBootSessionCensusNotice, armBootSessionCensusNotice,
  BOOT_CENSUS_NOTICE_DELAY_MS, type BootCensusNoticeObjects,
} from '../../src/core/bootSessionCensusStartup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { Session } from '../../src/core/types.js';

const BOOT = Date.parse('2026-11-18T05:20:00Z');
const TOPIC = 42;
const ended: Session = { id: 'a', name: 'n', status: 'running', tmuxSession: 'echo-x', startedAt: '2026-11-17T20:00:00Z', telegramTopicId: TOPIC } as Session;

describe('boot census startup helpers', () => {
  let dir: string;
  const cfg = () => ({ stateDir: dir, projectName: 'p', monitoring: {} as never, developmentAgent: false });
  /** The records after the purge: the ended session's record is gone; the topic has open work. */
  const objects = (): BootCensusNoticeObjects => ({
    state: { getSession: () => null },
    sessionManager: { listRunningSessions: () => [], isSessionAlive: () => false },
    commitmentTracker: { getActiveByTopicId: () => [{ id: 'CMT-1', status: 'pending', createdAt: '2026-11-01T00:00:00Z' } as never] },
    ownMachineId: undefined,
  });

  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'census-startup-')); setActiveBootSessionCensus(null); });
  afterEach(() => {
    setActiveBootSessionCensus(null);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/boot-session-census-startup.test.ts' });
  });

  it('capture writes the census from the records it is handed and registers it as active', async () => {
    await captureBootSessionCensusAtStartup({ stateDir: dir, projectName: 'p', listSessions: () => [ended], bootAt: BOOT });
    const c = getActiveBootSessionCensus();
    expect(c).not.toBeNull();
    expect(c!.current()!.entries.map((e) => e.sessionId)).toEqual(['a']);
  });

  it('capture never throws: a census failure leaves startup running', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(captureBootSessionCensusAtStartup({
      stateDir: dir, projectName: 'p', listSessions: () => { throw new Error('records unreadable'); }, bootAt: BOOT,
    })).resolves.toBeUndefined();
    await expect(captureBootSessionCensusAtStartup({
      stateDir: dir, projectName: 'p', listSessions: () => [], load: () => Promise.reject(new Error('module failed')),
    })).resolves.toBeUndefined();
    expect(warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('census unavailable'))).toHaveLength(2);
    warn.mockRestore();
  });

  it('one notice per OS boot across a server restart in the same boot (cross-instance)', async () => {
    const reports: string[] = [];
    const report = (e: { feature: string }) => { reports.push(e.feature); };
    // First server start.
    await captureBootSessionCensusAtStartup({ stateDir: dir, projectName: 'p', listSessions: () => [ended], bootAt: BOOT });
    await checkBootSessionCensusNotice({ config: cfg(), getObjects: objects, serverStartedAt: BOOT + 60_000, now: () => BOOT + 20 * 60_000, report });
    expect(reports).toEqual([`boot-census.open-work-ended:p:${BOOT}`]);
    // Second server start in the same OS boot: a fresh census instance over the same directory.
    setActiveBootSessionCensus(null);
    await captureBootSessionCensusAtStartup({ stateDir: dir, projectName: 'p', listSessions: () => [], bootAt: BOOT + 30_000 });
    expect(getActiveBootSessionCensus()).not.toBeNull();
    await checkBootSessionCensusNotice({ config: cfg(), getObjects: objects, serverStartedAt: BOOT + 40 * 60_000, now: () => BOOT + 60 * 60_000, report });
    expect(reports).toHaveLength(1);
  });

  it('the notice check never throws and reports nothing when the server objects fail', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await captureBootSessionCensusAtStartup({ stateDir: dir, projectName: 'p', listSessions: () => [ended], bootAt: BOOT });
    const reports: unknown[] = [];
    await expect(checkBootSessionCensusNotice({
      config: cfg(), getObjects: () => { throw new Error('tracker not ready'); }, serverStartedAt: BOOT, report: (e) => { reports.push(e); },
    })).resolves.toBeUndefined();
    expect(reports).toHaveLength(0);
    expect(getActiveBootSessionCensus()!.current()!.noticeSentAt).toBeUndefined();
    warn.mockRestore();
  });

  it('arm: unref timer, 15-minute default, server objects read only when it fires', async () => {
    await captureBootSessionCensusAtStartup({ stateDir: dir, projectName: 'p', listSessions: () => [ended], bootAt: BOOT });
    expect(BOOT_CENSUS_NOTICE_DELAY_MS).toBe(15 * 60 * 1000);
    let reads = 0;
    const reports: unknown[] = [];
    const timer = armBootSessionCensusNotice({ config: cfg(), getObjects: () => { reads++; return objects(); }, delayMs: 30, report: (e) => { reports.push(e); } });
    expect(timer.hasRef()).toBe(false);
    expect(reads).toBe(0);
    await vi.waitFor(() => expect(reports).toHaveLength(1), { timeout: 2000 });
    expect(reads).toBe(1);
    clearTimeout(timer);
  });
});
