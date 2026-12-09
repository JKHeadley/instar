#!/usr/bin/env node
/**
 * Fast pre-push gate — runs BEFORE the test suite to catch common issues early.
 *
 * Checks:
 *   1. NEXT.md exists and has required sections (saves ~4min if missing)
 *   2. package.json version was incremented from the latest published guide
 *
 * This is intentionally lightweight — no imports from src/, no TypeScript,
 * no test framework. Just reads files and exits.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateGuideContent } from './upgrade-guide-validator.mjs';
import { assembleNextMd, gatherFragmentInputs, hasInternalOnlyMarker } from './assemble-next-md.mjs';
import { checkReleaseFragment } from './check-release-fragment.mjs';
import { detectReleaseCut } from './release-cut-diff.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const upgradesDir = path.join(ROOT, 'upgrades');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
const version = pkg.version;

// Section list kept here only for the "no upgrade guide found" error
// message. The full per-section validation now flows through
// validateGuideContent (which has its own canonical REQUIRED_SECTIONS).
const REQUIRED_SECTIONS = [
  '## What Changed',
  '## What to Tell Your User',
  '## Summary of New Capabilities',
];

let errors = [];
let warnings = [];

/**
 * The one repository whose main this gate verifies live: the public instar repository on GitHub.
 * A push whose effective destination is anything else (a fork, a local test remote) keeps today's
 * behaviour and makes no claim about GitHub's main.
 */
const CANONICAL_TARGET = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)JKHeadley\/instar(?:\.git)?\/?$/i;
const CANONICAL_READ_URL = 'https://github.com/JKHeadley/instar.git';

/**
 * GitHub's main, read with `git ls-remote https://github.com/JKHeadley/instar.git refs/heads/main`
 * from outside any repository and with no global, system or command-line git config, so no
 * url.*.insteadOf (or any other setting) can redirect the read. Returns { sha } only for exactly
 * one well-formed `<sha>\trefs/heads/main` line; otherwise { problem }. There is no override.
 */
function readCanonicalMain(gitArgs) {
  let out;
  try { out = gitArgs(['ls-remote', CANONICAL_READ_URL, 'refs/heads/main'], { timeout: 15_000, isolated: true }); }
  catch (err) { return { problem: err && err.code === 'ETIMEDOUT' ? 'GitHub did not answer within 15 seconds' : 'GitHub could not be reached' }; }
  const lines = out.split('\n').filter(Boolean);
  if (lines.length === 0) return { problem: 'GitHub reported no main branch' };
  const match = lines.length === 1 && /^([0-9a-f]{40})\trefs\/heads\/main$/.exec(lines[0]);
  return match ? { sha: match[1] } : { problem: "GitHub's answer for main could not be read" };
}

/** An environment for a git call that reads only its own arguments: no repository, no config files. */
function isolatedGitEnv() {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  for (const key of Object.keys(env)) {
    if (/^GIT_(DIR|WORK_TREE|COMMON_DIR|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|NAMESPACE|CONFIG|CONFIG_PARAMETERS|CONFIG_COUNT|CONFIG_KEY_\d+|CONFIG_VALUE_\d+|ASKPASS)$/.test(key)) delete env[key];
  }
  delete env.SSH_ASKPASS;
  return env;
}

// ── Paperwork mode (scripts/lib/paperwork-mode.mjs) ───────────────────
// One switch, OFF by default: with INSTAR_PAPERWORK_MODE=warn (or
// ~/.instar/paperwork-mode containing "warn") the PAPERWORK checks below
// (sections 1, 2, 3c, 5) warn and append an owed record instead of
// refusing. Engineering checks keep refusing either way, and so does 3b: the
// landing tool refuses the same miss with no switch, after the full run. Loaded dynamically so
// a fixture that copies only this gate (without scripts/lib/) still runs in
// refuse mode — exactly today's behavior.
let paperworkLib = null;
try {
  paperworkLib = await import('./lib/paperwork-mode.mjs');
} catch {
  paperworkLib = null;
}
const paperworkWarn = paperworkLib !== null && paperworkLib.resolvePaperworkMode() === 'warn';
if (paperworkWarn) console.log(paperworkLib.paperworkModeBanner());

/** A failed paperwork check: refuse (default) or warn-and-record (warn mode). */
function paperworkError(check, message) {
  if (!paperworkWarn) {
    errors.push(message);
    return;
  }
  paperworkLib.owePaperwork({ hook: 'pre-push', check, message, cwd: ROOT });
}

// ── 1. Release-note validation (fragment-aware) ───────────────────────
//
// Release notes are authored as per-PR FRAGMENTS in upgrades/next/<slug>.md
// (so concurrent PRs never collide on a single shared NEXT.md). The pre-push
// gate validates the ASSEMBLED result — fragments folded together with any
// legacy upgrades/NEXT.md — so a PR that ships only a fragment passes the same
// section/content checks the publish gate enforces. We assemble in-memory and
// NEVER write NEXT.md to disk here: the PR keeps its fragment, not a generated
// guide. publish.yml runs the real assemble step before publishing.

const versionedGuidePath = path.join(upgradesDir, `${version}.md`);
const versionedGuideExists = fs.existsSync(versionedGuidePath);

// Assemble fragments + legacy NEXT.md in-memory.
let assembledContent = null;
let assembleError = null;
{
  const { inputs } = gatherFragmentInputs(upgradesDir);
  if (inputs.length > 0) {
    try {
      assembledContent = assembleNextMd(inputs);
    } catch (err) {
      assembleError = err instanceof Error ? err.message : String(err);
    }
  }
}

// The active guide for validation: the assembled fragments/NEXT.md (in-flight
// release notes) win when present; otherwise fall back to the versioned guide
// (post-release-cut state, when NEXT.md has been renamed and no new fragment is
// staged yet).
const activeGuideLabel = assembledContent !== null
  ? 'assembled release notes (upgrades/next/*.md + NEXT.md)'
  : (versionedGuideExists ? `${version}.md` : null);

if (assembleError) {
  // A malformed fragment must fail the push loudly — the same loud failure the
  // publish workflow would hit.
  paperworkError('release-note-format', `Release-note fragments are malformed: ${assembleError}`);
} else if (assembledContent !== null) {
  // Run the shared validator (same checks as check-upgrade-guide.js at publish
  // time). This catches the publish-blocker bugs that previously slipped past
  // pre-push: inline code / fenced blocks / camelCase config keys in "What to
  // Tell Your User", and missing "## Evidence" when "What Changed" claims a fix.
  // Before this gate, those defects only surfaced as silently-dropped publish
  // runs on main — agents never received the merged code.
  const validatorIssues = validateGuideContent(assembledContent);
  for (const issue of validatorIssues) {
    paperworkError('release-note-format', `${activeGuideLabel}: ${issue}`);
  }
} else if (versionedGuideExists) {
  const content = fs.readFileSync(versionedGuidePath, 'utf-8');
  const validatorIssues = validateGuideContent(content);
  for (const issue of validatorIssues) {
    paperworkError('release-note-format', `${version}.md: ${issue}`);
  }
} else {
  paperworkError(
    'release-note-missing',
    `No upgrade guide found. Create a release-note fragment ` +
    `upgrades/next/<slug>.md (or legacy upgrades/NEXT.md) with sections: ${REQUIRED_SECTIONS.join(', ')}`
  );
}

// ── 2. Version increment check ────────────────────────────────────────

// Find the latest published version from existing upgrade guides
const publishedVersions = fs.existsSync(upgradesDir)
  ? fs.readdirSync(upgradesDir)
      .map(f => /^(\d+)\.(\d+)\.(\d+)\.md$/.exec(f))
      .filter(Boolean)
      .map(m => ({
        str: `${m[1]}.${m[2]}.${m[3]}`,
        parts: [+m[1], +m[2], +m[3]],
      }))
      .sort((a, b) => {
        for (let i = 0; i < 3; i++) {
          if (a.parts[i] !== b.parts[i]) return a.parts[i] - b.parts[i];
        }
        return 0;
      })
  : [];

const latestPublished = publishedVersions.length > 0
  ? publishedVersions[publishedVersions.length - 1]
  : null;

if (latestPublished) {
  const [curMaj, curMin, curPatch] = version.split('.').map(Number);
  const [pubMaj, pubMin, pubPatch] = latestPublished.parts;

  if (curMaj === pubMaj && curMin === pubMin && curPatch === pubPatch) {
    warnings.push(
      `package.json version (${version}) matches the latest published guide (${latestPublished.str}). ` +
      `Did you forget to bump the version? Run: npm version patch|minor|major`
    );
  } else if (
    curMaj < pubMaj ||
    (curMaj === pubMaj && curMin < pubMin) ||
    (curMaj === pubMaj && curMin === pubMin && curPatch < pubPatch)
  ) {
    paperworkError(
      'version-lower',
      `package.json version (${version}) is LOWER than the latest published guide (${latestPublished.str}). ` +
      `Version must be incremented, not decremented.`
    );
  }
}

// ── 3. Test file change check ─────────────────────────────────────────
// If source files changed, at least one test file should also change.
// This prevents shipping code changes without regression tests.

try {
  const { execFileSync, execSync } = await import('node:child_process');
  // An update that merges main must examine only the branch's changes. Using
  // its own @{u} would include the main commits just brought into the branch.
  const gitArgs = (args, { timeout, isolated } = {}) => execFileSync('git', args, {
    cwd: isolated ? os.tmpdir() : ROOT, encoding: 'utf-8', stdio: 'pipe', ...(timeout ? { timeout } : {}),
    ...(isolated ? { env: isolatedGitEnv() } : {}),
  }).trim();
  const refSha = ref => {
    try { return gitArgs(['show-ref', '--verify', '--hash', ref]); }
    catch { return null; }
  };
  const mainAliases = ['JKHeadley', 'origin', 'upstream']
    .map(remote => ({ remote, sha: refSha(`refs/remotes/${remote}/main`) }))
    .filter(alias => alias.sha);
  const preferred = mainAliases[0];
  let mainBase = preferred?.sha ?? refSha('refs/heads/main');
  if (preferred) {
    // Multiple aliases can track the same remote at different commits. Use
    // exact ref lookup and pinned object IDs for both ancestry and the diff.
    const readUrl = remote => {
      try { return gitArgs(['remote', 'get-url', remote]); }
      catch { return ''; }
    };
    const selectedUrl = readUrl(preferred.remote);
    for (const { remote, sha } of mainAliases.slice(1)) {
      if (!selectedUrl || readUrl(remote) !== selectedUrl) continue;
      try {
        gitArgs(['merge-base', '--is-ancestor', mainBase, sha]);
        mainBase = sha;
      } catch { /* An older or divergent alias cannot supersede the preferred ref. */ }
    }
  }
  // A tracking ref that lags GitHub's main charges a branch refreshed onto the newer main for
  // main's own files: the diff from the stale ref includes every commit main gained since.
  // (CMT-2855: #3826 was refused for #4373's Slack files.) When this push's effective destination
  // is the canonical repository, the base is GitHub's main itself, read live and unredirectable.
  // Only local records proven to track that repository are compared with it; anything short of an
  // exact, present, newer-or-equal main refuses with a retry or fetch instruction.
  // Git hands the hook the push's effective URL as $2 (after insteadOf, pushInsteadOf and pushurl);
  // the hook passes it through unchanged and the gate classifies it as given. Run by hand, git's own
  // push URL for the preferred alias stands in. Destination URLs are never printed: they may hold a
  // credential.
  const gitUrl = args => { try { return gitArgs(args); } catch { return ''; } };
  const destination = process.argv.length > 3
    ? process.argv[3]
    : (preferred ? gitUrl(['remote', 'get-url', '--push', preferred.remote]) : '');
  if (CANONICAL_TARGET.test(destination)) {
    // Local records that track the canonical repository: git's own fetch URL for the alias is canonical.
    const proven = mainAliases.filter(({ remote }) => CANONICAL_TARGET.test(gitUrl(['remote', 'get-url', remote])));
    let localBase = proven[0]?.sha ?? null;
    for (const { sha } of proven.slice(1)) {
      try { gitArgs(['merge-base', '--is-ancestor', localBase, sha]); localBase = sha; }
      catch { /* An older or divergent record cannot supersede the first. */ }
    }
    const fetchHint = `git fetch ${proven[0] ? proven[0].remote : CANONICAL_READ_URL} main`;
    const live = readCanonicalMain(gitArgs);
    mainBase = null;
    if (live.problem) {
      errors.push(`Could not confirm GitHub's main for this push (${live.problem}), so the checks below have no trusted base.\n` +
        `      Push again in a moment; if it keeps failing, fetch main first:  ${fetchHint}`);
    } else {
      let present = false;
      try { gitArgs(['cat-file', '-e', `${live.sha}^{commit}`]); present = true; }
      catch { /* GitHub's main is not in this copy yet. */ }
      let contains = !localBase || live.sha === localBase;
      if (present && !contains) {
        try { gitArgs(['merge-base', '--is-ancestor', localBase, live.sha]); contains = true; }
        catch { /* GitHub's main is older than, or has diverged from, this copy's record. */ }
      }
      if (!present) {
        errors.push(`This copy does not have GitHub's main yet (GitHub main ${live.sha.slice(0, 10)}` +
          `${localBase ? `, local record ${localBase.slice(0, 10)}` : ''}), so the checks below could charge this push for main's own changes.\n` +
          `      Fetch main and push again:  ${fetchHint}`);
      } else if (!contains) {
        errors.push(`GitHub's main ${live.sha.slice(0, 10)} does not contain this copy's record of main ${localBase.slice(0, 10)} ` +
          `(it is older or has diverged), so there is no trusted base for the checks below.\n` +
          `      Fetch main, check which is right, and push again:  ${fetchHint}`);
      } else {
        mainBase = live.sha;
      }
    }
  }
  if (!mainBase) {
    try { mainBase = refSha(gitArgs(['rev-parse', '--symbolic-full-name', '@{u}'])); }
    catch { /* No upstream. The existing parent diff is the last fallback. */ }
  }
  const diffRange = mainBase ? `${mainBase}...HEAD` : 'HEAD~1';
  const changedFiles = execSync(`git diff --name-only ${diffRange} 2>/dev/null || git diff --name-only HEAD~1 2>/dev/null`, { encoding: 'utf-8' })
    .trim()
    .split('\n')
    .filter(Boolean);

  const srcChanges = changedFiles.filter(f => f.startsWith('src/') && f.endsWith('.ts'));
  const testChanges = changedFiles.filter(f => f.includes('tests/') && f.endsWith('.test.ts'));

  if (srcChanges.length > 0 && testChanges.length === 0) {
    warnings.push(
      `${srcChanges.length} source file(s) changed but no test files were added or modified. ` +
      `Every code change should include regression tests. Files changed:\n` +
      srcChanges.slice(0, 5).map(f => `      • ${f}`).join('\n') +
      (srcChanges.length > 5 ? `\n      • ...and ${srcChanges.length - 5} more` : '')
    );
  }

  // ── 3b. Release-fragment gate (#23: src change without a release note) ─
  // A shippable src/ change MUST carry a release-note fragment. publish.yml
  // SILENTLY skips the release when there is no upgrades/next/<slug>.md fragment
  // (and no upgrades/NEXT.md) — so the fix merges but never ships, with no
  // signal. Mirror of the src→tests check above.
  //
  // The "chore: release vX" CUT commit is exempt, and only it. Once relevance
  // moved to the shared predicate (which counts package.json + package-lock.json),
  // every cut tripped this check: a cut bumps both files and CONSUMES the
  // fragments rather than adding one. publish.yml never saw it (its commit step
  // runs with HUSKY=0); a cut pushed from a workstation with hooks on was
  // refused. The version must also INCREASE. scripts/release-cut-diff.mjs decides
  // "is this a cut?" by parsing both sides of package.json / package-lock.json
  // (only the version fields may differ) and requiring exactly one added
  // upgrades/<newVersion>.md plus deletions under upgrades/next/ — any other
  // file in the diff and the check below runs exactly as before.
  // Only fragments this push ADDS or MODIFIES count, with rename detection off.
  // `--name-only` alone listed a deleted fragment's path too, so deleting
  // someone else's (already-released) fragment satisfied this check; and with
  // renames on, a fragment renamed into upgrades/<version>.md vanished from the
  // list. A release cut deletes fragments and adds none, so it passes ONLY via
  // the release-cut exemption below.
  const fragmentChanges = execSync(
    `git diff --name-only --no-renames --diff-filter=AM ${diffRange} 2>/dev/null || git diff --name-only --no-renames --diff-filter=AM HEAD~1 2>/dev/null`,
    { encoding: 'utf-8' },
  )
    .trim()
    .split('\n')
    .filter(Boolean)
    .filter(f => f.startsWith('upgrades/next/') || f === 'upgrades/NEXT.md');
  // "Needs a release note?" is answered by checkReleaseFragment, the SAME function
  // the landing tool calls (scripts/safe-merge.mjs localFloorBodyChecks) and the
  // server-side Layer-1 PR gate runs — one answer, one reason string, in all three.
  // It is asked here, in seconds, because the landing tool asks it only after the
  // full test run. Paths under upgrades/ are dropped and only the ADDED or MODIFIED
  // notes handed back in, so a deleted note still does not count (see above).
  const noteCheck = checkReleaseFragment({
    files: [...changedFiles.filter(f => !f.startsWith('upgrades/')), ...fragmentChanges],
  });
  const releaseCut = !noteCheck.ok
    ? detectReleaseCut({ cwd: ROOT, baseRef: mainBase ?? 'HEAD~1' })
    : null;
  if (releaseCut && releaseCut.isCut) {
    console.log(`  ✅ Release cut v${releaseCut.version} recognised (only version fields + the versioned guide + consumed fragments) — release-fragment check not applicable.`);
  }
  // Always a refusal, never owed paperwork: warn mode let this through the push and
  // the landing tool then refused the same head after its ~50-minute green run
  // (#4444, #4448, 8 Dec 2026).
  if (!noteCheck.ok && !(releaseCut && releaseCut.isCut)) {
    errors.push(
      `${noteCheck.reason}: ${noteCheck.relevant.length} release-relevant file(s) changed but no release-note fragment was added. ` +
      `The landing tool refuses this head for the same reason after the full test run. ` +
      `Without upgrades/next/<slug>.md (or upgrades/NEXT.md), publish.yml SILENTLY SKIPS the ` +
      `release — your change would merge but never ship. Add a fragment describing the change:\n` +
      noteCheck.relevant.slice(0, 5).map(f => `      • ${f}`).join('\n') +
      (noteCheck.relevant.length > 5 ? `\n      • ...and ${noteCheck.relevant.length - 5} more` : '')
    );
  }

  // ── 3c. Internal-only lane verification (objective gate) ──────────────
  // A release fragment marked <!-- internal-only --> may omit the user-facing
  // sections — the assembler auto-fills "None — internal" for an all-internal
  // release. That is ONLY valid for changes with no shipped runtime surface.
  // Verify against the diff: if any staged internal-only fragment accompanies a
  // runtime src/ change, REJECT — a user-facing change must not skip
  // "What to Tell Your User" / "Summary of New Capabilities". This is the
  // objective gate that keeps the marker from being misused (the agent sets it,
  // the diff verifies it). tests/docs/scripts-only changes are fine.
  const internalOnlyFragments = fragmentChanges.filter(f => {
    try { return hasInternalOnlyMarker(fs.readFileSync(path.join(ROOT, f), 'utf-8')); }
    catch { return false; }
  });
  if (internalOnlyFragments.length > 0 && srcChanges.length > 0) {
    paperworkError(
      'internal-only-fragment',
      `Internal-only release fragment(s) accompany ${srcChanges.length} runtime src/ change(s):\n` +
      internalOnlyFragments.slice(0, 5).map(f => `      • ${f} (marked <!-- internal-only -->)`).join('\n') + '\n' +
      `      The internal-only lane (which auto-fills the user-facing release sections) is ONLY for changes ` +
      `with no shipped runtime surface (tests / docs / scripts). Either remove the marker and write the ` +
      `"What to Tell Your User" + "Summary of New Capabilities" sections, or split the src/ change into its own PR.`
    );
  }

  // ── 4. Adapter contract test gate ─────────────────────────────────────
  // If messaging adapter source files changed, require contract test evidence.
  // This prevents shipping integration code verified only by mocked unit tests.
  // The evidence file is created by `npm run test:contract` when tests pass.

  const ADAPTER_PATHS = [
    'src/messaging/slack/',
    'src/messaging/telegram/',
    'src/messaging/whatsapp/',
    'src/messaging/imessage/',
  ];

  const adapterChanges = srcChanges.filter(f =>
    ADAPTER_PATHS.some(prefix => f.startsWith(prefix))
  );

  if (adapterChanges.length > 0) {
    const evidencePath = path.join(ROOT, '.contract-test-evidence.json');
    let evidenceValid = false;

    // Marker escape (mirrors check-e2e-pairing.cjs's 'E2E-PAIRING: EXEMPT'):
    // a changed adapter file may carry "CONTRACT-EVIDENCE: EXEMPT — <reason>"
    // when the diff touches NO API-contract surface (type-only changes,
    // attribution metadata on internal LLM calls, comments). The marker is
    // in-diff and reviewable — a reviewer sees both the exemption and its
    // reason next to the change it covers. Real API changes must still run
    // `npm run test:contract` against the live API.
    const exemptFiles = adapterChanges.filter((f) => {
      try {
        const content = fs.readFileSync(path.join(ROOT, f), 'utf-8');
        return /CONTRACT-EVIDENCE:\s*EXEMPT\s*(—|--|-)/.test(content);
      } catch {
        return false;
      }
    });
    if (exemptFiles.length === adapterChanges.length) {
      evidenceValid = true;
      console.log(
        `  ⚠️  Contract-evidence gate: ALL ${adapterChanges.length} changed adapter file(s) carry ` +
        `a CONTRACT-EVIDENCE: EXEMPT marker — accepting without live-API evidence. ` +
        `(Remove the marker when the file's API surface next changes.)`
      );
    }

    if (fs.existsSync(evidencePath)) {
      try {
        const evidence = JSON.parse(fs.readFileSync(evidencePath, 'utf-8'));
        const ageMs = Date.now() - (evidence.timestamp || 0);
        const maxAgeMs = 4 * 60 * 60 * 1000; // 4 hours

        if (ageMs < maxAgeMs && evidence.passed === true) {
          evidenceValid = true;
          const ageMin = Math.round(ageMs / 60000);
          console.log(`  ✅ Contract tests passed ${ageMin}m ago (${evidence.suite})`);
        } else if (ageMs >= maxAgeMs) {
          console.log(`  ⏰ Contract test evidence is stale (${Math.round(ageMs / 3600000)}h old)`);
        } else if (!evidence.passed) {
          console.log(`  ❌ Contract test evidence shows FAILURE`);
        }
      } catch {
        // Corrupt evidence file
      }
    }

    if (!evidenceValid) {
      errors.push(
        `Adapter source files changed but no recent contract test evidence found.\n` +
        `      Adapter files modified:\n` +
        adapterChanges.slice(0, 5).map(f => `        • ${f}`).join('\n') +
        (adapterChanges.length > 5 ? `\n        • ...and ${adapterChanges.length - 5} more` : '') +
        `\n\n      Run contract tests against the REAL API before pushing:\n` +
        `        SLACK_CONTRACT_BOT_TOKEN=xoxb-... npm run test:contract\n\n` +
        `      This ensures your changes work against the actual API, not just mocked responses.\n` +
        `      Contract test evidence expires after 4 hours.`
      );
    }
  }
} catch {
  // Git commands may fail in CI or detached HEAD — skip gracefully
}

// ── 5. Side-effects review artifact ───────────────────────────────────
// If the upgrade notes claim a fix or feature (anything that would require
// an Evidence section), a matching side-effects review artifact must exist
// in upgrades/side-effects/. This enforces the /instar-dev process at push
// time — the pre-commit hook catches it earlier per-commit, this is the
// release-level re-check.
//
// Skipped in CI: contributor branches may be based on a commit predating the
// artifact being added to main. The enforcement point is the local pre-push
// hook; CI can't retroactively add artifacts.
if (!process.env.CI) {
  const FIX_PATTERNS = [
    /\bfix(es|ed|ing)?\b/i,
    /\bbug(fix)?\b/i,
    /\bregression\b/i,
    /\bresolves?\b/i,
    /\bresolved\b/i,
    /\bcrashes?\b/i,
    /\bcrashed\b/i,
    /\bcrashing\b/i,
    /\bbroken\b/i,
    /\bstall(s|ed|ing)?\b/i,
    /\bfeature\b/i,
    /\badd(s|ed|ing)?\b/i,
    /\bnew\b/i,
  ];

  // The in-flight release notes (assembled fragments + legacy NEXT.md) represent
  // the *next* shipment being prepared in this push — prefer them over the
  // (frozen) versioned guide, which describes the already-released version and
  // isn't what this PR is changing. Falls back to the versioned guide when no
  // fragment / NEXT.md is staged (post-release-cut state).
  const inFlight = assembledContent !== null;

  // This check is a RELEASE-LEVEL re-check on the notes THIS PUSH is shipping —
  // which means it only has a subject when in-flight notes exist. It deliberately
  // does NOT fall back to the versioned guide.
  //
  // Why (three recurrences, 2026: v1.3.492, v1.3.802, v1.3.1009): the release cut
  // renames upgrades/next/*.md into upgrades/<version>.md and bumps package.json,
  // but side-effects artifacts are named per CHANGE SLUG, never per version — so
  // upgrades/side-effects/<version>.md is a file the release flow never creates.
  // Falling back to the frozen guide therefore demanded a filename that cannot
  // exist, on EVERY push from a clean post-release tree, for a release that had
  // already shipped and already been reviewed.
  //
  // The damage was not the refusal, it was the REMEDY the message named: three
  // separate times someone hand-wrote a placeholder upgrades/side-effects/<version>.md
  // to get past it (see 1.3.492.md and 1.3.802.md, both of which say so in their
  // own text). A gate whose advice is unfollowable teaches people to write junk
  // that satisfies it.
  //
  // Nothing is weakened. Per-change enforcement lives in the pre-COMMIT gate
  // (scripts/instar-dev-precommit.js — refuses in-scope staged files without an
  // ELI16 + side-effects artifact), and check 3b above already refuses a
  // release-relevant push that ships no fragment, with an actionable remedy.
  if (inFlight) {
    // Extract "## What Changed" section
    const whatChangedMatch = assembledContent.match(/## What Changed\s*([\s\S]*?)(?=\n##\s|$)/);
    const whatChanged = whatChangedMatch ? whatChangedMatch[1] : '';

    const qualifies = FIX_PATTERNS.some((p) => p.test(whatChanged));

    if (qualifies) {
      const sideEffectsDir = path.join(ROOT, 'upgrades', 'side-effects');
      let artifactFound = false;

      // Pair the review to the WORK, not to the wall clock.
      //
      // This used to be "any artifact modified in the last 24h counts". That
      // asks the wrong question. The in-flight fragments accumulate across many
      // already-reviewed PRs until a release cut folds them away, so a batch
      // that was fully reviewed on Tuesday starts FAILING on Thursday for no
      // reason but elapsed time — the review did not stop existing, the window
      // moved. Observed 2026-08-21: nine in-flight fragments, nine matching
      // slug-named artifacts written the same day, gate refusing every push
      // (including docs-only ones) because the newest artifact was ~41h old.
      //
      // The only way to satisfy a decayed window is to write a NEW artifact for
      // work that already has one — which is precisely the placeholder-writing
      // this check's own history warns about (see the comment above). A gate
      // whose sole remedy is to produce a redundant document is teaching the
      // wrong habit twice over.
      //
      // Compare instead against the newest thing actually waiting to ship: is
      // there a review at least as recent as the newest in-flight fragment?
      // Nothing is weakened — add an unreviewed fragment and the newest
      // fragment outruns the newest artifact, and this still refuses — but the
      // verdict no longer rots on its own while the facts stay unchanged.
      const newestMtime = (dir, filter) => {
        if (!fs.existsSync(dir)) return null;
        let newest = null;
        for (const f of fs.readdirSync(dir)) {
          if (!filter(f)) continue;
          try {
            const m = fs.statSync(path.join(dir, f)).mtimeMs;
            if (newest === null || m > newest) newest = m;
          } catch {
            // Unreadable entry: skip it rather than let one bad stat decide.
          }
        }
        return newest;
      };

      const newestArtifact = newestMtime(sideEffectsDir, (f) => f.endsWith('.md'));
      const newestFragment = newestMtime(
        path.join(ROOT, 'upgrades', 'next'),
        (f) => f.endsWith('.md')
      );

      if (newestArtifact !== null) {
        if (newestFragment === null) {
          // Legacy NEXT.md-only state (no fragment dir): fall back to the
          // original freshness rule rather than passing on no evidence.
          artifactFound = Date.now() - newestArtifact < 24 * 60 * 60 * 1000;
        } else {
          // Tolerance absorbs checkout/clone mtime ordering, where every file
          // lands within the same moment and their relative order is arbitrary.
          // It is far shorter than the gap between authoring a fragment and
          // neglecting its review, so it cannot mask a genuinely missing one.
          const SKEW_MS = 10 * 60 * 1000;
          artifactFound = newestArtifact >= newestFragment - SKEW_MS;
        }
      }

      if (!artifactFound) {
        paperworkError(
          'side-effects-recency',
          `Your release-note fragment claims a fix/feature but no side-effects review artifact is as recent as it. ` +
          `The newest upgrades/next/ fragment is newer than every file in upgrades/side-effects/, ` +
          `which means the most recently added work has not been reviewed. ` +
          `Add upgrades/side-effects/<slug>.md for THAT change (produced via the /instar-dev skill) — ` +
          `do NOT create a version-named file, and do NOT re-touch an existing artifact, to satisfy this check. ` +
          `See skills/instar-dev/SKILL.md and docs/signal-vs-authority.md.`
        );
      }
    }
  }
}

// ── Destructive-tool containment lint (full repo) ─────────────────────
//
// Runs the lint-no-direct-destructive AST scanner across the whole repo on
// every push. Pre-commit only runs it over staged files; pre-push catches
// commits that landed before the rule existed (or before the marker scheme
// expired). Fails the push on any violation.
//
// Wired here rather than in .husky/pre-push because the husky hook files
// are managed by a sandboxed flow that this gate can extend.

try {
  const { spawnSync } = await import('node:child_process');
  const result = spawnSync(
    process.execPath,
    [path.join(ROOT, 'scripts/lint-no-direct-destructive.js')],
    { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] },
  );
  if (result.status === 2) {
    // Exit 2 = the lint could not inspect anything (an environment problem such
    // as a missing `typescript`), which is NOT a violation. The gate already
    // treats a lint that failed to run as a warning; this is the same fact
    // arriving through an exit code instead of a thrown error.
    warnings.push('lint-no-direct-destructive could not inspect this tree (see output above)');
  } else if (result.status !== 0) {
    errors.push('lint-no-direct-destructive: violations detected (see output above)');
  }
} catch (err) {
  warnings.push(`lint-no-direct-destructive failed to run: ${err.message}`);
}

// ── Direct-LLM-HTTP containment lint (full repo) ──────────────────────
//
// Phase 1 of docs/specs/token-burn-detection-and-self-heal.md: every LLM
// HTTP call must go through src/core/{Anthropic,ClaudeCli}IntelligenceProvider
// so the burn-detection system can attribute spend. New raw-HTTP-to-LLM
// references outside that chokepoint fail the push.

try {
  const { spawnSync } = await import('node:child_process');
  const result = spawnSync(
    process.execPath,
    [path.join(ROOT, 'scripts/lint-no-direct-llm-http.js')],
    { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] },
  );
  if (result.status !== 0) {
    errors.push('lint-no-direct-llm-http: violations detected (see output above)');
  }
} catch (err) {
  warnings.push(`lint-no-direct-llm-http failed to run: ${err.message}`);
}

// (The scrape-fixture-realness lint is enforced via the `npm run lint` chain in
// package.json, which CI runs — not duplicated here. A direct gate invocation
// would run against this gate's resolved ROOT, which is a scratch dir under the
// gate's own unit tests, where the registered fixtures don't exist; the chain in
// `npm run lint` runs in the real repo and is the authoritative enforcement.)

// ── 6. URL.pathname filesystem guard ──────────────────────────────────
// new URL(..., import.meta.url).pathname preserves %20-encoded spaces,
// breaking filesystem operations. Use __dirname (via fileURLToPath) instead.

try {
  const srcDir = path.join(ROOT, 'src');
  const { execSync } = await import('node:child_process');
  const matches = execSync(
    `grep -rn "new URL(.*import\\.meta\\.url.*)\\.pathname" "${srcDir}" 2>/dev/null || true`,
    { encoding: 'utf-8' }
  ).trim();

  if (matches) {
    const lines = matches.split('\n').filter(Boolean);
    errors.push(
      `${lines.length} instance(s) of URL.pathname for filesystem paths found in src/.\n` +
      `      This breaks when the project directory contains spaces (%20 encoding).\n` +
      `      Use path.resolve(__dirname, '...') instead.\n` +
      lines.slice(0, 5).map(l => `        • ${l.replace(srcDir + '/', 'src/')}`).join('\n') +
      (lines.length > 5 ? `\n        • ...and ${lines.length - 5} more` : '')
    );
  }
} catch {
  // grep not available — skip gracefully
}

// ── 7. Duplicate-build advisory (docs/specs/duplicate-build-guard.md FD1) ──
//
// warnings[] ONLY — NEVER errors[]: a duplicate build is recoverable (close
// the PR), so the irreversible-action carve-out does not apply and a
// deterministic push-block would be brittle authority over a judgment call
// (docs/signal-vs-authority.md). The teeth live at build-start (the PreToolUse
// gate) + the precommit presence backstop; this is the last-look signal.
//
// Honors INSTAR_PRE_PUSH_SKIP (mirrors the husky skip) and the
// INSTAR_DUP_BUILD_CHECK=off master switch; the open-PR scan is skipped under
// CI inside the library (§3.3/§5). The library re-fetches origin/main and
// re-keys its cache at phase 'pre-push' so a merge that landed mid-build is
// actually seen at push time (§3.2). ANY failure degrades to silence — the
// guard's own breakage must never block or delay a push (FD5).

if (process.env.INSTAR_PRE_PUSH_SKIP !== '1') {
  try {
    const dup = await import('./lib/duplicate-build-check.mjs');
    if (!dup.isGuardOff(process.env, ROOT)) {
      const specPath = dup.resolveSpecForAdvisory(ROOT);
      if (specPath) {
        const result = dup.runDuplicateBuildCheck({ specPath, root: ROOT, phase: 'pre-push', env: process.env });
        if (result && (result.verdict === 'likely-duplicate' || result.verdict === 'verify')) {
          const top = (result.evidence || []).slice(0, 3).map((e) => `      • ${e.id} [${e.source}] ${e.detail}`);
          warnings.push(
            `Duplicate-build check: ${result.verdict}` +
            (result.cause ? ` (cause: ${result.cause})` : '') +
            ` for spec ${path.relative(ROOT, specPath)}.` +
            (top.length ? `\n${top.join('\n')}` : '') +
            `\n      Advisory only (never blocks a push) — review the overlap before merging.` +
            `\n      docs/specs/duplicate-build-guard.md | off-switch: INSTAR_DUP_BUILD_CHECK=off`
          );
        }
      }
    }
  } catch {
    // Advisory only — the guard's own failure never blocks a push (FD5).
  }
}

// ── Report ────────────────────────────────────────────────────────────

if (errors.length > 0 || warnings.length > 0) {
  console.log('\n  Pre-Push Gate');
  console.log(`  ${'─'.repeat(40)}`);
}

// Warnings print before a refusal too: one may explain it (CMT-2855: an unreadable GitHub main).
if (warnings.length > 0) {
  console.log('');
  for (const w of warnings) {
    console.log(`  ⚠️  ${w}`);
  }
  console.log('');
}

if (errors.length > 0) {
  console.log('');
  for (const e of errors) {
    console.log(`  ❌ ${e}`);
  }
  console.log('\n  Fix these before pushing. This saves ~4 minutes vs. discovering them in the test suite.\n');
  process.exit(1);
}

// Class-closure evidence for the maturation ladder. A record, never a gate: the
// lint runs report-only in CI, where no agent can hear it, so the machine that
// pushes reports it. Runs only after the gate passed, and any failure is ignored.
if (!process.env.VITEST && process.env.INSTAR_AUTH_TOKEN) {
  try {
    const { spawnSync } = await import('node:child_process');
    const git = (args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf-8', timeout: 5000 }).stdout?.trim();
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
    const base = git(['merge-base', 'origin/main', 'HEAD']);
    if (base && branch && branch !== 'main' && branch !== 'HEAD') {
      // The written bar counts fixes, so a feature that happens to touch a skill is not a miss.
      const subjects = git(['log', '--format=%s', `${base}..HEAD`]) ?? '';
      const isFix = /^fix\//.test(branch) || /^fix(\(|:)/m.test(subjects);
      spawnSync(process.execPath, [path.join(ROOT, 'scripts/class-closure-lint.mjs'), '--report-evidence'], {
        cwd: ROOT,
        stdio: 'ignore',
        timeout: 15000,
        env: { ...process.env, BASE_SHA: base, HEAD_SHA: git(['rev-parse', 'HEAD']), CLASS_CLOSURE_PR_KEY: branch, CLASS_CLOSURE_IS_FIX: isFix ? '1' : '0' },
      });
    }
  } catch { /* evidence must never stop a push */ }
}

// If we get here, gate passed — print nothing (let the test suite output take over)
