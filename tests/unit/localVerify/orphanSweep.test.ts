/**
 * Local Verify orphan sweep (spec docs/specs/disk-steward.md §5): run checkouts
 * left by runs cut short are removed at the start of the next run; kept failed
 * runs and any checkout that may still be in use are kept.
 */
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { keepFailed, ORPHAN_TMP_MIN_AGE_MS, sweepOrphanVerifyRuns, verifyPaths, type OrchestratorSeams } from '../../../src/localVerify/orchestrator.js';
import { runCheckoutInUse, runTokenAlive } from '../../../src/localVerify/orchestratorSeams.js';
import { runTempPrefix, RUN_TEMP_NAME } from '../../../src/localVerify/runTempName.js';

const HOME = '/agent';
const p = verifyPaths(HOME, 'aaaaaaaaaaaa0000000000000000000000000000');

function fake(o: { tmp?: Record<string, number | null>; foreignTmp?: string[]; entries: string[]; kept?: string | null; refuse?: string[]; realpath?: (x: string) => string | null; noList?: boolean; unregistered?: string[]; busy?: string[]; inUseUnknown?: boolean; alive?: Record<string, boolean | null>; listFails?: boolean; sizes?: Record<string, number | null> }) {
  const present = new Set(o.entries.map((n) => path.join(p.runsDir, n)));
  const calls: string[][] = [];
  const logs: Array<Record<string, unknown>> = [];
  const degrades: Array<Record<string, unknown>> = [];
  const writes: Array<[string, string]> = [];
  const removeTreeCalls: string[] = [];
  const files = new Map<string, string>();
  if (o.kept !== undefined && o.kept !== null) files.set(p.keptListFile, o.kept);
  const TMP = '/private/tmp';
  const NOW = 1_000_000_000_000;
  // name → age in ms (null: not a real directory, e.g. a symlink)
  const tmpLeft = new Map(Object.entries(o.tmp ?? {}));
  const gitOpts: Array<Record<string, unknown>> = [];
  const seams = {
    now: () => NOW,
    git: async (args: string[], opts: Record<string, unknown>) => {
      calls.push(args);
      gitOpts.push(opts);
      if (args[0] === 'worktree' && args[1] === 'list') {
        if (o.listFails) return { status: 128, stdout: '', stderr: 'fatal: not a git repository' };
        const rows = [...present].filter((d) => !o.unregistered?.includes(path.basename(d))).map((d) => `worktree ${d}\nHEAD abc\ndetached\n`);
        return { status: 0, stdout: rows.join('\n'), stderr: '' };
      }
      if (args[0] === 'worktree' && args[1] === 'remove') {
        const dir = args[2];
        if (o.refuse?.includes(path.basename(dir))) return { status: 128, stdout: '', stderr: 'contains modified or untracked files' };
        present.delete(dir);
      }
      return { status: 0, stdout: '', stderr: '' };
    },
    fs: {
      exists: (x: string) => present.has(x) || files.has(x) || (path.dirname(x) === TMP && tmpLeft.has(path.basename(x))),
      mkdirp: () => {}, writeFile: (x: string, data: string) => { writes.push([x, data]); },
      readFile: (x: string) => files.get(x) ?? null,
      mkdtemp: () => '/tmp/x', removeTree: async (dir: string) => { removeTreeCalls.push(dir); present.delete(dir); if (path.dirname(dir) === TMP) tmpLeft.delete(path.basename(dir)); },
      ...(o.noList ? {} : { list: (x: string) => (x === p.runsDir ? [...present].map((d) => path.basename(d)) : x === TMP ? [...tmpLeft.keys()] : null) }),
      ...(o.tmp ? {
        tempRoot: () => TMP,
        dirMtimeMs: (d: string) => { const age = tmpLeft.get(path.basename(d)); return age === null || age === undefined ? null : NOW - age; },
        // Names in foreignTmp carry another agent's marker or none: not ours.
        ownsTemp: (d: string) => !o.foreignTmp?.includes(path.basename(d)),
      } : {}),
      realpath: o.realpath ?? ((x: string) => x),
      inUse: (d: string) => (o.inUseUnknown ? null : !!o.busy?.includes(path.basename(d))),
      // token prefix → is a run child carrying it running (null: the process view is unreadable)
      ...(o.alive ? { runsAlive: () => (t: string) => (t in o.alive! ? o.alive![t] : false) } : {}),
      ...(o.sizes ? { treeSize: (d: string) => o.sizes?.[path.basename(d)] ?? null } : {}),
    },
    log: (e: Record<string, unknown>) => { logs.push(e); },
    degrade: (e: Record<string, unknown>) => { degrades.push(e); },
  } as unknown as OrchestratorSeams;
  return { seams, calls, logs, degrades, writes, present, removeTreeCalls, gitOpts, tmpLeft, TMP };
}

describe('sweepOrphanVerifyRuns', () => {
  it('removes orphans, keeps the current run and kept failed runs', async () => {
    const keptDir = path.join(p.runsDir, 'bbbbbbbbbbbb');
    const f = fake({ entries: ['aaaaaaaaaaaa', 'bbbbbbbbbbbb', 'cccccccccccc', 'dddddddddddd'], kept: JSON.stringify([keptDir]) });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.removed.map((d) => path.basename(d)).sort()).toEqual(['cccccccccccc', 'dddddddddddd']);
    expect(f.present.has(p.runDir)).toBe(true);
    expect(f.present.has(keptDir)).toBe(true);
    // Non-forced worktree removals are followed by one batch prune.
    for (const c of f.calls.filter((c) => c[1] === 'remove')) expect(c).not.toContain('--force');
    expect(f.calls.filter((c) => c[1] === 'remove')).toHaveLength(2);
    expect(f.calls.filter((c) => c[1] === 'prune')).toHaveLength(1);
  });

  it('uses the existing cleanup fallback when git refuses untracked run reports', async () => {
    const f = fake({ entries: ['cccccccccccc'], kept: '[]', refuse: ['cccccccccccc'] });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.removed.map((d) => path.basename(d))).toEqual(['cccccccccccc']);
    expect(r.kept).toEqual([]);
    expect(f.present.size).toBe(0);
    expect(f.removeTreeCalls).toEqual([path.join(p.runsDir, 'cccccccccccc')]);
    expect(f.calls.some((c) => c.includes('--force'))).toBe(false);
    // The shared fallback prunes after its recursive removal; the sweep then
    // prunes once after the complete batch.
    expect(f.calls.filter((c) => c[1] === 'prune')).toHaveLength(2);
  });

  it('matches a kept run by realpath when the stored path is spelled differently', async () => {
    const stored = '/private' + path.join(p.runsDir, 'bbbbbbbbbbbb');
    const f = fake({
      entries: ['bbbbbbbbbbbb'], kept: JSON.stringify([stored]),
      realpath: (x) => (x.startsWith('/private') ? x : '/private' + x),
    });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.removed).toEqual([]);
    expect(f.present.size).toBe(1);
  });

  it('sweeps nothing while kept-failed.json exists but cannot be parsed', async () => {
    const f = fake({ entries: ['cccccccccccc', 'dddddddddddd'], kept: '[ "/agent/.worktrees/.verify/runs/cc' });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.skipped).toBe('kept-list-unreadable');
    expect(f.calls).toEqual([]);
    expect(f.present.size).toBe(2);
    expect(f.logs.some((l) => l.event === 'orphan-sweep-skipped')).toBe(true);
    // Recorded as a degradation (disk-steward §5), not only as a run-log line.
    expect(f.degrades.map((d) => d.feature)).toEqual(['LocalVerify.keptList']);
  });

  it('leaves anything the verifier did not make: wrong name or not registered in its clone', async () => {
    const f = fake({ entries: ['lease-jobs-4009a9d2', 'eeeeeeeeeeee', 'cccccccccccc'], kept: '[]', unregistered: ['eeeeeeeeeeee'] });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.removed.map((d) => path.basename(d))).toEqual(['cccccccccccc']);
    expect(r.kept.map((d) => path.basename(d)).sort()).toEqual(['eeeeeeeeeeee', 'lease-jobs-4009a9d2']);
  });

  it('keeps a checkout a running process uses, and all of them when that cannot be read', async () => {
    const busy = fake({ entries: ['cccccccccccc', 'dddddddddddd'], kept: '[]', busy: ['cccccccccccc'] });
    const r = await sweepOrphanVerifyRuns(busy.seams, p);
    expect(r.removed.map((d) => path.basename(d))).toEqual(['dddddddddddd']);
    const unknown = fake({ entries: ['cccccccccccc'], kept: '[]', inUseUnknown: true });
    expect((await sweepOrphanVerifyRuns(unknown.seams, p)).removed).toEqual([]);
  });

  it('a missing kept list means no kept runs', async () => {
    const f = fake({ entries: ['cccccccccccc'], kept: null });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.removed).toHaveLength(1);
  });

  it('does nothing without a list seam', async () => {
    const f = fake({ entries: ['cccccccccccc'], kept: '[]', noList: true });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.skipped).toBe('no-list-seam');
    expect(f.calls).toEqual([]);
  });

  it('never throws: a git failure is logged and the verify goes on', async () => {
    const f = fake({ entries: ['cccccccccccc'], kept: '[]' });
    (f.seams as unknown as { git: () => Promise<never> }).git = async () => { throw new Error('git exploded'); };
    await expect(sweepOrphanVerifyRuns(f.seams, p)).resolves.toBeTruthy();
    expect(f.logs.some((l) => l.event === 'orphan-sweep-failed')).toBe(true);
  });

  it('logs the skip when its own clone cannot list worktrees, and removes nothing', async () => {
    const f = fake({ entries: ['cccccccccccc'], kept: '[]', listFails: true });
    const r = await sweepOrphanVerifyRuns(f.seams, p);
    expect(r.skipped).toBe('worktree-list-failed');
    expect(r.removed).toEqual([]);
    expect(f.present.size).toBe(1);
    const skip = f.logs.find((l) => l.event === 'orphan-sweep-skipped');
    expect(skip).toBeTruthy();
    expect(String(skip?.detail)).toContain('git worktree list failed');
    expect(f.calls.filter((c) => c[1] === 'remove')).toHaveLength(0);
  });

  it('lists every kept entry with its size', async () => {
    const f = fake({ entries: ['cccccccccccc', 'hand-made-copy', 'eeeeeeeeeeee'], kept: '[]', unregistered: ['eeeeeeeeeeee'], sizes: { eeeeeeeeeeee: 4096, 'hand-made-copy': null } });
    await sweepOrphanVerifyRuns(f.seams, p);
    const done = f.logs.find((l) => l.event === 'orphan-sweep') as { kept: number; keptEntries: Array<{ dir: string; bytes: number | null }> };
    expect(done.kept).toBe(2);
    const byName = Object.fromEntries(done.keptEntries.map((e) => [path.basename(e.dir), e.bytes]));
    expect(byName).toEqual({ eeeeeeeeeeee: 4096, 'hand-made-copy': null });
  });
});

describe('sweepOrphanVerifyRuns: the git calls go through the local-verify clone form', () => {
  it('lists and prunes in its own bare clone (cwd = verifyRoot, gitDir = the bare clone), the form the SafeGitExecutor carve-out admits', async () => {
    const f = fake({ entries: ['cccccccccccc'], kept: '[]' });
    await sweepOrphanVerifyRuns(f.seams, p);
    const listAt = f.calls.findIndex((c) => c[0] === 'worktree' && c[1] === 'list');
    expect(f.calls[listAt]).toEqual(['worktree', 'list', '--porcelain']);
    expect(f.gitOpts[listAt]).toMatchObject({ cwd: p.verifyRoot, gitDir: p.bare, operation: 'local-verify:worktree-list' });
    const pruneAt = f.calls.findIndex((c) => c[0] === 'worktree' && c[1] === 'prune');
    expect(f.gitOpts[pruneAt]).toMatchObject({ cwd: p.verifyRoot, gitDir: p.bare });
  });
});

describe('sweepOrphanVerifyRuns: leftover lane temp folders', () => {
  it('removes an old lv-tmp- folder; keeps a young one, other names, and anything that is not a real directory', async () => {
    const old = ORPHAN_TMP_MIN_AGE_MS + 60_000;
    const f = fake({ entries: [], kept: '[]', tmp: { 'lv-tmp-old': old, 'lv-tmp-young': 60_000, 'lv-tmux-old': old, 'other-old': old, 'lv-tmp-link': null } });
    await sweepOrphanVerifyRuns(f.seams, p);
    expect(f.removeTreeCalls).toEqual([path.join(f.TMP, 'lv-tmp-old')]);
    expect([...f.tmpLeft.keys()].sort()).toEqual(['lv-tmp-link', 'lv-tmp-young', 'lv-tmux-old', 'other-old']);
    expect(f.logs.find((l) => l.event === 'orphan-tmp-sweep')).toMatchObject({ removed: 1, kept: 2 });
  });

  it("leaves another agent's folder and an unmarked one alone, however old", async () => {
    const old = ORPHAN_TMP_MIN_AGE_MS + 60_000;
    const f = fake({ entries: [], kept: '[]', tmp: { 'lv-tmp-own-old': old, 'lv-tmp-own-young': 60_000, 'lv-tmp-other-agent': old, 'lv-tmp-unmarked': old }, foreignTmp: ['lv-tmp-other-agent', 'lv-tmp-unmarked'] });
    await sweepOrphanVerifyRuns(f.seams, p);
    expect(f.removeTreeCalls).toEqual([path.join(f.TMP, 'lv-tmp-own-old')]);
    expect([...f.tmpLeft.keys()].sort()).toEqual(['lv-tmp-other-agent', 'lv-tmp-own-young', 'lv-tmp-unmarked']);
  });

  it('keeps an old folder a running process uses, and all of them when that cannot be read', async () => {
    const old = ORPHAN_TMP_MIN_AGE_MS + 60_000;
    const busy = fake({ entries: [], kept: '[]', tmp: { 'lv-tmp-busy': old }, busy: ['lv-tmp-busy'] });
    await sweepOrphanVerifyRuns(busy.seams, p);
    expect(busy.removeTreeCalls).toEqual([]);
    const unknown = fake({ entries: [], kept: '[]', tmp: { 'lv-tmp-x': old }, inUseUnknown: true });
    await sweepOrphanVerifyRuns(unknown.seams, p);
    expect(unknown.removeTreeCalls).toEqual([]);
  });

  it('still sweeps temp while kept-failed.json is unreadable, and never throws when removal fails', async () => {
    const old = ORPHAN_TMP_MIN_AGE_MS + 60_000;
    const f = fake({ entries: [], kept: '{ broken', tmp: { 'lv-tmp-old': old } });
    (f.seams.fs as unknown as { removeTree: () => Promise<never> }).removeTree = async () => { throw new Error('refused'); };
    await expect(sweepOrphanVerifyRuns(f.seams, p)).resolves.toBeTruthy();
    expect(f.logs.find((l) => l.event === 'orphan-tmp-sweep')).toMatchObject({ removed: 0, kept: 1 });
  });
});

describe('sweepOrphanVerifyRuns: temp folders named for their run', () => {
  const GONE = 'lv-tmp-aaaaaaaa-Ab12Cd';
  const LIVE = 'lv-tmp-bbbbbbbb-Ef34Gh';
  it('removes a young folder at once when its run has no process, and keeps the live run\'s', async () => {
    const f = fake({ entries: [], kept: '[]', tmp: { [GONE]: 60_000, [LIVE]: 60_000, 'lv-tmp-young': 60_000 }, alive: { aaaaaaaa: false, bbbbbbbb: true } });
    await sweepOrphanVerifyRuns(f.seams, p);
    expect(f.removeTreeCalls).toEqual([path.join(f.TMP, GONE)]);
    expect([...f.tmpLeft.keys()].sort()).toEqual([LIVE, 'lv-tmp-young'].sort());
  });

  it('keeps the young folder when the process view is unreadable, a process still uses it, or it is not ours', async () => {
    const unknown = fake({ entries: [], kept: '[]', tmp: { [GONE]: 60_000 }, alive: { aaaaaaaa: null } });
    await sweepOrphanVerifyRuns(unknown.seams, p);
    expect(unknown.removeTreeCalls).toEqual([]);
    const busy = fake({ entries: [], kept: '[]', tmp: { [GONE]: 60_000 }, alive: { aaaaaaaa: false }, busy: [GONE] });
    await sweepOrphanVerifyRuns(busy.seams, p);
    expect(busy.removeTreeCalls).toEqual([]);
    const foreign = fake({ entries: [], kept: '[]', tmp: { [GONE]: 60_000 }, alive: { aaaaaaaa: false }, foreignTmp: [GONE] });
    await sweepOrphanVerifyRuns(foreign.seams, p);
    expect(foreign.removeTreeCalls).toEqual([]);
  });

  it('age never removes a run-named folder: an old one stays while its run is alive, unknown, unreadable or uncheckable', async () => {
    const old = ORPHAN_TMP_MIN_AGE_MS + 60_000;
    const DIAG = 'lv-tmp-cccccccc-Ij56Kl';
    // cccccccc: a failed-file diagnosis child's token shares the prefix, so it counts as alive.
    const f = fake({ entries: [], kept: '[]', tmp: { [LIVE]: old, [GONE]: old, [DIAG]: old }, alive: { bbbbbbbb: true, aaaaaaaa: null, cccccccc: true } });
    await sweepOrphanVerifyRuns(f.seams, p);
    expect(f.removeTreeCalls).toEqual([]);
    const noSeam = fake({ entries: [], kept: '[]', tmp: { [GONE]: old, 'lv-tmp-plain1': old } });
    await sweepOrphanVerifyRuns(noSeam.seams, p);
    expect(noSeam.removeTreeCalls).toEqual([path.join(noSeam.TMP, 'lv-tmp-plain1')]);
  });

  it('an old run-named folder whose run is gone is removed, and a plain one still goes by age', async () => {
    const old = ORPHAN_TMP_MIN_AGE_MS + 60_000;
    const f = fake({ entries: [], kept: '[]', tmp: { [GONE]: old, 'lv-tmp-plain1': old, 'lv-tmp-plain2': 60_000 }, alive: { aaaaaaaa: false } });
    await sweepOrphanVerifyRuns(f.seams, p);
    expect([...f.removeTreeCalls].sort()).toEqual([path.join(f.TMP, GONE), path.join(f.TMP, 'lv-tmp-plain1')].sort());
    expect([...f.tmpLeft.keys()]).toEqual(['lv-tmp-plain2']);
  });

});

describe('run temp names', () => {
  it('names a lane folder with the first 8 characters of a valid token, and falls back to the plain prefix', () => {
    expect(runTempPrefix('0123456789abcdef0123')).toBe('lv-tmp-01234567-');
    for (const bad of [undefined, '', 'short', 'ZZZZZZZZZZZZZZZZ', '0123456789abcdef/x']) expect(runTempPrefix(bad)).toBe('lv-tmp-');
    expect(RUN_TEMP_NAME.exec('lv-tmp-01234567-Ab12Cd')?.[1]).toBe('01234567');
    for (const other of ['lv-tmp-Ab12Cd', 'lv-tmp-01234567-Ab12Cd/x', 'lv-tmp-0123456-Ab12Cd', 'lv-tmux-01234567-Ab12Cd']) expect(RUN_TEMP_NAME.test(other)).toBe(false);
  });

  it('runTokenAlive finds a run child by its argv token, and is null when the process view is unreadable', () => {
    const cmds = 'node /x/dist/localVerify/runVerifyMain.js --input /a --result /b --attempt-token 0123456789abcdef\nvitest run\n';
    expect(runTokenAlive('01234567', { cwds: '', cmds })).toBe(true);
    expect(runTokenAlive('89abcdef', { cwds: '', cmds })).toBe(false);
    expect(runTokenAlive('01234567', { cwds: '', cmds: 'echo lv-tmp-01234567-Ab12Cd\n' })).toBe(false);
    expect(runTokenAlive('01234567', null)).toBeNull();
  });
});

describe('keepFailed', () => {
  it('leaves an unparseable kept-failed.json untouched, logs it, and records the degradation', async () => {
    const f = fake({ entries: ['aaaaaaaaaaaa'], kept: '{ not a list' });
    await keepFailed(f.seams, p);
    expect(f.writes).toEqual([]);
    expect(f.logs.some((l) => l.event === 'kept-list-unreadable')).toBe(true);
    expect(f.degrades.map((d) => d.feature)).toEqual(['LocalVerify.keptList']);
    expect(f.calls.filter((c) => c[1] === 'remove')).toHaveLength(0);
  });

  it('records this run in a readable list', async () => {
    const f = fake({ entries: ['aaaaaaaaaaaa'], kept: '[]' });
    await keepFailed(f.seams, p);
    expect(f.writes).toHaveLength(1);
    expect(JSON.parse(f.writes[0][1])).toEqual([p.runDir]);
    expect(f.degrades).toEqual([]);
  });
});

describe('runCheckoutInUse', () => {
  const dir = '/agent/.worktrees/.verify/runs/cccccccccccc';
  it('is true when a process has its working folder inside the checkout', () => {
    expect(runCheckoutInUse(dir, { cwds: `p123\nn/agent/.worktrees/.verify/runs/cccccccccccc/node_modules\n`, cmds: '' })).toBe(true);
    expect(runCheckoutInUse(dir, { cwds: `p123\nn${dir}\n`, cmds: '' })).toBe(true);
  });
  it('is true when a command line names the checkout', () => {
    expect(runCheckoutInUse(dir, { cwds: 'p1\nn/elsewhere\n', cmds: `node ${dir}/node_modules/.bin/vitest run\n` })).toBe(true);
  });
  it('is false for other folders and a sibling run with a longer name', () => {
    expect(runCheckoutInUse(dir, { cwds: 'p1\nn/elsewhere\nn/agent/.worktrees/.verify/runs/cccccccccccc0\n', cmds: 'vitest run /agent/.worktrees/.verify/runs/dddddddddddd/x\n' })).toBe(false);
  });
  it('is null, never false, when the process view could not be read', () => {
    expect(runCheckoutInUse(dir, null)).toBeNull();
  });
});
