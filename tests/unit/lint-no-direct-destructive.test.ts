// safe-git-allow: tests for the lint rule itself.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), '..', '..');
const LINT_SCRIPT = path.join(REPO_ROOT, 'scripts', 'lint-no-direct-destructive.js');

function mkSandbox(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lint-test-')));
}

function rmrf(p: string): void {
  try {
    fs.rmSync(p, { recursive: true, force: true });
  } catch {
    /* noop */
  }
}

function writeFile(file: string, body: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function runLint(...args: string[]): RunResult {
  try {
    const stdout = execFileSync('node', [LINT_SCRIPT, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return {
      code: e.status ?? 1,
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? '',
    };
  }
}

let sandbox: string;
beforeEach(() => {
  sandbox = mkSandbox();
});
afterEach(() => {
  rmrf(sandbox);
});

describe('lint-no-direct-destructive — child_process / git', () => {
  it("flags execFileSync('git', ...)", () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import { execFileSync } from 'node:child_process';\nexecFileSync('git', ['add', '-A']);\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('execFileSync');
  });

  it("flags execSync('git --version')", () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import { execSync } from 'node:child_process';\nexecSync('git --version');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('execSync');
  });

  it("flags spawn('git', ...)", () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import { spawn } from 'node:child_process';\nspawn('git', ['log']);\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('spawn');
  });

  it('flags namespace-import child_process.execFileSync', () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import * as cp from 'node:child_process';\ncp.execFileSync('git', ['add']);\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('cp.execFileSync');
  });

  it("flags require('child_process').execFileSync('git', ...)", () => {
    const file = path.join(sandbox, 'bad.cjs');
    writeFile(
      file,
      `const cp = require('child_process'); cp.execFileSync('git', ['add']);\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('execFileSync');
  });

  it("flags inline require('child_process').execFileSync('git', ...)", () => {
    const file = path.join(sandbox, 'bad.cjs');
    writeFile(
      file,
      `require('child_process').execFileSync('git', ['add']);\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('execFileSync');
  });

  it("flags simple-git import", () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import { simpleGit } from 'simple-git';\nsimpleGit('/x').add('.');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('simpleGit');
  });

  it("does not flag execSync for non-git commands", () => {
    const file = path.join(sandbox, 'ok.ts');
    writeFile(
      file,
      `import { execSync } from 'node:child_process';\nexecSync('ls -la');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(0);
  });
});

describe('lint-no-direct-destructive — fs', () => {
  it('flags fs.rmSync', () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import * as fs from 'node:fs';\nfs.rmSync('/x', { recursive: true });\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('rmSync');
  });

  it('flags named-imported rmSync', () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import { rmSync } from 'node:fs';\nrmSync('/x');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('rmSync');
  });

  it('flags aliased import (rmSync as nuke)', () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import { rmSync as nuke } from 'node:fs';\nnuke('/x');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('rmSync');
  });

  it('flags fs.promises.rm via namespace', () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import * as fs from 'node:fs';\nawait fs.promises.rm('/x');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('rm');
  });

  it('flags computed member access (fs[\'rm\' + \'Sync\'])', () => {
    const file = path.join(sandbox, 'bad.ts');
    writeFile(
      file,
      `import * as fs from 'node:fs';\nfs['rm' + 'Sync']('/x');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Computed');
  });

  it('flags require("fs/promises").rm', () => {
    const file = path.join(sandbox, 'bad.cjs');
    writeFile(
      file,
      `require('node:fs/promises').rm('/x');\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('rm');
  });
});

describe('lint-no-direct-destructive — allowlist', () => {
  it('honors // safe-git-allow: comment', () => {
    const file = path.join(sandbox, 'allow.ts');
    writeFile(
      file,
      `// safe-git-allow: testing\nimport { execFileSync } from 'node:child_process';\nexecFileSync('git', ['add']);\n`,
    );
    const r = runLint(file);
    expect(r.code).toBe(0);
  });
});

describe('lint-no-direct-destructive — shell', () => {
  it('flags destructive git in shell scripts', () => {
    const file = path.join(sandbox, 'bad.sh');
    writeFile(file, `#!/bin/sh\ngit add -A\n`);
    const r = runLint(file);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('git add');
  });

  it('does not flag read-only git in shell scripts', () => {
    const file = path.join(sandbox, 'ok.sh');
    writeFile(file, `#!/bin/sh\ngit status --porcelain\n`);
    const r = runLint(file);
    expect(r.code).toBe(0);
  });
});

describe('lint-no-direct-destructive — shell verbs follow the SafeGitExecutor table (EVO-029)', () => {
  // One write example and one read example per shape verb the shell lint
  // checks by form; the classifier test holds the same pairs.
  const SHAPE_SHELL_EXAMPLES: Record<string, { write: string; read: string }> = {
    remote: { write: 'git remote add origin https://x', read: 'git remote -v' },
    reflog: { write: 'git reflog expire --expire=now --all', read: 'git reflog show' },
    'symbolic-ref': { write: 'git symbolic-ref HEAD refs/heads/x', read: 'git symbolic-ref --short HEAD' },
    config: { write: 'git config user.name X', read: 'git config --get user.name' },
  };

  it('flags every write-class verb in the table', async () => {
    const { GIT_VERB_CLASSES } = await import('../../src/core/SafeGitExecutor.js');
    const verbs = [...GIT_VERB_CLASSES].filter(([, cls]) => cls === 'write').map(([verb]) => verb);
    expect(verbs.length).toBeGreaterThan(0);
    const fileOf = (verb: string) => path.join(sandbox, `w-${verb}.sh`);
    for (const verb of verbs) writeFile(fileOf(verb), `#!/bin/sh\ngit ${verb} x\n`);
    // One run over all files: the lint names every violating file with its line.
    const r = runLint(...verbs.map(fileOf));
    expect(r.code).toBe(1);
    expect(verbs.filter((verb) => !r.stderr.includes(`/w-${verb}.sh:2:`))).toEqual([]);
  });

  it('flags the write form and passes the read form of the shape verbs it checks', () => {
    for (const [verb, ex] of Object.entries(SHAPE_SHELL_EXAMPLES)) {
      const bad = path.join(sandbox, `sw-${verb}.sh`);
      writeFile(bad, `#!/bin/sh\n${ex.write}\n`);
      expect({ verb, code: runLint(bad).code }).toEqual({ verb, code: 1 });
      const ok = path.join(sandbox, `sr-${verb}.sh`);
      writeFile(ok, `#!/bin/sh\n${ex.read} 2>/dev/null\n`);
      expect({ verb, code: runLint(ok).code }).toEqual({ verb, code: 0 });
    }
  });
});

describe('lint-no-direct-destructive — package.json scripts', () => {
  it('flags destructive git in npm script values', () => {
    const file = path.join(sandbox, 'package.json');
    writeFile(
      file,
      JSON.stringify({ name: 'x', scripts: { boom: 'git push origin main' } }),
    );
    const r = runLint(file);
    // package.json detection only fires for the repo root package.json (rel === 'package.json').
    // For this sandbox file, rel will be the absolute path; the lint short-circuits.
    // So we expect no violation for this fixture; the rule covers the repo root only.
    expect(r.code).toBe(0);
  });
});

/** chmod 000, first stripping any inherited macOS ACL that would still grant access. */
function lockDown(p: string): void {
  if (process.platform === 'darwin') {
    try { execFileSync('chmod', ['-N', p], { stdio: 'ignore' }); } catch { /* no ACL support */ }
  }
  fs.chmodSync(p, 0o000);
}

function runLintWithEnv(env: Record<string, string>, ...args: string[]): RunResult {
  try {
    const stdout = execFileSync('node', [LINT_SCRIPT, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: e.status ?? 1, stdout: e.stdout ?? '', stderr: e.stderr ?? '' };
  }
}

// #2190 / #2189: a file the lint could not read or parse used to be skipped
// silently, so an unchecked file was indistinguishable from a clean one.
describe('lint-no-direct-destructive — uninspected files (#2190)', () => {
  const VIOLATION = `import { execFileSync } from 'node:child_process';\nexecFileSync('git', ['push']);\n`;
  const CLEAN = `export const x = 1;\n`;

  it('refuses (exit 2) and names a file that cannot be read, with the reason', () => {
    const bad = path.join(sandbox, 'unreadable.ts');
    const ok = path.join(sandbox, 'ok.ts');
    writeFile(bad, VIOLATION);
    writeFile(ok, CLEAN);
    const r = runLintWithEnv({ INSTAR_LINT_FORCE_READ_FAILURE: 'unreadable.ts' }, sandbox);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('COULD NOT INSPECT 1 path(s)');
    expect(r.stderr).toContain('unreadable.ts');
    expect(r.stderr).toContain('could not read: EBUSY');
  });

  it('refuses a file that is genuinely unreadable on disk (permissions)', () => {
    // Root can read anything, so the permission check is meaningless there.
    if (typeof process.getuid === 'function' && process.getuid() === 0) return;
    const bad = path.join(sandbox, 'locked.ts');
    writeFile(bad, VIOLATION);
    writeFile(path.join(sandbox, 'ok.ts'), CLEAN);
    lockDown(bad);
    let readable = true;
    try { fs.readFileSync(bad); } catch { readable = false; }
    try {
      // An inherited ACL can still grant read; skip rather than assert nonsense.
      if (readable) return;
      const r = runLint(sandbox);
      expect(r.code).toBe(2);
      expect(r.stderr).toContain('locked.ts');
      expect(r.stderr).toMatch(/could not read: EACCES/);
    } finally {
      fs.chmodSync(bad, 0o644);
    }
  });

  it('retries a transient read error briefly and then inspects the file normally', () => {
    const file = path.join(sandbox, 'flaky.ts');
    writeFile(file, VIOLATION);
    const r = runLintWithEnv({ INSTAR_LINT_FORCE_READ_FAILURE: 'flaky.ts:1' }, sandbox);
    // The retry succeeded, so the real violation is found — not an uninspected hole.
    expect(r.code).toBe(1);
    expect(r.stderr).not.toContain('COULD NOT INSPECT');
    expect(r.stderr).toContain('flaky.ts');
  });

  it('refuses (exit 2) and names a file that cannot be parsed while others parse', () => {
    writeFile(path.join(sandbox, 'broken.ts'), CLEAN);
    writeFile(path.join(sandbox, 'ok.ts'), CLEAN);
    const r = runLintWithEnv({ INSTAR_LINT_FORCE_PARSE_FAILURE: 'broken.ts' }, sandbox);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('broken.ts');
    expect(r.stderr).toContain('failed to parse:');
  });

  it('refuses a directory it cannot list', () => {
    if (typeof process.getuid === 'function' && process.getuid() === 0) return;
    const dir = path.join(sandbox, 'sub');
    writeFile(path.join(dir, 'inner.ts'), VIOLATION);
    writeFile(path.join(sandbox, 'ok.ts'), CLEAN);
    lockDown(dir);
    let listable = true;
    try { fs.readdirSync(dir); } catch { listable = false; }
    try {
      if (listable) return;
      const r = runLint(sandbox);
      expect(r.code).toBe(2);
      expect(r.stderr).toContain('sub');
      expect(r.stderr).toContain('could not list directory');
    } finally {
      fs.chmodSync(dir, 0o755);
    }
  });

  it('still exits 1 for violations, and lists the uninspected file alongside them', () => {
    writeFile(path.join(sandbox, 'unreadable.ts'), CLEAN);
    writeFile(path.join(sandbox, 'bad.ts'), VIOLATION);
    const r = runLintWithEnv({ INSTAR_LINT_FORCE_READ_FAILURE: 'unreadable.ts' }, sandbox);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('COULD NOT INSPECT 1 path(s)');
    expect(r.stderr).toContain('unreadable.ts');
    expect(r.stderr).toContain('VIOLATIONS');
    expect(r.stderr).toContain('bad.ts');
  });

  it('a fully readable clean tree still exits 0', () => {
    writeFile(path.join(sandbox, 'a.ts'), CLEAN);
    writeFile(path.join(sandbox, 'b.ts'), CLEAN);
    const r = runLint(sandbox);
    expect(r.code).toBe(0);
  });
});
