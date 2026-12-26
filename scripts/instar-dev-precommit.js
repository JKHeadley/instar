#!/usr/bin/env node
// Governed by (docs/STANDARDS-REGISTRY.md cites this file as enforcement of):
//   *Tiered Development*
//   *Constitutional Traceability — No Unconstitutional Work*
//   *Capacity Safety — No Unbounded Self-Action*
//   *Iterative Audit to Convergence*
//   *Operator-Surface Quality*

/**
 * instar-dev-precommit.js — pre-commit gate enforcing /instar-dev skill usage.
 *
 * Runs in the instar repo's .husky/pre-commit. For any commit that touches
 * behavior (src/, scripts/, .husky/, or skills/), this gate requires:
 *
 *   1. A fresh trace file exists in .instar/instar-dev-traces/ (< 60 min old).
 *   2. The trace's coveredFiles is a superset of the staged files in scope.
 *   3. The trace references an artifact file that exists.
 *   4. The artifact's content sha256 matches what the trace recorded.
 *   5. The artifact is longer than a stub (> 200 chars of real content).
 *
 * If the commit touches nothing in scope (pure docs, release notes,
 * gitignore tweaks, etc.), the gate passes through.
 *
 * Bypass is structurally discouraged. The standard `--no-verify` still
 * works (git itself owns that flag), but any such commit is visible in
 * git history and flagged by the post-push release analyzer.
 *
 * Exit codes:
 *   0 — pass
 *   1 — block
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkEli16Overview, MIN_ELI16_CHARS } from './eli16-overview-check.mjs';
import { verifyProposalDerivedRunbooks } from '../skills/instar-dev/scripts/verify-proposal-derived-runbook.mjs';
import { classifyTier, decideRequirementSet } from './lib/classify-tier.mjs';
import { recognizeConvergence } from './lib/convergence-recognition.mjs';
import { isOperatorSurfaceFile, artifactAddressesOperatorSurfaceQuality, isAuthorizationSurfaceFile, artifactAddressesAgentProposesApproves, operatorSurfaceRequiresRawInput } from './lib/operator-surface.mjs';
import { isUserFacingSurfaceFile, artifactAnswersDelight, defaultFileExists, defaultFileIdentity, secondPassReviewedScreenshots } from './lib/delight-the-user.mjs';
import { selfActionDeclarationVerdict } from './lib/self-action-detect.mjs';
import { isKnownInlineCodeEnumReference } from './lib/markdown-code-identifier.mjs';
import { validateAuditReport, parseFrontmatter, responseChangedFromBase } from './write-audit-convergence.mjs';
import { scanForSecrets } from './audit-secret-patterns.mjs';
import { checkOpenPrOverlap } from './lib/open-pr-overlap.mjs';
import { traceIsComplete, traceMissingCoverage, artifactSha256, MIN_ARTIFACT_CHARS as SHARED_MIN_ARTIFACT_CHARS } from './lib/instar-dev-trace.mjs';
import { buildJudgmentBlockSafe, gitIo, headCommitOf } from './lib/judgment-context.mjs';
import { isInstarDevInScope } from './lib/instar-dev-scope.mjs';
import { resolvePaperworkMode, paperworkModeBanner, owePaperwork } from './lib/paperwork-mode.mjs';

// Paperwork mode (scripts/lib/paperwork-mode.mjs). OFF by default. With
// INSTAR_PAPERWORK_MODE=warn (or ~/.instar/paperwork-mode containing "warn")
// the /instar-dev trace gate (trace freshness / coverage / artifact exists /
// sha / length, and the Tier-1 ELI16 + side-effects artifact) and the Tier-2
// spec stamps (spec present, converged, approved, related-work stamp, report
// backing, ELI16 overview, parent-principle) WARN and append an owed record
// instead of refusing. Every other refusal in this file is unchanged.
const PAPERWORK_WARN = resolvePaperworkMode() === 'warn';
if (PAPERWORK_WARN) console.error(paperworkModeBanner());
const paperworkOwed = [];

/**
 * A failed paperwork check. Refuse mode: exactly blockCommit (exits). Warn
 * mode: print + record, then RETURN so the caller can skip what depended on it.
 */
function paperworkBlock(check, files, reason) {
  if (!PAPERWORK_WARN) blockCommit(files, reason);
  owePaperwork({ hook: 'pre-commit', check, message: reason, cwd: ROOT, log: (line) => console.error(line) });
  if (!paperworkOwed.includes(check)) paperworkOwed.push(check);
}

// Report-Backed Converging Audit (docs/specs/CONVERGING-AUDIT-DEFAULT.md, Part B).
// The precommit reads NO config file and runs pre-compile, so it cannot import
// the TS config loader. The flag specReview.requireConvergenceReport is threaded
// in as an ENV VAR by the .husky/pre-commit hook, mirroring the existing in-file
// INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS pattern. When unset, the new report-backing
// branch never runs → byte-identical to today's precommit behavior.
const REQUIRE_CONVERGENCE_REPORT = process.env.INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT === '1';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const TRACES_DIR = path.join(ROOT, '.instar', 'instar-dev-traces');
// Legacy single-file audit log (frozen 2026-06-05 — read-only history).
// Every gated commit used to APPEND one line here; because the line rides the
// commit (the task-#62 fix), any two PRs in flight both modified this file's
// tail and conflicted at the merge point — a structural conflict generator at
// parallel-PR cadence (live hit: PR #824 went CI-green then failed merge on
// exactly this file). New entries are one-file-per-decision under
// DECISIONS_DIR instead: distinct filenames can never conflict.
// (The frozen legacy file remains at .instar/instar-dev-decisions.jsonl.)
const DECISIONS_DIR = path.join(ROOT, '.instar', 'instar-dev-decisions');

// Set by writeDecisionAudit; consumed by the process 'exit' handler that
// finalizes the entry's verdict. BOTH the declaration AND the handler
// registration live here, above the top-level audit call site — placed
// after it, the declaration TDZ-throws inside writeDecisionAudit's
// try/catch, and the handler registration is never even reached when
// blockCommit exits first (top-level statements run in source order).
let pendingAuditEntry = null;
// Set by writeDecisionAudit when its first write or stage fails, so a commit
// that would otherwise PASS is refused rather than landing with no record
// (docs/specs/judgment-call-rating.md → "Change 2"). Checked before the early
// return for a missing entry.
let decisionRecordFailure = null;
process.on('exit', (code) => {
  if (!pendingAuditEntry) {
    if (code === 0 && decisionRecordFailure) {
      refuseUnsavedRecord(decisionRecordFailure.entryPath, decisionRecordFailure.message);
    }
    return;
  }
  const { entryPath, entryData } = pendingAuditEntry;
  entryData.verdict = code === 0 ? 'pass' : 'blocked';
  let written = false;
  try {
    fs.writeFileSync(entryPath, JSON.stringify(entryData, null, 2) + '\n');
    written = true;
    execSync(`git add ${JSON.stringify(path.relative(ROOT, entryPath))}`, { cwd: ROOT });
  } catch (err) {
    // A blocked commit is already refused; its record stays best-effort.
    if (code !== 0) return;
    if (written) {
      // Only the stage failed: never leave a 'pass' record for a refused commit
      // where a later `git add -A` could pick it up.
      try {
        entryData.verdict = 'blocked';
        fs.writeFileSync(entryPath, JSON.stringify(entryData, null, 2) + '\n');
      } catch { /* best-effort: the commit is refused either way */ }
    }
    refuseUnsavedRecord(entryPath, err instanceof Error ? err.message : String(err));
  }
});

// The only refusal docs/specs/judgment-call-rating.md adds: a commit that
// passed every check but whose decision record could not be saved. A Node
// 'exit' listener's exitCode replaces the code, and .husky/pre-commit passes
// it to git.
function refuseUnsavedRecord(entryPath, message) {
  console.error('');
  console.error('[instar-dev-precommit] BLOCKED: this commit passed the gate, but its decision record could not be saved.');
  console.error(`  Record: ${entryPath ? path.relative(ROOT, entryPath) : '.instar/instar-dev-decisions/ (not created)'}`);
  console.error(`  Error: ${String(message).slice(0, 300)}`);
  console.error('  Fix the write (disk space, permissions, the git index lock) and commit again; nothing was committed.');
  console.error('');
  process.exitCode = 1;
}
const WINDOW_MS = 60 * 60 * 1000; // 60 minutes
// One definition, shared with the local verifier's independent-review check.
const MIN_ARTIFACT_CHARS = SHARED_MIN_ARTIFACT_CHARS;

// ─── Step 0: skip gate for merge commits ─────────────────────────────────
// Merge commits integrate already-reviewed code from another branch/machine.
// The side-effects review was done when those commits were originally authored.
//
// `.git` is a directory in a normal checkout but a gitlink-FILE in a worktree
// (containing `gitdir: /absolute/path/to/the/real/git/dir`). The real
// MERGE_HEAD lives in that real git dir, e.g.
// `.git/worktrees/<worktree-name>/MERGE_HEAD`. Asking git for the resolved
// git dir works in both layouts; hard-coding `path.join(ROOT, '.git', ...)`
// fails to detect a merge in a worktree, which made the gate fire on every
// worktree merge commit. We use `git rev-parse --git-dir` to dodge both.
{
  let gitDir = path.join(ROOT, '.git');
  try {
    const resolved = execSync('git rev-parse --git-dir', { cwd: ROOT, encoding: 'utf8' }).trim();
    if (resolved) {
      gitDir = path.isAbsolute(resolved) ? resolved : path.join(ROOT, resolved);
    }
  } catch {
    // Fall back to the literal `.git` join — at worst we miss the merge
    // detection and the gate fires; we never falsely SKIP.
  }
  if (fs.existsSync(path.join(gitDir, 'MERGE_HEAD'))) {
    process.exit(0);
  }
}

// ─── Step 1: inspect staged files ────────────────────────────────────────

let stagedOutput;
try {
  stagedOutput = execSync('git diff --cached --name-only --diff-filter=ACMR', {
    cwd: ROOT,
    encoding: 'utf8',
  });
} catch (err) {
  // git not available or not in a git repo — can't verify; fail-open.
  console.error('[instar-dev-precommit] git not available — skipping gate');
  process.exit(0);
}

const staged = stagedOutput
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);

// Paths this commit removes (rename sources included) or changes the type of.
// They have no staged content worth reading, so they stay out of `staged`,
// which the content checks below read. They still belong in the decision
// scope: the PR-boundary check (decision-audit-presence-check.mjs) takes every
// changed path, and without them a PR deleting an in-scope file could never
// pass it (PR #2821). --no-renames because a commit-level rename can read as a
// plain delete across the whole PR once the new file drifts further.
let scopeOnlyPaths = [];
try {
  scopeOnlyPaths = execSync('git diff --cached --name-only --no-renames --diff-filter=DT', {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
} catch {
  // Same fail-open as the read above; that read just succeeded.
}

if (staged.length === 0 && scopeOnlyPaths.length === 0) {
  // No staged files — nothing to check.
  process.exit(0);
}

// ─── Step 1.2: open-PR overlap signal (Echo Bugs 10000002588) ────────────
// Every commit, in or out of the gated scope (a plan-only docs commit counts),
// is compared against other sessions' open PRs so cross-machine overlap is
// seen without anyone remembering to run `instar dev:claim-check`. SIGNAL
// ONLY: prints a notice, never blocks; fails open. Off: INSTAR_PR_OVERLAP_CHECK=off.
checkOpenPrOverlap({ stagedFiles: [...staged, ...scopeOnlyPaths], cwd: ROOT });

// ─── Step 1.5: audit-convergence gate ─────────────────────────────────────
// (audit-convergence-enforcement §2). Placed BEFORE the in-scope early-exit so
// it fires for docs-only audit commits (a `docs/audits/*.md` commit is exactly
// the dominant case and would be dead code after the in-scope filter). Validates
// the STAGED blob (`git show :<path>`), never the worktree copy. FAIL-CLOSED on
// any validator crash — the honest escape is to drop the `converged:` line.
function stagedBlob(file) {
  try {
    return execSync(`git show :${JSON.stringify(file)}`, { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  } catch {
    return null; // deleted/renamed away — nothing to validate
  }
}
function headBlob(file) {
  try {
    return execFileSync('git', ['show', `HEAD:${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return null; }
}
function stagedRegularFile(file) {
  try {
    const row = execFileSync('git', ['ls-files', '--stage', '--', file], { cwd: ROOT, encoding: 'utf8' }).trim();
    return /^(100644|100755)\s/.test(row);
  } catch { return false; }
}
function headFileMode(file) {
  try {
    const row = execFileSync('git', ['ls-tree', 'HEAD', '--', file], { cwd: ROOT, encoding: 'utf8' }).trim();
    return row ? row.split(/\s+/, 1)[0] : null;
  } catch { return null; }
}
function frontmatterHas(content, key) {
  try { return !!parseFrontmatter(content).fields[key]; } catch { return false; }
}
const auditReports = staged.filter((f) => /^docs\/audits\/.+\.md$/.test(f));
const otherDocsMd = staged.filter((f) => /^docs\/.+\.md$/.test(f) && !/^docs\/audits\//.test(f));

// Canonical-path-only: a `converged:` audit stamp is legitimate ONLY under
// docs/audits/. A staged docs/**/*.md OUTSIDE it carrying an `audit:` key is a
// misplaced (or rogue) audit report — block. (Keyed on `audit:`, not a bare
// `converged:`, to avoid colliding with generic doc vocabulary — codex-R3.)
for (const f of otherDocsMd) {
  const content = stagedBlob(f);
  if (content && frontmatterHas(content, 'audit')) {
    console.error(`[instar-dev-precommit] BLOCKED: ${f} carries an \`audit:\` frontmatter key outside docs/audits/.`);
    console.error('  → an audit report + its `converged:` stamp are legitimate only at docs/audits/<slug>.md.');
    process.exit(1);
  }
}

for (const f of auditReports) {
  const content = stagedBlob(f);
  if (!content) continue;

  // (1) secret scan — the one hard block (irreversible: git history + push).
  const secrets = scanForSecrets(content);
  if (secrets.length) {
    console.error(`[instar-dev-precommit] BLOCKED: ${f} appears to contain credential material:`);
    for (const s of secrets) console.error(`    line ${s.line}: matches ${s.name} — reference path+line, NEVER quote the secret`);
    process.exit(1);
  }

  // (2) convergence validation — only when the report CLAIMS converged.
  if (frontmatterHas(content, 'converged')) {
    let result;
    try {
      const stagedNames = new Set(staged);
      const baseReport = headBlob(f);
      const responseChanged = responseChangedFromBase(content, baseReport);
      const fields = parseFrontmatter(content).fields;
      const standardsRef = fields['standard-response-ref'];
      const baseMode = standardsRef ? headFileMode(standardsRef) : null;
      result = validateAuditReport(content, {
        root: ROOT,
        stagedSet: stagedNames,
        basenameSlug: path.basename(f, '.md'),
        requiredStandardsRef: 'docs/STANDARDS-REGISTRY.md',
        standardEvidence: responseChanged ? {
          responseChanged: true,
          candidateText: standardsRef ? stagedBlob(standardsRef) ?? '' : '',
          baseText: standardsRef ? headBlob(standardsRef) ?? '' : '',
          candidateRegular: !!standardsRef && stagedRegularFile(standardsRef),
          candidateTracked: !!standardsRef && stagedBlob(standardsRef) !== null,
          baseRegular: baseMode === '100644' || baseMode === '100755',
          baseTracked: baseMode !== null,
        } : { responseChanged: false },
      });
    } catch (err) {
      // fail-CLOSED — never let a validator crash pass a stamp.
      console.error(`[instar-dev-precommit] BLOCKED (fail-closed): validator crashed on ${f}: ${err.message}`);
      console.error('  → honest escape: remove the `converged:` line and commit the audit as honestly-incomplete.');
      process.exit(1);
    }
    if (!result.ok) {
      console.error(`[instar-dev-precommit] BLOCKED: ${f} claims \`converged:\` but the ledger does not earn it: ${result.reason}`);
      console.error('  → an honestly-incomplete audit is fine to commit; it just cannot carry a `converged:` stamp.');
      process.exit(1);
    }
  }
}

// ─── Step 2: classify staged files ───────────────────────────────────────

// One definition of the in-scope rule, shared with the judgment-call grader
// (scripts/lib/instar-dev-scope.mjs).
const inScope = isInstarDevInScope;

const inScopeFiles = [...new Set([...staged, ...scopeOnlyPaths])].filter(inScope);

if (inScopeFiles.length === 0) {
  // Pure docs / release notes / config — pass through. Say so explicitly: owners'
  // own commit scripts otherwise guess that a decision record must exist, and
  // stop after a passing commit (two lost turns on 4 Dec 2026, #4244 and #4230).
  console.error('[instar-dev-precommit] decision record: none (out of scope: no staged file the instar-dev gate reviews)');
  process.exit(0);
}

// ─── Step 3: bootstrap exception ─────────────────────────────────────────
// If this commit itself is introducing the gate (i.e., scripts/instar-dev-precommit.js
// is staged as "A"), the gate isn't "in effect" yet — its own first-ship can't
// reference itself. We detect this and pass, documenting the bypass.

let addedOutput = '';
try {
  addedOutput = execSync('git diff --cached --name-only --diff-filter=A', {
    cwd: ROOT,
    encoding: 'utf8',
  });
} catch {
  // ignore
}
const addedFiles = addedOutput.split('\n').map((s) => s.trim()).filter(Boolean);
const BOOTSTRAP_TRIGGERS = [
  'scripts/instar-dev-precommit.js',
  'skills/spec-converge/SKILL.md',
];
const bootstrapTrigger = addedFiles.find((f) => BOOTSTRAP_TRIGGERS.includes(f));
if (bootstrapTrigger) {
  console.error(
    `[instar-dev-precommit] bootstrap commit detected (${bootstrapTrigger} is being added) — passing. All future commits will be gated by the full spec-tag chain.`,
  );
  process.exit(0);
}

// ─── Step 3.5: compute + surface the tier signal ─────────────────────────
// Pure classifier (scripts/lib/classify-tier.mjs). SIGNAL ONLY — the gate
// SURFACES the suggestion; the agent DECLARES the real tier in its trace. The
// classifier never decides for the agent and never blocks. (The Body and the
// Mind: the body informs, the mind decides, the decision is audited.)

let tierSignal = { suggestedTier: 2, sizeTier: 2, riskFloor: 1, reasons: [] };
let totalChangedLoc = 0;
let addedLines = 0;
let deletedLines = 0;
// Hoisted to module scope (docs/specs/self-action-convergence.md → E3 impl
// note): addedDiffText is computed in the Step-3.5 block but consumed later by
// assertSelfActionDeclared at BOTH the enforceTier1 and Tier-2 pass-through call
// sites. It must outlive the block.
let addedDiffText = '';
{
  try {
    const numstat = execSync(
      `git diff --cached --numstat -- ${inScopeFiles.map((f) => JSON.stringify(f)).join(' ')}`,
      { cwd: ROOT, encoding: 'utf8' },
    );
    for (const line of numstat.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const [a, d] = trimmed.split('\t');
      // Binary files show "-\t-"; treat as 0 LOC.
      addedLines += a === '-' ? 0 : parseInt(a, 10) || 0;
      deletedLines += d === '-' ? 0 : parseInt(d, 10) || 0;
    }
  } catch {
    // If numstat fails, leave LOC at 0 — sizeTier becomes 1, riskFloor still
    // governs. We never crash the gate over a diff-stat hiccup.
  }
  try {
    // Added-line-only diff text feeds the new-capability heuristic. We pull the
    // full staged diff and keep only the added (`+`) lines, stripping the `+`.
    const fullDiff = execSync(
      `git diff --cached -- ${inScopeFiles.map((f) => JSON.stringify(f)).join(' ')}`,
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
    );
    addedDiffText = fullDiff
      .split('\n')
      .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
      .map((l) => l.slice(1))
      .join('\n');
  } catch {
    // No added-diff text → classifier SKIPS the new-capability check (per spec).
    addedDiffText = '';
  }

  totalChangedLoc = addedLines + deletedLines;

  tierSignal = classifyTier({
    inScopeFiles,
    addedLines,
    deletedLines,
    addedDiffText: addedDiffText || undefined,
  });

  console.error(
    `[instar-dev-precommit] tier signal: suggestedTier=${tierSignal.suggestedTier} ` +
      `(size=${tierSignal.sizeTier}, riskFloor=${tierSignal.riskFloor}, ` +
      `${addedLines + deletedLines} LOC across ${inScopeFiles.length} file(s))`,
  );
  if (tierSignal.reasons.length > 0) {
    console.error('[instar-dev-precommit] risk-floor reasons:');
    for (const r of tierSignal.reasons) console.error(`  • ${r}`);
  }
}

// ─── Step 4: find a fresh trace ──────────────────────────────────────────

let traceEntries = [];
if (!fs.existsSync(TRACES_DIR)) {
  paperworkBlock('instar-dev-trace', inScopeFiles, 'No trace directory found. Run the /instar-dev skill to produce a trace before committing.');
} else {
  traceEntries = fs
    .readdirSync(TRACES_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({
      file: path.join(TRACES_DIR, f),
      mtime: fs.statSync(path.join(TRACES_DIR, f)).mtimeMs,
    }))
    .filter((e) => Date.now() - e.mtime < WINDOW_MS)
    .sort((a, b) => b.mtime - a.mtime);

  if (traceEntries.length === 0) {
    paperworkBlock(
      'instar-dev-trace',
      inScopeFiles,
      'No fresh trace found (< 60 min old) in .instar/instar-dev-traces/. Run the /instar-dev skill to produce one.',
    );
  }
}

// ─── Step 4.5: read the agent's DECLARED tier + branch ───────────────────
// The agent records its tier in the trace JSON. Select the freshest trace that
// actually covers THIS staged change before reading its identity or tier. A
// merely-newer trace from another worktree/task must never label this decision
// audit (the feedback-class failure behind fb-2b24aa04-540).
// decideRequirementSet() factors the pure
// enforcement decision:
//   - tier 1            → 'tier1-lite'  (ELI16 + side-effects staged; no spec)
//   - tier 2 / 3        → 'tier2-full'  (the EXISTING full validation, unchanged)
//   - missing / no tier → 'tier2-full'  (back-compat default — behaves as today)

let declaredTier = null;
let tierReasoning = '';
let freshestTrace = null;
let freshestTraceEntry = null;
// The exact bytes parsed, so the judgment block fingerprints what was judged.
let freshestTraceBuffer = null;
for (const entry of traceEntries) {
  try {
    const buffer = fs.readFileSync(entry.file);
    const candidate = JSON.parse(buffer.toString('utf8'));
    if (traceIsComplete(candidate) && traceMissingCoverage(candidate, inScopeFiles).length === 0) {
      freshestTrace = candidate;
      freshestTraceEntry = entry;
      freshestTraceBuffer = buffer;
      break;
    }
  } catch {
    // The full validation path below reports malformed attempts. They are not
    // eligible to provide identity/tier metadata for this staged change.
  }
}
if ((!freshestTrace || !freshestTraceEntry) && !paperworkOwed.includes('instar-dev-trace')) {
  paperworkBlock(
    'instar-dev-trace',
    inScopeFiles,
    'No fresh complete trace covers this staged change, deleted and renamed-away paths included. Run the /instar-dev skill for the files being committed.',
  );
}
try {
  if (freshestTrace && (freshestTrace.tier === 1 || freshestTrace.tier === 2 || freshestTrace.tier === 3)) {
    declaredTier = freshestTrace.tier;
  }
  if (freshestTrace && typeof freshestTrace.tierReasoning === 'string') {
    tierReasoning = freshestTrace.tierReasoning;
  }
} catch {
  // Malformed freshest trace → declaredTier stays null → Tier-2 back-compat
  // path (the existing Step 5 loop will surface the malformed-JSON attempt).
}

const slug = (freshestTrace && (
  freshestTrace.slug ||
  freshestTrace.name ||
  (typeof freshestTrace.artifactPath === 'string'
    ? path.basename(freshestTrace.artifactPath, path.extname(freshestTrace.artifactPath))
    : null)
)) || 'unknown';
const decision = decideRequirementSet(declaredTier);

// ─── Step 4.55: causal autopsy (directive 2026-06-05) ───────────────────
// Low-ceremony lanes (Tier-1) ship without an independent reviewer, so the
// compensating control is a durable causal record per issue: every fix-class
// commit SHOULD declare what caused the issue it fixes — a prior PR, an
// environment shift that invalidated old assumptions, plain new code, a
// latent bug, or honestly unknown. The field rides the decision audit so
// meta-analysis ("are we converging or playing whack-a-mole?") is a query
// over .instar/instar-dev-decisions/, not archaeology. ADVISORY in this
// slice: absence warns on fix-class signals, never blocks. A PRESENT but
// malformed autopsy blocks — a corrupt record is worse than none.
const AUTOPSY_ORIGINS = ['prior-pr', 'environment-shift', 'new-code', 'latent', 'unknown'];
let causalAutopsy = null;
let autopsyError = null;
if (freshestTrace && freshestTrace.causalAutopsy !== undefined) {
  const ca = freshestTrace.causalAutopsy;
  const validPrs = (a) => Array.isArray(a) && a.length > 0 && a.every((n) => Number.isInteger(n) && n > 0);
  if (!ca || typeof ca !== 'object' || Array.isArray(ca)) {
    autopsyError = 'causalAutopsy must be an object: { origin, relatedPrs?, notes? }';
  } else if (!AUTOPSY_ORIGINS.includes(ca.origin)) {
    autopsyError = `causalAutopsy.origin must be one of ${AUTOPSY_ORIGINS.join(' | ')} (got ${JSON.stringify(ca.origin)})`;
  } else if (ca.origin === 'prior-pr' && !validPrs(ca.relatedPrs)) {
    autopsyError = 'causalAutopsy.origin "prior-pr" requires relatedPrs: a non-empty array of positive PR numbers';
  } else if (ca.relatedPrs !== undefined && !validPrs(ca.relatedPrs)) {
    autopsyError = 'causalAutopsy.relatedPrs must be a non-empty array of positive integers when present';
  } else if (ca.notes !== undefined && typeof ca.notes !== 'string') {
    autopsyError = 'causalAutopsy.notes must be a string when present';
  } else {
    causalAutopsy = {
      origin: ca.origin,
      ...(ca.relatedPrs !== undefined ? { relatedPrs: ca.relatedPrs } : {}),
      ...(ca.notes !== undefined ? { notes: ca.notes } : {}),
    };
  }
}

// All tiers surface evidence before branching. This is advisory only: source
// freshness is an exact observation, never a constitutional or merge verdict.
let constitutionalReviewAudit = { status: 'unavailable', reason: 'not-recorded' };
try {
  const { corroborateConstitutionReview } = await import('../skills/instar-dev/scripts/constitutional-review.mjs');
  const record = freshestTrace.constitutionalReview;
  const corroboration = await corroborateConstitutionReview(ROOT, record, { specPath: freshestTrace.specPath, eli16Path: freshestTrace.eli16Path, artifactPath: freshestTrace.artifactPath });
  const fresh = corroboration.fresh;
  constitutionalReviewAudit = { status: fresh ? 'checked' : 'unavailable', reason: fresh ? null : corroboration.reason,
    inputSha256: record?.inputSha256 ?? null, sourceIdentity: record?.sourceIdentity ?? null, checkerIdentity: record?.checkerIdentity ?? null,
    findings: fresh && Array.isArray(record.report?.findings) ? record.report.findings.length : null };
} catch { /* @silent-fallback-ok: explicit unavailable advisory, never a fabricated pass */ }
if (constitutionalReviewAudit.status !== 'checked') console.error(`[constitution advisory] ${constitutionalReviewAudit.reason}; independent constitutional assessment is still needed. Work is not blocked.`);

// AUDIT (all in-scope cases): one JSON line, written regardless of branch.
// belowFloor = the agent declared UNDER the risk-signaled floor. We never
// block on it (the mind holds authority) — the record is the backstop.
const belowFloor = declaredTier != null && declaredTier < tierSignal.riskFloor;
const decisionEntryPath = writeDecisionAudit({
  slug,
  suggestedTier: tierSignal.suggestedTier,
  declaredTier,
  riskFloor: tierSignal.riskFloor,
  riskFloorReasons: tierSignal.reasons,
  belowFloor,
  files: inScopeFiles.length,
  loc: totalChangedLoc,
  scopeFiles: inScopeFiles,
  addedLines,
  deletedLines,
  causalAutopsy,
  constitutionalReview: constitutionalReviewAudit,
  classClosure: (freshestTrace && typeof freshestTrace.classClosure === 'object' && freshestTrace.classClosure) || null,
});
// Malformed autopsy blocks AFTER the audit write — the blocked attempt is
// recorded (verdict 'blocked' via the exit handler), same as every gate
// refusal. Validated-when-present: absence never reaches this.
if (autopsyError) {
  blockCommit(
    inScopeFiles,
    `Invalid causalAutopsy in trace: ${autopsyError}\n` +
    `  Shape: { "origin": "prior-pr|environment-shift|new-code|latent|unknown", "relatedPrs": [123], "notes": "..." }\n` +
    `  (origin "prior-pr" requires relatedPrs; the field is otherwise optional-but-validated.)`,
  );
}
// Advisory (never blocks): a fix-class commit with NO autopsy gets a loud
// nudge. Fix-class signal = branch name says fix, or a staged release-note
// fragment declares change_type: fix.
if (!causalAutopsy) {
  let fixClassSignal = false;
  try {
    const branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
    if (/(^|[\/-])fix([\/-]|$)/i.test(branch)) fixClassSignal = true;
  } catch { /* detached HEAD / no commits — stay quiet, advisory only */ }
  if (!fixClassSignal) {
    try {
      const staged = execSync('git diff --cached --name-only', { cwd: ROOT, encoding: 'utf8' })
        .split('\n').map((s) => s.trim()).filter(Boolean);
      for (const f of staged) {
        if (!/^upgrades\/next\/.+\.md$/.test(f)) continue;
        const fp = path.join(ROOT, f);
        if (fs.existsSync(fp) && /change_type:\s*fix/.test(fs.readFileSync(fp, 'utf8'))) {
          fixClassSignal = true;
          break;
        }
      }
    } catch { /* advisory only */ }
  }
  if (fixClassSignal) {
    console.error('');
    console.error('┌──────────────────────────────────────────────────────────────────┐');
    console.error('│  ⚠ ADVISORY — fix-class commit with no causalAutopsy in trace.    │');
    console.error('│    What caused the issue this fixes? Add to your trace JSON:      │');
    console.error('│    "causalAutopsy": { "origin": "prior-pr|environment-shift|      │');
    console.error('│      new-code|latent|unknown", "relatedPrs": [N], "notes": "…" }  │');
    console.error('│    NOT blocked — but the meta-analysis record stays blind here.   │');
    console.error('└──────────────────────────────────────────────────────────────────┘');
    console.error('');
  }
}
if (belowFloor) {
  console.error('');
  console.error('┌──────────────────────────────────────────────────────────────────┐');
  console.error('│  ⚠ BELOW RISK FLOOR — declared tier is under the risk-signaled    │');
  console.error('│    floor. NOT blocked (you hold authority), but recorded.         │');
  console.error('└──────────────────────────────────────────────────────────────────┘');
  console.error(`  declared Tier ${declaredTier} < risk floor ${tierSignal.riskFloor}. Risk signals:`);
  for (const r of tierSignal.reasons) console.error(`    • ${r}`);
  if (tierReasoning) console.error(`  Your tierReasoning: ${tierReasoning}`);
  console.error(`  Recorded to ${path.relative(ROOT, decisionEntryPath ?? DECISIONS_DIR)} (belowFloor:true).`);
  console.error('');
}

// ─── Untracked later-work marker detector (Step 7 below enforces it) ───
const DEFERRAL_PATTERNS = [
  { regex: /\bdeferred?\b/gi, requireUnnegated: true },
  { regex: /\bdeferrals?\b/gi, requireUnnegated: true },
  { regex: /\bout of scope today\b/gi, requireUnnegated: false },
  { regex: /\bout of scope for now\b/gi, requireUnnegated: false },
  { regex: /\bnot in this pr\b/gi, requireUnnegated: false },
  { regex: /\bpreemptive fix\b/gi, requireUnnegated: false },
  // Match standalone "follow-up" / "follow-ups" / "followups" mentions.
  // Reviewer broadened from the prior narrow "(?!\s+(?:are\s+)?tracked)"
  // exclusion — that only handled "follow-ups tracked" / "follow-ups are
  // tracked" and false-positived on natural variants. We now require the
  // 200-char tracker-marker check to do the work uniformly.
  { regex: /\bfollow[- ]?ups?\b/gi, requireUnnegated: false },
];
const TRACKED_NEAR_HIT_CHARS = 200;
const TRACKED_MARKER = /<!--\s*tracked:\s*[A-Za-z0-9._/-]+\s*-->/;
const NEGATION_BEFORE = /(?:\b(?:no|non-?|un)[- ]?)$/i;

function findOrphanDeferrals(content) {
  const orphans = [];
  for (const { regex, requireUnnegated } of DEFERRAL_PATTERNS) {
    regex.lastIndex = 0;
    let m;
    while ((m = regex.exec(content)) !== null) {
      const start = m.index;
      if (isKnownInlineCodeEnumReference(content, start, start + m[0].length)) continue;
      // The exact title of the standard names a rule; it parks no work.
      if (/^Deferral = Deletion\b/.test(content.slice(start, start + 20))) continue;
      if (requireUnnegated) {
        // Look at up to 8 chars immediately before the match. Treat
        // matches preceded by "no ", "non-", "non ", "un" as legitimate
        // negations (false-positive guard for "no deferrals", "non-
        // deferred", "undeferred").
        const before = content.slice(Math.max(0, start - 8), start);
        if (NEGATION_BEFORE.test(before)) continue;
      }
      const end = Math.min(content.length, start + m[0].length + TRACKED_NEAR_HIT_CHARS);
      const slice = content.slice(start, end);
      if (TRACKED_MARKER.test(slice)) continue;
      // Compute line number for the operator's diagnostic.
      const beforeAll = content.slice(0, start);
      const lineNo = (beforeAll.match(/\n/g) || []).length + 1;
      orphans.push({ pattern: regex.source, match: m[0], lineNo });
      if (orphans.length >= 16) return orphans; // cap noise (was 8; widened patterns may trip more)
    }
  }
  return orphans;
}

// ─── Step 4.6: Tier-1 lite path ──────────────────────────────────────────
// When the agent declared Tier 1, the requirement set is intentionally lighter:
// a staged ELI16 (the "request" ELI16) + a staged side-effects artifact
// (sha-matched if the trace records a sha) — and NO converged/approved spec.
// (The tests/lint requirement from the spec lives in the pre-PUSH gate, not
// here: this pre-COMMIT hook checks ARTIFACTS only.)
if (!freshestTrace || !freshestTraceEntry) {
  // Reached only in paperwork warn mode (refuse mode exited above): the trace
  // itself is owed, so the checks that read it have no subject. Run what does
  // not need a trace, then pass.
  finishWithoutTrace();
}
if (decision.requirementSet === 'tier1-lite') {
  enforceTier1(freshestTrace, freshestTraceEntry.file);
  // enforceTier1 either passes through (process.exit(0)) or blockCommit()s.
}

// ── Otherwise: Tier-2 / Tier-3 / no-tier → the EXISTING full validation ──
// Everything below (Steps 5–8) is unchanged. A Tier-3 project step is just a
// Tier-2 spec; nothing new is enforced for "Tier 3" at the gate.

// ─── Step 5: validate most recent trace against staged files ─────────────

let validTrace = null;
const attempts = [];

for (const entry of traceEntries) {
  let trace;
  try {
    trace = JSON.parse(fs.readFileSync(entry.file, 'utf8'));
  } catch (err) {
    attempts.push(`${path.basename(entry.file)}: malformed JSON`);
    continue;
  }

  if (!traceIsComplete(trace)) {
    attempts.push(`${path.basename(entry.file)}: trace phase is "${trace.phase}", expected "complete"`);
    continue;
  }

  const missing = traceMissingCoverage(trace, inScopeFiles);
  if (missing.length > 0) {
    attempts.push(
      `${path.basename(entry.file)}: trace's coveredFiles does not include: ${missing.join(', ')}`,
    );
    continue;
  }

  const artifactPath = path.resolve(ROOT, trace.artifactPath);
  if (!fs.existsSync(artifactPath)) {
    attempts.push(`${path.basename(entry.file)}: artifact ${trace.artifactPath} does not exist`);
    continue;
  }

  // Bytes kept so the judgment block fingerprints exactly what was checked.
  const artifactBuffer = fs.readFileSync(artifactPath);
  const artifactContent = artifactBuffer.toString('utf8');
  if (artifactContent.trim().length < MIN_ARTIFACT_CHARS) {
    attempts.push(
      `${path.basename(entry.file)}: artifact is too short (${artifactContent.trim().length} chars, need ${MIN_ARTIFACT_CHARS})`,
    );
    continue;
  }

  const sha = artifactSha256(artifactContent);
  if (trace.artifactSha256 && trace.artifactSha256 !== sha) {
    // Self-service fix: tell the author the EXACT sha to write, plus the
    // freeze-recipe. Without this, an agent (especially codex, which often
    // regenerates artifacts) chases the hash forever — regenerate → a volatile
    // field (e.g. a `Date:` line) changes → new sha → repeat. Printing the
    // computed sha turns a ~2h grind into a copy-paste fix.
    attempts.push(
      `${path.basename(entry.file)}: artifact ${trace.artifactPath} sha mismatch — ` +
        `trace records ${String(trace.artifactSha256).slice(0, 12)}… but the staged bytes hash to ${sha.slice(0, 12)}…. ` +
        `If the current artifact is correct, set "artifactSha256": "${sha}" in the trace, ` +
        `re-stage BOTH the artifact and the trace, and commit fresh (do NOT amend). ` +
        `Common cause: a volatile field (e.g. a Date line) was regenerated — freeze the bytes, hash once, do not regenerate the artifact again.`,
    );
    continue;
  }

  // Also verify the artifact is staged — it must ship alongside the code.
  if (!staged.includes(trace.artifactPath)) {
    attempts.push(
      `${path.basename(entry.file)}: artifact ${trace.artifactPath} is not staged for commit — it must ship alongside the change`,
    );
    continue;
  }

  validTrace = { entry, trace, artifactBuffer };
  break;
}

if (!validTrace) {
  paperworkBlock(
    'instar-dev-trace',
    inScopeFiles,
    [
      'No valid trace matched the staged changes. Attempts:',
      ...attempts.map((a) => `  • ${a}`),
      '',
      'Run the /instar-dev skill, produce the side-effects artifact, stage the artifact, and write a fresh trace before committing.',
    ].join('\n'),
  );
  // Warn mode only (refuse mode exited): continue on the complete, covering
  // trace selected in Step 4.5; only its artifact is owed.
  validTrace = { entry: freshestTraceEntry, trace: freshestTrace, artifactBuffer: null };
}

// ─── Step 6: spec-tag verification ───────────────────────────────────────
// Every in-scope change must reference a spec that has (a) been through
// /spec-converge to convergence, and (b) been explicitly approved by the
// user. The trace's `specPath` field points at the spec file. We parse its
// YAML frontmatter and verify both tags are present.

attachJudgment({ path: path.relative(ROOT, validTrace.entry.file), file: validTrace.entry.file }, validTrace.entry.file === freshestTraceEntry.file ? validTrace.artifactBuffer : null);

const spec = validTrace.trace.specPath;
// Tier-2 spec paperwork (spec present, converged, approved, related-work
// stamp, report backing, ELI16 overview, parent-principle). In refuse mode
// every paperworkBlock below exits exactly like blockCommit did; in paperwork
// warn mode the first failure is recorded and the rest of this block, which
// reads the spec it could not validate, is skipped.
let specContent;
let specFm = '';
let convergenceReportRel = '';
let crossModelReview = 'not-recorded';
let eli16Result = null;
let eli16Rel = '';
specPaperwork: { // (body left un-indented to keep this diff reviewable)
if (!spec) {
  paperworkBlock('tier2-spec-stamp',
    inScopeFiles,
    [
      'Trace does not reference a spec (trace.specPath is missing).',
      '',
      'Every in-scope change must be driven by a spec that has passed /spec-converge',
      'and been approved (approved: true + approved-by). Write the trace with --spec <path>.',
    ].join('\n'),
  );
  break specPaperwork;
}

const specPath = path.resolve(ROOT, spec);
const specRelative = path.relative(ROOT, specPath);
if (!specRelative || specRelative === '..' || specRelative.startsWith(`..${path.sep}`)) {
  paperworkBlock('tier2-spec-stamp', inScopeFiles, 'The trace must reference a spec inside this repository.');
  break specPaperwork;
}
try {
  specContent = execFileSync('git', ['show', `:${specRelative.split(path.sep).join('/')}`], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).replace(/\r\n/g, '\n');
} catch {
  paperworkBlock('tier2-spec-stamp', inScopeFiles, 'The trace spec must be present and resolved in the Git index.');
  break specPaperwork;
}
const specFmMatch = specContent.match(/^---\n([\s\S]*?)\n---\n/);
if (!specFmMatch) {
  paperworkBlock('tier2-spec-stamp',
    inScopeFiles,
    `Spec ${spec} has no YAML frontmatter. It cannot carry the required review-convergence and approved tags.`,
  );
  break specPaperwork;
}
specFm = specFmMatch[1];

// Convergence / approval / report recognition is factored into a pure,
// dependency-free module (scripts/lib/convergence-recognition.mjs) that a unit
// test cross-checks against the TS validator's `isConvergenceTagPresent` —
// keeping the two gates in agreement (CONVERGING-AUDIT-DEFAULT.md, Part C). The
// report-existence input depends on the spec's slug + the env flag, computed
// just below; the recognizer does no I/O of its own.

// Slug → report path, matching StageTransitionValidator's derivation exactly.
const specSlugMatch = specFm.match(/^\s*slug\s*:\s*["']?([a-z0-9][a-z0-9-]{0,63})["']?\s*$/m);
const specSlug = specSlugMatch ? specSlugMatch[1] : '';
convergenceReportRel = specSlug
  ? path.join('docs/specs/reports', `${specSlug}-convergence.md`)
  : '';
// Only probe the filesystem when the report requirement is actually on. With
// the flag unset, reportExists stays false but is never consulted (the
// recognizer's reportBacked is vacuously true), so this branch is byte-inert.
const convergenceReportExists =
  REQUIRE_CONVERGENCE_REPORT && convergenceReportRel
    ? fs.existsSync(path.resolve(ROOT, convergenceReportRel))
    : false;

const recognition = recognizeConvergence(specFm, {
  requireReport: REQUIRE_CONVERGENCE_REPORT,
  reportExists: convergenceReportExists,
});

if (!recognition.converged) {
  paperworkBlock('tier2-spec-stamp',
    inScopeFiles,
    [
      `Spec ${spec} is not tagged review-convergence.`,
      'Run /spec-converge on this spec before committing the change.',
    ].join('\n'),
  );
  break specPaperwork;
}

if (!recognition.approved) {
  paperworkBlock('tier2-spec-stamp',
    inScopeFiles,
    [
      `Spec ${spec} has review-convergence but no approved: true tag.`,
      'The approver reads the convergence report and applies approved: true with an',
      'approved-by line naming who approved and why (the agent for its own spec; the',
      'operator only for a constitution or protected-list amendment, or what their',
      'recorded instructions reserve) before /instar-dev can ship this change.',
    ].join('\n'),
  );
  break specPaperwork;
}

const { readRelatedWorkDigest, reviewDigest, validateRelatedWork } =
  await import('../skills/spec-converge/scripts/related-work-preflight.mjs');
const overlapError = validateRelatedWork(specContent);
if (overlapError || readRelatedWorkDigest(specFm) !== reviewDigest(specContent)) {
  paperworkBlock('tier2-spec-stamp', inScopeFiles, overlapError || 'The staged spec has changed or lacks a related-work review stamp. Run spec convergence again.');
  break specPaperwork;
}

// ── Report-backing (Part B — dark, env-gated) ──
// When INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT=1, a converged + approved spec must
// ALSO have its converging-audit report on disk (proving the audit RAN, not just
// that a tag was added). This brings the precommit UP to the formal validator's
// strictness (which requires the report unconditionally). With the env unset,
// recognition.reportBacked is always true and this branch never blocks.
if (!recognition.reportBacked) {
  paperworkBlock('tier2-spec-stamp',
    inScopeFiles,
    [
      `Spec ${spec} is tagged review-convergence + approved, but its converging-audit`,
      `report is missing: ${convergenceReportRel || '(spec has no valid slug to locate a report)'}`,
      '',
      'INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT is on (specReview.requireConvergenceReport:',
      'true) — a convergence tag without its report can fake convergence. The report is',
      'the audit\'s proof-of-work; run /spec-converge to produce it (Phase 5 writes',
      `docs/specs/reports/<slug>-convergence.md), then commit. To turn this requirement`,
      'off, set specReview.requireConvergenceReport: false in your instar config.',
    ].join('\n'),
  );
  break specPaperwork;
}

// ── Part D: surface cross-model-review depth (observe-only, never blocks) ──
// The converging audit records how much external (cross-model) review actually
// ran. Surfacing it here makes the audit's depth visible to the operator/agent
// reading the gate output, without ever gating on it (Signal vs. Authority).
const crossModelMatch = specFm.match(/^\s*cross-model-review\s*:\s*["']?([^"'\n]+)/m);
crossModelReview = crossModelMatch ? crossModelMatch[1].trim() : 'not-recorded';

// ─── Step 7: ELI16 overview verification ─────────────────────────────────
// Every approved spec must ship with a plain-English ELI16 overview. The
// overview is the entry point for any reader who has to make a real decision
// against the spec — the dense technical spec is for reviewers, not deciders.

eli16Result = checkEli16Overview(specPath, specFm);
if (!eli16Result.ok) {
  if (eli16Result.reason === 'missing') {
    paperworkBlock('tier2-spec-stamp',
      inScopeFiles,
      [
        `Spec ${spec} has no ELI16 overview.`,
        'Every approved spec must ship with a plain-English overview at:',
        `  • Sibling path: ${path.relative(ROOT, eli16Result.siblingPath)}`,
        '  • OR declared via spec frontmatter: eli16-overview: <relative-path>',
        '',
        'An ELI16 overview is a ~16-year-old-reading-level companion to the',
        "technical spec — it leads with what the change actually is in plain",
        "English, what already exists, what's new, and what the reader needs",
        'to decide. The technical spec is the appendix, not the entry point.',
        '',
        'See skills/instar-dev/templates/eli16-overview.md for a template.',
      ].join('\n'),
    );
    break specPaperwork;
  } else if (eli16Result.reason === 'declared-not-found') {
    paperworkBlock('tier2-spec-stamp',
      inScopeFiles,
      [
        `Spec ${spec} declares an ELI16 overview at ${path.relative(ROOT, eli16Result.declaredPath)} (frontmatter eli16-overview),`,
        'but that file does not exist. Create it before committing.',
      ].join('\n'),
    );
    break specPaperwork;
  } else if (eli16Result.reason === 'too-short') {
    paperworkBlock('tier2-spec-stamp',
      inScopeFiles,
      [
        `Spec ${spec}'s ELI16 overview at ${path.relative(ROOT, eli16Result.declaredPath)} is too short`,
        `(${eli16Result.charCount} chars, need ${eli16Result.minChars}).`,
        '',
        "A stub isn't an overview — write a real one.",
        'See skills/instar-dev/templates/eli16-overview.md for the expected shape.',
      ].join('\n'),
    );
    break specPaperwork;
  }
}

// If the spec itself is staged, the ELI16 overview must ship with it.
eli16Rel = path.relative(ROOT, eli16Result.eli16Path).replace(/\\/g, '/');
if (staged.includes(spec) && !staged.includes(eli16Rel)) {
  paperworkBlock('tier2-spec-stamp',
    inScopeFiles,
    [
      `Spec ${spec} is staged but its ELI16 overview ${eli16Rel} is not.`,
      'The overview must ship alongside the spec it accompanies.',
    ].join('\n'),
  );
  break specPaperwork;
}

// ─── Step 7.6: Constitutional Traceability (No Unconstitutional Work) ──────
// Every spec must trace to a real constitutional standard with an indisputable
// fit. This commit-time gate enforces the STRUCTURAL half (always-on, server-free):
// the spec's parent-principle frontmatter must be PRESENT and RESOLVE to a real
// article heading in docs/STANDARDS-REGISTRY.md. The QUALITATIVE "indisputable fit"
// judgment (fit/weak/none) is the review-time reviewer's job — POST
// /spec/conformance-check now returns report.fit — so a weak/none fit is caught and
// resolved before approval, not at commit (where a 150s LLM call would hang every
// commit). A non-resolving parent is the signal to amend the constitution (propose a
// new standard) or recognize the work as unconstitutional. Fail-OPEN if the registry
// is unreadable — never block work because the constitution can't be read.
{
  const parentMatch = specFm.match(/^\s*parent-principle\s*:\s*(.+)$/m);
  const parent = parentMatch ? parentMatch[1].trim().replace(/^["']|["']$/g, '') : '';
  if (!parent) {
    paperworkBlock('tier2-spec-stamp',
      inScopeFiles,
      [
        `Spec ${spec} names no parent-principle (Constitutional Traceability).`,
        'Every spec MUST name the constitutional standard it serves, with an indisputable fit.',
        'Add a frontmatter line, e.g.:',
        '  parent-principle: "<exact article name from docs/STANDARDS-REGISTRY.md>"',
        '',
        'If no current standard covers this work, that is the signal to either amend the',
        'constitution (propose a new standard, get it ratified) or recognize the work as',
        'unconstitutional — do not ship it unanchored.',
      ].join('\n'),
    );
    break specPaperwork;
  }
  let registryNames = [];
  try {
    const reg = fs.readFileSync(path.join(ROOT, 'docs', 'STANDARDS-REGISTRY.md'), 'utf8');
    registryNames = (reg.match(/^###\s+(.+)$/gm) || []).map((h) => h.replace(/^###\s+/, '').trim());
  } catch {
    // Registry unreadable → cannot resolve; fail-open (skip the resolution check).
    registryNames = [];
  }
  if (parent && registryNames.length) {
    const pl = parent.toLowerCase();
    const resolves = registryNames.some((n) => {
      const nl = n.toLowerCase();
      return pl.includes(nl) || nl.includes(pl);
    });
    if (!resolves) {
      paperworkBlock('tier2-spec-stamp',
        inScopeFiles,
        [
          `Spec ${spec}'s parent-principle does not resolve to a real constitutional standard.`,
          `  parent-principle: ${parent}`,
          '',
          'It must name (or contain) an exact article heading from docs/STANDARDS-REGISTRY.md.',
          'A hand-wave parent fails the same as none — name the standard this work is plainly an',
          'instance of, or amend the constitution to cover it (then the work is constitutional).',
        ].join('\n'),
      );
      break specPaperwork;
    }
  }
}
} // end specPaperwork

// ─── Step 7.5: orphan deferrals must be tracked ───────────────────────────
// Why: on 2026-05-20 PR #284 shipped four of five fixes for a version-skew
// failure class and explicitly deferred the fifth ("lifeline auto-restart on
// server upgrade — out of scope today"). Two days later that exact deferral
// produced the same outage. Per user feedback 2026-05-22: "WE NEED TO CHANGE
// THIS. Our development work should focus on COMPLETE features/fixes with NO
// deferrals." This check makes the rule structural: any spec that contains
// "deferred / out of scope today / follow-up / preemptive fix / NOT in this
// PR" language must explicitly track each instance (HTML comment marker
// `<!-- tracked: <id> -->` within 200 chars, or a frontmatter
// `deferrals-tracked` field). Override via INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS=1
// (logged for visibility).
//
// Detector patterns intentionally remain conservative over the complete
// document: headings, callouts, indented text, and standalone inline-code words
// can all carry real scope decisions. The one structural exclusion is a
// reference list for the shipped MigrationPerEntryAction CLOSED ENUM. A lone
// `deferred-in-flight` remains visible; the exemption requires another known
// enum member on the same line. This validates structured input rather than
// inferring meaning from Markdown or identifier shape.
// Patterns: { regex, requireUnnegated } — when requireUnnegated is true,
// we skip the match if the immediately-preceding chars contain "no ", "non-",
// "non ", "non", or "un" (so "no deferrals" / "non-deferred" / "undeferred"
// don't false-alarm).
//
// Reviewer feedback 2026-05-22: the prior implementation honored a
// `deferrals-tracked:` frontmatter wave-through that short-circuited the
// entire body scan. That was a loophole — a future author could write
// `deferrals-tracked: see below` and ship orphan deferrals with no
// validation. Closed: every body hit must have its own inline tracker
// marker within 200 chars. The §"Deferrals tracked" section in the spec is
// still useful as a human-readable catalog, but no longer a bypass.
// (The detector constants and findOrphanDeferrals live above Step 4.6, so the
// no-trace warn path can run this check before it exits.)

// The spec the trace names when it was read; in paperwork warn mode, when it
// was owed (no trace spec, or not readable), every readable staged spec
// instead: this check keeps refusing in warn mode (spec: "What stays refusing").
if (specContent !== undefined) enforceNoOrphanDeferrals(spec, specContent);
else for (const s of stagedSpecTexts()) enforceNoOrphanDeferrals(s.spec, s.content);

function enforceNoOrphanDeferrals(spec, content) {
  const orphans = findOrphanDeferrals(content);
  if (orphans.length > 0) {
    const override = process.env.INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS === '1';
    if (override) {
      // Log the override for visibility — every use is audited.
      try {
        const logPath = path.join(TRACES_DIR, 'orphan-deferral-overrides.jsonl');
        fs.mkdirSync(path.dirname(logPath), { recursive: true });
        fs.appendFileSync(
          logPath,
          JSON.stringify({
            at: new Date().toISOString(),
            spec,
            orphans,
            stagedFiles: inScopeFiles,
          }) + '\n',
        );
        console.warn(
          `[instar-dev-precommit] WARN: INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS=1 — ` +
          `${orphans.length} orphan deferral(s) in ${spec} bypassed and logged to ${path.relative(ROOT, logPath)}`,
        );
      } catch { /* logging is best-effort */ }
    } else {
      blockCommit(
        inScopeFiles,
        [
          `Spec ${spec} contains ${orphans.length} orphan deferral mention(s) — each must be tracked.`,
          '',
          ...orphans.map(o => `  • line ${o.lineNo}: "${o.match}"`),
          '',
          'Why this rule exists:',
          '  On 2026-05-20 a PR shipped 4 of 5 fixes for a failure class and',
          '  explicitly deferred the 5th. Two days later that exact deferral',
          '  produced the same outage. Deferrals are how regressions happen.',
          '',
          'How to resolve each one:',
          '  (a) Move the work into this PR (preferred — eliminates the deferral).',
          '  (b) Add a tracked marker within 200 chars of the mention:',
          '      `<!-- tracked: <id> -->` where <id> is an issue, topic, or',
          '      commitment-action ID that owns the follow-up.',
          '  (c) Rephrase the sentence so it no longer promises a deferral',
          '      (e.g. quote the historical phrase verbatim with surrounding',
          '      context that makes the non-prescriptive intent obvious).',
          '',
          'Emergency override (logged + audited):',
          '  INSTAR_DEV_ALLOW_ORPHAN_DEFERRALS=1 git commit ...',
          '  Use only when the deferral language is in a non-prescriptive context',
          '  (e.g. quoting an old spec). Every use lands in',
          '  .instar/instar-dev-traces/orphan-deferral-overrides.jsonl for review.',
        ].join('\n'),
      );
    }
  }
}

/** Readable staged specs (docs/specs/*.md, not the ELI16 overviews), read from the index. */
function stagedSpecTexts() {
  const out = [];
  for (const f of staged) {
    if (!/^docs\/specs\/[^/]+\.md$/.test(f) || f.endsWith('.eli16.md')) continue;
    try {
      out.push({
        spec: f,
        content: execFileSync('git', ['show', `:${f}`], {
          cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
        }).replace(/\r\n/g, '\n'),
      });
    } catch { /* deleted or unreadable in the index: nothing to scan */ }
  }
  return out;
}

// ─── Step 8: proposal-derived runbook gate (S-3) ─────────────────────────
// Per SELF-HEALING-REMEDIATOR-V2-SPEC §A11/§A22/§A32, runbook source files
// emitted by the SystemReviewer proposal pipeline must:
//   1. Reference a proposal that actually exists in
//      .instar/remediation/proposals-*/<id>.json on this checkout, AND
//   2. Carry a __producingAgentId const matching the proposal's
//      producingAgentId field.
// The CI gate (C-1) re-verifies at PR-merge time with full fleet visibility.
// This commit-time gate catches author mistakes before the PR is pushed.

const promotionGateResult = verifyProposalDerivedRunbooks({
  repoRoot: ROOT,
  files: staged,
});
if (!promotionGateResult.ok) {
  blockCommit(
    inScopeFiles,
    [
      'Proposal-derived runbook gate refused this commit:',
      `  ${promotionGateResult.reason}`,
      '',
      'See SELF-HEALING-REMEDIATOR-V2-SPEC.md §A11, §A22, §A32 for the rationale.',
      'The proposal pipeline (Tier-3 S-1) must emit __proposalDerivedFrom +',
      '__producingAgentId together, and the matching proposal JSON must be',
      'present at .instar/remediation/proposals-<machineId>/<id>.json.',
    ].join('\n'),
  );
}

// ─── Pass ────────────────────────────────────────────────────────────────

assertFrameworkGenerality(inScopeFiles, validTrace.trace);
assertOperatorSurfaceQuality(staged, validTrace.trace);
assertDelightTheUser([...staged, ...scopeOnlyPaths], validTrace.trace);
assertSelfActionDeclared(addedDiffText, inScopeFiles, validTrace.trace);
enforceDuplicateBuildBackstop(validTrace.trace);

if (paperworkOwed.length > 0) {
  console.error(
    `[instar-dev-precommit] OK (paperwork warn mode) — engineering checks passed; paperwork owed: ${paperworkOwed.join(', ')} ` +
      '(recorded in ~/.instar/paperwork-owed.jsonl).',
  );
  removeDupBuildMarkerOnCommitSuccess();
  process.exit(0);
}
console.error(
  `[instar-dev-precommit] OK — trace ${path.basename(validTrace.entry.file)} covers ${inScopeFiles.length} in-scope file(s), artifact ${validTrace.trace.artifactPath} verified, spec ${spec} is converged + approved` +
    `${REQUIRE_CONVERGENCE_REPORT ? ` + report-backed (${convergenceReportRel})` : ''}` +
    ` [cross-model: ${crossModelReview}], ELI16 overview ${eli16Rel} present (${eli16Result.charCount} chars), promotion-gate: ${promotionGateResult.reason}.`,
);
removeDupBuildMarkerOnCommitSuccess();
process.exit(0);

// Framework-generality review gate. Changes to the session launch/inject
// ABSTRACTION surface must explicitly state whether they work for ALL agentic
// frameworks (claude-code / codex-cli / gemini-cli / future), not just Claude.
// The CI test tests/unit/framework-agnosticism.test.ts catches the concrete
// "a framework lacks injection coverage" regression; THIS gate makes the review
// state the framework-generality reasoning in the side-effects artifact so the
// subtler Claude-specific assumptions get caught too. Scoped tight (these files
// change rarely) so normal commits pay nothing.
function assertFrameworkGenerality(inScopeFiles, trace) {
  const SURFACE = /(^|\/)(frameworkSessionLaunch|frameworkInjectionProcesses)\.ts$|(^|\/)messaging\/MessageDelivery\.ts$/;
  const touched = inScopeFiles.filter((f) => SURFACE.test(f));
  if (touched.length === 0) return;
  const artifactRel = trace.sideEffectsPath || trace.artifactPath;
  if (!artifactRel) return; // a missing artifact is already blocked upstream
  const artifactAbs = path.resolve(ROOT, artifactRel);
  if (!fs.existsSync(artifactAbs)) return;
  const content = fs.readFileSync(artifactAbs, 'utf8');
  const ADDRESSED =
    /framework[- ]?(general|agnostic)|all (current and future )?frameworks|every framework|per-framework|codex[- ]?cli|gemini[- ]?cli/i;
  if (!ADDRESSED.test(content)) {
    blockCommit(
      touched,
      [
        'Framework-generality review gate:',
        `  ${touched.join(', ')} change the session launch/inject ABSTRACTION,`,
        '  but the side-effects artifact never addresses whether this works for ALL',
        '  agentic frameworks (claude-code / codex-cli / gemini-cli / future) — not',
        '  just Claude.',
        '',
        '  Add a "## Framework generality" section: does this route through the',
        '  framework abstraction? Is it correct for codex-cli and gemini-cli, or is',
        '  it a Claude-specific assumption? (Standard: docs/STANDARDS-REGISTRY.md →',
        '  "Framework-Agnostic — and Framework-Optimizing".)',
      ].join('\n'),
    );
  }
}

// Operator-Surface Quality review gate (docs/STANDARDS-REGISTRY.md →
// "Operator-Surface Quality", CMT-1434). A change touching an operator surface
// (dashboard renderers/markup, approval pages, grant/secret forms) must answer
// the operator-surface-quality question in the side-effects artifact IN WRITING:
// does the surface lead with its primary action, expose zero raw internals,
// de-emphasize destructive actions, and work at phone width? A "reachable but
// bad" surface passes Mobile-Complete and still fails the operator (the
// 2026-06-12 "abysmal" Mandates-grant-form lesson) — this makes the quality
// question unskippable. Screen files are in the gate's inScope set (since the
// Delight the User change); we still scan the full STAGED set so a surface path
// the scope list misses is never skipped here. Scoped tight so a non-surface
// commit pays nothing. Companion to assertFrameworkGenerality.
function assertOperatorSurfaceQuality(stagedFiles, trace) {
  const touched = (stagedFiles || []).filter(isOperatorSurfaceFile);
  if (touched.length === 0) return;
  const artifactRel = trace.sideEffectsPath || trace.artifactPath;
  if (!artifactRel) return; // a missing artifact is already blocked upstream
  const artifactAbs = path.resolve(ROOT, artifactRel);
  if (!fs.existsSync(artifactAbs)) return;
  const content = fs.readFileSync(artifactAbs, 'utf8');
  // The artifact must engage the operator-surface-quality question (the §6b
  // section seeded by skills/instar-dev/templates/side-effects-artifact.md),
  // in the author's own words when it uses the template's §6b heading.
  let osqTemplate = '';
  try {
    osqTemplate = fs.readFileSync(path.join(ROOT, 'skills', 'instar-dev', 'templates', 'side-effects-artifact.md'), 'utf8');
  } catch { /* no template in this tree: the phrase test alone applies */ }
  if (!artifactAddressesOperatorSurfaceQuality(content, { templateText: osqTemplate })) {
    blockCommit(
      touched,
      [
        'Operator-Surface Quality review gate:',
        `  ${touched.join(', ')} change an OPERATOR SURFACE,`,
        '  but the side-effects artifact never answers the operator-surface-quality',
        '  question — a surface can be phone-reachable (Mobile-Complete) and still be',
        '  unusable (the 2026-06-12 "abysmal" Mandates grant-form lesson, CMT-1434).',
        '',
        '  Add the "## 6b. Operator-surface quality" section and answer in writing:',
        '  does the surface (1) lead with its primary action, (2) expose zero raw',
        '  internals as primary content, (3) de-emphasize destructive actions, and',
        '  (4) read in plain language at phone width? (Standard:',
        '  docs/STANDARDS-REGISTRY.md → "Operator-Surface Quality". Template:',
        '  skills/instar-dev/templates/side-effects-artifact.md §6b.)',
      ].join('\n'),
    );
  }
  // "Agent Proposes, Operator Approves" — the authorization-surface subset additionally
  // requires the artifact to confirm the operator is APPROVING (not authoring) and that
  // the authority text is SERVER-authored (not agent free-text — the display-integrity
  // corollary). Same structural-presence strength.
  const authTouched = (stagedFiles || []).filter(isAuthorizationSurfaceFile);
  if (authTouched.length > 0 && !artifactAddressesAgentProposesApproves(content)) {
    blockCommit(
      authTouched,
      [
        'Agent-Proposes-Operator-Approves review gate:',
        `  ${authTouched.join(', ')} change an AUTHORIZATION/APPROVAL surface,`,
        '  but the side-effects artifact never answers the agent-proposes/operator-approves',
        '  question. The operator must be APPROVING a server-authored request, never',
        '  AUTHORING authority from raw fields (the 2026-06-13 raw-JSON mandate-form lesson),',
        '  and the authority text they approve must be server-authored, never agent free-text.',
        '',
        '  Confirm in writing in the side-effects artifact: does the operator (1) approve a',
        '  pre-filled request rather than construct one, and (2) read an authority statement',
        '  authored by the SERVER from structured data, not agent-supplied free-text?',
        '  (Standard: docs/STANDARDS-REGISTRY.md → "Agent Proposes, Operator Approves".)',
      ].join('\n'),
    );
  }
  // "Operators Act in Taps, Not Text" clause (ws52-operator-tap-not-text, Part C arm 1).
  // MECHANICAL upgrade of §6b from prose-attestation to a real inspection of the
  // SURFACE FILE: an operator surface must never require the operator to paste raw
  // technical text (a JSON template in a textarea, an input labelled for a
  // fingerprint/token/base64/curl, or instructions to paste/author such text). The
  // 2026-06-13 raw-JSON mandate-form passed the prose gate; it must not pass this one.
  // Opt out ONLY with the explicit, co-located power-user marker (and that surface
  // must provably never be the default operator path — verified in review).
  for (const surface of touched) {
    const abs = path.resolve(ROOT, surface);
    if (!fs.existsSync(abs)) continue;
    const surfaceContent = fs.readFileSync(abs, 'utf8');
    const verdict = operatorSurfaceRequiresRawInput(surfaceContent);
    if (verdict.requiresRawInput && !verdict.hasPowerUserMarker) {
      blockCommit(
        [surface],
        [
          'Operators-Act-in-Taps-Not-Text gate:',
          `  ${surface} is an operator surface that REQUIRES the operator to paste/enter`,
          '  raw or technical text — a developer action, not an operator action:',
          ...verdict.reasons.map((r) => `    • ${r}`),
          '',
          '  Operators act in taps and plain-language choices; the UI must assemble any',
          '  structured data (JSON, fingerprints, IDs) from those taps. A flow needing raw',
          '  technical input is finished for an engineer, not its user (operator feedback,',
          '  2026-06-17; the 2026-06-13 raw-JSON mandate-form regression).',
          '',
          '  Fix: build the one-tap/selection surface so the operator never sees raw text.',
          '  If this is GENUINELY a power-user surface that is never the default operator',
          '  path, mark it explicitly and co-located:',
          '    /* operator-surface-power-user: <why this is never the default path> */',
          '  (Standard: docs/STANDARDS-REGISTRY.md → "Operator-Surface Quality" →',
          '  "Operators Act in Taps, Not Text" clause.)',
        ].join('\n'),
      );
    }
  }
}

// Delight the User review gate (docs/STANDARDS-REGISTRY.md → "Delight the User",
// a tree node under "Operator-Surface Quality"; spec
// docs/specs/delight-the-user-standard.md). Operator-Surface Quality is the
// floor (reachable, plain, phone width). A screen can clear it and still be
// unpleasant — the 2026-11-18 Work Board card did. So a change touching any
// user-facing surface must answer, in the side-effects artifact, whether the
// screen delights (clear hierarchy, one obvious next action, calm spacing and
// type, no internal ids or raw formatting, polish matched across Mac, iPhone,
// Android and dashboard) AND name the before/after screenshots it was reviewed
// against (files that exist at commit time), or attest "no visible change"
// with a reason. ATTESTATION, not a taste verdict: whether the screen actually
// delights is held by the change's independent review and by the person
// (docs/signal-vs-authority.md). Scans the full STAGED set.
function assertDelightTheUser(stagedFiles, trace) {
  const touched = (stagedFiles || []).filter(isUserFacingSurfaceFile);
  if (touched.length === 0) return;
  const artifactRel = trace.sideEffectsPath || trace.artifactPath;
  if (!artifactRel) return; // a missing artifact is already blocked upstream
  const artifactAbs = path.resolve(ROOT, artifactRel);
  if (!fs.existsSync(artifactAbs)) return;
  const content = fs.readFileSync(artifactAbs, 'utf8');
  let templateText = '';
  try {
    templateText = fs.readFileSync(path.join(ROOT, 'skills', 'instar-dev', 'templates', 'side-effects-artifact.md'), 'utf8');
  } catch { /* no template in this tree: copied guidance simply counts as prose */ }
  const verdict = artifactAnswersDelight(content, { root: ROOT, fileExists: defaultFileExists, fileIdentity: defaultFileIdentity, templateText });
  if (verdict.ok && !verdict.screenshots.noVisibleChange) {
    // "Every screen change is reviewed against before/after screenshots":
    // a Tier-1 screen commit has no other reviewer, so the second pass is
    // required here and bound to the pictures by name.
    const review = secondPassReviewedScreenshots(content, trace, verdict.screenshots.pairs);
    if (!review.ok) verdict.reasons.push(...review.reasons);
  }
  if (verdict.reasons.length === 0) return;
  blockCommit(
    touched,
    [
      'Delight the User review gate:',
      `  ${touched.join(', ')} change a screen a person sees, but the side-effects`,
      '  artifact does not answer the delight question with its screenshots:',
      ...verdict.reasons.map((r) => `    • ${r}`),
      '',
      '  Add the "## 6c. Delight the user" section and answer in writing: does the',
      '  screen read at a glance (clear visual hierarchy, one obvious next action,',
      '  calm spacing and type, no internal ids or raw formatting, polish matched',
      '  across Mac, iPhone, Android and dashboard)? Then name the screenshots:',
      '    - Before: <path to the screen before this change>   (or "none — new screen: <why>")',
      '    - After: <path to the screen after this change>',
      '  (one Before/After pair per screen the change touches; a removed screen keeps',
      '  its Before and writes "After: none — screen removed: <why>"). A second reader',
      '  then reviews the pictures: write-trace --second-pass true --reviewer-concurred',
      '  true, and the artifact\'s "Second-pass review" section names each picture.',
      '  or, when nothing a person sees changes:',
      '    - Screenshots: no visible change — <what changed and why nothing moves>',
      '  (Standard: docs/STANDARDS-REGISTRY.md → "Delight the User". Template:',
      '  skills/instar-dev/templates/side-effects-artifact.md §6c.)',
    ].join('\n'),
  );
}

// Self-Action Convergence gate (docs/specs/self-action-convergence.md → E3).
// The light (Tier-1) path is where #1035 (swap-thrash) slipped through with no
// adversarial reviewer. When an ADDED diff introduces/modifies a self-action
// emit (restart|swap|respawn|spawn|notify|retry|re-drive|kill) AND a src/ file
// is touched, the change must declare the `unbounded-self-action` class in the
// TRACE — either a real classClosure declaration (guard|gap) OR an explicit
// negative declaration (closure:'n/a' + reason) — the trace-level analog of the
// D4 lint's allowlist. A genuine one-shot user-driven call costs one attested
// line, never an unescapable block.
//
// FAIL-OPEN on tooling failure (the safe asymmetry): empty addedDiffText, no
// src/ file, or an unreadable artifact does NOT fire — a false-negative here is
// backstopped by the E2 CI lint; a false-positive that blocked all commits
// would sever the developer's ability to ship. Called at BOTH pass-through
// points (enforceTier1 + the Tier-2 fall-through) — the both-call-sites detail
// is load-bearing (the light path is where #1035 escaped).
function assertSelfActionDeclared(addedDiffText, inScopeFilesArg, trace) {
  const verdict = selfActionDeclarationVerdict({
    addedDiffText,
    inScopeFiles: inScopeFilesArg,
    classClosure: trace && trace.classClosure,
  });
  if (!verdict.required) return; // fail-open / not a self-action change

  if (!verdict.satisfied) {
    blockCommit(
      inScopeFilesArg,
      [
        'Self-Action Convergence gate:',
        '  This change ADDS or modifies a self-triggered action in src/ (a',
        '  restart / swap / respawn / spawn / notify / retry / re-drive / kill),',
        '  but the trace carries no `unbounded-self-action` class declaration.',
        '',
        '  A self-triggered action must be proven to CONVERGE under sustained',
        '  pressure (not just be individually correct). Declare it in your trace:',
        '',
        '  • If it is a self-triggered controller — register it in',
        '    src/testing/selfActionRegistry.ts (so tests/unit/self-action-convergence.test.ts',
        '    proves it settles) and declare closure:"guard" citing that ratchet:',
        '      node scripts/class-closure-declare.mjs --to-trace \\',
        '        --class unbounded-self-action --closure guard \\',
        '        --citation tests/unit/self-action-convergence.test.ts \\',
        '        --enforcement ratchet --how-caught "<convergence argument: steady-state bound + settling brake>"',
        '',
        '  • If the guard is out of THIS change\'s scope — closure:"gap" with a',
        '    tracked evolution-action id (--closure gap --gap-item <id>).',
        '',
        '  • If it is genuinely a ONE-SHOT / user-driven action (not a',
        '    self-triggered loop) — an explicit negative declaration:',
        '      { "defectClass": "unbounded-self-action", "closure": "n/a",',
        '        "reason": "one-shot user-driven action, not a self-triggered loop" }',
        '',
        '  (Standard: docs/STANDARDS-REGISTRY.md → "Capacity Safety — No Unbounded',
        '  Self-Action". Spec: docs/specs/self-action-convergence.md → Part E3.)',
      ].join('\n'),
    );
  }

  // Mirror check (the display-only human mirror — the two hosts #1347 uses).
  // Fail-OPEN if the artifact is unreadable.
  const artifactRel = trace && (trace.sideEffectsPath || trace.artifactPath);
  if (artifactRel) {
    const abs = path.resolve(ROOT, artifactRel);
    if (fs.existsSync(abs)) {
      const content = fs.readFileSync(abs, 'utf8');
      if (!/unbounded-self-action/.test(content)) {
        blockCommit(
          inScopeFilesArg,
          [
            'Self-Action Convergence gate (mirror):',
            '  The trace declares the unbounded-self-action class, but the staged',
            `  side-effects artifact (${artifactRel}) never mentions it — the`,
            '  display-only human mirror must AGREE with the machine-readable trace',
            '  declaration (the two hosts #1347 uses).',
            '',
            '  Add the class-closure declaration to the side-effects artifact\'s',
            '  "## Class-Closure Declaration" section.',
          ].join('\n'),
        );
      }
    }
  }
}

// Duplicate-build guard — precommit PRESENCE backstop
// (docs/specs/duplicate-build-guard.md §3.4, second enforced moment).
// PRESENCE-ONLY: it gates on the trace FIELD existing, never on the verdict's
// VALUE — it MUST accept decision:"proceed" on a likely-duplicate (the human
// is the authority; a value-gate would make this validator a meaning-authority,
// forbidden by docs/signal-vs-authority.md; the "hard-invariant validation"
// carve-out is exactly what a structural field-validator is). It DOES
// distinguish the §3.4 `check-errored` auto-stub from an author disposition:
// the stub satisfies presence (never wedges the commit) but WARNS loudly.
//
// Rollout scoping (spec §5 + first-ship compatibility): the backstop only
// REFUSES a missing field when the guard is provably live for THIS build —
// either INSTAR_DUP_BUILD_CHECK is explicitly on, or the build-start check
// actually ran here (its stub exists in this worktree, so the trace SHOULD
// carry the field — re-running write-trace.mjs folds it in). Traces written
// before the guard existed (env unset, no stub) get a loud WARN, never a
// refusal. INSTAR_DUP_BUILD_CHECK=off no-ops the whole backstop.
// §3.2 terminal lifecycle: at commit success the build's in-flight ledger
// marker is REMOVED (mirrors PendingInjectStore "recorded at spawn, cleared
// after"). Fail-open: any error is swallowed — marker cleanup must never
// block a commit; a leaked marker self-heals via liveness + compaction.
function removeDupBuildMarkerOnCommitSuccess() {
  try {
    const mode = String(process.env.INSTAR_DUP_BUILD_CHECK ?? '').toLowerCase();
    if (mode === 'off' || mode === '0' || mode === 'false') return;
    if (!fs.existsSync(path.join(ROOT, '.instar', 'dup-build-check.json'))) return;
    execFileSync('node', [path.join(ROOT, 'scripts', 'lib', 'duplicate-build-check.mjs'), '--remove-marker'], {
      cwd: ROOT,
      timeout: 3000,
      stdio: 'ignore',
    });
  } catch { /* fail-open — never block the commit on cleanup */ }
}

function enforceDuplicateBuildBackstop(trace) {
  try {
    const mode = String(process.env.INSTAR_DUP_BUILD_CHECK ?? '').toLowerCase();
    if (mode === 'off' || mode === '0' || mode === 'false') return;
    const explicitlyOn = mode === 'on' || mode === '1' || mode === 'true';

    const field = trace && trace.duplicateBuildCheck;
    if (field && typeof field === 'object' && !Array.isArray(field)) {
      if (field.verdict === 'check-errored') {
        // Presence satisfied — but a build that ran on a FAILED check is a
        // visible second-look signal, not silently indistinguishable from an
        // author-reviewed proceed (§3.4). WARN, never block.
        console.error('');
        console.error('┌──────────────────────────────────────────────────────────────────┐');
        console.error('│  ⚠ DUPLICATE-BUILD CHECK ERRORED (fail-open auto-stub).           │');
        console.error('│    This build proceeded WITHOUT a working duplicate-build check.  │');
        console.error('│    NOT blocked — but give the overlap question a second look:     │');
        console.error('│    node scripts/lib/duplicate-build-check.mjs <specPath>          │');
        console.error('└──────────────────────────────────────────────────────────────────┘');
        console.error('');
      }
      return; // presence-only — the verdict's VALUE is never gated on.
    }

    const stubExists = fs.existsSync(path.join(ROOT, '.instar', 'dup-build-check.json'));
    if (explicitlyOn || stubExists) {
      blockCommit(
        inScopeFiles,
        [
          'Duplicate-build backstop: the trace carries no duplicateBuildCheck field.',
          '',
          'The duplicate-build guard is live for this build' +
            (stubExists ? ' (its check stub exists at .instar/dup-build-check.json)' : ' (INSTAR_DUP_BUILD_CHECK is on)') + ',',
          'so the trace must record the check verdict + your proceed/abandon disposition.',
          '',
          'Fix:',
          '  1. Run the check (if you have not): node scripts/lib/duplicate-build-check.mjs <specPath>',
          '  2. On a verify/likely-duplicate verdict, record your disposition:',
          '     node scripts/lib/duplicate-build-check.mjs --record-disposition --decision proceed --reason "…" [--ack EV-1]',
          '  3. Re-run write-trace.mjs (it folds the stub into the trace) and commit fresh.',
          '',
          'This backstop is PRESENCE-ONLY: it never gates on the verdict value —',
          'a recorded proceed-on-likely-duplicate passes (you are the authority).',
          '(docs/specs/duplicate-build-guard.md §3.4; off-switch: INSTAR_DUP_BUILD_CHECK=off)',
        ].join('\n'),
      );
    } else {
      // Guard not yet live for this build — advisory only (a trace written
      // before the guard existed must not be refused retroactively).
      console.error(
        '[instar-dev-precommit] note: trace has no duplicateBuildCheck field (duplicate-build guard not live for this build — advisory only).',
      );
    }
  } catch {
    // Fail-open (FD5): the backstop must never crash the gate on its own bug.
    // (blockCommit exits the process directly, so a real refusal never lands here.)
  }
}

// Paperwork warn mode, trace owed: no trace means the trace-reading checks
// have no subject (the owed 'instar-dev-trace' record covers them). What needs
// no trace still runs and still refuses: the proposal-derived runbook gate,
// and the trace-declaration gates called with an empty trace (self-action
// convergence refuses a self-action change; the duplicate-build backstop
// refuses when its guard is live). Never reached in refuse mode.
function finishWithoutTrace() {
  const runbooks = verifyProposalDerivedRunbooks({ repoRoot: ROOT, files: staged });
  if (!runbooks.ok) {
    blockCommit(
      inScopeFiles,
      [
        'Proposal-derived runbook gate refused this commit:',
        `  ${runbooks.reason}`,
        '',
        'See SELF-HEALING-REMEDIATOR-V2-SPEC.md §A11, §A22, §A32 for the rationale.',
      ].join('\n'),
    );
  }
  for (const s of stagedSpecTexts()) enforceNoOrphanDeferrals(s.spec, s.content);
  const noTrace = {};
  assertFrameworkGenerality(inScopeFiles, noTrace);
  assertOperatorSurfaceQuality(staged, noTrace);
  assertDelightTheUser([...staged, ...scopeOnlyPaths], noTrace);
  assertSelfActionDeclared(addedDiffText, inScopeFiles, noTrace);
  enforceDuplicateBuildBackstop(noTrace);
  console.error(
    `[instar-dev-precommit] OK (paperwork warn mode) — no trace; paperwork owed: ${paperworkOwed.join(', ')} ` +
      '(recorded in ~/.instar/paperwork-owed.jsonl).',
  );
  removeDupBuildMarkerOnCommitSuccess();
  process.exit(0);
}

function blockCommit(files, reason) {
  console.error('');
  console.error('╔════════════════════════════════════════════════════════════════════╗');
  console.error('║  /instar-dev gate — commit BLOCKED                                 ║');
  console.error('╚════════════════════════════════════════════════════════════════════╝');
  console.error('');
  console.error('In-scope staged files requiring side-effects review:');
  for (const f of files) console.error(`  • ${f}`);
  console.error('');
  console.error('Reason:');
  reason.split('\n').forEach((line) => console.error(`  ${line}`));
  console.error('');
  console.error('See docs/signal-vs-authority.md and skills/instar-dev/SKILL.md for details.');
  console.error('');
  process.exit(1);
}

// ─── Audit writer ─────────────────────────────────────────────────────────
// Append exactly one JSON line to .instar/instar-dev-decisions.jsonl for every
// in-scope commit (regardless of tier branch). Best-effort: a logging failure
// must never crash the gate.
//
// The line is then STAGED so it rides the very commit it describes. Without
// this, a pre-commit-hook append always lands AFTER staging, leaving the line
// uncommitted in the building worktree's tracked decisions file — one-PR
// worktrees never commit it, worktree reclaim deletes it, and the audit trail
// silently leaks (the task-#62 "decision-audit didn't fire" mystery: it DID
// fire, the line just evaporated with the worktree). If the commit is later
// blocked by the gate, the staged line simply rides the retry commit — both
// lines describe real gate evaluations.
function writeDecisionAudit({ slug, suggestedTier, declaredTier, riskFloor, riskFloorReasons, belowFloor, files, loc, scopeFiles, addedLines, deletedLines, causalAutopsy = null, classClosure = null, constitutionalReview = null }) {
  let attemptedPath = null;
  let written = false;
  try {
    fs.mkdirSync(DECISIONS_DIR, { recursive: true });
    const ts = new Date().toISOString();
    // Filename: sortable timestamp + sanitized slug → chronological `ls`,
    // and a DISTINCT file per decision so parallel PRs can never conflict
    // on the audit trail (each adds its own file; git merges additions of
    // different paths trivially, including GitHub's server-side merge).
    const safeSlug = String(slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
    let entryPath = path.join(DECISIONS_DIR, `${ts.replace(/[:.]/g, '-')}-${safeSlug}.json`);
    let n = 1;
    while (fs.existsSync(entryPath)) {
      entryPath = path.join(DECISIONS_DIR, `${ts.replace(/[:.]/g, '-')}-${safeSlug}-${n++}.json`);
    }
    const entryData = {
      ts,
      slug,
      // HEAD when the gate ran: outside `judgment`, so it is present even when
      // the block fails (docs/specs/judgment-call-rating.md).
      headCommit: headCommitOf(gitIo(ROOT)),
      suggestedTier,
      declaredTier,
      // riskFloor (the number) keeps the entry self-contained for later review
      // without re-running the classifier — not just the derived belowFloor.
      riskFloor,
      riskFloorReasons,
      belowFloor,
      files,
      loc,
      scope: {
        // Any value but the old 'staged-in-scope-additions-plus-deletions':
        // decision-audit-presence-check.mjs reads that one as a record written
        // before deleted paths entered scope.
        basis: 'staged-in-scope-paths-including-deleted',
        files: scopeFiles,
        addedLines,
        deletedLines,
      },
      // Causal autopsy (directive 2026-06-05): what caused the issue this
      // commit fixes — prior-pr / environment-shift / new-code / latent /
      // unknown, with linked PRs. null = not declared (advisory in slice 1).
      // This is THE meta-analysis substrate: convergence vs whack-a-mole is
      // a query over these entries, not archaeology.
      causalAutopsy,
      constitutionalReview,
      // Class-closure declaration (docs/specs/class-closure-gate.md +
      // self-action-convergence.md → E3): persisted from the instar-dev TRACE
      // into the machine-readable decision-audit host the CI class-closure lint
      // reads — closing the chicken-and-egg (the trace is authored before the
      // commit; the entry is written by this hook). null = not declared.
      classClosure,
      // Finalized by the process exit handler below: 'pass' when the gate
      // allowed the commit, 'blocked' otherwise. The riding-the-retry design
      // (a blocked evaluation's entry rides the next successful commit, see
      // header comment) is deliberate — but without a verdict, a rode-along
      // entry written under a stale/unresolved trace slug READS as a real
      // shipped decision for that slug. Live recurrence (2026-06-05): both
      // echo (#836) and codey (#842) shipped mislabeled "unknown"/foreign-slug
      // entries in one day. The verdict makes every entry self-describing.
      verdict: 'pending',
    };
    attemptedPath = entryPath;
    fs.writeFileSync(entryPath, JSON.stringify(entryData, null, 2) + '\n');
    written = true;
    execSync(`git add ${JSON.stringify(path.relative(ROOT, entryPath))}`, { cwd: ROOT });
    pendingAuditEntry = { entryPath, entryData };
    return entryPath;
  } catch (err) {
    // Never crash the gate here. A blocked commit's record stays best-effort;
    // a commit that would PASS is refused by the exit handler (Change 2).
    if (written && attemptedPath) {
      try {
        const data = JSON.parse(fs.readFileSync(attemptedPath, 'utf8'));
        data.verdict = 'blocked';
        fs.writeFileSync(attemptedPath, JSON.stringify(data, null, 2) + '\n');
      } catch { /* best-effort */ }
    }
    decisionRecordFailure = { entryPath: attemptedPath, message: err instanceof Error ? err.message : String(err) };
    return null;
  }
}

/** Per-file added/deleted lines for the record's in-scope files (renames split). */
function stagedPerFileLines() {
  try {
    const out = execFileSync('git', ['diff', '--cached', '--numstat', '--no-renames', '-z', '--', ...inScopeFiles], { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    const rows = [];
    for (const rec of out.split('\0')) {
      const m = /^(-|\d+)\t(-|\d+)\t(.+)$/.exec(rec.replace(/^\n/, ''));
      if (!m) continue;
      rows.push({ path: m[3], added: m[1] === '-' ? null : Number(m[1]), deleted: m[2] === '-' ? null : Number(m[2]) });
    }
    return rows;
  } catch {
    return inScopeFiles.map((f) => ({ path: f, added: null, deleted: null }));
  }
}

/**
 * Patch the pending record with the judgment block, built from the same
 * trace the record's other fields came from (freshestTrace). Called once on
 * the Tier 1 path (in enforceTier1, before its exit) and once on the Tier 2+
 * path (after Step 5). Never throws: a failure becomes `judgment.error`.
 */
function attachJudgment(validated, artifactBuffer = null) {
  if (!pendingAuditEntry || !freshestTrace || !freshestTraceEntry) return;
  try {
    // Read inside the try: a trace that vanished after Step 5 is an error in
    // the block, never a refusal.
    if (validated && validated.file) validated = { path: validated.path, buffer: fs.readFileSync(validated.file) };
    pendingAuditEntry.entryData.judgment = buildJudgmentBlockSafe({
      trace: freshestTrace,
      tracePath: path.relative(ROOT, freshestTraceEntry.file),
      traceBuffer: freshestTraceBuffer,
      validated,
      tier: validated ? (declaredTier ?? 2) : 1,
      lines: stagedPerFileLines(),
      artifactBuffer,
      io: gitIo(ROOT),
    });
  } catch (err) {
    pendingAuditEntry.entryData.judgment = { version: 1, error: (err instanceof Error ? err.message : String(err)).slice(0, 500) };
  }
}

// ── Verdict finalization ──────────────────────────────────────────────────
// The process 'exit' handler that finalizes each entry's verdict is
// registered next to the pendingAuditEntry declaration near the top of this
// file (it must be registered BEFORE the top-level gate flow can exit). One
// hook covers every exit path: enforceTier1's process.exit(0), the Tier-2
// fall-through, and every blockCommit.

// ─── Tier-1 lite enforcement ──────────────────────────────────────────────
// Tier-1 requirement set: a staged ELI16 (trace.eli16Path) passing the length
// check + a staged side-effects artifact (trace.sideEffectsPath, sha-matched if
// trace.artifactSha256 is present). NO specPath / review-convergence / approved.
// On success this PASSES the whole gate (process.exit(0)); on any failure it
// blockCommit()s with a Tier-1-specific message.
function enforceTier1(trace, traceFile) {
  const traceName = path.basename(traceFile);

  // Every refusal below is trace/artifact paperwork ('instar-dev-trace'): in
  // refuse mode paperworkBlock exits exactly as blockCommit did, in the same
  // order; in paperwork warn mode it records the owed item and the nested
  // branches skip what depended on the missing piece.
  // ── ELI16 (request overview) ──
  const eli16Rel = trace.eli16Path;
  let eli16Content = '';
  if (!eli16Rel) {
    paperworkBlock(
      'instar-dev-trace',
      inScopeFiles,
      [
        `Tier-1 trace ${traceName} does not declare an ELI16 overview (trace.eli16Path is missing).`,
        '',
        'A Tier-1 commit still requires a plain-English ELI16 overview of the',
        'change. Write it, stage it, and set "eli16Path": "<relative-path>" in the trace.',
      ].join('\n'),
    );
  } else if (!fs.existsSync(path.resolve(ROOT, eli16Rel))) {
    paperworkBlock(
      'instar-dev-trace',
      inScopeFiles,
      `Tier-1 ELI16 overview ${eli16Rel} (trace.eli16Path) does not exist.`,
    );
  } else {
    if (!staged.includes(eli16Rel)) {
      paperworkBlock(
        'instar-dev-trace',
        inScopeFiles,
        [
          `Tier-1 ELI16 overview ${eli16Rel} is not staged for commit.`,
          'It must ship alongside the change.',
        ].join('\n'),
      );
    }
    eli16Content = fs.readFileSync(path.resolve(ROOT, eli16Rel), 'utf8');
    if (eli16Content.trim().length < MIN_ELI16_CHARS) {
      paperworkBlock(
        'instar-dev-trace',
        inScopeFiles,
        [
          `Tier-1 ELI16 overview ${eli16Rel} is too short`,
          `(${eli16Content.trim().length} chars, need ${MIN_ELI16_CHARS}).`,
          '',
          "A stub isn't an overview — write a real one.",
          'See skills/instar-dev/templates/eli16-overview.md for the expected shape.',
        ].join('\n'),
      );
    }
  }

  // ── Side-effects artifact ──
  const sideEffectsRel = trace.sideEffectsPath;
  let sideEffectsBuffer = null;
  if (!sideEffectsRel) {
    paperworkBlock(
      'instar-dev-trace',
      inScopeFiles,
      [
        `Tier-1 trace ${traceName} does not declare a side-effects artifact (trace.sideEffectsPath is missing).`,
        '',
        'A Tier-1 commit still requires a side-effects review artifact. Write it,',
        'stage it, and set "sideEffectsPath": "<relative-path>" in the trace.',
      ].join('\n'),
    );
  } else if (!fs.existsSync(path.resolve(ROOT, sideEffectsRel))) {
    paperworkBlock(
      'instar-dev-trace',
      inScopeFiles,
      `Tier-1 side-effects artifact ${sideEffectsRel} (trace.sideEffectsPath) does not exist.`,
    );
  } else {
    if (!staged.includes(sideEffectsRel)) {
      paperworkBlock(
        'instar-dev-trace',
        inScopeFiles,
        [
          `Tier-1 side-effects artifact ${sideEffectsRel} is not staged for commit.`,
          'It must ship alongside the change.',
        ].join('\n'),
      );
    }
    sideEffectsBuffer = fs.readFileSync(path.resolve(ROOT, sideEffectsRel));
    const sideEffectsContent = sideEffectsBuffer.toString('utf8');
    if (sideEffectsContent.trim().length < MIN_ARTIFACT_CHARS) {
      paperworkBlock(
        'instar-dev-trace',
        inScopeFiles,
        `Tier-1 side-effects artifact ${sideEffectsRel} is too short ` +
          `(${sideEffectsContent.trim().length} chars, need ${MIN_ARTIFACT_CHARS}).`,
      );
    }
    // sha-match exactly as the existing artifact logic, when a sha is recorded.
    if (trace.artifactSha256) {
      const sha = artifactSha256(sideEffectsContent);
      if (trace.artifactSha256 !== sha) {
        paperworkBlock(
          'instar-dev-trace',
          inScopeFiles,
          [
            `Tier-1 side-effects artifact ${sideEffectsRel} sha mismatch —`,
            `trace records ${String(trace.artifactSha256).slice(0, 12)}… but the staged bytes hash to ${sha.slice(0, 12)}….`,
            `If the current artifact is correct, set "artifactSha256": "${sha}" in the trace,`,
            're-stage BOTH the artifact and the trace, and commit fresh (do NOT amend).',
          ].join('\n'),
        );
      }
    }
  }

  assertFrameworkGenerality(inScopeFiles, trace);
  assertOperatorSurfaceQuality(staged, trace);
  assertDelightTheUser([...staged, ...scopeOnlyPaths], trace);
  assertSelfActionDeclared(addedDiffText, inScopeFiles, trace);
  enforceDuplicateBuildBackstop(trace);

  if (paperworkOwed.length > 0) {
    console.error(
      `[instar-dev-precommit] OK (Tier 1, paperwork warn mode) — engineering checks passed; paperwork owed: ${paperworkOwed.join(', ')} ` +
        '(recorded in ~/.instar/paperwork-owed.jsonl).',
    );
  } else {
    console.error(
      `[instar-dev-precommit] OK (Tier 1) — trace ${traceName} covers ${inScopeFiles.length} in-scope file(s), ` +
        `ELI16 ${eli16Rel} (${eli16Content.trim().length} chars) + side-effects ${sideEffectsRel} staged & verified. ` +
        `No converged spec required for Tier 1.`,
    );
  }
  attachJudgment(null, sideEffectsBuffer);
  removeDupBuildMarkerOnCommitSuccess();
  process.exit(0);
}
