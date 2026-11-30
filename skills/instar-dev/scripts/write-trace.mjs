#!/usr/bin/env node
/**
 * write-trace.mjs — emit an instar-dev trace file.
 *
 * Called by the /instar-dev skill at Phase 6 (commit-time) after the
 * side-effects artifact is complete. The pre-commit hook reads the trace
 * to verify the commit came through the skill.
 *
 * Usage:
 *   node skills/instar-dev/scripts/write-trace.mjs \
 *     --artifact upgrades/side-effects/<slug>.md \
 *     --files "src/a.ts,src/b.ts,tests/x.test.ts" \
 *     [--spec docs/specs/<slug>.md] \
 *     [--tier 1|2|3] \
 *     [--tier-reasoning "<one or two sentences; copied into the PUBLIC decision record>"] \
 *     [--eli16-path docs/specs/<slug>.eli16.md] \
 *     [--side-effects-path upgrades/side-effects/<slug>.md] \
 *     [--second-pass true|false|not-required] \
 *     [--reviewer-concurred true|false]
 *
 * The --spec argument records which spec (converged + approved) drove the
 * change. The pre-commit hook verifies the referenced spec has both
 * review-convergence and approved tags before allowing the commit.
 * Bootstrap commits (installing /instar-dev itself or /spec-converge itself)
 * may omit --spec; all other commits REQUIRE it.
 *
 * Tier declaration (Step A of the Tiered Development Process,
 * docs/specs/tier-classifier-and-tier1-path-spec.md): the agent DECLARES the
 * change's tier so the gate can enforce the chosen tier's requirement set.
 *   - --tier 1 → a Tier-1 (small / low-risk) change. The trace carries
 *     `tier: 1` + `eli16Path` + `sideEffectsPath` and NO `specPath` — a Tier-1
 *     commit needs an ELI16 + side-effects artifact + green tests/lint, but no
 *     pre-approved converged spec. `--spec` is therefore OPTIONAL when --tier 1.
 *   - --tier 2|3 (or omitted) → the existing full requirement set; `--spec`
 *     (a converged + approved spec) is required exactly as before.
 * No tier declaration → the gate defaults to Tier 2 (back-compatible).
 *
 * The trace is written to .instar/instar-dev-traces/<timestamp>-<slug>.json.
 * Trace files are gitignored (runtime state, not source).
 *
 * Exit codes:
 *   0 — trace written, prints its path to stdout
 *   1 — usage error or artifact missing
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {
    artifact: null, files: [], spec: null, secondPass: 'not-required', reviewerConcurred: null,
    // Tier declaration (Step A — Tiered Development Process). All OPTIONAL; when
    // omitted the gate defaults to Tier 2 (back-compatible). For --tier 1 the
    // trace carries tier + eli16Path + sideEffectsPath and no specPath.
    tier: null, tierReasoning: null, eli16Path: null, sideEffectsPath: null,
    // v3 toolchain enrichment (Failure-Learning Loop §4.1) — all OPTIONAL, caller-passed
    // literals (O(1), no discovery/git/parse at commit time). Omitted fields → omitted
    // from the toolchain block; a gather failure → omit, never block the commit.
    buildSkill: null, reviewSkills: null, convergenceReport: null, convergenceIterations: null,
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--artifact') out.artifact = args[++i];
    else if (a === '--files') out.files = args[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--spec') out.spec = args[++i];
    else if (a === '--tier') out.tier = parseInt(args[++i], 10);
    else if (a === '--tier-reasoning') out.tierReasoning = args[++i];
    else if (a === '--eli16-path') out.eli16Path = args[++i];
    else if (a === '--side-effects-path') out.sideEffectsPath = args[++i];
    else if (a === '--second-pass') out.secondPass = args[++i];
    else if (a === '--reviewer-concurred') out.reviewerConcurred = args[++i] === 'true';
    else if (a === '--build-skill') out.buildSkill = args[++i];
    else if (a === '--review-skills') out.reviewSkills = args[++i]; // "name:outcome[:iterations],..."
    else if (a === '--convergence-report') out.convergenceReport = args[++i];
    else if (a === '--convergence-iterations') out.convergenceIterations = parseInt(args[++i], 10);
    else {
      console.error(`Unknown arg: ${a}`);
      process.exit(1);
    }
  }
  if (!out.artifact) {
    console.error('Missing --artifact');
    process.exit(1);
  }
  if (out.files.length === 0) {
    console.error('Missing --files');
    process.exit(1);
  }
  if (out.tier != null && ![1, 2, 3].includes(out.tier)) {
    console.error(`Invalid --tier ${out.tier}: must be 1, 2, or 3`);
    process.exit(1);
  }
  // A Tier-1 trace must carry its own ELI16 + side-effects path (no converged
  // spec). The side-effects path defaults to the --artifact (the sha is computed
  // from that same file), but the ELI16 path is required and has no default.
  if (out.tier === 1) {
    if (!out.sideEffectsPath) out.sideEffectsPath = out.artifact;
    if (!out.eli16Path) {
      console.error('A Tier-1 trace requires --eli16-path (the request ELI16 overview).');
      process.exit(1);
    }
  }
  return out;
}

const {
  artifact, files, spec, tier, tierReasoning, eli16Path, sideEffectsPath,
  secondPass, reviewerConcurred, buildSkill, reviewSkills, convergenceReport, convergenceIterations,
} = parseArgs();

/**
 * Build the v3 `toolchain` block (Failure-Learning Loop §4.1). Toolchain fields
 * are CLAIMS until cheaply corroborated:
 *  - buildSkill.version is pinned to a content hash of the named skill's SKILL.md
 *    (server-derived, not caller-asserted) → verified:true. If the skill dir
 *    isn't found, the caller's name is recorded as claimed (verified:false).
 *  - convergence.verified is true only if the referenced report file exists.
 * Returns undefined when no toolchain inputs were supplied (→ `unknown` bucket).
 * Wrapped fail-open: any error → undefined, never blocks the commit.
 */
function buildToolchain() {
  try {
    if (!buildSkill && !reviewSkills && !convergenceReport) return undefined;
    const tc = {};
    if (buildSkill) {
      const skillMd = path.join(ROOT, 'skills', buildSkill, 'SKILL.md');
      if (fs.existsSync(skillMd)) {
        const ver = crypto.createHash('sha256').update(fs.readFileSync(skillMd)).digest('hex').slice(0, 12);
        tc.buildSkill = { name: buildSkill, version: ver, verified: true };
      } else {
        tc.buildSkill = { name: buildSkill, version: null, verified: false };
      }
    }
    if (reviewSkills) {
      tc.reviewSkills = reviewSkills.split(',').map((s) => s.trim()).filter(Boolean).map((entry) => {
        const [name, outcome, iterations] = entry.split(':');
        const r = { name, outcome: outcome || null, verified: false };
        if (iterations != null && iterations !== '') r.iterations = parseInt(iterations, 10);
        return r;
      });
    }
    if (convergenceReport) {
      const exists = fs.existsSync(path.resolve(ROOT, convergenceReport));
      tc.convergence = {
        reportPath: convergenceReport,
        iterations: Number.isFinite(convergenceIterations) ? convergenceIterations : null,
        verified: exists, // true only if the report artifact actually exists
      };
    }
    return tc;
  } catch {
    return undefined; // fail-open: never block a commit on enrichment
  }
}

/**
 * Verify the commit gate is actually INSTALLED before writing a trace that implies it ran.
 *
 * THE FAILURE THIS EXISTS TO CATCH. A worktree created with `git worktree add` and a
 * symlinked (or absent) node_modules has no husky shim, so `core.hooksPath` points at a
 * directory that does not exist. `git commit` then runs NO hook: it prints nothing and
 * succeeds. **A working gate and an uninstalled gate look identical on screen — silence.**
 * That is not hypothetical; it happened on 2026-07-27 and a whole change was committed
 * believing the gate had passed it, when the gate had never executed.
 *
 * The gate cannot report its own absence — an uninstalled hook cannot run to say it is
 * uninstalled. So the check belongs at the nearest chokepoint the agent DOES invoke by
 * hand, which is this script. Writing a trace is the step that asserts "this change came
 * through the skill", and that assertion is false if the gate cannot execute.
 *
 * SCOPE HONESTY: this is a SIGNAL, not an authority. It refuses to write the trace and
 * says why; it cannot block a commit, because the very condition it detects is the one
 * where no commit hook runs. Without a trace an in-scope commit is refused ANYWAY once the
 * hook IS installed — so the two layers compose rather than overlap. Its whole job is to
 * turn a silent absence into a loud one at the moment the agent would otherwise proceed.
 *
 * Set INSTAR_DEV_ALLOW_UNINSTALLED_GATE=1 to proceed anyway (a genuinely hookless
 * environment, e.g. a test harness). The override is recorded IN THE TRACE rather than
 * merely permitted, so a trace written without a live gate can never later be mistaken for
 * one the gate approved.
 */
function inspectGateInstallation() {
  const result = { installed: false, reason: '', hooksPath: null };
  let hooksPath;
  try {
    hooksPath = execFileSync('git', ['config', '--get', 'core.hooksPath'], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    hooksPath = '';
  }

  if (!hooksPath) {
    // No hooksPath set at all — git falls back to .git/hooks. Check there instead of
    // assuming absence: a repo may legitimately install the hook the classic way.
    let gitDir;
    try {
      gitDir = execFileSync('git', ['rev-parse', '--git-dir'], {
        cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      // NOT A GIT REPOSITORY AT ALL — the check does not apply.
      //
      // This is not a loophole, it is the check's actual scope. The hazard being guarded
      // is "a git repo whose commit hook will not run". Where there is no repo there is no
      // commit, so there is nothing to gate and nothing to be misled about. Test harnesses
      // that drive this script inside a bare temp directory land here.
      //
      // Deliberately NOT solved by making every such harness set the override env var:
      // that would push the burden onto whoever writes the next test remembering to do it,
      // which is the willpower-over-structure trade this whole change exists to remove.
      // It is also not a meaningful bypass — an agent cannot make the instar repo stop
      // being a git repository.
      return { installed: true, reason: '', hooksPath: null, notApplicable: true };
    }
    const classic = path.resolve(ROOT, gitDir, 'hooks', 'pre-commit');
    if (fs.existsSync(classic)) return { installed: true, reason: '', hooksPath: classic };
    return { ...result, reason: 'core.hooksPath is unset and .git/hooks/pre-commit does not exist' };
  }

  result.hooksPath = hooksPath;
  const resolved = path.resolve(ROOT, hooksPath);
  if (!fs.existsSync(resolved)) {
    return { ...result, reason: `core.hooksPath is "${hooksPath}" but that directory does not exist — husky is not installed in this worktree (run \`npm ci\` then \`npx husky\`)` };
  }
  const preCommit = path.join(resolved, 'pre-commit');
  if (!fs.existsSync(preCommit)) {
    return { ...result, reason: `core.hooksPath is "${hooksPath}" but it contains no pre-commit hook` };
  }
  return { installed: true, reason: '', hooksPath };
}

const gate = inspectGateInstallation();
const gateOverridden = process.env.INSTAR_DEV_ALLOW_UNINSTALLED_GATE === '1';
if (!gate.installed && !gateOverridden) {
  console.error('');
  console.error('  ╔════════════════════════════════════════════════════════════════════╗');
  console.error('  ║  REFUSING to write a trace — the commit gate is NOT installed      ║');
  console.error('  ╚════════════════════════════════════════════════════════════════════╝');
  console.error('');
  console.error(`  ${gate.reason}`);
  console.error('');
  console.error('  A trace asserts this change came through /instar-dev. With no hook');
  console.error('  installed, `git commit` runs NOTHING and succeeds silently — a passing');
  console.error('  gate and an absent gate look identical on screen. Writing the trace now');
  console.error('  would record an approval that was never given.');
  console.error('');
  console.error('  Fix it in this worktree:   npm ci && npx husky');
  console.error('  Then verify:               git config core.hooksPath && ls .husky/_');
  console.error('');
  console.error('  If this environment genuinely has no hooks (e.g. a test harness), set');
  console.error('  INSTAR_DEV_ALLOW_UNINSTALLED_GATE=1 — the override is recorded in the trace.');
  console.error('');
  process.exit(1);
}

const artifactPath = path.resolve(ROOT, artifact);
if (!fs.existsSync(artifactPath)) {
  console.error(`Artifact not found: ${artifact}`);
  process.exit(1);
}
const artifactContent = fs.readFileSync(artifactPath, 'utf8');
if (artifactContent.trim().length < 200) {
  console.error(`Artifact appears empty or stub (${artifactContent.trim().length} chars): ${artifact}`);
  process.exit(1);
}

const slug = path.basename(artifact, path.extname(artifact));
const timestamp = new Date().toISOString();
const traceId = crypto.randomBytes(4).toString('hex');
const traceDir = path.join(ROOT, '.instar', 'instar-dev-traces');
fs.mkdirSync(traceDir, { recursive: true });

const traceFile = path.join(traceDir, `${timestamp.replace(/[:.]/g, '-')}-${slug}-${traceId}.json`);
const toolchain = buildToolchain();
const isTier1 = tier === 1;

/**
 * Duplicate-build guard (docs/specs/duplicate-build-guard.md §3.4): fold the
 * build-start check's recorded verdict + disposition (the worktree stub at
 * .instar/dup-build-check.json, written by scripts/lib/duplicate-build-check.mjs
 * and/or the build-start PreToolUse gate) into the trace as the
 * `duplicateBuildCheck` field the precommit PRESENCE backstop looks for.
 * Fail-open: a missing/unreadable stub simply omits the field — the backstop
 * (not this writer) decides what that means for the commit.
 */
function readDuplicateBuildCheck() {
  try {
    const stubPath = path.join(ROOT, '.instar', 'dup-build-check.json');
    if (!fs.existsSync(stubPath)) return undefined;
    const stub = JSON.parse(fs.readFileSync(stubPath, 'utf8'));
    if (!stub || typeof stub.verdict !== 'string') return undefined;
    const d = stub.disposition && typeof stub.disposition === 'object' ? stub.disposition : {};
    return {
      verdict: stub.verdict,
      cause: stub.cause ?? null,
      ...(Array.isArray(stub.causes) ? { causes: stub.causes } : {}),
      decision: d.decision ?? null,
      reason: d.reason ?? null,
      acknowledgedEvidenceIds: Array.isArray(d.acknowledgedEvidenceIds) ? d.acknowledgedEvidenceIds : [],
      ...(stub.checkedAt ? { checkedAt: stub.checkedAt } : {}),
      ...(stub.specSlug ? { specSlug: stub.specSlug } : {}),
    };
  } catch {
    return undefined; // fail-open: never block trace-writing on the guard
  }
}
const duplicateBuildCheck = readDuplicateBuildCheck();

// Every tier prepares the same advisory. Reuse successful evidence for unchanged
// source; unavailable stays unknown and never prevents a trace being written.
let constitutionalReview;
try {
  const { prepareConstitutionReview, printConstitutionReview } = await import('./constitutional-review.mjs');
  constitutionalReview = await prepareConstitutionReview(ROOT, { specPath: spec, eli16Path, artifactPath: artifact });
  printConstitutionReview(constitutionalReview);
} catch {
  constitutionalReview = { status: 'unavailable', reason: 'advisory-helper-unavailable', checkedAt: new Date().toISOString() };
  console.error('[constitution advisory] helper unavailable; independent constitutional assessment is still needed. Work is not blocked.');
}

const trace = {
  version: toolchain ? 3 : 2, // v3 only when enriched; readers ignore unknown fields either way
  // Stable work-item identity. The pre-commit decision audit consumes this;
  // omitting it forced valid generated traces into the `unknown` bucket.
  slug,
  sessionId: process.env.INSTAR_SESSION_ID || process.env.CLAUDE_CODE_SESSION_ID || 'unknown',
  timestamp,
  artifactPath: artifact,
  artifactSha256: crypto.createHash('sha256').update(artifactContent).digest('hex'),
  // A Tier-1 trace carries NO specPath (it ships an ELI16 + side-effects instead
  // of a converged + approved spec). Tier 2+/no-tier keep the existing specPath.
  ...(isTier1 ? {} : { specPath: spec }),
  coveredFiles: files.sort(),
  phase: 'complete',
  // Tier declaration (Step A). Emitted only when the agent declared a tier so an
  // undeclared trace round-trips byte-identically to the pre-Step-A shape.
  ...(tier != null ? { tier } : {}),
  ...(tierReasoning != null ? { tierReasoning } : {}),
  ...(isTier1 ? { eli16Path, sideEffectsPath } : {}),
  secondPass,
  reviewerConcurred,
  constitutionalReview,
  ...(toolchain ? { toolchain } : {}),
  // Duplicate-build guard §3.4 — omitted when no stub exists so pre-guard
  // traces round-trip byte-identically.
  ...(duplicateBuildCheck ? { duplicateBuildCheck } : {}),
  // Recorded ONLY when the gate-installation check was overridden, so a trace written
  // without a live commit gate can never later be mistaken for one the gate approved.
  // Absent on every normal trace, so existing traces round-trip byte-identically.
  ...(gate.installed ? {} : { gateInstallationOverridden: true, gateInstallationReason: gate.reason }),
};

fs.writeFileSync(traceFile, JSON.stringify(trace, null, 2) + '\n');

// Stage the trace so it ships in the commit (the directory is gitignored).
// The merge floor admits a flagged PR only when the PR itself carries its
// concurring trace (local-verify-merge-authority, independent review), so an
// unstaged trace would make every reviewed flagged PR unmergeable. `git add -f`
// is additive (never touches the working tree); once tracked, later edits to
// the trace (class-closure-declare --to-trace) are picked up by `git add -A`.
try {
  execFileSync('git', ['add', '-f', '--', path.relative(ROOT, traceFile)], { cwd: ROOT, stdio: 'ignore' });
} catch {
  console.error(`write-trace: could not stage ${path.relative(ROOT, traceFile)}; run git add -f on it, or the merge floor will not see this review.`);
}

console.log(path.relative(ROOT, traceFile));
if (tierReasoning != null) {
  // docs/specs/judgment-call-rating.md: the reasoning is copied into the commit's decision record.
  console.error('note: the tier reasoning is copied into this commit\'s decision record, which is public once pushed.');
}
