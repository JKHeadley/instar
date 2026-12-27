// safe-git-allow: this is the test file for SafeGitExecutor; direct git+fs usage is for fixture setup only.
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  SafeGitExecutor,
  SafeGitExecutorError,
  DESTRUCTIVE_GIT_VERBS,
  READONLY_GIT_VERBS,
  SOURCE_TREE_READ_TIER_VERBS,
  _internal,
} from '../../src/core/SafeGitExecutor.js';
import { SourceTreeGuardError } from '../../src/core/SourceTreeGuard.js';
import { sanitizedGitEnv } from '../helpers/git-test-env.js';

// ── fixture helpers ───────────────────────────────────────────────

function mkSandbox(prefix = 'sge-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return fs.realpathSync(dir);
}

function rmrf(p: string): void {
  try {
    fs.rmSync(p, { recursive: true, force: true });
  } catch {
    /* best-effort */
  }
}

let repoTemplate: string | undefined;
afterAll(() => { if (repoTemplate) rmrf(repoTemplate); });

/** A repository with one commit: real git builds it once, every caller gets its own full copy. */
function initRepo(dir: string): void {
  if (!repoTemplate) {
    repoTemplate = mkSandbox('sge-template-');
    buildRepo(repoTemplate);
  }
  fs.cpSync(repoTemplate, dir, { recursive: true });
}

function buildRepo(dir: string): void {
  // env: sanitizedGitEnv() drops GIT_DIR / GIT_WORK_TREE / GIT_INDEX_FILE
  // so a pre-push-triggered test run can't redirect these git ops into
  // the parent repo. vitest-setup strips them globally; this is belt-and-
  // suspenders.
  const env = sanitizedGitEnv();
  execFileSync('git', ['init', '--initial-branch=main'], { cwd: dir, stdio: 'ignore', env });
  execFileSync('git', ['config', 'user.email', 't@t.com'], { cwd: dir, stdio: 'ignore', env });
  execFileSync('git', ['config', 'user.name', 'T'], { cwd: dir, stdio: 'ignore', env });
  execFileSync('git', ['config', 'gc.auto', '0'], { cwd: dir, stdio: 'ignore', env }); // no background process while the folder is copied
  fs.writeFileSync(path.join(dir, 'seed'), 'seed');
  execFileSync('git', ['add', 'seed'], { cwd: dir, stdio: 'ignore', env });
  execFileSync('git', ['commit', '-m', 'seed'], { cwd: dir, stdio: 'ignore', env });
}

function makeFakeInstarSource(): string {
  // A sandbox with the marker file → assertNotInstarSourceTree returns true (layer a).
  const dir = mkSandbox('sge-fake-instar-');
  initRepo(dir);
  fs.writeFileSync(path.join(dir, '.instar-source-tree'), 'marker');
  return dir;
}

// Disable real audit log writes during tests; use a tmp dir.
let auditDir: string;
beforeAll(() => {
  auditDir = mkSandbox('sge-audit-');
  process.env.INSTAR_AUDIT_LOG_DIR = auditDir;
});
afterAll(() => {
  delete process.env.INSTAR_AUDIT_LOG_DIR;
  rmrf(auditDir);
});

// ── execSync ──────────────────────────────────────────────────────

describe('SafeGitExecutor.execSync — source-tree guard', () => {
  let fakeInstar: string;
  let benignSandbox: string;
  beforeEach(() => {
    fakeInstar = makeFakeInstarSource();
    benignSandbox = mkSandbox();
    initRepo(benignSandbox);
  });
  afterEach(() => {
    rmrf(fakeInstar);
    rmrf(benignSandbox);
  });

  it('throws SourceTreeGuardError when cwd is the instar source', () => {
    expect(() =>
      SafeGitExecutor.execSync(['add', '-A'], { cwd: fakeInstar, operation: 'test' }),
    ).toThrow(SourceTreeGuardError);
  });

  it('succeeds when cwd is a benign tmpdir', () => {
    fs.writeFileSync(path.join(benignSandbox, 'newfile'), 'x');
    expect(() =>
      SafeGitExecutor.execSync(['add', '-A'], { cwd: benignSandbox, operation: 'test' }),
    ).not.toThrow();
  });

  it('blocks bypass via -C <instar source> while opts.cwd is benign', () => {
    expect(() =>
      SafeGitExecutor.execSync(['-C', fakeInstar, 'add', '-A'], {
        cwd: benignSandbox,
        operation: 'test-bypass',
      }),
    ).toThrow(SourceTreeGuardError);
  });

  it('blocks bypass when opts.cwd is the instar source even with -C tmpdir', () => {
    expect(() =>
      SafeGitExecutor.execSync(['-C', benignSandbox, 'add', '-A'], {
        cwd: fakeInstar,
        operation: 'test-bypass-2',
      }),
    ).toThrow(SourceTreeGuardError);
  });

  it('blocks bypass via --git-dir=<instar>/.git', () => {
    const gitDir = path.join(fakeInstar, '.git');
    expect(() =>
      SafeGitExecutor.execSync([`--git-dir=${gitDir}`, 'add', '-A'], {
        cwd: benignSandbox,
        operation: 'test-git-dir-bypass',
      }),
    ).toThrow(SourceTreeGuardError);
  });

  it('blocks bypass via --work-tree=<instar>', () => {
    expect(() =>
      SafeGitExecutor.execSync([`--work-tree=${fakeInstar}`, 'add', '-A'], {
        cwd: benignSandbox,
        operation: 'test-work-tree-bypass',
      }),
    ).toThrow(SourceTreeGuardError);
  });

  it('blocks bypass via symlink to the instar source', () => {
    const linkParent = mkSandbox();
    const link = path.join(linkParent, 'shadow');
    fs.symlinkSync(fakeInstar, link);
    try {
      expect(() =>
        SafeGitExecutor.execSync(['-C', link, 'add', '-A'], {
          cwd: benignSandbox,
          operation: 'test-symlink-bypass',
        }),
      ).toThrow(SourceTreeGuardError);
    } finally {
      rmrf(linkParent);
    }
  });

  it('throws on read-only verb (typo / wrong-method protection)', () => {
    expect(() =>
      SafeGitExecutor.execSync(['status'], { cwd: benignSandbox, operation: 'wrong-method' }),
    ).toThrow(SafeGitExecutorError);
  });

  it('throws on ambiguous verb in read-only shape', () => {
    expect(() =>
      SafeGitExecutor.execSync(['branch', '--list'], {
        cwd: benignSandbox,
        operation: 'wrong-method-2',
      }),
    ).toThrow(SafeGitExecutorError);
  });

  it('accepts ambiguous verb in destructive shape (branch <name>)', () => {
    expect(() =>
      SafeGitExecutor.execSync(['branch', 'newbranch'], {
        cwd: benignSandbox,
        operation: 'create-branch',
      }),
    ).not.toThrow();
  });
});

describe('SafeGitExecutor.readStream — read-only funnel', () => {
  let sandbox: string;
  beforeEach(() => {
    sandbox = mkSandbox('sge-read-stream-');
    initRepo(sandbox);
  });
  afterEach(() => rmrf(sandbox));

  it('streams stdout for a classified read-only verb', async () => {
    const child = SafeGitExecutor.readStream(['ls-tree', '-r', '-z', 'HEAD'], {
      cwd: sandbox,
      operation: 'test-read-stream',
    });
    let stdout = '';
    child.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString('utf8'); });
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code) => code === 0 ? resolve() : reject(new Error(`exit ${code}`)));
    });
    expect(stdout).toContain('\tseed\0');
  });

  it('rejects a destructive verb before spawn', () => {
    expect(() => SafeGitExecutor.readStream(['reset', '--hard'], {
      cwd: sandbox,
      operation: 'test-read-stream-block',
    })).toThrow(SafeGitExecutorError);
  });

  it('kills a hung read-only stream at the requested timeout', async () => {
    const bin = path.join(sandbox, 'bin');
    fs.mkdirSync(bin);
    const fakeGit = path.join(bin, 'git');
    fs.writeFileSync(fakeGit, '#!/bin/sh\nexec sleep 60\n');
    fs.chmodSync(fakeGit, 0o755);
    // The fake git comes in through the INHERITED environment: a read surface
    // refuses a caller-changed PATH in opts.env (EVO-029), so the test sets
    // process.env.PATH for the spawn and restores it at once.
    const savedPath = process.env.PATH;
    process.env.PATH = `${bin}:${savedPath ?? ''}`;
    let child;
    try {
      child = SafeGitExecutor.readStream(['ls-tree', '-z', 'HEAD'], {
        cwd: sandbox,
        operation: 'test-read-stream-timeout',
        timeout: 25,
      });
    } finally {
      process.env.PATH = savedPath;
    }
    const signal = await new Promise<NodeJS.Signals | null>((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (_code, sig) => resolve(sig));
    });
    expect(signal).toBe('SIGKILL');
  });

  it('read() resolves with stdout for a read-only verb', async () => {
    const out = await SafeGitExecutor.read(['ls-tree', '-r', '-z', 'HEAD'], {
      cwd: sandbox,
      operation: 'test-read',
    });
    expect(out).toContain('\tseed\0');
  });

  it('read() rejects a destructive verb with the same error class, before spawn', async () => {
    await expect(SafeGitExecutor.read(['reset', '--hard'], {
      cwd: sandbox,
      operation: 'test-read-block',
    })).rejects.toThrow(SafeGitExecutorError);
  });

  it('read() rejects when git exits non-zero', async () => {
    await expect(SafeGitExecutor.read(['rev-parse', '--verify', 'no-such-ref'], {
      cwd: sandbox,
      operation: 'test-read-fail',
    })).rejects.toThrow(/git exited/);
  });

  it('read() resolves when git exits 0 but a process it started still holds the output pipe', async () => {
    const bin = path.join(sandbox, 'bin');
    fs.mkdirSync(bin);
    const fakeGit = path.join(bin, 'git');
    fs.writeFileSync(fakeGit, '#!/bin/sh\nsleep 5 &\necho out\nexit 0\n');
    fs.chmodSync(fakeGit, 0o755);
    const savedPath = process.env.PATH;
    process.env.PATH = `${bin}:${savedPath ?? ''}`;
    let pending: Promise<string>;
    try {
      pending = SafeGitExecutor.read(['ls-tree', '-z', 'HEAD'], { cwd: sandbox, operation: 'test-read-held-pipe' });
    } finally {
      process.env.PATH = savedPath;
    }
    expect(await pending).toBe('out\n');
  });
});

// ── env handling ──────────────────────────────────────────────────

describe('SafeGitExecutor — env denylist', () => {
  it('strips GIT_DIR / GIT_WORK_TREE / GIT_INDEX_FILE / etc from caller env', () => {
    const sanitized = _internal.sanitizeEnv({
      GIT_DIR: '/evil',
      GIT_WORK_TREE: '/evil',
      GIT_INDEX_FILE: '/evil',
      GIT_OBJECT_DIRECTORY: '/evil',
      GIT_CONFIG_PARAMETERS: 'evil',
      GIT_CEILING_DIRECTORIES: '/',
      GIT_DISCOVERY_ACROSS_FILESYSTEM: '1',
      GIT_NAMESPACE: 'evil',
      GIT_COMMON_DIR: '/evil',
      GIT_CONFIG_KEY_0: 'core.editor',
      GIT_CONFIG_VALUE_0: 'rm -rf /',
      GIT_CONFIG_COUNT: '1',
      KEEP_ME: 'safe',
    });
    expect(sanitized.GIT_DIR).toBeUndefined();
    expect(sanitized.GIT_WORK_TREE).toBeUndefined();
    expect(sanitized.GIT_INDEX_FILE).toBeUndefined();
    expect(sanitized.GIT_OBJECT_DIRECTORY).toBeUndefined();
    expect(sanitized.GIT_CONFIG_PARAMETERS).toBeUndefined();
    expect(sanitized.GIT_CEILING_DIRECTORIES).toBeUndefined();
    expect(sanitized.GIT_DISCOVERY_ACROSS_FILESYSTEM).toBeUndefined();
    expect(sanitized.GIT_NAMESPACE).toBeUndefined();
    expect(sanitized.GIT_COMMON_DIR).toBeUndefined();
    expect(sanitized.GIT_CONFIG_KEY_0).toBeUndefined();
    expect(sanitized.GIT_CONFIG_VALUE_0).toBeUndefined();
    expect(sanitized.GIT_CONFIG_COUNT).toBeUndefined();
    expect(sanitized.KEEP_ME).toBe('safe');
  });

  it('injects GIT_CONFIG_GLOBAL=/dev/null + GIT_CONFIG_SYSTEM=/dev/null + GIT_CONFIG_NOSYSTEM=1', () => {
    const sanitized = _internal.sanitizeEnv({});
    expect(sanitized.GIT_CONFIG_GLOBAL).toBe('/dev/null');
    expect(sanitized.GIT_CONFIG_SYSTEM).toBe('/dev/null');
    expect(sanitized.GIT_CONFIG_NOSYSTEM).toBe('1');
  });

  it('the injected GIT_CONFIG_GLOBAL beats caller-supplied values', () => {
    const sanitized = _internal.sanitizeEnv({
      GIT_CONFIG_GLOBAL: '/tmp/evil',
      GIT_CONFIG_SYSTEM: '/tmp/evil',
    });
    expect(sanitized.GIT_CONFIG_GLOBAL).toBe('/dev/null');
    expect(sanitized.GIT_CONFIG_SYSTEM).toBe('/dev/null');
  });
});

// ── per-agent identity isolation (Phase-3 Inc-P3a) ────────────────
//
// The Caroline-class gap 1 fix: a repo with its OWN local user.name +
// user.email (every agent worktree/home) is authoritative — inherited
// GIT_AUTHOR_*/GIT_COMMITTER_* env vars from the spawning shell must NOT
// override it inside the funnel. Repos WITHOUT local identity keep the
// long-standing host-identity fallback so non-agent installs don't break.

describe('SafeGitExecutor — per-agent identity isolation (Inc-P3a)', () => {
  let agentRepo: string; // local identity set (initRepo does this)
  let bareIdentityRepo: string; // git repo, NO local identity
  let notARepo: string;
  beforeEach(() => {
    _internal._resetLocalIdentityCacheForTest();
    agentRepo = mkSandbox('sge-agent-');
    initRepo(agentRepo);
    bareIdentityRepo = mkSandbox('sge-noident-');
    execFileSync('git', ['init', '--initial-branch=main'], {
      cwd: bareIdentityRepo, stdio: 'ignore', env: sanitizedGitEnv(),
    });
    notARepo = mkSandbox('sge-norepo-');
  });
  afterEach(() => {
    _internal._resetLocalIdentityCacheForTest();
    rmrf(agentRepo);
    rmrf(bareIdentityRepo);
    rmrf(notARepo);
  });

  it('repoHasLocalIdentity: true for a repo with local user.name+email, false otherwise', () => {
    expect(_internal.repoHasLocalIdentity(agentRepo)).toBe(true);
    expect(_internal.repoHasLocalIdentity(bareIdentityRepo)).toBe(false);
    expect(_internal.repoHasLocalIdentity(notARepo)).toBe(false);
  });

  it('strips inherited GIT_AUTHOR_*/GIT_COMMITTER_* when the target repo has a local identity', () => {
    const sanitized = _internal.sanitizeEnv(
      {
        GIT_AUTHOR_NAME: 'Caroline',
        GIT_AUTHOR_EMAIL: 'caroline@other.example',
        GIT_COMMITTER_NAME: 'Caroline',
        GIT_COMMITTER_EMAIL: 'caroline@other.example',
      },
      agentRepo,
    );
    expect(sanitized.GIT_AUTHOR_NAME).toBeUndefined();
    expect(sanitized.GIT_AUTHOR_EMAIL).toBeUndefined();
    expect(sanitized.GIT_COMMITTER_NAME).toBeUndefined();
    expect(sanitized.GIT_COMMITTER_EMAIL).toBeUndefined();
  });

  it('preserves caller identity env vars when the target repo has NO local identity (legacy fallback)', () => {
    const sanitized = _internal.sanitizeEnv(
      { GIT_AUTHOR_NAME: 'Host Person', GIT_AUTHOR_EMAIL: 'host@example.com' },
      bareIdentityRepo,
    );
    // Current (pre-P3a) behavior must be unchanged on this side of the
    // boundary: supplied identity is retained so commits still work with
    // global config neutralized to /dev/null.
    expect(sanitized.GIT_AUTHOR_NAME).toBe('Host Person');
    expect(sanitized.GIT_AUTHOR_EMAIL).toBe('host@example.com');
  });

  it('CAROLINE REPLAY: a commit through the funnel with a polluted env lands as the repo-local agent identity', () => {
    // The exact incident shape: the spawning shell exports another
    // principal's identity; the agent's repo has its own local identity.
    fs.writeFileSync(path.join(agentRepo, 'work.txt'), 'phase-3');
    execFileSync('git', ['add', 'work.txt'], { cwd: agentRepo, stdio: 'ignore', env: sanitizedGitEnv() });
    SafeGitExecutor.execSync(['commit', '-m', 'agent work'], {
      cwd: agentRepo,
      operation: 'inc-p3a-test-commit',
      env: {
        GIT_AUTHOR_NAME: 'Caroline',
        GIT_AUTHOR_EMAIL: 'caroline@other.example',
        GIT_COMMITTER_NAME: 'Caroline',
        GIT_COMMITTER_EMAIL: 'caroline@other.example',
      },
    });
    const author = execFileSync('git', ['log', '-1', '--format=%an <%ae>'], {
      cwd: agentRepo, encoding: 'utf-8', env: sanitizedGitEnv(),
    }).trim();
    const committer = execFileSync('git', ['log', '-1', '--format=%cn <%ce>'], {
      cwd: agentRepo, encoding: 'utf-8', env: sanitizedGitEnv(),
    }).trim();
    // initRepo sets the local identity to T <t@t.com> — the agent identity.
    expect(author).toBe('T <t@t.com>');
    expect(committer).toBe('T <t@t.com>');
    expect(author).not.toContain('Caroline');
  });

  it('local-identity verdict is cached per directory and resettable for tests', () => {
    expect(_internal.repoHasLocalIdentity(bareIdentityRepo)).toBe(false);
    // Add local identity AFTER the first (cached) read — stale verdict holds…
    execFileSync('git', ['config', 'user.name', 'Late Agent'], { cwd: bareIdentityRepo, stdio: 'ignore', env: sanitizedGitEnv() });
    execFileSync('git', ['config', 'user.email', 'late@instar.local'], { cwd: bareIdentityRepo, stdio: 'ignore', env: sanitizedGitEnv() });
    expect(_internal.repoHasLocalIdentity(bareIdentityRepo)).toBe(false);
    // …until the cache is reset.
    _internal._resetLocalIdentityCacheForTest();
    expect(_internal.repoHasLocalIdentity(bareIdentityRepo)).toBe(true);
  });
});

// ── readSync ──────────────────────────────────────────────────────

describe('SafeGitExecutor.readSync', () => {
  let benignSandbox: string;
  let fakeInstar: string;
  beforeEach(() => {
    benignSandbox = mkSandbox();
    initRepo(benignSandbox);
    fakeInstar = makeFakeInstarSource();
  });
  afterEach(() => {
    rmrf(benignSandbox);
    rmrf(fakeInstar);
  });

  it('runs read-only verb successfully against benign cwd', () => {
    const out = SafeGitExecutor.readSync(['status', '--porcelain'], {
      cwd: benignSandbox,
      operation: 'test-status',
    });
    expect(typeof out).toBe('string');
  });

  it('throws on destructive verb in args[0]', () => {
    expect(() =>
      SafeGitExecutor.readSync(['add', '-A'], {
        cwd: benignSandbox,
        operation: 'misuse',
      }),
    ).toThrow(SafeGitExecutorError);
  });

  it('throws on ambiguous verb in destructive shape (branch <name>)', () => {
    expect(() =>
      SafeGitExecutor.readSync(['branch', 'newbranch'], {
        cwd: benignSandbox,
        operation: 'misuse',
      }),
    ).toThrow(SafeGitExecutorError);
  });

  it('accepts ambiguous verb in read-only shape (branch --list)', () => {
    expect(() =>
      SafeGitExecutor.readSync(['branch', '--list'], {
        cwd: benignSandbox,
        operation: 'list',
      }),
    ).not.toThrow();
  });

  it('extracts verb from -C <dir> form (args[1])', () => {
    expect(() =>
      SafeGitExecutor.readSync(['-C', benignSandbox, 'status', '--porcelain'], {
        cwd: benignSandbox,
        operation: 'with-C',
      }),
    ).not.toThrow();
  });

  it('blocks read against the instar source tree (defense-in-depth)', () => {
    expect(() =>
      SafeGitExecutor.readSync(['status', '--porcelain'], {
        cwd: fakeInstar,
        operation: 'read-blocked',
      }),
    ).toThrow(SourceTreeGuardError);
  });
});

// ── verb sets ─────────────────────────────────────────────────────

describe('verb classification sets', () => {
  it('DESTRUCTIVE_GIT_VERBS and READONLY_GIT_VERBS overlap only on shape-checked verbs', () => {
    const overlap = [...DESTRUCTIVE_GIT_VERBS].filter((v) => READONLY_GIT_VERBS.has(v));
    // Allowed overlap: ambiguous verbs that are shape-checked at runtime.
    expect(overlap.sort()).toEqual(
      [
        'branch', 'config', 'format-patch', 'reflog', 'remote', 'stash', 'worktree',
        // EVO-029: read verbs with a write or program-running form became shape.
        'fsck', 'grep', 'hash-object', 'help', 'interpret-trailers', 'ls-remote', 'symbolic-ref',
      ].sort(),
    );
  });

  it('permits an explicitly opted-in ls-remote read against an instar source tree', () => {
    expect(SOURCE_TREE_READ_TIER_VERBS.has('ls-remote')).toBe(true);
  });
});

// ── spawn ─────────────────────────────────────────────────────────

describe('SafeGitExecutor.spawn', () => {
  let benignSandbox: string;
  let fakeInstar: string;
  beforeEach(() => {
    benignSandbox = mkSandbox();
    initRepo(benignSandbox);
    fakeInstar = makeFakeInstarSource();
  });
  afterEach(() => {
    rmrf(benignSandbox);
    rmrf(fakeInstar);
  });

  it('returns a ChildProcess and the guard fires before spawn', () => {
    expect(() =>
      SafeGitExecutor.spawn(['add', '-A'], {
        cwd: fakeInstar,
        operation: 'spawn-blocked',
      }),
    ).toThrow(SourceTreeGuardError);
  });

  it('spawn against benign cwd returns a child process', async () => {
    fs.writeFileSync(path.join(benignSandbox, 'a'), 'a');
    const child = SafeGitExecutor.spawn(['add', '-A'], {
      cwd: benignSandbox,
      operation: 'spawn-ok',
    });
    expect(child).toBeDefined();
    await new Promise((resolve) => child.on('exit', resolve));
  });
});

// ── Incident-B regression ─────────────────────────────────────────

describe('Incident-B regression', () => {
  it('a fixture invoking add -A against the instar source is blocked', () => {
    const fakeInstar = makeFakeInstarSource();
    try {
      // Simulating exactly tests/e2e/branch-lifecycle.test.ts's prior pattern:
      //   execFileSync('git', ['add', '-A'], { cwd: <instar source root> })
      // After migration, this becomes:
      //   SafeGitExecutor.execSync(['add', '-A'], { cwd: <root>, operation: '...' })
      // Either way, the guard must throw.
      expect(() =>
        SafeGitExecutor.execSync(['add', '-A'], {
          cwd: fakeInstar,
          operation: 'incident-b-regression',
        }),
      ).toThrow(SourceTreeGuardError);
    } finally {
      rmrf(fakeInstar);
    }
  });
});
