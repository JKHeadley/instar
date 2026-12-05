// safe-git-allow: test file — execFileSync('git', ...) builds the sandbox repo
//   fixture (init, add). No production code path.
// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tests for the improved artifact-sha-mismatch error in
 * scripts/instar-dev-precommit.js. The old message ("artifact content has
 * changed (sha mismatch)") never told the author what sha to write, so an
 * agent — especially codex, which regenerates artifacts — would chase the hash
 * forever (regenerate → a volatile Date line changes → new sha → repeat). This
 * cost a real ~2h grind on 2026-05-30. The fix prints the EXACT computed sha
 * plus the freeze/re-stage/no-amend recipe, turning it into a copy-paste fix.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const HOOK_SCRIPT = path.join(REPO_ROOT, 'scripts', 'instar-dev-precommit.js');

interface RunResult { status: number | null; stdout: string; stderr: string; }

async function runHook(env: NodeJS.ProcessEnv, cwd: string): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const sandboxHook = path.join(cwd, 'scripts', 'instar-dev-precommit.js');
    const proc = spawn('node', [sandboxHook], { env, cwd });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', d => { stdout += d.toString(); });
    proc.stderr.on('data', d => { stderr += d.toString(); });
    proc.on('error', reject);
    proc.on('close', status => resolve({ status, stdout, stderr }));
    setTimeout(() => { proc.kill('SIGKILL'); reject(new Error('hook timeout')); }, 15_000);
  });
}

describe('instar-dev pre-commit — artifact sha-mismatch error message', () => {
  let sandbox: string;

  beforeEach(() => {
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'sha-error-hook-'));
    execFileSync('git', ['init', '-q'], { cwd: sandbox });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: sandbox });
    execFileSync('git', ['config', 'user.name', 'test'], { cwd: sandbox });
    fs.mkdirSync(path.join(sandbox, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(sandbox, 'docs', 'specs'), { recursive: true });
    fs.mkdirSync(path.join(sandbox, 'upgrades', 'side-effects'), { recursive: true });
    fs.mkdirSync(path.join(sandbox, '.instar', 'instar-dev-traces'), { recursive: true });
    fs.mkdirSync(path.join(sandbox, 'src'), { recursive: true });
    fs.mkdirSync(path.join(sandbox, 'skills', 'instar-dev', 'scripts'), { recursive: true });

    // Stub the eli16 + promotion deps (not reached on a sha failure, but the
    // hook imports them at module load).
    fs.writeFileSync(
      path.join(sandbox, 'scripts', 'eli16-overview-check.mjs'),
      `import path from 'node:path';\n` +
      `export const MIN_ELI16_CHARS = 800;\n` +
      `export function checkEli16Overview(specPath) {\n` +
      `  const eli16Path = path.join(path.dirname(specPath), path.basename(specPath, '.md') + '.eli16.md');\n` +
      `  return { ok: true, eli16Path, charCount: 9999, minChars: 1 };\n` +
      `}\n`,
    );
    fs.writeFileSync(
      path.join(sandbox, 'skills', 'instar-dev', 'scripts', 'verify-proposal-derived-runbook.mjs'),
      'export function verifyProposalDerivedRunbooks() { return { ok: true, reason: "ok" }; }\n',
    );
    // Copy the hook + its new pure tier classifier dependency into the sandbox.
    fs.mkdirSync(path.join(sandbox, 'scripts', 'lib'), { recursive: true });
    // Copy the whole scripts/lib dir so all of the hook's pure lib imports
    // (classify-tier.mjs, convergence-recognition.mjs, …) resolve in the sandbox.
    fs.cpSync(
      path.join(path.dirname(HOOK_SCRIPT), 'lib'),
      path.join(sandbox, 'scripts', 'lib'),
      { recursive: true },
    );
    fs.copyFileSync(HOOK_SCRIPT, path.join(sandbox, 'scripts', 'instar-dev-precommit.js'));
    // audit-convergence-enforcement §2: the hook now imports these two sibling
    // scripts — copy them so the sandbox hook resolves its imports.
    fs.copyFileSync(path.join(path.dirname(HOOK_SCRIPT), 'write-audit-convergence.mjs'), path.join(sandbox, 'scripts', 'write-audit-convergence.mjs'));
    fs.copyFileSync(path.join(path.dirname(HOOK_SCRIPT), 'audit-secret-patterns.mjs'), path.join(sandbox, 'scripts', 'audit-secret-patterns.mjs'));
    fs.copyFileSync(path.join(path.dirname(HOOK_SCRIPT), 'standards-registry-article-core.mjs'), path.join(sandbox, 'scripts', 'standards-registry-article-core.mjs'));
  });

  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(sandbox, { recursive: true, force: true, operation: 'tests/unit/instar-dev-precommit-sha-error.test.ts:cleanup' }); } catch { /* ignore */ }
  });

  /** Stage a valid bundle but with a deliberately WRONG artifactSha256 in the trace. */
  function stageWithBadSha(): { realSha: string } {
    const specRel = path.join('docs', 'specs', 'fixture.md');
    const eli16Rel = path.join('docs', 'specs', 'fixture.eli16.md');
    const artifactRel = path.join('upgrades', 'side-effects', 'fixture.md');
    const srcRel = 'src/touched.ts';
    const traceRel = path.join('.instar', 'instar-dev-traces', `${Date.now()}-fixture.json`);

    const artifactBody = `# Side-effects review\n\n## Summary\n\n${'x'.repeat(400)}\n`;
    const realSha = crypto.createHash('sha256').update(artifactBody).digest('hex');

    fs.writeFileSync(path.join(sandbox, specRel), `---\ntitle: Fixture\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md\n---\n\nbody\n`);
    fs.writeFileSync(path.join(sandbox, eli16Rel), `# ELI16\n\n${'x'.repeat(400)}\n`);
    fs.writeFileSync(path.join(sandbox, artifactRel), artifactBody);
    fs.writeFileSync(path.join(sandbox, srcRel), '// touched\n');

    fs.writeFileSync(
      path.join(sandbox, traceRel),
      JSON.stringify({
        phase: 'complete',
        slug: 'fixture',
        coveredFiles: [srcRel],
        artifactPath: artifactRel,
        artifactSha256: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef', // WRONG
        specPath: specRel,
        createdAt: new Date().toISOString(),
      }, null, 2),
    );

    execFileSync('git', ['add', srcRel, specRel, eli16Rel, artifactRel], { cwd: sandbox });
    return { realSha };
  }

  it('blocks the commit and prints the EXACT computed sha + freeze recipe', async () => {
    const { realSha } = stageWithBadSha();
    const result = await runHook(process.env, sandbox);

    expect(result.status).not.toBe(0); // blocked
    const out = result.stderr + result.stdout;
    // The killer feature: the exact sha to write is in the message.
    expect(out).toContain(realSha);
    // And the self-service recipe.
    expect(out).toMatch(/re-stage/i);
    expect(out).toMatch(/do NOT amend/i);
    expect(out).toMatch(/sha mismatch/i);
  });

  // ── Paperwork warn mode (scripts/lib/paperwork-mode.mjs) ───────────────
  // One switch, off by default, that turns the trace / artifact / Tier-2 spec
  // stamp refusals into a warning plus an owed record in
  // $HOME/.instar/paperwork-owed.jsonl. Engineering refusals stay refusals.

  function paperworkEnv(home: string, mode: 'warn' | 'off'): NodeJS.ProcessEnv {
    return { ...process.env, HOME: home, INSTAR_PAPERWORK_MODE: mode === 'warn' ? 'warn' : '' };
  }
  function owedLines(home: string): Array<Record<string, unknown>> {
    const file = path.join(home, '.instar', 'paperwork-owed.jsonl');
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  }
  // Inside the sandbox so afterEach removes it; never staged.
  function tmpHome(): string {
    return fs.mkdtempSync(path.join(sandbox, '.paperwork-home-'));
  }
  function stageSrcWithoutTrace(): void {
    fs.writeFileSync(path.join(sandbox, 'src', 'touched.ts'), '// touched\n');
    execFileSync('git', ['add', 'src/touched.ts'], { cwd: sandbox });
  }

  it('paperwork switch OFF: a missing trace still blocks, and nothing is recorded', async () => {
    const home = tmpHome();
    stageSrcWithoutTrace();
    const result = await runHook(paperworkEnv(home, 'off'), sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toContain('No fresh trace found');
    expect(result.stderr + result.stdout).not.toContain('paperwork owed (warn mode)');
    expect(owedLines(home)).toEqual([]);
  });

  it('paperwork warn mode: a missing trace passes with a warning and one owed record', async () => {
    const home = tmpHome();
    stageSrcWithoutTrace();
    const result = await runHook(paperworkEnv(home, 'warn'), sandbox);
    const out = result.stderr + result.stdout;
    expect(result.status).toBe(0);
    expect(out).toContain('paperwork mode: warn (owed items recorded in ~/.instar/paperwork-owed.jsonl)');
    expect(out).toContain('⚠️ paperwork owed (warn mode): instar-dev-trace');
    const owed = owedLines(home);
    expect(owed).toHaveLength(1);
    expect(owed[0]).toMatchObject({ hook: 'pre-commit', check: 'instar-dev-trace' });
    expect(String(owed[0].message)).toContain('No fresh trace found');
    expect(typeof owed[0].ts).toBe('string');
  });

  it('paperwork warn mode: a sha mismatch and the spec stamps are owed, not refused', async () => {
    // The Tier-2 spec checks import the related-work preflight; give the sandbox the real one.
    const rw = path.join('skills', 'spec-converge', 'scripts', 'related-work-preflight.mjs');
    fs.mkdirSync(path.join(sandbox, path.dirname(rw)), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, rw), path.join(sandbox, rw));
    const home = tmpHome();
    stageWithBadSha();
    const result = await runHook(paperworkEnv(home, 'warn'), sandbox);
    expect(result.status).toBe(0);
    const checks = owedLines(home).map((r) => r.check);
    expect(checks).toContain('instar-dev-trace');
    expect(checks).toContain('tier2-spec-stamp');
  });

  // Group-review repair (5 Dec 2026): with no trace there is no trace spec, so the
  // untracked later-work marker check scans every readable staged spec instead.
  function stageSpecText(body: string): void {
    fs.writeFileSync(path.join(sandbox, 'docs', 'specs', 'later-work.md'), `---\ntitle: Later work\n---\n\n${body}\n`);
    execFileSync('git', ['add', 'docs/specs/later-work.md'], { cwd: sandbox });
  }

  it('paperwork warn mode still refuses an untracked later-work marker in a staged spec when the trace is missing', async () => {
    const home = tmpHome();
    stageSrcWithoutTrace();
    stageSpecText('The retry handling is deferred to a later change.');
    const result = await runHook(paperworkEnv(home, 'warn'), sandbox);
    const out = result.stderr + result.stdout;
    expect(result.status).not.toBe(0);
    expect(out).toContain('Spec docs/specs/later-work.md contains 1 orphan deferral mention(s)');
  });

  it('paperwork warn mode passes a staged spec whose later-work marker is tracked when the trace is missing', async () => {
    const home = tmpHome();
    stageSrcWithoutTrace();
    stageSpecText('The retry handling is deferred to a later change. <!-- tracked: CMT-2781 -->');
    const result = await runHook(paperworkEnv(home, 'warn'), sandbox);
    expect(result.status).toBe(0);
    expect(result.stderr + result.stdout).toContain('OK (paperwork warn mode)');
  });

  it('paperwork warn mode does NOT relax the secret scan (an engineering/safety check)', async () => {
    const home = tmpHome();
    stageSrcWithoutTrace();
    fs.mkdirSync(path.join(sandbox, 'docs', 'audits'), { recursive: true });
    // Built at runtime so this test file itself carries no key-shaped literal.
    const fakeKey = 'AKIA' + 'ABCDEFGHIJKLMNOP';
    fs.writeFileSync(path.join(sandbox, 'docs', 'audits', 'leaky.md'), `# Audit\n\nkey: ${fakeKey}\n`);
    execFileSync('git', ['add', 'docs/audits/leaky.md'], { cwd: sandbox });
    const result = await runHook(paperworkEnv(home, 'warn'), sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toContain('credential material');
  });
});
