// safe-git-allow: wiring-integrity test sets up a real temp git worktree to prove
// the OrphanedWorkSentinel git deps are not no-ops (Testing Integrity standard).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { appendLocalFinding, makeOrphanedWorkSentinelDeps } from '../../src/monitoring/orphanedWorkGit.js';
import { runAgentWorktreeEvaluation } from '../../src/monitoring/agentWorktreeEvaluationJob.js';
import { OrphanedWorkSentinel } from '../../src/monitoring/OrphanedWorkSentinel.js';

/**
 * Wiring-integrity (Testing Integrity standard): the git/fs-backed deps are NOT
 * no-ops — they delegate to real git over a real temp worktree. Proves the load-
 * bearing production path (hasUncommittedWork / workSignature / lastActivityMs /
 * preserve) actually works end-to-end, not just the fake-deps classifier.
 */
describe('makeOrphanedWorkSentinelDeps — real git', () => {
  let root: string; let repo: string; let worktreesDir: string; let wt: string; let stateDir: string;
  const git = (args: string[], cwd: string) => execFileSync('git', args, { cwd, encoding: 'utf-8' });

  beforeAll(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'owg-'))); // the temp folder may be a link
    repo = path.join(root, 'repo');
    fs.mkdirSync(repo, { recursive: true });
    git(['init', '-q', '-b', 'main'], repo);
    git(['config', 'user.email', 't@t.local'], repo);
    git(['config', 'user.name', 'T'], repo);
    fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n');
    git(['add', '-A'], repo);
    git(['commit', '-qm', 'init'], repo);
    // A worktree under <repo>/.worktrees/feature, with uncommitted work.
    worktreesDir = path.join(repo, '.worktrees');
    wt = path.join(worktreesDir, 'feature');
    git(['worktree', 'add', '-q', '-b', 'feature', wt], repo);
    fs.writeFileSync(path.join(wt, 'a.txt'), 'one\ntwo\n'); // tracked edit
    fs.writeFileSync(path.join(wt, 'untracked.txt'), 'new\n'); // untracked
    stateDir = path.join(root, 'state');
  });

  afterAll(() => {
    try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  function deps() {
    return makeOrphanedWorkSentinelDeps({
      instarRepo: repo,
      worktreesDir,
      stateDir,
      raiseAttention: () => {},
    });
  }

  it('lists the worktree under .worktrees/ (excludes the main checkout)', () => {
    const enumeration = deps().listWorktrees();
    expect(enumeration.ok).toBe(true);
    if (!enumeration.ok) throw new Error('enumeration failed: ' + enumeration.error);
    const list = enumeration.worktrees;
    expect(list.map((w) => path.basename(w.path))).toContain('feature');
    expect(list.some((w) => path.basename(w.path) === 'repo')).toBe(false);
  });

  it('the awaited listing (the timed scan uses it) returns what the blocking one returns', async () => {
    const d = deps();
    expect(await d.listWorktreesAsync!()).toEqual(d.listWorktrees());
  });

  it('the awaited listing reports a git failure as a failure, never as an empty list', async () => {
    const d = makeOrphanedWorkSentinelDeps({ instarRepo: root, worktreesDir, stateDir, raiseAttention: () => {} });
    const enumeration = await d.listWorktreesAsync!();
    expect(enumeration.ok).toBe(false);
    expect(d.listWorktrees().ok).toBe(false);
  });

  it('detects uncommitted work and produces a stable, change-sensitive signature', () => {
    const d = deps();
    expect(d.hasUncommittedWork(wt)).toBe(true);
    const sig1 = d.workSignature(wt);
    expect(sig1).toMatch(/^[0-9a-f]{12}$/);
    fs.writeFileSync(path.join(wt, 'a.txt'), 'one\ntwo\nthree\n');
    expect(d.workSignature(wt)).not.toBe(sig1); // new edit ⇒ new signature
  });

  it('reports a recent lastActivity for actively-edited files', () => {
    const last = deps().lastActivityMs(wt);
    expect(last).not.toBeNull();
    expect(Date.now() - (last as number)).toBeLessThan(60_000);
  });

  it('preserve() writes a non-destructive patch capturing tracked diff + untracked list', () => {
    const info = { path: wt, branch: 'feature', headSha: 'x' };
    deps().preserve(info);
    const patchesDir = path.join(stateDir, 'orphaned-work-patches');
    const files = fs.readdirSync(patchesDir);
    expect(files.length).toBeGreaterThan(0);
    const content = fs.readFileSync(path.join(patchesDir, files[0]), 'utf-8');
    expect(content).toMatch(/untracked\.txt/); // untracked file listed
    expect(content).toMatch(/\+two/); // tracked diff present
    // Non-destructive: the worktree still has its uncommitted changes.
    expect(deps().hasUncommittedWork(wt)).toBe(true);
  });

  it('worker returns an orphan candidate without writing the durable report', async () => {
    const workerState = path.join(root, 'worker-state');
    const result = await runAgentWorktreeEvaluation({
      instarRepo: repo,
      worktreesDir,
      githubMergeCheck: false,
      orphanedWork: { stateDir: workerState, settleMs: 0 },
    });
    expect(result.ok).toBe(true);
    expect(result.orphanedEvents?.some((event) => event.path === wt)).toBe(true);
    expect(fs.existsSync(path.join(workerState, 'orphaned-work.jsonl'))).toBe(false);
  });

  it('worker keeps a younger edit quiet', async () => {
    const workerState = path.join(root, 'young-worker-state');
    const result = await runAgentWorktreeEvaluation({
      instarRepo: repo,
      worktreesDir,
      githubMergeCheck: false,
      orphanedWork: { stateDir: workerState, settleMs: 60 * 60 * 1000 },
    });
    expect(result.ok).toBe(true);
    expect(result.orphanedEvents?.some((event) => event.path === wt)).toBe(false);
  });

  it('retries the same real candidate after a failed handoff, then a new sentinel stays silent', async () => {
    const handoffState = path.join(root, 'handoff-state');
    const first = await runAgentWorktreeEvaluation({ instarRepo: repo, worktreesDir, githubMergeCheck: false, orphanedWork: { stateDir: handoffState, settleMs: 0 } });
    expect(first.orphanedEvents?.some((event) => event.path === wt)).toBe(true);
    let attempts = 0;
    const deps = makeOrphanedWorkSentinelDeps({
      instarRepo: repo, worktreesDir, stateDir: handoffState, inboundLinks: async () => new Set(),
      readerName: () => 'disk-steward', notifyReader: async () => ++attempts > 1,
    });
    const sentinel = new OrphanedWorkSentinel(deps, { settleMs: 0 });
    expect((await sentinel.scan()).flagged).toHaveLength(0);
    expect((await sentinel.scan()).flagged).toHaveLength(1);
    expect(fs.readFileSync(path.join(handoffState, 'orphaned-work.jsonl'), 'utf8')).toContain('deliveredTo');
    const restarted = new OrphanedWorkSentinel(deps, { settleMs: 0 });
    expect((await restarted.scan()).flagged).toHaveLength(0);
  });

  it('keeps an old copy counted but out of the report and leaves its bytes unchanged', async () => {
    const before = fs.readFileSync(path.join(wt, 'a.txt'));
    const old = new Date(Date.now() - 73 * 60 * 60 * 1000);
    const indexPath = path.resolve(wt, execFileSync('git', ['rev-parse', '--git-path', 'index'], { cwd: wt, encoding: 'utf8' }).trim());
    fs.utimesSync(path.join(wt, 'a.txt'), old, old);
    fs.utimesSync(path.join(wt, 'untracked.txt'), old, old);
    fs.utimesSync(indexPath, old, old);
    try {
      const result = await runAgentWorktreeEvaluation({ instarRepo: repo, worktreesDir, githubMergeCheck: false, orphanedWork: { stateDir: path.join(root, 'old-state'), settleMs: 0 } });
      expect(result.orphanedEvents?.some((event) => event.path === wt)).toBe(false);
      expect(result.orphanedOldCount).toBe(1);
      const local = { stateDir: path.join(root, 'old-local'), settleMs: 0, fileOnly: true };
      const saved = await runAgentWorktreeEvaluation({ instarRepo: repo, worktreesDir, githubMergeCheck: false, orphanedWork: local });
      expect(saved.orphanedEvents?.some(e => e.path === wt)).toBe(true);
      expect(fs.readFileSync(path.join(wt, 'a.txt'))).toEqual(before);
    } finally {
      const now = new Date();
      fs.utimesSync(path.join(wt, 'a.txt'), now, now);
      fs.utimesSync(path.join(wt, 'untracked.txt'), now, now);
      fs.utimesSync(indexPath, now, now);
    }
  });

  it('a copy with a finished commit and only an ignored file is not reported; an edit beside it is', async () => {
    fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), 'cache/\n');
    const done = path.join(worktreesDir, 'done');
    git(['worktree', 'add', '-q', '-b', 'done', done], repo);
    fs.mkdirSync(path.join(done, 'cache'));
    fs.writeFileSync(path.join(done, 'cache', 'result.txt'), 'made by a tool\n');
    const reported = async () => (await runAgentWorktreeEvaluation({ instarRepo: repo, worktreesDir, githubMergeCheck: false, orphanedWork: { stateDir: path.join(root, 'done-state'), settleMs: 0 } }))
      .orphanedEvents?.find((event) => event.path === done);
    try {
      expect(await reported()).toBeUndefined();
      fs.writeFileSync(path.join(done, 'a.txt'), 'one\nleft behind\n');
      expect(await reported()).toMatchObject({ changedFiles: 1, newFiles: 0 });
    } finally {
      git(['worktree', 'remove', '--force', done], repo);
    }
  });

  it('a copy whose status cannot be read stays reported', () => {
    const d = makeOrphanedWorkSentinelDeps({ instarRepo: repo, worktreesDir, stateDir, readGit: () => { throw new Error('status unavailable'); } });
    expect(d.hasUncommittedWork(wt)).toBe(true);
  });

  it('returns a failed listing as ok false instead of an empty success', async () => {
    const result = await runAgentWorktreeEvaluation({ instarRepo: root, worktreesDir, githubMergeCheck: false, orphanedWork: { stateDir: path.join(root, 'bad-state'), settleMs: 0 } });
    expect(result.ok).toBe(false);
  });

  it('the status shows the last worker pass, and nothing before the first one', async () => {
    const state = path.join(root, 'status-state');
    const sentinel = new OrphanedWorkSentinel(makeOrphanedWorkSentinelDeps({ instarRepo: repo, worktreesDir, stateDir: state, passesInWorker: true }), { settleMs: 0 });
    expect(sentinel.snapshot().orphanedCount).toBeNull();
    const pass = await runAgentWorktreeEvaluation({ instarRepo: repo, worktreesDir, githubMergeCheck: false, orphanedWork: { stateDir: state, settleMs: 0 } });
    await sentinel.acceptWorkerEvents(pass.orphanedEvents ?? [], pass.orphanedOldCount, pass.orphanedEvaluations);
    expect(sentinel.snapshot()).toMatchObject({ orphanedCount: 1, enumerationOk: true });
    sentinel.recordWorkerFailure('listing failed');
    expect(sentinel.snapshot()).toMatchObject({ orphanedCount: null, enumerationOk: false, enumerationError: 'listing failed' });
  });

  it('writes nothing without a reader, then reports when a reader is configured', async () => {
    const state = path.join(root, 'late-reader-state');
    const noReader = new OrphanedWorkSentinel(makeOrphanedWorkSentinelDeps({ instarRepo: repo, worktreesDir, stateDir: state, inboundLinks: async () => new Set() }), { settleMs: 0 });
    expect((await noReader.scan()).flagged).toHaveLength(0);
    expect(fs.existsSync(path.join(state, 'orphaned-work.jsonl'))).toBe(false);
    const reader = new OrphanedWorkSentinel(makeOrphanedWorkSentinelDeps({ instarRepo: repo, worktreesDir, stateDir: state, inboundLinks: async () => new Set(), readerName: () => 'disk-steward', notifyReader: async () => true }), { settleMs: 0 });
    expect((await reader.scan()).flagged).toHaveLength(1);
  });
  it('keeps unreadable counts unknown', () => {
    const d = makeOrphanedWorkSentinelDeps({ instarRepo: repo, worktreesDir, stateDir, readGit: () => { throw new Error('unavailable'); } });
    expect(d.hasUncommittedWork(wt)).toBe(true);
    expect(d.workDetails!(wt)).toMatchObject({ statusUnknown: true });
    expect(d.workDetails!(wt).changedFiles).toBeUndefined();
  });

  it('skips a checkout removed after listing', () => {
    const d = makeOrphanedWorkSentinelDeps({ instarRepo: repo, worktreesDir, stateDir, readGit: () => { throw new Error('gone'); } });
    expect(d.hasUncommittedWork(path.join(worktreesDir, 'gone'))).toBe(false);
  });

  it('records local findings across worker restarts without taking the named reader’s turn', async () => {
    const dir = path.join(root, 'local-ledger');
    const input = { instarRepo: repo, worktreesDir, githubMergeCheck: false, orphanedWork: { stateDir: dir, settleMs: 0, fileOnly: true } };
    const first = await runAgentWorktreeEvaluation(input);
    const rows = first.orphanedEvents ?? [];
    expect(rows.some(e => e.path === wt)).toBe(true);
    let sent = 0;
    const options = { instarRepo: repo, worktreesDir, stateDir: dir, fileOnly: true, passesInWorker: true,
      notifyReader: async () => { sent++; return true; } };
    const watch = new OrphanedWorkSentinel(makeOrphanedWorkSentinelDeps(options));
    expect(await watch.acceptWorkerEvents(rows)).toBe(true);
    expect(sent).toBe(0);
    const saved = fs.readFileSync(path.join(dir, 'orphaned-work.jsonl'), 'utf8');
    expect(saved).toContain('"recordedLocally":true');
    expect(saved).not.toContain('deliveredTo');
    expect((await runAgentWorktreeEvaluation(input)).orphanedEvents?.some(e => e.path === wt)).toBe(false);
    input.orphanedWork.fileOnly = false;
    expect((await runAgentWorktreeEvaluation(input)).orphanedEvents?.some(e => e.path === wt)).toBe(true);
  });

  it('retries a failed local append without repeating the saved part of a batch', async () => {
    const saved: string[] = [];
    let fail = true;
    const options = { instarRepo: repo, worktreesDir, stateDir: path.join(root, 'partial'), passesInWorker: true, fileOnly: true,
      record: (e: { path: string }) => {
        if (e.path === 'b' && fail) throw new Error('disk full');
        saved.push(e.path);
      } };
    const watch = new OrphanedWorkSentinel(makeOrphanedWorkSentinelDeps(options));
    const events = ['a', 'b'].map(path => ({ path, workSig: 'v1', ts: 1, preserved: false, branch: null }));
    expect(await watch.acceptWorkerEvents(events)).toBe(false);
    expect(watch.snapshot().enumerationOk).toBe(false);
    fail = false;
    expect(await watch.acceptWorkerEvents(events)).toBe(true);
    expect(saved).toEqual(['a', 'b']);
    expect(watch.snapshot().enumerationOk).toBe(true);
  });
  it('repairs an interrupted last line and keeps completed records across restarts', async () => {
    const dir = path.join(root, 'incomplete');
    fs.mkdirSync(dir);
    const ledger = path.join(dir, 'orphaned-work.jsonl');
    const first = '{"path":"résumé","workSig":"prior","deliveredTo":"owner"}\n';
    fs.writeFileSync(ledger, first + '{"path":');
    const options = { instarRepo: repo, worktreesDir, stateDir: dir, fileOnly: true, passesInWorker: true };
    const watch = new OrphanedWorkSentinel(makeOrphanedWorkSentinelDeps(options), { maxFlagsPerPass: 1 });
    const rows = ['a','b'].map(path => ({ path, workSig: 'v1', ts: 1, preserved: false, branch: null }));
    expect(await watch.acceptWorkerEvents(rows)).toBe(true);
    expect(await watch.acceptWorkerEvents(rows)).toBe(true);
    const restarted = new OrphanedWorkSentinel(makeOrphanedWorkSentinelDeps(options));
    expect(await restarted.acceptWorkerEvents(rows)).toBe(true);
    const bytes = fs.readFileSync(ledger, 'utf8');
    expect(bytes.startsWith(first)).toBe(true);
    expect(bytes.trim().split('\n').map(x => JSON.parse(x).path)).toEqual(['résumé', 'a', 'b']);
  });

  it('rolls back a partial append and keeps a valid last object missing only its newline', () => {
    const ledger = path.join(root, 'partial.jsonl');
    const first = '{"path":"before","workSig":"old"}';
    fs.writeFileSync(ledger, first);
    const event = { path: 'after', branch: null, workSig: 'kept', preserved: false, ts: 1 };
    expect(() => appendLocalFinding(ledger, event, (fd, line) => {
      fs.writeSync(fd, line.slice(0, 7));
      throw new Error('disk full');
    })).toThrow('disk full');
    expect(fs.readFileSync(ledger, 'utf8')).toBe(first + '\n');
    appendLocalFinding(ledger, event);
    expect(fs.readFileSync(ledger, 'utf8')).toBe(first + '\n' + JSON.stringify(event) + '\n');
  });
});
