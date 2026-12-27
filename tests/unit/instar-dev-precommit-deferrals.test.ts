// safe-git-allow: test file — execFileSync('git', ...) builds the
//   sandbox repo fixture (init, add). No production code path.
// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tests for the no-deferrals enforcement added to
 * scripts/instar-dev-precommit.js. The pre-commit hook scans the staged
 * spec for orphan deferral language and blocks the commit unless each instance
 * is linked to a tracked marker. A reference list for the shipped
 * MigrationPerEntryAction closed enum is distinguished from prose without
 * hiding Markdown containers that can carry real scope decisions.
 *
 * Spec: docs/specs/auto-updater-lifeline-coordination.md
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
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
    // Run the SANDBOX copy of the hook so that __dirname resolves under the
    // sandbox (which has stubs + a fresh git repo). Running HOOK_SCRIPT
    // directly makes __dirname point at the worktree's real scripts/ dir
    // and the hook checks the worktree's staged files — which is a different
    // git repo from the sandbox we're testing.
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

describe('instar-dev pre-commit — orphan deferrals enforcement', () => {
  let sandbox: string;
  let template: string;

  // One template sandbox (a tiny git repo with a copy of the hook), copied for each case.
  beforeAll(() => {
    template = fs.mkdtempSync(path.join(os.tmpdir(), 'deferrals-hook-template-'));
    execFileSync('git', ['init', '-q'], { cwd: template });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: template });
    execFileSync('git', ['config', 'user.name', 'test'], { cwd: template });
    fs.mkdirSync(path.join(template, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(template, 'docs', 'specs'), { recursive: true });
    fs.mkdirSync(path.join(template, 'upgrades', 'side-effects'), { recursive: true });
    fs.mkdirSync(path.join(template, '.instar', 'instar-dev-traces'), { recursive: true });
    fs.mkdirSync(path.join(template, 'src'), { recursive: true });
    fs.mkdirSync(path.join(template, 'skills', 'instar-dev', 'scripts'), { recursive: true });

    // Stub out the eli16 + promotion gate dependencies so we only exercise
    // the deferrals path. The eli16Path must be absolute and resolve under
    // the sandbox so the hook's "is-it-staged" check finds it.
    fs.writeFileSync(
      path.join(template, 'scripts', 'eli16-overview-check.mjs'),
      `import path from 'node:path';\n` +
      `export const MIN_ELI16_CHARS = 800;\n` +
      `export function checkEli16Overview(specPath) {\n` +
      `  const eli16Path = path.join(path.dirname(specPath), path.basename(specPath, '.md') + '.eli16.md');\n` +
      `  return { ok: true, eli16Path, charCount: 9999, minChars: 1 };\n` +
      `}\n`,
    );
    fs.writeFileSync(
      path.join(template, 'skills', 'instar-dev', 'scripts', 'verify-proposal-derived-runbook.mjs'),
      'export function verifyProposalDerivedRunbooks() { return { ok: true, reason: "no-proposal-derived-runbooks-or-all-verified" }; }\n',
    );

    // Copy the WHOLE scripts/lib dir so every one of the hook's pure lib imports
    // (classify-tier.mjs, convergence-recognition.mjs, operator-surface.mjs, …)
    // resolves in the sandbox. Copying the whole dir — rather than enumerating
    // each file — means a NEW lib import added to the hook can't silently break
    // this test with ERR_MODULE_NOT_FOUND.
    fs.cpSync(
      path.join(path.dirname(HOOK_SCRIPT), 'lib'),
      path.join(template, 'scripts', 'lib'),
      { recursive: true },
    );
    fs.copyFileSync(HOOK_SCRIPT, path.join(template, 'scripts', 'instar-dev-precommit.js'));
    const convergeScripts = path.join('skills', 'spec-converge', 'scripts');
    fs.mkdirSync(path.join(template, convergeScripts), { recursive: true });
    fs.copyFileSync(
      path.join(path.dirname(HOOK_SCRIPT), '..', convergeScripts, 'related-work-preflight.mjs'),
      path.join(template, convergeScripts, 'related-work-preflight.mjs'),
    );
    // audit-convergence-enforcement §2: the hook now imports these two sibling
    // scripts — copy them so the sandbox hook resolves its imports.
    fs.copyFileSync(path.join(path.dirname(HOOK_SCRIPT), 'write-audit-convergence.mjs'), path.join(template, 'scripts', 'write-audit-convergence.mjs'));
    fs.copyFileSync(path.join(path.dirname(HOOK_SCRIPT), 'audit-secret-patterns.mjs'), path.join(template, 'scripts', 'audit-secret-patterns.mjs'));
    fs.copyFileSync(path.join(path.dirname(HOOK_SCRIPT), 'standards-registry-article-core.mjs'), path.join(template, 'scripts', 'standards-registry-article-core.mjs'));
  });

  afterAll(() => {
    SafeFsExecutor.safeRmSync(template, { recursive: true, force: true, operation: 'tests/unit/instar-dev-precommit-deferrals.test.ts:template' });
  });

  beforeEach(() => {
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'deferrals-hook-'));
    fs.cpSync(template, sandbox, { recursive: true });
  });

  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(sandbox, { recursive: true, force: true, operation: 'tests/unit/instar-dev-precommit-deferrals.test.ts:cleanup' }); } catch { /* ignore */ }
  });

  function stageFixture(opts: {
    specFrontmatter: string;
    specBody: string;
    artifactBody?: string;
    /** Skip the auto-injected parent-principle (to exercise Step 7.6's missing-parent block). */
    omitParentPrinciple?: boolean;
  }): { specPath: string; artifactPath: string; tracePath: string } {
    const specRel = path.join('docs', 'specs', 'fixture.md');
    const eli16Rel = path.join('docs', 'specs', 'fixture.eli16.md');
    const artifactRel = path.join('upgrades', 'side-effects', 'fixture.md');
    const traceRel = path.join('.instar', 'instar-dev-traces', `${Date.now()}-fixture.json`);

    // Every fixture spec needs a parent-principle (pre-commit Step 7.6 /
    // Constitutional Traceability) so this test exercises the DEFERRALS path, not
    // the traceability block. The sandbox has no STANDARDS-REGISTRY.md, so Step
    // 7.6's article-resolution fails open — the line just needs to be present.
    const fm = (opts.omitParentPrinciple || /^\s*parent-principle\s*:/m.test(opts.specFrontmatter))
      ? opts.specFrontmatter
      : `${opts.specFrontmatter}\nparent-principle: "Structure beats Willpower"`;
    const evidence = {
      observedAt: '2026-11-24T22:00:00Z',
      paths: ['src/touched.ts'],
      keywords: ['fixture'],
      mergedLookbackHours: 48,
      sources: Object.fromEntries(
        ['open-projects', 'open-specs', 'open-prs', 'recently-merged-prs', 'project-registry'].map(source => [
          source,
          { coverage: 'checked', evidence: 'Sandbox fixture checked', locator: 'evidence:sandbox', matchCount: 0, matches: [] },
        ]),
      ),
    };
    const body = ['',
      opts.specBody,
      '',
      '## Related work',
      '',
      '```related-work-json',
      JSON.stringify(evidence),
      '```',
      '',
    ].join('\n');
    const overlapDigest = crypto.createHash('sha256').update(body).digest('hex');
    fs.writeFileSync(path.join(sandbox, specRel), `---\n${fm}\nrelated-work-review-sha256: ${overlapDigest}\n---\n${body}`);
    // ELI16 sibling — hook requires it to be staged with the spec.
    fs.writeFileSync(
      path.join(sandbox, eli16Rel),
      `# ELI16\n\n${'x'.repeat(400)}\n`,
    );

    const artifactBody = opts.artifactBody ??
      `# Side-effects review\n\n## Summary\n\n${'x'.repeat(400)}\n`;
    fs.writeFileSync(path.join(sandbox, artifactRel), artifactBody);

    const sha = crypto.createHash('sha256').update(artifactBody).digest('hex');

    // Add a benign staged file under src/ to satisfy the "in-scope" check.
    const srcRel = 'src/touched.ts';
    fs.writeFileSync(path.join(sandbox, srcRel), '// touched\n');

    fs.writeFileSync(
      path.join(sandbox, traceRel),
      JSON.stringify({
        phase: 'complete',
        slug: 'fixture',
        coveredFiles: [srcRel],
        artifactPath: artifactRel,
        artifactSha256: sha,
        specPath: specRel,
        createdAt: new Date().toISOString(),
      }, null, 2),
    );

    execFileSync('git', ['add', srcRel, specRel, eli16Rel, artifactRel], { cwd: sandbox });
    return { specPath: specRel, artifactPath: artifactRel, tracePath: traceRel };
  }

  it('passes when spec contains no deferral language', async () => {
    stageFixture({
      specFrontmatter: 'title: Clean spec\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody: 'Everything is in scope and ships in this PR. Done.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
  });

  // docs/specs/judgment-call-rating.md → Change 1, the Tier 2+ call site (after Step 5).
  it('a passing Tier 2+ record carries the judgment block, with the spec and the validated trace', async () => {
    const { specPath, artifactPath, tracePath } = stageFixture({
      specFrontmatter: 'title: Clean spec\nslug: fixture\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody: 'Everything is in scope and ships in this PR. Done.',
    });
    const reportRel = 'docs/specs/reports/fixture-convergence.md';
    fs.mkdirSync(path.join(sandbox, 'docs', 'specs', 'reports'), { recursive: true });
    fs.writeFileSync(path.join(sandbox, reportRel), '# Convergence report\n');
    execFileSync('git', ['add', reportRel], { cwd: sandbox });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
    const dir = path.join(sandbox, '.instar', 'instar-dev-decisions');
    const [file] = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    const entry = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    expect(entry.verdict).toBe('pass');
    expect('headCommit' in entry).toBe(true);
    const j = entry.judgment;
    expect(j.error).toBeUndefined();
    expect(j.tierReasoning).toBe('missing');
    expect(j.trace.path).toBe(tracePath);
    expect(j.traceDiffers).toBe(false);
    expect(j.artifact.path).toBe(artifactPath);
    expect(j.artifact.stagedHash).toBe(execFileSync('git', ['rev-parse', `:${artifactPath}`], { cwd: sandbox, encoding: 'utf8' }).trim());
    expect(j.spec.path).toBe(specPath);
    expect(j.spec.staged).toBe(true);
    expect(j.spec.stagedHash).toBe(execFileSync('git', ['rev-parse', `:${specPath}`], { cwd: sandbox, encoding: 'utf8' }).trim());
    expect(j.spec.convergenceReport).toEqual({ path: reportRel, stagedHash: execFileSync('git', ['rev-parse', `:${reportRel}`], { cwd: sandbox, encoding: 'utf8' }).trim() });
    expect(j.secondPassStatus).toBe('unknown');
    expect(j.perFileLines.map((l: { path: string }) => l.path)).toEqual(['src/touched.ts']);
  });

  it('Step 7.6 (Constitutional Traceability): blocks a spec with no parent-principle', async () => {
    stageFixture({
      specFrontmatter: 'title: Unanchored spec\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody: 'Everything is in scope and ships in this PR. Done.',
      omitParentPrinciple: true,
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/parent-principle|constitutional/i);
  });

  // ─── BACK-COMPAT REGRESSION GUARD (Step A — tier classifier) ──────────────
  // The named guard required by the spec's Testing section: an EXISTING-SHAPE
  // trace with NO `tier` field + an approved converged spec must pass EXACTLY
  // as before the tier classifier landed. The stageFixture() trace above writes
  // no `tier` field, so this is the canonical legacy shape; the gate must take
  // the full Tier-2 path (decideRequirementSet(null) → 'tier2-full') and the
  // additive Step-A change must NOT alter the outcome.
  it('BACK-COMPAT: a no-tier trace + approved converged spec passes the full Tier-2 path exactly as before', async () => {
    const { tracePath } = stageFixture({
      specFrontmatter: 'title: Legacy spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody: 'A normal, fully-in-scope change. No deferrals, no tier field.',
    });
    // Sanity-check the fixture really is the legacy shape (no tier declaration).
    const trace = JSON.parse(fs.readFileSync(path.join(sandbox, tracePath), 'utf-8'));
    expect(trace).not.toHaveProperty('tier');

    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
    // The pass message is the unchanged full-Tier-2 OK line (NOT the Tier-1 line).
    expect(result.stderr).toMatch(/OK — trace/);
    expect(result.stderr).not.toMatch(/OK \(Tier 1\)/);
    // And the converged + approved spec was actually checked (proves the full path ran).
    expect(result.stderr).toMatch(/converged \+ approved/);
  });

  // The audit record must include riskFloor (the NUMBER), not just belowFloor,
  // so the decision record is self-contained for later review (convergence
  // Finding — audit field). The no-tier legacy fixture above touches only a
  // benign src/touched.ts, so riskFloor is 1. Post-task-#80 the record is a
  // per-entry file under .instar/instar-dev-decisions/ (one file per decision
  // — parallel PRs can no longer conflict on a shared JSONL tail).
  it('AUDIT: a commit writes one well-formed decision entry file including riskFloor (number)', async () => {
    stageFixture({
      specFrontmatter: 'title: Audit spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody: 'A normal change for audit-line shape verification.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);

    const auditDir = path.join(sandbox, '.instar', 'instar-dev-decisions');
    expect(fs.existsSync(auditDir)).toBe(true);
    const entryFiles = fs.readdirSync(auditDir).filter(f => f.endsWith('.json'));
    expect(entryFiles.length).toBe(1);
    const entry = JSON.parse(fs.readFileSync(path.join(auditDir, entryFiles[0]), 'utf-8'));
    expect(entry).toHaveProperty('riskFloor');
    expect(typeof entry.riskFloor).toBe('number');
    expect(entry.riskFloor).toBe(1); // benign src/touched.ts → no risk signals
    expect(entry).toHaveProperty('belowFloor');
    expect(entry.belowFloor).toBe(false); // no declared tier → never below floor
    expect(entry).toHaveProperty('suggestedTier');
    expect(Array.isArray(entry.riskFloorReasons)).toBe(true);
  });

  it('blocks when spec contains orphan "out of scope today"', async () => {
    stageFixture({
      specFrontmatter: 'title: Bad spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody: 'This is the plan. The other fix is out of scope today.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/orphan deferral/i);
    expect(result.stderr).toMatch(/out of scope today/i);
  });

  it('blocks on "deferred" without tracked marker', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody: 'The runtime instrumentation is deferred for v2.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/deferred/i);
  });

  it('does not treat an inline-code enum value as a deferral', async () => {
    stageFixture({
      specFrontmatter: 'title: Enum spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody:
        'Telemetry records one of `migrated`, `deferred-in-flight`, or `failed`. ' +
        'The implementation of every state ships here.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
  });

  it('the reported bare out-of-scope heading already passes because it matches no configured phrase', async () => {
    stageFixture({
      specFrontmatter: 'title: Heading spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody:
        'All implementation described by this spec ships here.\n\n' +
        '## §8 — Out of scope (deliberate)\n\n' +
        'This section defines the product boundary without parking unfinished work.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
  });

  it('still blocks authorial prose beside an ignored inline-code value', async () => {
    stageFixture({
      specFrontmatter: 'title: Mixed spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody:
        'The `deferred-in-flight` value is part of telemetry. Runtime wiring is deferred for v2.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/deferred/i);
  });

  it('passes when a spec only names the standard "Deferral = Deletion" by its title', async () => {
    stageFixture({
      specFrontmatter: 'title: Titled spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody: 'This follows Deferral = Deletion (every note is stored at once). All of it ships here.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.stderr).not.toMatch(/orphan deferral/i);
    expect(result.status).toBe(0);
  });

  it('beside the title of the standard a real deferral is still blocked, and only that one is named', async () => {
    stageFixture({
      specFrontmatter: 'title: Titled spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody: 'This follows Deferral = Deletion. Runtime wiring is deferred for v2.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('"deferred"');
    expect(result.stderr).not.toContain('"Deferral"');
  });

  it.each([
    ['heading', '## Runtime is deferred for v2'],
    ['blockquote callout', '> [!NOTE]\n> Runtime is deferred for v2.'],
    ['indented list continuation', '- Runtime disposition:\n    deferred for v2'],
    ['standalone inline-code word', 'Status: `deferred`'],
    ['escaped literal backticks', 'Status: \\`deferred\\`'],
    ['lone known enum value', 'Status: `deferred-in-flight`.'],
    ['unknown multi-segment identifier', 'Disposition: `follow-up-required-now`.'],
    ['three-backtick fenced value', '```\ndeferred-in-flight\n```'],
    ['four-backtick fenced value', '````\ndeferred-in-flight\n````'],
    ['fenced enum list', '```\n`migrated` and `deferred-in-flight`\n```'],
    ['blockquoted fenced enum list', '> ~~~\n> `migrated` and `deferred-in-flight`\n> ~~~'],
    ['list-nested fenced enum list', '- ~~~\n  `migrated` and `deferred-in-flight`\n  ~~~'],
  ])('still blocks a real deferral in a %s', async (_label, specBody) => {
    stageFixture({
      specFrontmatter: 'title: Refusal spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody,
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/deferred/i);
  });

  it('does not exempt the same known enum token when it is ordinary prose', async () => {
    stageFixture({
      specFrontmatter: 'title: Prose spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody: 'Runtime is deferred-in-flight.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/deferred/i);
  });

  it('allows "deferred" when followed by a tracked-marker comment within 200 chars', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody:
        'The Remediator absorption is deferred until Tier-3 lands. ' +
        '<!-- tracked: topic-3079-v3-remediator -->',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
  });

  it('frontmatter "deferrals-tracked" is NO LONGER a wave-through (reviewer 2026-05-22 — loophole closed)', async () => {
    // Pre-fix: frontmatter `deferrals-tracked:` short-circuited the entire
    // body scan. A future author could write `deferrals-tracked: see below`
    // and ship orphan deferrals undetected. Post-fix: every body hit must
    // have its own inline tracker marker, regardless of frontmatter fields.
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md\ndeferrals-tracked: see below',
      specBody:
        'Everything in scope. The runtime instrumentation is deferred until Tier-3 lands.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/deferred/i);
  });

  it('allows each body deferral that has its own inline tracker marker within 200 chars', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody:
        'Everything in scope. The runtime instrumentation is deferred until Tier-3 lands. <!-- tracked: topic-3079-v3-remediator --> ' +
        'A second follow-up exists. <!-- tracked: topic-3079-v3-remediator -->',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
  });

  it('honors INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS=1 override and logs the override', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody: 'This bit is out of scope today.',
    });
    const env = { ...process.env, INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS: '1' };
    const result = await runHook(env, sandbox);
    expect(result.status).toBe(0);

    const logPath = path.join(sandbox, '.instar', 'instar-dev-traces', 'orphan-deferral-overrides.jsonl');
    expect(fs.existsSync(logPath)).toBe(true);
    const log = fs.readFileSync(logPath, 'utf-8');
    expect(log).toMatch(/out of scope today/);
  });

  it('catches "not in this PR"', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody: 'The full architecture work is NOT in this PR.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/not in this pr/i);
  });

  it('catches "preemptive fix" without tracker', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: x.md',
      specBody: 'The preemptive fix lives elsewhere.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/preemptive fix/i);
  });

  it('does NOT false-alarm on "no deferrals" / "non-deferred" phrasing', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody:
        'This PR ships with no deferrals. All work is non-deferred and complete.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).toBe(0);
  });

  it('blocks plural "deferrals" without tracker (reviewer broadening)', async () => {
    stageFixture({
      specFrontmatter: 'title: spec\napproved: true\nreview-convergence: tactical\neli16-overview: fixture.eli16.md',
      specBody:
        'Several deferrals exist in this scope.',
    });
    const result = await runHook(process.env, sandbox);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/deferrals/i);
  });
});
