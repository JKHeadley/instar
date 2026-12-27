/**
 * The worktree reaper archives untracked files under the agent state folder
 * instead of keeping the whole checkout forever
 * (docs/specs/reaper-archive-untracked-state-files.md). Both sides of every rule:
 *   - an untracked regular file under `.instar/` whose first folder holds no
 *     tracked file → archived, verified, removed with the checkout;
 *   - an untracked file beside tracked state source (`.instar/hooks/`) → work;
 *   - a tracked edit or deletion under `.instar/` → work;
 *   - a link, or a file under a linked folder → work;
 *   - an untracked file outside `.instar/` → work;
 *   - an unreadable tracked layout → work;
 *   - more than the size cap of untracked state → kept, untouched;
 *   - a new untracked state file after the archive → kept by the final re-check.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {
  makeAgentWorktreeReaperDeps,
  preserveGateRecords,
  recheckResidueManifest,
  isUntrackedStateResidue,
  UNTRACKED_STATE_ARCHIVE_MAX_BYTES,
  PUTBACK_JOURNAL,
  stateArchiveCapCheck,
  recoverPutBackJournals,
  type ReadGit,
} from '../../src/monitoring/agentWorktreeGit.js';
import { AgentWorktreeReaper } from '../../src/monitoring/AgentWorktreeReaper.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { recoverUnfinishedPutBacks, type ReclaimRow } from '../../src/monitoring/agentWorktreeReclaimMain.js';

const OP = 'tests/unit/agent-worktree-reaper-untracked-state.test.ts';

const readGit: ReadGit = (args, cwd) => SafeGitExecutor.readSync(args, {
  cwd, encoding: 'utf-8', timeout: 30_000, operation: OP, sourceTreeReadOk: true, sourceTreeWorktreeManagerOk: true,
});

describe('reaper archives untracked state-folder files (reaper-archive-untracked-state-files)', () => {
  let template: string;
  let templateHome: string;
  let root: string;
  let repo: string;
  let worktreesDir: string;
  let wt: string;
  let archive: string;

  const g = (cwd: string, args: string[]) => SafeGitExecutor.run(args, { cwd, operation: OP });
  /** Two hours ago: past the quiet period, as a tool's leftover file would be. */
  const OLD = new Date(Date.now() - 2 * 3600_000);
  const age = (abs: string) => fs.utimesSync(abs, OLD, OLD);
  const write = (rel: string, body: string | Buffer, base = wt) => {
    fs.mkdirSync(path.dirname(path.join(base, rel)), { recursive: true });
    fs.writeFileSync(path.join(base, rel), body);
    age(path.join(base, rel));
  };
  const noProcs = { cwdRoots: () => new Set<string>(), commandLines: () => [] as string[] };
  const mkDeps = (over: Partial<Parameters<typeof makeAgentWorktreeReaperDeps>[0]> = {}) =>
    makeAgentWorktreeReaperDeps({ instarRepo: repo, worktreesDir, gateRecordArchiveDir: archive, githubMergeCheck: false, readGit, ...noProcs, ...over });
  const tops = (): Set<string> => new Set(['README.md', 'hooks', 'instar-dev-decisions']);

  /** What tools left in real checkouts (Studio sample, 2026-12-08). */
  const RESIDUE: Record<string, string> = {
    '.instar/repaired-parent-full.log': 'vitest run … 412 passed\n',
    '.instar/pr3387-body.md': '## Summary\nA PR body written to a file before gh pr edit.\n',
    '.instar/reports/held-replies-unseen/2026-12-01.json': '{"held":0}\n',
    '.instar/n79-verification/full-gate-correction/run-1/result.json': '{"ok":true}\n',
  };

  /**
   * The quiet period reads the later of mtime and ctime, and ctime cannot be set
   * back, so the tests' clock runs an hour ahead: a file written now reads as an
   * hour old (past the 30-minute quiet period), as a tool's leftover would.
   */
  const SKEW_MS = 3600_000;
  const realNow = Date.now.bind(Date);

  // The fixture takes 8 git processes, so real git builds it once and every case gets its own full copy.
  beforeAll(() => {
    template = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'awr-state-template-')));
    templateHome = path.join(template, 'home');
    fs.mkdirSync(templateHome);
    g(templateHome, ['init', '-q', '-b', 'main']);
    g(templateHome, ['config', 'user.email', 't@t.l']);
    g(templateHome, ['config', 'user.name', 'T']);
    g(templateHome, ['config', 'commit.gpgsign', 'false']);
    g(templateHome, ['config', 'gc.auto', '0']); // no background process while the folder is copied
    write('.gitignore', 'node_modules\n.instar/dup-build-cache.json\n', templateHome);
    write('.instar/README.md', 'state', templateHome);
    write('.instar/hooks/instar/guard.sh', 'exit 0\n', templateHome);
    write('.instar/instar-dev-decisions/2026-10-23T19-33-42-871Z-old.json', '{}', templateHome);
    write('src/index.ts', 'export {};\n', templateHome);
    g(templateHome, ['add', '-A']);
    g(templateHome, ['commit', '-qm', 'init']);
    const templateWt = path.join(templateHome, '.worktrees', 'merged');
    fs.mkdirSync(path.dirname(templateWt));
    g(templateHome, ['worktree', 'add', '-q', templateWt, '-b', 'feat-merged', 'HEAD']);
  });

  afterAll(() => {
    SafeFsExecutor.safeRmSync(template, { recursive: true, force: true, operation: OP });
  });

  beforeEach(() => {
    vi.spyOn(Date, 'now').mockImplementation(() => realNow() + SKEW_MS);
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'awr-state-')));
    repo = path.join(root, 'home');
    fs.cpSync(templateHome, repo, { recursive: true, preserveTimestamps: true });
    worktreesDir = path.join(repo, '.worktrees');
    wt = path.join(worktreesDir, 'merged');
    // git links a repo and its worktree by absolute path, in one file on each side: point both at this copy.
    fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${repo}/.git/worktrees/merged\n`);
    fs.writeFileSync(path.join(repo, '.git', 'worktrees', 'merged', 'gitdir'), `${wt}/.git\n`);
    archive = path.join(repo, '.instar', 'instar-dev-decisions-archive');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: OP });
  });

  describe('isClean', () => {
    it('only untracked state files in folders with no tracked file → clean', () => {
      for (const [rel, body] of Object.entries(RESIDUE)) write(rel, body);
      expect(mkDeps().isClean(wt)).toBe(true);
    });

    it('an untracked file beside tracked state source (.instar/hooks/) → dirty', () => {
      write('.instar/hooks/instar/new-guard.sh', 'echo new\n');
      expect(mkDeps().isClean(wt)).toBe(false);
    });

    it('an untracked non-record name in the tracked decisions folder → dirty', () => {
      write('.instar/instar-dev-decisions/notes.md', 'hand-written\n');
      expect(mkDeps().isClean(wt)).toBe(false);
    });

    it('a tracked edit or a tracked deletion under .instar/ → dirty', () => {
      write('.instar/README.md', 'edited');
      expect(mkDeps().isClean(wt)).toBe(false);
      g(wt, ['checkout', '--', '.instar/README.md']);
      expect(mkDeps().isClean(wt)).toBe(true);
      SafeFsExecutor.safeUnlinkSync(path.join(wt, '.instar/README.md'), { operation: OP });
      expect(mkDeps().isClean(wt)).toBe(false);
    });

    it('an untracked file outside .instar/ → dirty', () => {
      write('.instar/run.log', 'log\n');
      write('notes.md', 'my notes\n');
      expect(mkDeps().isClean(wt)).toBe(false);
    });

    it('an untracked symlink → dirty', () => {
      fs.mkdirSync(path.join(wt, '.instar'), { recursive: true });
      const outsideFile = path.join(root, 'outside.log');
      fs.writeFileSync(outsideFile, 'x');
      fs.symlinkSync(outsideFile, path.join(wt, '.instar', 'link.log'));
      expect(mkDeps().isClean(wt)).toBe(false);
    });

    it('a file under a linked folder → dirty', () => {
      fs.mkdirSync(path.join(wt, '.instar'), { recursive: true });
      const outside = path.join(root, 'elsewhere');
      fs.mkdirSync(outside);
      fs.writeFileSync(path.join(outside, 'x.log'), 'x');
      fs.symlinkSync(outside, path.join(wt, '.instar', 'linked'));
      expect(isUntrackedStateResidue('.instar/linked/x.log', wt, tops())).toBe(false);
      expect(mkDeps().isClean(wt)).toBe(false);
    });

    it('over the archive cap → dirty here too, so the report never counts it reclaimable', () => {
      const big = path.join(wt, '.instar', 'huge.log');
      fs.mkdirSync(path.dirname(big), { recursive: true });
      fs.writeFileSync(big, '');
      fs.truncateSync(big, UNTRACKED_STATE_ARCHIVE_MAX_BYTES + 1); // sparse
      age(big);
      const deps = mkDeps();
      expect(deps.isClean(wt)).toBe(false);
      expect(deps.stateOverArchiveCap!(wt)).toBe(true);
      fs.truncateSync(big, UNTRACKED_STATE_ARCHIVE_MAX_BYTES);
      age(big);
      expect(deps.isClean(wt)).toBe(true);
      expect(deps.stateOverArchiveCap!(wt)).toBe(false);
    });

    it('a new file directly inside .instar/, beside tracked direct files, qualifies (declared in the spec)', () => {
      write('.instar/pr3644-description-corrected.md', 'body\n');
      expect(mkDeps().isClean(wt)).toBe(true);
    });

    it('an unreadable tracked layout → dirty (fail closed)', () => {
      write('.instar/run.log', 'log\n');
      const failing: ReadGit = (args, cwd) => {
        if (args.includes('ls-tree')) throw new Error('git unavailable');
        return readGit(args, cwd);
      };
      expect(mkDeps({ readGit: failing }).isClean(wt)).toBe(false);
    });

    it('a state file changed within the quiet period → dirty; the same file older → clean', () => {
      write('.instar/run.log', 'log\n');
      const f = path.join(wt, '.instar', 'run.log');
      const skewedNow = new Date(Date.now()); // "now" on the skewed clock
      fs.utimesSync(f, skewedNow, skewedNow);
      expect(mkDeps().isClean(wt)).toBe(false);
      age(f); // mtime two hours back; ctime is real now, an hour before the skewed clock
      expect(mkDeps().isClean(wt)).toBe(true);
    });

    it('credential-shaped state files → dirty (never copied into the permanent archive)', () => {
      for (const rel of ['.instar/config.json', '.instar/scratch/.env', '.instar/x/token.json', '.instar/keys/deploy.pem', '.instar/secrets/a.txt', '.instar/identity.json', '.instar/machine/signing-key.pem']) {
        const dir = fs.mkdtempSync(path.join(root, 'sec-'));
        SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
        write(rel, 'secret\n');
        expect(mkDeps().isClean(wt), rel).toBe(false);
        SafeFsExecutor.safeUnlinkSync(path.join(wt, rel), { operation: OP });
      }
      write('.instar/run.log', 'log\n');
      expect(mkDeps().isClean(wt)).toBe(true);
    });

    it('a differently-cased name for a tracked first folder → dirty', () => {
      expect(isUntrackedStateResidue('.instar/Hooks/new.sh', wt, tops())).toBe(false);
      expect(isUntrackedStateResidue('.instar/HOOKS/new.sh', wt, tops())).toBe(false);
    });

    it('an untracked file outside .instar/ → dirty without reading the tracked layout', () => {
      write('notes.md', 'mine\n');
      let lsTree = 0;
      const counting: ReadGit = (args, cwd) => { if (args.includes('ls-tree')) lsTree++; return readGit(args, cwd); };
      expect(mkDeps({ readGit: counting }).isClean(wt)).toBe(false);
      expect(lsTree).toBe(0);
    });
  });

  describe('isUntrackedStateResidue', () => {
    it('accepts a plain file under an untracked-only folder and rejects every other shape', () => {
      write('.instar/a/b.log', 'x');
      expect(isUntrackedStateResidue('.instar/a/b.log', wt, tops())).toBe(true);
      expect(isUntrackedStateResidue('.instar/a/b.log', wt, null)).toBe(false);
      expect(isUntrackedStateResidue('.instar/a/', wt, tops())).toBe(false);
      expect(isUntrackedStateResidue('.instar/../x', wt, tops())).toBe(false);
      expect(isUntrackedStateResidue('"\\303\\251.log"', wt, tops())).toBe(false);
      expect(isUntrackedStateResidue('src/a.log', wt, tops())).toBe(false);
      expect(isUntrackedStateResidue('.instar/hooks/x.sh', wt, tops())).toBe(false);
    });
  });

  describe('archive step', () => {
    it('copies each state file byte for byte, then removes the checkout', () => {
      for (const [rel, body] of Object.entries(RESIDUE)) write(rel, body);
      const deps = mkDeps();
      expect(deps.isClean(wt)).toBe(true);
      deps.removeWorktree(wt);
      expect(fs.existsSync(wt)).toBe(false);
      for (const [rel, body] of Object.entries(RESIDUE)) {
        expect(fs.readFileSync(path.join(archive, 'merged', rel), 'utf8'), rel).toBe(body);
      }
    });

    it('more untracked state than the cap → kept, every file left in place, nothing archived', () => {
      write('.instar/run.log', 'log\n');
      const big = path.join(wt, '.instar', 'huge.log');
      fs.writeFileSync(big, '');
      fs.truncateSync(big, UNTRACKED_STATE_ARCHIVE_MAX_BYTES + 1); // sparse: no real space used
      age(big);
      expect(() => mkDeps().removeWorktree(wt)).toThrow(/archive cap/);
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(true);
      expect(fs.existsSync(big)).toBe(true);
      expect(fs.existsSync(path.join(archive, 'merged'))).toBe(false);
    });

    it('a new untracked state file after the archive → the final re-check keeps the checkout', () => {
      write('.instar/run.log', 'log\n');
      const manifest = preserveGateRecords(wt, archive, readGit);
      expect(manifest.removedUntracked).toEqual(['.instar/run.log']);
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(false);
      expect(() => recheckResidueManifest(wt, manifest, readGit)).not.toThrow();
      write('.instar/late.log', 'written after the copy\n');
      expect(() => recheckResidueManifest(wt, manifest, readGit)).toThrow(/new untracked/);
    });

    it('a kept put-back journal from an earlier run → not archived again, journal and files untouched', () => {
      write('.instar/run.log', 'log\n');
      const folder = path.join(archive, 'merged');
      fs.mkdirSync(folder, { recursive: true });
      const kept = JSON.stringify({ checkout: wt, ino: 1, at: 0, removedState: [] });
      fs.writeFileSync(path.join(folder, PUTBACK_JOURNAL), kept);
      expect(() => preserveGateRecords(wt, archive, readGit)).toThrow(/earlier put-back journal/);
      expect(fs.readFileSync(path.join(folder, PUTBACK_JOURNAL), 'utf8')).toBe(kept);
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
    });

    it('a state file with a special mode bit → the journal records plain permission bits only', () => {
      write('.instar/run.log', 'log\n');
      const f = path.join(wt, '.instar', 'run.log');
      fs.chmodSync(f, 0o2644);
      preserveGateRecords(wt, archive, readGit);
      const j = JSON.parse(fs.readFileSync(path.join(archive, 'merged', PUTBACK_JOURNAL), 'utf8'));
      const entry = j.removedState.find((e: { relPath: string }) => e.relPath === '.instar/run.log');
      expect(entry.mode & ~0o777).toBe(0);
    });

    it('a gate record and state files together are archived and the checkout removed', () => {
      const rec = '.instar/instar-dev-decisions/2026-12-08T06-00-00-000Z-x.json';
      write(rec, '{"r":1}');
      write('.instar/run.log', 'log\n');
      mkDeps().removeWorktree(wt);
      expect(fs.existsSync(wt)).toBe(false);
      expect(fs.readFileSync(path.join(archive, 'merged', rec), 'utf8')).toBe('{"r":1}');
      expect(fs.readFileSync(path.join(archive, 'merged', '.instar/run.log'), 'utf8')).toBe('log\n');
    });

    it('a file appended to between its copy and its unlink → refused, original kept with the new bytes', () => {
      write('.instar/run.log', 'line 1\n');
      const realLink = fs.linkSync;
      let appended = false;
      vi.spyOn(fs, 'linkSync').mockImplementation(((a: fs.PathLike, b: fs.PathLike) => {
        realLink(a, b);
        if (!appended) { appended = true; fs.appendFileSync(path.join(wt, '.instar', 'run.log'), 'line 2\n'); }
      }) as typeof fs.linkSync);
      expect(() => preserveGateRecords(wt, archive, readGit)).toThrow(/changed since archive/);
      vi.restoreAllMocks();
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('line 1\nline 2\n');
    });

    it('a process starting before the archive step → nothing archived or removed', () => {
      write('.instar/run.log', 'log\n');
      expect(() => mkDeps({ cwdRoots: () => new Set([wt]) }).removeWorktree(wt)).toThrow(/works inside/);
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(true);
      expect(fs.existsSync(path.join(archive, 'merged'))).toBe(false);
    });

    it('a process appearing after the archive step → checkout kept and its state files put back', () => {
      write('.instar/run.log', 'log\n');
      write('.instar/reports/r.json', '{"r":2}\n');
      let calls = 0;
      const deps = mkDeps({ commandLines: () => (++calls >= 2 ? [`node ${wt}/dist/cli.js`] : []) });
      expect(() => deps.removeWorktree(wt)).toThrow(/names the checkout/);
      expect(fs.existsSync(wt)).toBe(true);
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
      expect(fs.readFileSync(path.join(wt, '.instar', 'reports', 'r.json'), 'utf8')).toBe('{"r":2}\n');
      expect(fs.readFileSync(path.join(archive, 'merged', '.instar/run.log'), 'utf8')).toBe('log\n');
    });

    it('an ignored residue archive failure after the unlink → state files put back', () => {
      write('.instar/run.log', 'log\n');
      write('.instar/dup-build-cache.json', '{"c":1}\n');
      const realLink = fs.linkSync;
      vi.spyOn(fs, 'linkSync').mockImplementation(((a: fs.PathLike, b: fs.PathLike) => {
        if (String(b).includes('dup-build-cache')) throw new Error('disk full');
        realLink(a, b);
      }) as typeof fs.linkSync);
      expect(() => preserveGateRecords(wt, archive, readGit)).toThrow(/disk full/);
      vi.restoreAllMocks();
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
    });

    it('a failed git worktree remove → checkout kept with its state files put back', () => {
      write('.instar/run.log', 'log\n');
      const realExec = SafeGitExecutor.execSync.bind(SafeGitExecutor);
      vi.spyOn(SafeGitExecutor, 'execSync').mockImplementation(((args: string[], opts: Parameters<typeof SafeGitExecutor.execSync>[1]) => {
        if (args.includes('remove')) throw new Error('worktree remove refused');
        return realExec(args, opts);
      }) as typeof SafeGitExecutor.execSync);
      expect(() => mkDeps().removeWorktree(wt)).toThrow(/worktree remove refused/);
      vi.restoreAllMocks();
      expect(fs.existsSync(wt)).toBe(true);
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
    });

    it('restorePrepared (the reclaim child keep path) puts state files back with their mode', () => {
      write('.instar/tool.sh', '#!/bin/sh\n');
      fs.chmodSync(path.join(wt, '.instar', 'tool.sh'), 0o755);
      const deps = mkDeps();
      deps.prepareRemoval(wt);
      expect(fs.existsSync(path.join(wt, '.instar', 'tool.sh'))).toBe(false);
      deps.restorePrepared!(wt);
      const back = path.join(wt, '.instar', 'tool.sh');
      expect(fs.readFileSync(back, 'utf8')).toBe('#!/bin/sh\n');
      expect(fs.statSync(back).mode & 0o777).toBe(0o755);
      deps.restorePrepared!(wt); // second call is a no-op
      expect(fs.readFileSync(back, 'utf8')).toBe('#!/bin/sh\n');
    });

    it('archive copies are owner-only (0600) in owner-only folders, whatever the source mode', () => {
      write('.instar/reports/r.json', '{"r":1}\n');
      fs.chmodSync(path.join(wt, '.instar/reports/r.json'), 0o644);
      preserveGateRecords(wt, archive, readGit);
      const copy = path.join(archive, 'merged', '.instar/reports/r.json');
      expect(fs.statSync(copy).mode & 0o777).toBe(0o600);
      expect(fs.statSync(path.dirname(copy)).mode & 0o777).toBe(0o700);
    });

    it('an archived file is never replaced: different bytes under a taken name get a new name, both kept', () => {
      write('.instar/a.log', 'V\n');
      const target = path.join(archive, 'merged', '.instar/a.log');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, 'older\n');
      const sha8 = crypto.createHash('sha256').update('V\n').digest('hex').slice(0, 8);
      fs.writeFileSync(`${target}.${sha8}`, 'W collides\n');
      const m = preserveGateRecords(wt, archive, readGit);
      expect(fs.readFileSync(target, 'utf8')).toBe('older\n');
      expect(fs.readFileSync(`${target}.${sha8}`, 'utf8')).toBe('W collides\n');
      const rec = m.removedState!.find((r) => r.relPath === '.instar/a.log')!;
      expect(rec.archived).toBe(`${target}.${sha8}.1`);
      expect(fs.readFileSync(rec.archived, 'utf8')).toBe('V\n');
    });

    it('a folder swapped for a link between copy and unlink → refused; the file outside is untouched', () => {
      write('.instar/reports/r.json', '{"r":1}\n');
      const outside = path.join(root, 'outside');
      fs.mkdirSync(outside);
      fs.writeFileSync(path.join(outside, 'r.json'), '{"r":1}\n');
      const realLink = fs.linkSync;
      let swapped = false;
      vi.spyOn(fs, 'linkSync').mockImplementation(((a: fs.PathLike, b: fs.PathLike) => {
        realLink(a, b);
        if (!swapped) {
          swapped = true;
          const dir = path.join(wt, '.instar', 'reports');
          SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
          fs.symlinkSync(outside, dir);
        }
      }) as typeof fs.linkSync);
      expect(() => preserveGateRecords(wt, archive, readGit)).toThrow(/path changed since listing/);
      vi.restoreAllMocks();
      expect(fs.readFileSync(path.join(outside, 'r.json'), 'utf8')).toBe('{"r":1}\n');
    });

    it('an archive copy overwritten before the unlink → refused, original kept', () => {
      write('.instar/run.log', 'log\n');
      const realLink = fs.linkSync;
      vi.spyOn(fs, 'linkSync').mockImplementation(((a: fs.PathLike, b: fs.PathLike) => {
        realLink(a, b);
        if (String(b).endsWith('run.log')) fs.writeFileSync(String(b), 'replaced\n');
      }) as typeof fs.linkSync);
      expect(() => preserveGateRecords(wt, archive, readGit)).toThrow(/archive copy changed|changed since archive/);
      vi.restoreAllMocks();
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(true);
    });

    it('the cap is cumulative across attempts for one checkout\'s archive folder', () => {
      write('.instar/run.log', 'log\n');
      const prior = path.join(archive, 'merged', '.instar', 'earlier.log');
      fs.mkdirSync(path.dirname(prior), { recursive: true });
      fs.writeFileSync(prior, '');
      fs.truncateSync(prior, UNTRACKED_STATE_ARCHIVE_MAX_BYTES); // sparse
      expect(() => preserveGateRecords(wt, archive, readGit)).toThrow(/would exceed the cap/);
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(true);
    });

    it('identical copies a kept attempt left behind do not count twice toward the cap', () => {
      write('.instar/run.log', 'log\n');
      let calls = 0;
      const deps = mkDeps({ commandLines: () => (++calls >= 2 ? [`node ${wt}/dist/cli.js`] : []) });
      expect(() => deps.removeWorktree(wt)).toThrow(/names the checkout/); // kept, files put back
      const filler = path.join(archive, 'merged', '.instar', 'filler.log');
      fs.writeFileSync(filler, '');
      fs.truncateSync(filler, UNTRACKED_STATE_ARCHIVE_MAX_BYTES - 2); // sparse: the folder is now at the cap
      const check = stateArchiveCapCheck(wt, archive, ['.instar/run.log']);
      expect(check.add).toBe(0);
      expect(check.over).toBe(false);
      expect(mkDeps().isClean(wt)).toBe(true);
      expect(mkDeps().stateOverArchiveCap!(wt)).toBe(false);
      // A changed file is new bytes, and then the cap holds.
      fs.writeFileSync(path.join(wt, '.instar', 'run.log'), 'changed\n');
      expect(stateArchiveCapCheck(wt, archive, ['.instar/run.log']).over).toBe(true);
    });

    it('a failed put-back keeps the journal through the reclaim child keep path; the next run finishes it', () => {
      write('.instar/run.log', 'log\n');
      let calls = 0;
      const deps = mkDeps({ commandLines: () => (++calls >= 2 ? [`node ${wt}/dist/cli.js`] : []) });
      const realLink = fs.linkSync;
      const spy = vi.spyOn(fs, 'linkSync').mockImplementation(((a: fs.PathLike, b: fs.PathLike) => {
        if (String(b).startsWith(wt)) throw new Error('disk full');
        return realLink(a, b);
      }) as typeof fs.linkSync);
      expect(() => deps.prepareRemoval(wt)).toThrow(/put-back failed/);
      spy.mockRestore();
      deps.restorePrepared!(wt); // the reclaim child's catch
      expect(fs.existsSync(path.join(archive, 'merged', PUTBACK_JOURNAL))).toBe(true);
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(false);
      const out: Array<Omit<ReclaimRow, 'at' | 'runId'>> = [];
      recoverUnfinishedPutBacks(mkDeps(), (r) => out.push(r));
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
      expect(fs.existsSync(path.join(archive, 'merged', PUTBACK_JOURNAL))).toBe(false);
      expect(out).toEqual([expect.objectContaining({ reason: 'recovered-put-back' })]);
    });

    it('recheckPrepared: a new state file after the fresh merged read → throws; restorePrepared then puts files back', () => {
      write('.instar/run.log', 'log\n');
      const deps = mkDeps();
      deps.prepareRemoval(wt);
      expect(() => deps.recheckPrepared!(wt)).not.toThrow();
      write('.instar/late.log', 'late\n');
      expect(() => deps.recheckPrepared!(wt)).toThrow();
      deps.restorePrepared!(wt);
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
    });

    it('a run killed after the archive step and before its rename → the next run puts the files back from the journal, once', () => {
      write('.instar/run.log', 'log\n');
      write('.instar/reports/r.json', '{"r":2}\n');
      mkDeps().prepareRemoval(wt); // the process "dies" here: nothing restores or clears
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(false);
      expect(fs.existsSync(path.join(archive, 'merged', PUTBACK_JOURNAL))).toBe(true);
      const out: Array<Omit<ReclaimRow, 'at' | 'runId'>> = [];
      const fresh = mkDeps();
      recoverUnfinishedPutBacks(fresh, (r) => out.push(r));
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
      expect(fs.readFileSync(path.join(wt, '.instar', 'reports', 'r.json'), 'utf8')).toBe('{"r":2}\n');
      expect(out).toEqual([expect.objectContaining({ t: 'kept', path: wt, reason: 'recovered-put-back' })]);
      expect(fs.existsSync(path.join(archive, 'merged', PUTBACK_JOURNAL))).toBe(false);
      recoverUnfinishedPutBacks(fresh, (r) => out.push(r));
      expect(out).toHaveLength(1);
    });

    it('a journal whose checkout was already renamed away → cleared with nothing written', () => {
      write('.instar/run.log', 'log\n');
      mkDeps().prepareRemoval(wt);
      fs.renameSync(wt, path.join(root, 'trash-wt'));
      const out: Array<Omit<ReclaimRow, 'at' | 'runId'>> = [];
      recoverUnfinishedPutBacks(mkDeps(), (r) => out.push(r));
      expect(out).toEqual([expect.objectContaining({ reason: 'put-back-journal-cleared' })]);
      expect(fs.existsSync(wt)).toBe(false);
    });

    describe('the put-back journal is acted on only when it is exactly what this code writes', () => {
      const journalPath = () => path.join(archive, 'merged', PUTBACK_JOURNAL);
      const forge = (mut: (j: Record<string, unknown> & { removedState: Array<Record<string, unknown>> }) => void) => {
        write('.instar/run.log', 'log\n');
        mkDeps().prepareRemoval(wt); // leaves a real journal, file removed
        const j = JSON.parse(fs.readFileSync(journalPath(), 'utf8'));
        mut(j);
        fs.writeFileSync(journalPath(), JSON.stringify(j));
        return recoverPutBackJournals(archive, worktreesDir);
      };

      it('a relPath leaving the state folder → refused, nothing written, journal kept', () => {
        const out = forge((j) => { j.removedState[0].relPath = '.instar/../../escaped.txt'; });
        expect(out[0].failed[0]).toMatch(/journal refused.*not a state path/);
        expect(fs.existsSync(path.join(worktreesDir, 'escaped.txt'))).toBe(false);
        expect(fs.existsSync(journalPath())).toBe(true);
      });

      it('an archive copy outside the checkout\'s own archive folder → refused', () => {
        const elsewhere = path.join(root, 'elsewhere.bin');
        fs.writeFileSync(elsewhere, 'payload');
        const out = forge((j) => { j.removedState[0].archived = elsewhere; });
        expect(out[0].failed[0]).toMatch(/outside this checkout's archive folder/);
        expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(false);
      });

      it('a checkout path outside the worktrees folder, or a folder name that does not match → refused', () => {
        expect(forge((j) => { j.checkout = path.join(root, 'merged'); })[0].failed[0]).toMatch(/not directly under the worktrees folder/);
        fs.writeFileSync(journalPath(), JSON.stringify({ ...JSON.parse(fs.readFileSync(journalPath(), 'utf8')), checkout: path.join(worktreesDir, 'other') }));
        expect(recoverPutBackJournals(archive, worktreesDir)[0].failed[0]).toMatch(/does not name its checkout/);
      });

      it('setuid or setgid bits in a mode → refused', () => {
        expect(forge((j) => { j.removedState[0].mode = 0o4755; })[0].failed[0]).toMatch(/special bits/);
      });

      it('a different folder now at the checkout path (removed by hand, re-created) never receives old files', () => {
        write('.instar/run.log', 'log\n');
        mkDeps().prepareRemoval(wt);
        fs.renameSync(wt, path.join(root, 'moved-away'));
        fs.mkdirSync(wt);
        const out = recoverPutBackJournals(archive, worktreesDir);
        expect(out[0].failed[0]).toMatch(/journal retired: a different folder now sits at the checkout path/);
        expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(false);
        // Retired, not left in place, so it cannot block the new folder; the archive copy stays.
        const folder = path.join(archive, 'merged');
        expect(fs.existsSync(path.join(folder, PUTBACK_JOURNAL))).toBe(false);
        expect(fs.readdirSync(folder).some((n) => n.startsWith('.reaper-retired-putback.'))).toBe(true);
        expect(fs.readFileSync(path.join(folder, '.instar', 'run.log'), 'utf8')).toBe('log\n');
      });

      it('the journal is written owner-only, never through a planted link at a temp name', () => {
        write('.instar/run.log', 'log\n');
        mkDeps().prepareRemoval(wt);
        expect(fs.statSync(journalPath()).mode & 0o777).toBe(0o600);
        expect(fs.readdirSync(path.join(archive, 'merged')).filter((n) => n.endsWith('.tmp'))).toEqual([]);
      });
    });

    it('a dry-run pass also finishes a put-back a killed removal left (the off path never strands files)', async () => {
      write('.instar/run.log', 'log\n');
      mkDeps().prepareRemoval(wt); // "killed" here
      const reaper = new AgentWorktreeReaper(mkDeps(), { enabled: true, dryRun: true });
      await reaper.reap();
      expect(fs.readFileSync(path.join(wt, '.instar', 'run.log'), 'utf8')).toBe('log\n');
      expect(fs.existsSync(path.join(archive, 'merged', PUTBACK_JOURNAL))).toBe(false);
    });

    it('the reaper reports state-over-archive-cap (not uncommitted-changes) for an over-cap checkout', () => {
      const deps = mkDeps();
      const reaper = new AgentWorktreeReaper({ ...deps, isInUse: () => false, isClean: () => false, stateOverArchiveCap: () => true }, { enabled: true, dryRun: true });
      const info = deps.listWorktrees();
      expect(info.ok).toBe(true);
      const mine = info.ok ? info.worktrees.find((w) => w.path === wt) : undefined;
      expect(mine).toBeDefined();
      expect(reaper.evaluate(mine!).reason).toBe('state-over-archive-cap');
    });

    it('a kept put-back journal → isClean false and the reaper reports putback-journal-kept, not reclaimable', () => {
      write('.instar/run.log', 'log\n');
      const folder = path.join(archive, 'merged');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, PUTBACK_JOURNAL), '{"unreadable":');
      const deps = mkDeps();
      expect(deps.isClean(wt)).toBe(false);
      expect(deps.putBackJournalKept?.(wt)).toBe(true);
      const reaper = new AgentWorktreeReaper({ ...deps, isInUse: () => false, isClean: () => false, putBackJournalKept: () => true }, { enabled: true, dryRun: true });
      const info = deps.listWorktrees();
      const mine = info.ok ? info.worktrees.find((w) => w.path === wt) : undefined;
      expect(mine).toBeDefined();
      expect(reaper.evaluate(mine!).reason).toBe('putback-journal-kept');
    });

    it('a kept journal does not block a checkout holding only gate records', () => {
      const rec = '.instar/instar-dev-decisions/2026-12-08T06-00-00-000Z-x.json';
      write(rec, '{"r":1}');
      const folder = path.join(archive, 'merged');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, PUTBACK_JOURNAL), '{"unreadable":');
      expect(() => preserveGateRecords(wt, archive, readGit)).not.toThrow();
    });

    it('wiring: the real deps provide every put-back operation the reclaim child relies on', () => {
      const deps = mkDeps();
      for (const k of ['prepareRemoval', 'preparedRemovedState', 'recheckPrepared', 'restorePrepared', 'clearPrepared', 'recoverPutBacks', 'stateOverArchiveCap'] as const) {
        expect(typeof deps[k]).toBe('function');
      }
    });

    it('a tracked edit beside the state files → refused before anything is copied or removed', () => {
      write('.instar/run.log', 'log\n');
      write('src/index.ts', 'export const x = 1;\n');
      expect(() => preserveGateRecords(wt, archive, readGit)).toThrow(/not gate-records-only/);
      expect(fs.existsSync(path.join(wt, '.instar', 'run.log'))).toBe(true);
      expect(fs.existsSync(path.join(archive, 'merged'))).toBe(false);
    });
  });
});
