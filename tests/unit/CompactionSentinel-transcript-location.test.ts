// CompactionSentinel — where the transcript of a Claude session is looked for when
// no folder is given: by session id, in every login folder, under Claude Code's own
// folder name (every character that is not a letter or digit becomes '-').

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CompactionSentinel } from '../../src/monitoring/CompactionSentinel.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const UUID = '11111111-2222-3333-4444-777777777777';
const SIBLING = '99999999-2222-3333-4444-777777777777';
const PROJECT = '/srv/.agents/home_1';
const FOLDER = '-srv--agents-home-1';
const START = new Date('2026-11-10T03:00:00Z').getTime();

describe('CompactionSentinel transcript location', () => {
  let home: string;
  let oldHome: string | undefined;
  let recoverFn: ReturnType<typeof vi.fn>;
  let events: string[];
  let sentinel: CompactionSentinel;

  const fileOf = (login: string, id: string) => path.join(home, login, 'projects', FOLDER, `${id}.jsonl`);
  const write = (login: string, id: string, text: string, at: number) => {
    const file = fileOf(login, id);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    fs.utimesSync(file, at / 1000, at / 1000);
  };
  const make = (seedWait = false) => {
    const s = new CompactionSentinel(
      {
        recoverFn: recoverFn as never,
        projectDir: PROJECT,
        getClaudeSessionId: () => UUID,
        getSessionFramework: () => 'claude-code',
        ...(seedWait ? { isCompactionRecoveryEnabled: () => true, readSeedMarker: () => null } : {}),
      },
      { verifyWindowMs: 25_000, maxInjectAttempts: 3, seedWaitMs: 30_000, seedMaxWaitMs: 180_000, seedPollMs: 2_000 },
    );
    for (const e of ['compaction:recovered', 'compaction:failed']) s.on(e as never, () => events.push(e));
    return s;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'transcript-location-'));
    oldHome = process.env.HOME;
    process.env.HOME = home;
    fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true });
    recoverFn = vi.fn().mockResolvedValue(true);
    events = [];
    sentinel = make();
  });

  afterEach(() => {
    sentinel.stop();
    if (oldHome === undefined) delete process.env.HOME;
    else process.env.HOME = oldHome;
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/CompactionSentinel-transcript-location.test.ts' });
  });

  it('finds the transcript below a pooled login, for a project path with a dot, and sees the session go on', async () => {
    write('.claude-b', UUID, 'x'.repeat(100), START - 5_000);
    sentinel.report('s1', 'watchdog-poll');
    await vi.advanceTimersByTimeAsync(0);
    expect(sentinel.getState('s1')?.baselineJsonlPath).toBe(fileOf('.claude-b', UUID));
    write('.claude-b', UUID, 'x'.repeat(200), START + 10_000);
    await vi.advanceTimersByTimeAsync(25_500);
    expect(events).toEqual(['compaction:recovered']);
    expect(recoverFn).toHaveBeenCalledTimes(1); // not typed in a second time
  });

  it('takes the copy written last when a move between logins left an older one', async () => {
    write('.claude', UUID, 'x'.repeat(900), START - 60_000);
    write('.claude-b', UUID, 'x'.repeat(100), START - 5_000);
    write('.claude-c', UUID, 'x'.repeat(500), START - 30_000);
    sentinel.report('s1', 'watchdog-poll');
    await vi.advanceTimersByTimeAsync(0);
    expect(sentinel.getState('s1')?.baselineJsonlPath).toBe(fileOf('.claude-b', UUID));
  });

  it('never counts the growth of a sibling session in the same folder', async () => {
    write('.claude-b', UUID, 'x'.repeat(100), START - 60_000);
    write('.claude-b', SIBLING, 'y'.repeat(100), START - 1_000);
    sentinel.report('s1', 'watchdog-poll');
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 1; i <= 3; i++) {
      write('.claude-b', SIBLING, 'y'.repeat(100 + i * 1_000), START + i * 20_000);
      await vi.advanceTimersByTimeAsync(25_500);
    }
    expect(events).toEqual(['compaction:failed']);
  });

  it('takes no sibling file when the session has none of its own', async () => {
    write('.claude', SIBLING, 'y'.repeat(100), START - 1_000);
    write('.claude-b', SIBLING, 'y'.repeat(100), START - 1_000);
    sentinel.report('s1', 'watchdog-poll');
    await vi.advanceTimersByTimeAsync(0);
    expect(sentinel.getState('s1')).toBeDefined();
    expect(sentinel.getState('s1')?.baselineJsonlPath).toBeNull();
  });

  it('sees the end of the compaction, so a missed hook seed is made up 30 s later, not after 3 minutes', async () => {
    sentinel.stop();
    sentinel = make(true);
    const user = JSON.stringify({ type: 'user', timestamp: new Date(START - 60_000).toISOString() });
    const boundary = JSON.stringify({ type: 'system', subtype: 'compact_boundary', uuid: 'b-1', timestamp: new Date(START + 4_000).toISOString() });
    write('.claude-b', UUID, `${user}\n`, START - 5_000);
    sentinel.report('s1', 'PreCompact');
    write('.claude-b', UUID, `${user}\n${boundary}\n`, START + 4_000);
    await vi.advanceTimersByTimeAsync(32_000);
    expect(recoverFn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(recoverFn).toHaveBeenCalledTimes(1);
  });
});
