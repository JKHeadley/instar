#!/usr/bin/env node
// safe-git-allow: read-only git only (rev-parse, cat-file, merge-base, diff --name-status,
//   show, log, merge-tree --write-tree). Nothing is fetched or checked out. The only writes are
//   one small file in a new temp folder (the head's own .gitleaks.toml, for the secret scan) and
//   the loose objects of merge-tree's trial merge (no ref, index or working file is touched).
/**
 * landing-preflight: every landing refusal that needs no test run, in one pass.
 *
 * Why it exists: the landing tool (scripts/safe-merge.mjs) and the verifier can refuse a
 * change AFTER its full run is green, on checks that take seconds. This runs those same
 * checks BEFORE the full run is booked. It prevents no harm of its own; it only saves the
 * lost run, so it stays read-only and cheap: git reads, `gh` reads, one loopback GET to
 * the agent's own server. No tests, no build.
 *
 * One line is different: `secret-scan` prevents a harm itself (a credential in a pushed
 * commit). GitHub runs that scan only AFTER the push, when the secret is already out, so
 * it protects only when this runs in --branch mode BEFORE the change is published.
 *
 * One rule: the judges are IMPORTED from the files the landing uses (safe-merge.mjs, its
 * helper modules, the built verifier), never rewritten here. Only the reads are local.
 * A judge the landing stops using disappears from here by deleting its line.
 *
 *   node scripts/landing-preflight.mjs <PR#> [--repo <owner/name>]
 *   node scripts/landing-preflight.mjs --branch <ref> [--base <ref>] [--body-file <path>] [--title <text>]
 *   optional: --verifier-dist <dir>   a built `dist`; default: the agent's installed copy, then ../dist
 *             --agent-home <dir>      the agent home (holds .instar/config.json); needed only when this
 *                                     script is run from a copy outside the agent's repository.
 *                                     The floor-and-main row follows it only when the landing tool
 *                                     beside this script takes a home and says which one it read;
 *                                     otherwise that row is COULD NOT RUN, never an answer from another home
 *             --help, -h              print the usage and exit 0
 *
 * Every check runs; nothing stops at the first refusal. A check that cannot run prints
 * COULD NOT RUN with the reason and counts as a refusal.
 * Exit: 0 nothing would refuse, 1 at least one refusal or unrun check, 2 usage.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  DEFAULT_REPO, GH_MAX_BUFFER_BYTES, MERGE_BASE, nonMainBaseRefusal, runLocalBodyChecks, decisionRecordPaths,
  evaluateLocalPredicate, resolveFloorSelection, resolveAgentHome, fetchProtectionContexts,
  extractRulesetReviewPolicy, codeOwnerReviewPending, reviewUrlFor,
} from './safe-merge.mjs';
import { SQUASH_AUDIT_INPUTS, reviewPrecheckPasses, parseCodeowners, codeOwnedFiles, codeOwnerApprovedAtHead } from './local-verify-floor.mjs';
import { pairingRefusal, touchesBook, checkPr, readPr } from './check-constitution-pairing.mjs';
import { changeClassRefusal, makeClient } from './lib/change-class-github.mjs';
import { parseDeclaration, registryMarkerPresent } from './lib/change-class.mjs';
import { lineRequired, filesEntriesUnion } from './lib/shipped-surface.mjs';
import { isTracePath, independentReviewProblem, traceMissingCoverage } from './lib/instar-dev-trace.mjs';
import { fixedWaitMergedTreeVerdict, gitTreeReader, stageBMergedTreeVerdict } from './lib/merged-tree-checks.mjs';
import { landingOwnershipRow } from './lib/landing-ownership.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

class UsageError extends Error {}
const USAGE = 'usage: node scripts/landing-preflight.mjs <PR#> [--repo <owner/name>] | --branch <ref> [--base <ref>] [--body-file <path>] [--title <text>]   [--verifier-dist <dir>] [--agent-home <dir>] [--help]\n  --agent-home: the floor-and-main row follows it only when the landing tool (scripts/safe-merge.mjs) beside this script takes a home; with an older landing tool that row says COULD NOT RUN.';

function parseArgs(argv) {
  const out = { help: false, pr: null, repo: DEFAULT_REPO, branch: null, base: null, bodyFile: null, title: null, verifierDist: null, agentHome: null };
  const valueFlags = { '--repo': 'repo', '--branch': 'branch', '--base': 'base', '--body-file': 'bodyFile', '--title': 'title', '--verifier-dist': 'verifierDist', '--agent-home': 'agentHome' };
  if (argv.includes('--help') || argv.includes('-h')) return { ...out, help: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (/^\d+$/.test(a) && out.pr === null) { out.pr = a; continue; }
    if (Object.hasOwn(valueFlags, a)) {
      const v = argv[++i];
      if (v === undefined) throw new UsageError(`${a} requires a value`);
      out[valueFlags[a]] = v;
      continue;
    }
    throw new UsageError(`unknown argument: ${a}`);
  }
  if ((out.pr === null) === (out.branch === null)) throw new UsageError('give a PR number or --branch <ref> (one of them, not both)');
  if (!/^[\w.-]+\/[\w.-]+$/.test(out.repo)) throw new UsageError(`--repo must be owner/name, got: ${out.repo}`);
  if (out.agentHome !== null) {
    out.agentHome = path.resolve(out.agentHome);
    if (!fs.existsSync(path.join(out.agentHome, '.instar', 'config.json'))) throw new UsageError(`--agent-home has no .instar/config.json: ${out.agentHome}`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Reads (git and gh, read-only)
// ---------------------------------------------------------------------------

// Every child process this script starts is bounded: a preflight that hangs gets skipped, and the
// lost full run it exists to prevent comes back. A call that runs out is COULD NOT RUN, never a pass.
const CALL_TIMEOUT_MS = 30_000;
const SCAN_TIMEOUT_MS = 60_000;

function git(args) {
  const r = spawnSync('git', args, { encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES, timeout: CALL_TIMEOUT_MS });
  return { ok: !r.error && r.status === 0, out: r.stdout ?? '', err: String(r.error?.message ?? r.stderr ?? '').trim() };
}

function gitOut(args) {
  const r = git(args);
  if (!r.ok) throw new Error(`git ${args.slice(0, 2).join(' ')} failed: ${r.err.slice(0, 200)}`);
  return r.out;
}

/** A file at a commit, or null when it is not there. */
function show(rev, file) {
  const r = git(['show', `${rev}:${file}`]);
  return r.ok ? r.out : null;
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES, timeout: CALL_TIMEOUT_MS });
  if (r.error) throw new Error(`gh could not start or did not answer in ${CALL_TIMEOUT_MS / 1000} s: ${r.error.message}`);
  return r;
}

function ghJson(args) {
  const r = gh(args);
  if (r.status !== 0) throw new Error(`gh ${args.slice(0, 3).join(' ')} exited ${r.status}: ${(r.stderr || '').slice(0, 300)}`);
  try { return JSON.parse(r.stdout); } catch { throw new Error(`gh ${args.slice(0, 3).join(' ')} returned unparseable JSON`); }
}

/** A file's raw text from GitHub at a ref, or null. */
function ghRaw(repo, file, ref) {
  const r = gh(['api', `repos/${repo}/contents/${file}?ref=${encodeURIComponent(ref)}`, '-H', 'Accept: application/vnd.github.raw']);
  return r.status === 0 ? r.stdout : null;
}

function nameStatus(text) {
  return text.split('\n').filter(Boolean).map((l) => {
    const parts = l.split('\t');
    return { status: parts[0][0], path: parts[parts.length - 1] };
  });
}

// ---------------------------------------------------------------------------
// Result rows
// ---------------------------------------------------------------------------

const OK = 'OK';
const REFUSAL = 'REFUSAL';
const CNR = 'COULD NOT RUN';
const WARN = 'WARNING';
const NA = 'NOT APPLICABLE';
const ok = (detail) => ({ status: OK, detail });
const refuse = (detail, fix) => ({ status: REFUSAL, detail, fix });
const cnr = (detail, fix) => ({ status: CNR, detail, fix });
const warn = (detail) => ({ status: WARN, detail });
const na = (detail) => ({ status: NA, detail });

function need(value, what) {
  if (value === null || value === undefined) throw new Error(`needs ${what}, which could not be read`);
  return value;
}

const BODY_FIX = {
  eli16: 'add a heading containing "ELI16" to the PR description, with at least 200 characters of plain text under it (description edits go through the connector route)',
  'decision-audit': 'commit through the commit hook so a record under .instar/instar-dev-decisions/ lists every changed in-scope path (a worktree with no .husky/_ runs no hook: run `npm run prepare` there first)',
  'release-fragment': 'add upgrades/next/<slug>.md describing the change, in the same head',
};
const CLASS_FIX = 'put exactly one line in the PR description, parts separated by " — " (space, em dash, space): "Change class: correction — corrects: <ref> — surface: <what is fixed>", or "Change class: capability — ladder: <route>", or "Change class: no-behaviour-change — <reason>"';
const PAIRING_FIX = 'add one line to the PR description: "Constitution counterpart: <owner/repo>#<N>" naming the matching PR in the other repository, or "Constitution counterpart: none: <why>"';
const REVIEW_FIX = 'ONE trace under .instar/instar-dev-traces/ in the head tree must list every flagged path in coveredFiles, with phase complete, secondPass true, reviewerConcurred true, and an artifact (matching artifactSha256) that has a "## Second-pass review" section with a "**Reviewer:** <name>" line; commit it in or after the last commit that touches a flagged path';

// ---------------------------------------------------------------------------
// Inputs, read once. A failed read is kept as a problem; each check that needs it says so.
// ---------------------------------------------------------------------------

function gather(args) {
  const ctx = {
    mode: args.pr !== null ? 'pr' : 'branch', repo: args.repo, pr: args.pr, agentHome: args.agentHome ?? null,
    view: null, files: null, head: null, baseRev: null, mergeBase: null, headLocal: false,
    title: null, body: null, authorLogin: '', authorType: 'User', viewer: null, operator: null, autoMerge: null,
    record: null, mainHealth: null, bodyChecks: null, inputProblems: [],
  };
  const attempt = (what, fn) => {
    try { fn(); } catch (e) { ctx.inputProblems.push(`${what}: ${String(e?.message ?? e).slice(0, 300)}`); }
  };
  if (ctx.mode === 'pr') {
    attempt('the PR', () => {
      ctx.view = ghJson(['pr', 'view', ctx.pr, '--repo', ctx.repo, '--json', 'state,mergedAt,mergeable,headRefOid,headRefName,baseRefName,baseRefOid,reviewDecision,isDraft,author,isCrossRepository,title,body']);
      ctx.head = ctx.view.headRefOid;
      ctx.title = ctx.view.title ?? '';
      ctx.body = ctx.view.body ?? '';
      ctx.authorLogin = ctx.view.author?.login ?? '';
      ctx.authorType = ctx.view.author?.is_bot === true ? 'Bot' : 'User';
      ctx.baseRev = `origin/${ctx.view.baseRefName || MERGE_BASE}`;
    });
    // Advisory ownership inputs (scripts/lib/landing-ownership.mjs). The account this machine lands as:
    // unread stays null, and the ownership row then says unknown.
    attempt('the signed-in GitHub account', () => {
      const r = gh(['api', 'user', '--jq', '.login']);
      const who = r.status === 0 ? String(r.stdout ?? '').trim() : '';
      if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}(\[bot\])?$/.test(who)) throw new Error(`gh api user exited ${r.status} with no login`);
      ctx.viewer = who;
    });
    ctx.operator = String(ctx.repo).split('/')[0] || null;
    // Automatic merge is a SEPARATE optional read, so a GitHub that does not support the field cannot
    // break the mandatory view above. A failed read stays null: the row says unknown, never off.
    ctx.autoMerge = null;
    try {
      ctx.autoMerge = ghJson(['pr', 'view', ctx.pr, '--repo', ctx.repo, '--json', 'number,headRefOid,autoMergeRequest']);
    } catch { /* @silent-fallback-ok: optional advisory read; the ownership row reports it as unknown */ }
    attempt('the changed-file list', () => {
      const pages = ghJson(['api', `repos/${ctx.repo}/pulls/${ctx.pr}/files?per_page=100`, '--paginate', '--slurp']);
      ctx.files = (Array.isArray(pages) ? pages : [pages]).flat().map((f) => ({ filename: String(f?.filename ?? ''), status: String(f?.status ?? '') }));
    });
  } else {
    attempt('the branch', () => {
      ctx.head = gitOut(['rev-parse', '--verify', `${args.branch}^{commit}`]).trim();
      ctx.baseRev = args.base ?? `origin/${MERGE_BASE}`;
      ctx.title = args.title ?? gitOut(['log', '-1', '--format=%s', ctx.head]).trim();
      if (args.bodyFile) ctx.body = fs.readFileSync(args.bodyFile, 'utf-8');
    });
  }
  if (ctx.head) {
    ctx.headLocal = git(['cat-file', '-e', `${ctx.head}^{commit}`]).ok;
    if (ctx.headLocal && ctx.baseRev) {
      const mb = git(['merge-base', ctx.baseRev, ctx.head]);
      if (mb.ok) ctx.mergeBase = mb.out.trim();
    }
  }
  if (ctx.mode === 'branch' && ctx.mergeBase) {
    attempt('the changed-file list', () => {
      const toApi = { A: 'added', D: 'removed' };
      ctx.files = nameStatus(gitOut(['diff', '--name-status', '--no-renames', ctx.mergeBase, ctx.head]))
        .map((r) => ({ filename: r.path, status: toApi[r.status] ?? 'modified' }));
    });
  }
  return ctx;
}

// ---------------------------------------------------------------------------
// The checks. Each names the safe-merge.mjs or verifier code it mirrors.
// ---------------------------------------------------------------------------

const CONFLICT_FIX = 'rebase onto the base, or close the PR if its change already landed another way; do not book a run';

/**
 * Does the head still merge into its base? `mergeable` is GitHub's answer (PR mode); `mergeTree`
 * is the result of `git merge-tree --write-tree --name-only <base> <head>` in this clone, or null
 * when it was not run. Only the cost of a lost full run: a conflicting head cannot land.
 */
export function mergeableRow({ mergeable = null, mergeTree = null, base = 'the base' }) {
  if (mergeable === 'CONFLICTING') return refuse(`GitHub says this head conflicts with ${base}`, CONFLICT_FIX);
  if (mergeable === 'MERGEABLE') return ok(`GitHub says this head merges into ${base}`);
  if (mergeTree && !mergeTree.error && mergeTree.status === 1) {
    // stdout: the tree id, then one conflicted path per line, then a blank line and messages.
    const files = String(mergeTree.stdout ?? '').split('\n\n')[0].split('\n').slice(1).filter(Boolean);
    return refuse(`a trial merge into ${base} (as this clone has it) conflicts${files.length ? ` in ${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}` : ''}`, CONFLICT_FIX);
  }
  if (mergeTree && !mergeTree.error && mergeTree.status === 0) return ok(`a trial merge into ${base} (as this clone has it) has no conflict`);
  return na(mergeable === 'UNKNOWN' || mergeable === null
    ? 'GitHub has not answered whether this head conflicts, and no trial merge could be made here (the head or base is not in this clone, or this git has no merge-tree --write-tree)'
    : `GitHub answered "${mergeable}"`);
}

function checkMergeable(ctx) {
  const mergeable = ctx.mode === 'pr' ? (need(ctx.view, 'the PR').mergeable ?? null) : null;
  const base = ctx.baseRev ?? `origin/${MERGE_BASE}`;
  const decided = mergeable === 'CONFLICTING' || mergeable === 'MERGEABLE';
  if (!decided && ctx.head && ctx.headLocal && ctx.mergeBase) {
    // Pin the local revision so the advisory compares the very tree used for the trial.
    const rev = git(['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`]);
    ctx.trialBase = rev.ok ? rev.out.trim() : null;
    ctx.trial = trialMerge(ctx.trialBase ?? base, ctx.head);
  }
  return mergeableRow({ mergeable, mergeTree: ctx.trial, base });
}

function trialMerge(base, head, cwd) {
  return spawnSync('git', ['merge-tree', '--write-tree', '--name-only', base, head], {
    cwd, encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES, timeout: CALL_TIMEOUT_MS,
  });
}

const auditUnknown = () => warn('Could not compare all squash audit inputs locally. Allow time for a full main check.');

// Compare mode and object identity, including the whole audits subtree. A PR file list
// can omit a rename source or include a change already present on the current base.
export function squashAuditRow(base, tree, cwd) {
  const read = (rev) => {
    if (!/^[0-9a-f]{40}$/.test(rev)) return null;
    const r = spawnSync('git', ['ls-tree', '--full-tree', '-z', rev, '--', ...SQUASH_AUDIT_INPUTS],
      { cwd, encoding: 'utf-8', timeout: CALL_TIMEOUT_MS });
    if (r.error || r.status !== 0) return null;
    const entries = new Map(r.stdout.split('\0').filter(Boolean).map((line) => {
      const [object, name] = line.split('\t');
      return [name, object];
    }));
    return SQUASH_AUDIT_INPUTS.every((name) => entries.get(name)) ? entries : null;
  };
  const before = read(base);
  const after = read(tree);
  if (!before || !after) return auditUnknown();
  const changed = SQUASH_AUDIT_INPUTS.filter((name) => before.get(name) !== after.get(name));
  return changed.length
    ? warn(`This squash changes ${changed.join(', ')}. It cannot reuse the PR result for main. Group audit changes near a scheduled main check.`)
    : ok('The squash audit inputs match. Other checks still determine whether main can reuse this result.');
}

export function checkSquashAudit(ctx, cwd) {
  if (ctx.view?.mergeable === 'CONFLICTING' || ctx.trial?.status === 1) return na('Resolve the merge conflict first.');
  const base = ctx.mode === 'pr' ? ctx.view?.baseRefOid : ctx.trialBase;
  if (!ctx.headLocal || !/^[0-9a-f]{40}$/.test(base) || !/^[0-9a-f]{40}$/.test(ctx.head)) return auditUnknown();
  const trial = ctx.trialBase === base ? ctx.trial : trialMerge(base, ctx.head, cwd);
  if (trial?.error || trial?.status !== 0) return auditUnknown();
  return squashAuditRow(base, trial.stdout.split('\n')[0], cwd);
}

// ---------------------------------------------------------------------------
// Merged-tree rules: what the full run applies to head + current base, judged on the trial merge.
// A head cut before a rule existed passes its own pre-push and fails only after the full run.
// ---------------------------------------------------------------------------

/** The trial merge tree of head onto the base, or a row saying why there is none. */
export function mergedTreeFor(ctx, cwd) {
  if (ctx.view?.mergeable === 'CONFLICTING' || ctx.trial?.status === 1) return { row: na('Resolve the merge conflict first.') };
  const base = ctx.mode === 'pr' ? ctx.view?.baseRefOid : ctx.trialBase;
  if (!ctx.headLocal || !/^[0-9a-f]{40}$/.test(base ?? '') || !/^[0-9a-f]{40}$/.test(ctx.head ?? '')) {
    return { row: warn('No trial merge with the current base could be made here (the head or base is not in this clone), so the merged-tree rule was not judged. The full run still applies it.') };
  }
  const trial = ctx.trialBase === base ? ctx.trial : trialMerge(base, ctx.head, cwd);
  if (trial?.error || trial?.status !== 0) return { row: warn('The trial merge with the current base did not complete, so the merged-tree rule was not judged. The full run still applies it.') };
  return { tree: trial.stdout.split('\n')[0] };
}

/** One merged-tree verdict as a row: only a proven mismatch refuses; an unreadable tree could not run. */
export function mergedTreeRow(verdict) {
  if (verdict.verdict === 'ok') return ok(verdict.detail);
  if (verdict.verdict === 'refuse') return refuse(verdict.detail, verdict.fix);
  return cnr(verdict.detail, 'fix the read named here (a missing object or path in this clone), then run again; nothing about the PR is known to be wrong');
}

function checkMergedTree(ctx, judge, cwd) {
  const m = mergedTreeFor(ctx, cwd);
  if (m.row) return m.row;
  let reader;
  try { reader = gitTreeReader(m.tree, cwd); } catch (e) { return mergedTreeRow({ verdict: 'unknown', detail: String(e?.message ?? e) }); }
  return mergedTreeRow(judge(reader));
}

export const checkStageBMergedTree = (ctx, cwd) => checkMergedTree(ctx, stageBMergedTreeVerdict, cwd);
export const checkFixedWaitMergedTree = (ctx, cwd) => checkMergedTree(ctx, fixedWaitMergedTreeVerdict, cwd);

/** Advisory: who can land this PR after a green full run. Never a refusal; see the module. */
export function checkLandingOwnership(ctx) {
  // The CLI keeps the PR number as typed text; GitHub answers a number. Normalize a plain decimal here only.
  const pr = typeof ctx.pr === 'string' && /^[1-9][0-9]{0,8}$/.test(ctx.pr) ? Number(ctx.pr) : ctx.pr;
  return landingOwnershipRow({
    mode: ctx.mode, pr, viewer: ctx.viewer ?? null, operator: ctx.operator ?? null,
    view: ctx.view, autoMerge: ctx.autoMerge ?? null,
  });
}

/** safe-merge main(): already-merged, closed, refused:draft. */
function checkPrState(ctx) {
  if (ctx.mode !== 'pr') return na('no PR yet; open it ready for review, not as a draft');
  const v = need(ctx.view, 'the PR');
  if (v.state === 'MERGED' || v.mergedAt) return refuse('the PR is already merged', 'nothing to land');
  if (v.state === 'CLOSED') return refuse('the PR is closed', 'reopen it, or open a new PR');
  if (v.isDraft) return refuse('refused:draft: the PR is a draft', `mark it ready before the full run is booked: gh pr ready ${ctx.pr} --repo ${ctx.repo}`);
  return ok('open, not a draft');
}

/** safe-merge nonMainBaseRefusal. */
function checkBase(ctx) {
  if (ctx.mode !== 'pr') return na(`no PR yet; it must target ${MERGE_BASE}`);
  const r = nonMainBaseRefusal(need(ctx.view, 'the PR').baseRefName);
  return r ? refuse(`${r.result}: base is ${r.base ?? 'unreadable'}`, `retarget to ${MERGE_BASE} once the PR below it has landed`) : ok(`targets ${MERGE_BASE}`);
}

/**
 * --agent-home and the floor: an older landing tool ignores the home it is handed and reads the
 * one it finds from its own folder. Its answer is believed only when it says it read the home
 * asked for (`read`), or when the home it finds by itself (`own`) is that same folder. Otherwise
 * the row is COULD NOT RUN: another home's floor and record must never read as this one's.
 */
export function floorReadAnotherHome({ asked = null, read = undefined, own = null }) {
  if (!asked || read === asked || (read === undefined && own === asked)) return null;
  return `--agent-home ${asked} did not reach the landing tool (it read ${read ?? own ?? 'its own home'}), so the landing floor, main health and the full-run record of that home were not read`;
}

/** safe-merge resolveFloorSelection: can the landing read its floor, is main healthy, is there a record already. */
async function checkFloor(ctx) {
  if (ctx.mode !== 'pr') return na('no PR yet; main health and the full-run record are read once it exists');
  const view = need(ctx.view, 'the PR');
  const f = await resolveFloorSelection({ repo: ctx.repo, view, ...(ctx.agentHome ? { home: ctx.agentHome } : {}) });
  const otherHome = floorReadAnotherHome({ asked: ctx.agentHome, read: f.home, own: ctx.agentHome ? resolveAgentHome(HERE) : null });
  if (otherHome) return cnr(otherHome, 'run the copy inside the agent\'s repository, or use a landing tool whose resolveFloorSelection takes a home');
  if (f.sel.refusal) {
    // A JSON parse error quotes a few characters of the file it failed on, and the config file can hold a token.
    const problems = (f.sel.refusal.problems ?? []).map((p) => (/^agent config unreadable/.test(p) ? 'agent config unreadable: .instar/config.json is not valid JSON' : p));
    return cnr(`the landing tool would answer ${f.sel.refusal.result}: ${problems.join('; ')}`,
      'run this where the agent server answers, or bring the server back first');
  }
  // No config file found means the floor was never read: say so, never a warning that reads as an answer.
  if (f.sel.reason === 'no-agent-config') {
    return cnr('no agent config was found, so the landing floor, main health and the full-run record were not read',
      'run the copy inside the agent\'s repository, or pass --agent-home <the agent home, the folder holding .instar/config.json>');
  }
  if (f.sel.floor !== 'local') return warn(`the landing floor here is "actions" (${f.sel.reason}): the landing waits on GitHub checks, which this preflight does not read`);
  ctx.mainHealth = f.sel.status?.mainHealth ?? null;
  const q = `?pr=${encodeURIComponent(String(ctx.pr))}&head=${view.headRefOid}&base=${encodeURIComponent(view.baseRefName || MERGE_BASE)}`;
  const rec = await f.serverGet(`/local-verify/record${q}`);
  if (!rec || (rec.status !== 200 && rec.status !== 404)) return cnr(`GET /local-verify/record answered ${rec?.status ?? 'nothing'}`, 'retry');
  ctx.record = rec.status === 200 ? (rec.body?.record ?? null) : null;
  const state = ctx.mainHealth?.state ?? 'unreadable';
  if (state !== 'healthy') return warn(`main is ${state}: a green run lands only if it was made against the main head current at landing (refused:main-red otherwise)`);
  return ok(`local floor, main healthy, ${ctx.record ? 'a full-run record exists for this head' : 'no full-run record for this head yet'}`);
}

/** safe-merge pairingRefusal (check-constitution-pairing.mjs). */
function checkPairing(ctx) {
  if (ctx.mode === 'pr') {
    const r = pairingRefusal(ctx.repo, Number(ctx.pr));
    if (!r) return ok('no rule-book change, or its counterpart line is settled');
    if (r.state === 'unread' || r.state === 'unknown') return cnr(String(r.detail), 'retry; nothing about the PR needs changing');
    return refuse(`${r.result}: ${r.detail}`, PAIRING_FIX);
  }
  const paths = need(ctx.files, 'the changed-file list').map((f) => f.filename);
  if (!touchesBook(ctx.repo, paths)) return ok('no rule-book change');
  const o = checkPr(ctx.repo, need(ctx.body, 'the PR description (pass --body-file)'), readPr);
  if (o.result === 'pass') return ok('rule-book change with a settled counterpart line');
  return o.result === 'unknown' ? cnr(String(o.detail), 'retry') : refuse(`refused:constitution-counterpart: ${o.detail}`, PAIRING_FIX);
}

/** safe-merge runLocalBodyChecks, with the same inputs checkLocalFloor gives it. One row per check. */
function checkBody(ctx) {
  const files = need(ctx.files, 'the changed-file list');
  const records = decisionRecordPaths(files).map((p) => {
    let t = ctx.headLocal ? show(ctx.head, p) : null;
    if (t === null && ctx.mode === 'pr') t = ghRaw(ctx.repo, p, ctx.head);
    try { return JSON.parse(t ?? ''); } catch { return {}; } // as the landing tool: an unreadable record covers nothing
  });
  const checks = runLocalBodyChecks({ title: ctx.title ?? '', body: ctx.body ?? '', authorLogin: ctx.authorLogin, authorType: ctx.authorType, files, decisionRecords: records });
  if (ctx.body !== null) ctx.bodyChecks = checks;
  return checks.map((c) => {
    if (c.name === 'eli16' && ctx.body === null) return { id: c.name, ...cnr('there is no PR description to read', 'pass --body-file <the description the PR will open with>') };
    if (c.ok) return { id: c.name, ...ok('passes') };
    // `advisory` is set only once the landing tool stops refusing on a check; until then it is absent.
    if (c.advisory === true) return { id: c.name, ...warn(`${c.detail ?? 'failed'} (printed by the landing tool, not a refusal)`) };
    return { id: c.name, ...refuse(`refused:body-checks ${c.name}: ${c.detail ?? 'failed'}`, BODY_FIX[c.name] ?? 'see the detail') };
  });
}

/** safe-merge changeClassRefusal. The switched-off set is measured by the full run, so before it this judges the line as "set unchanged". */
function checkChangeClass(ctx) {
  if (ctx.mode !== 'pr') {
    const paths = need(ctx.files, 'the changed-file list').map((f) => f.filename);
    const list = (rev) => { try { return JSON.parse(show(rev, 'package.json') ?? '').files ?? []; } catch { return []; } };
    const packageJson = paths.includes('package.json') ? { before: show(need(ctx.mergeBase, 'the merge base'), 'package.json'), after: show(ctx.head, 'package.json') } : undefined;
    const req = lineRequired({ paths, filesEntries: filesEntriesUnion(list(ctx.baseRev), list(ctx.head)), packageJson });
    if (!req.required) return ok('no shipped surface changed; no Change class line is required');
    const body = need(ctx.body, 'the PR description (pass --body-file)');
    const decl = parseDeclaration(body, { internalAuthorised: registryMarkerPresent(show(ctx.baseRev, 'docs/STANDARDS-REGISTRY.md') ?? '') });
    if (!decl.ok) return refuse(`refused:change-class-policy: ${decl.refusal.reason} (required because the change touches ${req.because.slice(0, 3).join(', ')})`, CLASS_FIX);
    return ok(`${decl.declaration.line} (the line only; the challenge and the measured set are read once the PR exists)`);
  }
  const view = need(ctx.view, 'the PR');
  const measured = ctx.record?.switchedOff && typeof ctx.record.switchedOff === 'object';
  const set = measured ? { ...ctx.record.switchedOff, base: ctx.record.baseSha } : { status: 'measured', added: [], left: [] };
  const before = measured ? '' : ' (before the full run: judged as if the switched-off set is unchanged)';
  let agentLogin = null;
  try { agentLogin = ghJson(['api', 'user']).login ?? null; } catch { agentLogin = null; } // as the landing tool: the operator login still applies
  const readLadderEntries = () => {
    const t = (ctx.headLocal ? show(ctx.head, 'src/data/feature-ladders.json') : null) ?? ghRaw(ctx.repo, 'src/data/feature-ladders.json', ctx.head);
    try { const e = JSON.parse(t ?? '').entries; return Array.isArray(e) ? e : null; } catch { return null; }
  };
  const v = changeClassRefusal({
    repo: ctx.repo, pr: Number(ctx.pr), set, readLadderEntries, client: makeClient(),
    allowedLogins: [ctx.repo.split('/')[0], agentLogin].filter(Boolean),
    headRef: view.headRefName, baseRef: view.baseRefName, headAuthor: view.author?.login, isCrossRepository: view.isCrossRepository,
  });
  if (v === null) return na('this repository has no change-class rule');
  if (!v.pass) {
    if (v.kind !== 'policy') return cnr(String(v.reason), 'retry; nothing about the PR needs changing');
    // A dark: route is judged against the measured set, which only the full run produces.
    if (!measured && /^dark: /.test(String(v.reason))) return warn(`dark: routes are judged against the set the full run measures; not decidable yet (${v.reason})`);
    return refuse(`${v.result}: ${v.reason}${before}`, CLASS_FIX);
  }
  if (v.group) {
    const owed = (v.changeClass?.members ?? []).filter((m) => m.verdict !== 'ok');
    return owed.length ? warn(`group promotion: member line owed on ${owed.map((m) => `#${m.pr}`).join(', ')} (warned, never refused)`) : ok('group promotion; every member has its line');
  }
  if (v.advisory) return warn(`advisory until the advisory end: ${v.advisory}`);
  return ok(`${v.record?.line ?? 'no line required'} [${v.record?.rule ?? ''}]${before}`);
}

/** safe-merge reviewPrecheck, without its side effect (it requests the reviewer; this only reads). */
function checkReviewPolicy(ctx) {
  const paths = need(ctx.files, 'the changed-file list').map((f) => f.filename).filter(Boolean);
  if (ctx.mode !== 'pr') {
    const rules = parseCodeowners(show(need(ctx.baseRev, 'the base'), '.github/CODEOWNERS') ?? '') ?? [];
    const owned = codeOwnedFiles(paths, rules);
    return owned.length
      ? warn(`touches code-owned path(s): ${owned.slice(0, 5).join(', ')}. The landing waits for the owner's approval of the exact head; ask for it before booking the full run, and let this change ride alone`)
      : ok('no code-owned path touched');
  }
  const view = need(ctx.view, 'the PR');
  const base = view.baseRefName || MERGE_BASE;
  const url = reviewUrlFor(ctx.repo, ctx.pr);
  const protection = fetchProtectionContexts(ctx.repo, base);
  if (!reviewPrecheckPasses({ classicReviewsRequired: protection.reviewsRequired, reviewDecision: view.reviewDecision })) {
    return refuse('refused:reviews-required: the branch requires a review and the PR is not approved', `approval needed here: ${url}`);
  }
  const rr = gh(['api', `repos/${ctx.repo}/rules/branches/${base}`]);
  let policy;
  if (rr.status === 0) policy = extractRulesetReviewPolicy(JSON.parse(rr.stdout));
  else if (/HTTP 404/.test(rr.stderr || '')) policy = { reviewsRequired: false, lastPushApprovalRequired: false };
  else throw new Error(`branch rulesets unverifiable: ${(rr.stderr || '').slice(0, 300)}`);
  if (!reviewPrecheckPasses({ policy, reviewDecision: view.reviewDecision })) {
    return refuse('refused:approval-required: the ruleset requires an approval from someone other than the pusher', `approval needed here: ${url}`);
  }
  if (policy.codeOwnerReviewRequired === true && view.reviewDecision !== 'APPROVED') {
    const co = gh(['api', `repos/${ctx.repo}/contents/.github/CODEOWNERS?ref=${encodeURIComponent(base)}`, '-H', 'Accept: application/vnd.github.raw']);
    let rules;
    if (co.status === 0) rules = parseCodeowners(co.stdout);
    else if (/HTTP 404/.test(co.stderr || '')) rules = [];
    if (!rules) throw new Error(`CODEOWNERS unverifiable: ${(co.stderr || '').slice(0, 200)}`);
    const owned = codeOwnedFiles(paths, rules);
    const readReviews = () => {
      const pages = ghJson(['api', `repos/${ctx.repo}/pulls/${ctx.pr}/reviews?per_page=100`, '--paginate', '--slurp']);
      return (Array.isArray(pages) ? pages : [pages]).flat().map((r) => ({ login: String(r?.user?.login ?? ''), state: String(r?.state ?? ''), commitId: String(r?.commit_id ?? ''), submittedAt: r?.submitted_at }));
    };
    if (codeOwnerReviewPending({ policy, ownedFiles: owned, reviewDecision: view.reviewDecision })
      && !codeOwnerApprovedAtHead({ reviewDecision: view.reviewDecision, files: paths, rules, reviews: view.reviewDecision ? [] : readReviews(), headSha: view.headRefOid })) {
      return refuse(`refused:approval-required (code owner): ${owned.slice(0, 5).join(', ')} need the owner's approval of head ${String(view.headRefOid).slice(0, 12)}`,
        `ask for the approval BEFORE the full run; any later push needs it again: ${url}`);
    }
  }
  return ok('no outstanding required review');
}

/** The built verifier's own judges. Never a copy: no built verifier means COULD NOT RUN. */
async function loadVerifierJudges(args) {
  const home = args.agentHome ?? resolveAgentHome(HERE);
  const candidates = [
    args.verifierDist,
    path.join(home, '.instar', 'shadow-install', 'node_modules', 'instar', 'dist'),
    path.resolve(HERE, '..', 'dist'),
  ].filter(Boolean);
  for (const dist of candidates) {
    if (!fs.existsSync(path.join(dist, 'localVerify', 'harnessClassifier.js'))) continue;
    const load = (rel) => import(pathToFileURL(path.join(dist, rel)).href);
    const [harness, ratchet, inventory, wiring] = await Promise.all([
      load('localVerify/harnessClassifier.js'), load('localVerify/skipRatchet.js'),
      load('localVerify/inventory.js'), load('monitoring/greenPrAutomergeWiring.js'),
    ]);
    return { dist, harness, ratchet, inventory, protectedList: wiring.PROTECTED_PATH_PREFIXES };
  }
  throw new Error(`no built verifier found (looked in: ${candidates.join(', ')}); pass --verifier-dist <dir>`);
}

// How far a trace got through the verifier's conditions, in the order they are judged. Later is closer.
const TRACE_STAGES = ['trace-unparseable', 'trace-phase-', 'no-concurring-second-pass', 'flagged-paths-unknown', 'not-covered:', 'artifact-unnamed', 'artifact-not-in-tree', 'artifact-stub', 'artifact-sha-missing', 'artifact-sha-mismatch', 'second-pass-reviewer-missing', 'trace-commit-unreadable', 'review-binding-unreadable', 'flagged-changed-after-trace:'];
const traceStage = (problem) => TRACE_STAGES.findIndex((s) => String(problem).startsWith(s));

/** The one condition a trace fails, in words, with what to change. */
function traceProblemInWords(c) {
  const p = String(c.problem);
  const tail = p.slice(p.indexOf(':') + 1);
  if (p.startsWith('flagged-changed-after-trace:')) return `commit order: commit ${tail} changes a flagged path after this trace's last commit. Commit this trace again (or one new trace for all flagged paths) on top of the last commit that touches a flagged path; in a group whose members change the same flagged file, that is one group-level trace as the last commit`;
  if (p === 'second-pass-reviewer-missing') return `its artifact ${c.artifactPath ?? '(unnamed)'} has no "## Second-pass review" section with a "**Reviewer:** <name>" line (not empty, not in square brackets, not "pending"). Add both, then update the trace's artifactSha256`;
  if (p.startsWith('not-covered:')) return `its coveredFiles leaves out ${tail.split(',').join(', ')}`;
  if (p === 'no-concurring-second-pass') return 'secondPass is not true or reviewerConcurred is not true';
  if (p.startsWith('trace-phase-')) return `its phase is "${p.slice('trace-phase-'.length)}", not complete`;
  if (p === 'artifact-sha-mismatch') return `its artifact ${c.artifactPath ?? '(unnamed)'} changed after the trace was written: update the trace's artifactSha256`;
  if (p === 'artifact-not-in-tree') return `its artifact ${c.artifactPath ?? '(unnamed)'} is not in the head tree`;
  return 'see the code';
}

/**
 * Why no trace counts, the closest trace first: the one covering the most flagged paths, then the
 * one that got furthest through the conditions. The rest are a count. (PR #4402, 8 Dec 2026: sixteen
 * traces, the first ten printed, the one a single line away from counting cut off.)
 * @param {Array<{path: string, problem: string, covered: number, artifactPath?: string}>} candidates
 */
export function closestTraceFirst(candidates, flaggedCount) {
  if (!candidates.length) return 'the head tree adds or changes no trace';
  const [best, ...rest] = [...candidates].sort((a, b) => (b.covered - a.covered) || (traceStage(b.problem) - traceStage(a.problem)));
  const other = {};
  for (const c of rest) { const k = String(c.problem).split(':')[0]; other[k] = (other[k] ?? 0) + 1; }
  return `no trace counts. Closest: ${best.path} covers ${best.covered} of ${flaggedCount} flagged path(s) and fails on one condition [${best.problem}]: ${traceProblemInWords(best)}`
    + (rest.length ? `. ${rest.length} other trace(s) are further off (${Object.entries(other).map(([k, n]) => `${n} ${k}`).join(', ')})` : '');
}

/**
 * The verifier's classify() and findIndependentReview() (src/localVerify/orchestrator.ts):
 * which paths flag the record, and does ONE trace in the head tree cover them all.
 * The judges are the verifier's; the order of calls below follows classify() line for line.
 */
async function checkFlaggedReview(ctx, args) {
  need(ctx.head, 'the head commit');
  if (!ctx.headLocal) return cnr(`commit ${String(ctx.head).slice(0, 12)} is not in this clone`, ctx.mode === 'pr' ? `git fetch origin pull/${ctx.pr}/head, then run again` : 'run from a clone that has the commit');
  const mb = need(ctx.mergeBase, `the merge base of ${ctx.baseRev} and the head`);
  const j = await loadVerifierJudges(args);
  const rows = nameStatus(gitOut(['diff', '--name-status', '--no-renames', mb, ctx.head]));
  const strict = (rev, file) => gitOut(['show', `${rev}:${file}`]);
  const pair = (file, status) => ({ base: status === 'A' ? null : strict(mb, file), head: status === 'D' ? null : strict(ctx.head, file) });
  const changedPaths = rows.map((r) => r.path);
  const pj = rows.find((r) => r.path === 'package.json');
  const pl = rows.find((r) => r.path === 'package-lock.json');
  const verdict = j.harness.classifyHarness({
    changedPaths,
    packageJson: pj ? pair(pj.path, pj.status) : { base: null, head: show(ctx.head, 'package.json') },
    packageLock: pl ? pair(pl.path, pl.status) : undefined,
  });
  const protectedHits = j.harness.protectedPathMatches(changedPaths, j.protectedList);
  const tests = rows.filter((r) => r.path.endsWith('.test.ts')).map((r) => ({ path: r.path, ...pair(r.path, r.status) }));
  let skipsAdded = false;
  let testsRemoved = false;
  let ratchetPaths;
  try {
    const r = j.ratchet.evaluateSkipRatchet(tests, j.ratchet.loadTypescript([path.dirname(j.dist), process.cwd()]));
    skipsAdded = r.skipsAdded;
    testsRemoved = r.testsRemoved;
    ratchetPaths = r.perFile.map((f) => f.path);
  } catch (e) {
    // The verifier, without the parser, flags every changed inventoried test file. Here a missing
    // parser is this machine's fault (no node_modules), not the change's: saying REFUSAL would send
    // the session after a review the real run never asks for (first run, 8 Dec 2026, PR #4427).
    ratchetPaths = tests.map((t) => t.path).filter((f) => j.inventory.isInventoried(f));
    if (ratchetPaths.length > 0) {
      return cnr(`the TypeScript parser could not be loaded, so whether ${ratchetPaths.length} changed test file(s) add a skip or remove a test is unknown (${String(e?.message ?? e).slice(0, 200)})`,
        'run from a provisioned worktree (node_modules with typescript), then run again');
    }
  }
  const flags = [verdict.harnessChanging && 'harnessChanging', protectedHits.length > 0 && 'protectedPath', skipsAdded && 'skipsAdded', testsRemoved && 'testsRemoved'].filter(Boolean);
  if (flags.length === 0) return ok(`no flagged path, so no independent review is needed (verifier build: ${j.dist})`);
  const harnessPaths = verdict.harnessChanging ? j.harness.harnessReasonPaths(verdict.reasons) : [];
  const flagged = harnessPaths === null ? null : [...new Set([...harnessPaths, ...protectedHits, ...(skipsAdded || testsRemoved ? ratchetPaths : [])])].sort();
  const problems = [];
  for (const r of rows) {
    if (r.status === 'D' || !isTracePath(r.path)) continue;
    let trace = null;
    try { trace = JSON.parse(show(ctx.head, r.path) ?? ''); } catch { trace = null; } // as the verifier: an unreadable trace is no review
    const artifactPath = trace && typeof trace === 'object' ? trace.artifactPath : undefined;
    const artifactText = typeof artifactPath === 'string' && artifactPath ? show(ctx.head, artifactPath) : null;
    let problem = independentReviewProblem({ trace, flaggedPaths: flagged, artifactText });
    if (problem === null) {
      // The verifier's staleAfterTrace: no flagged path may change after the trace's last commit.
      const traceLast = git(['log', '-1', '--format=%H', `${mb}..${ctx.head}`, '--', r.path]).out.trim();
      if (!/^[0-9a-f]{40}$/.test(traceLast)) problem = 'trace-commit-unreadable';
      else {
        const later = git(['log', '--format=%H', `${traceLast}..${ctx.head}`, '--', ...flagged]);
        const after = later.out.split('\n').map((x) => x.trim()).filter(Boolean);
        if (!later.ok) problem = 'review-binding-unreadable';
        else if (after.length) problem = `flagged-changed-after-trace:${after[0].slice(0, 12)}`;
      }
    }
    if (problem === null) return ok(`flagged ${flags.join('+')} (${flagged.length} path(s)); all covered by ${r.path}`);
    problems.push({ path: r.path, problem, artifactPath: typeof artifactPath === 'string' ? artifactPath : undefined, covered: flagged === null ? 0 : flagged.length - traceMissingCoverage(trace ?? {}, flagged).length });
  }
  const list = flagged === null ? 'unknown (the harness reasons name no path)' : flagged.join(', ');
  return refuse(
    `refused:needs-independent-review: the record will be ${flags.join('+')}; flagged path(s): ${list}; ${closestTraceFirst(problems, flagged === null ? 0 : flagged.length)}`,
    REVIEW_FIX,
  );
}

// Measured on gitleaks 8.30.1 (8 Dec 2026): a finding exits with the --exit-code value, a crash
// exits 1, and a commit range git cannot read exits 0 with an ERR line and "no leaks found".
// So a finding has its own exit code here, and exit 0 is clean only when no ERR/FTL line was logged.
const LEAK_EXIT = 42;

/** 'found', 'clean', or a sentence saying the scan did not finish (never read as clean). */
export function judgeGitleaks(r) {
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (!r.error && r.status === LEAK_EXIT) return 'found';
  if (!r.error && r.status === 0 && !/^\S+ (?:ERR|FTL) /m.test(out)) return 'clean';
  return `gitleaks did not finish (exit ${r.status ?? 'none'}): ${String(r.error?.message ?? out).trim().slice(-300)}`;
}

/**
 * The hosted Secret Scan (.github/workflows/secret-scan.yml) over the commits this change
 * adds: the same gitleaks flags, the head's own exceptions file, the same two extra guards
 * (exceptions list exact values only; files whose path gitleaks skips are scanned by content).
 * Harm: a credential in a pushed commit. The judges are gitleaks and the repo's own
 * lint-gitleaks-allowlist-exact.mjs; a missing tool is COULD NOT RUN, never a pass.
 */
async function checkSecretScan(ctx) {
  need(ctx.head, 'the head commit');
  if (!ctx.headLocal) return cnr(`commit ${String(ctx.head).slice(0, 12)} is not in this clone`, 'run from a clone that has the commit');
  const mb = need(ctx.mergeBase, `the merge base of ${ctx.baseRev} and the head`);
  // base..head, as the hosted scan: only the commits this change adds. NOT merge-base..head: a branch
  // that merged main in more than once has several merge bases, and from one of them the range takes
  // in main's own commits (PR #2915, 8 Dec 2026: 199 commits scanned for a change that adds 5; 40 s,
  // and a finding that was a commit already on main).
  const range = `${ctx.baseRev}..${ctx.head}`;
  const probe = spawnSync('gitleaks', ['version'], { encoding: 'utf-8', timeout: CALL_TIMEOUT_MS });
  if (probe.error || probe.status !== 0) return cnr('gitleaks is not installed here', 'install gitleaks (GitHub pins 8.30.1) or run this on a machine that has it, BEFORE the change is published');
  const config = show(ctx.head, '.gitleaks.toml');
  if (config === null) return cnr('the head tree has no .gitleaks.toml', 'restore the file from main');
  if (show(ctx.head, '.gitleaksignore') !== null) return refuse('.gitleaksignore is in the head tree; it excuses findings by commit and file', 'remove it and list exact values in .gitleaks.toml');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-preflight-gitleaks-'));
  const configFile = path.join(dir, 'gitleaks.toml');
  fs.writeFileSync(configFile, config);
  fs.mkdirSync(path.join(dir, 'none')); // an empty folder, as the workflow passes: no .gitleaksignore is ever read
  const flags = ['--no-banner', '--no-color', '--redact', '--exit-code', String(LEAK_EXIT), '--ignore-gitleaks-allow', '--gitleaks-ignore-path', path.join(dir, 'none'), '--config', configFile];
  const judge = judgeGitleaks;
  const found = [];
  const unrun = [];
  const commits = judge(spawnSync('gitleaks', ['git', ...flags, `--log-opts=${range}`, '.'], { encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES, timeout: SCAN_TIMEOUT_MS }));
  if (commits === 'found') found.push('in the commits this change adds');
  else if (commits !== 'clean') unrun.push(commits);
  let scanned = 0;
  try {
    const lint = await import('./lint-gitleaks-allowlist-exact.mjs');
    const list = lint.checkFile(configFile);
    if (!list.ok) found.push(`the exceptions file is refused: ${list.problems.slice(0, 3).join('; ')}`);
    const changed = gitOut(['diff', '-z', '--name-only', '--diff-filter=d', mb, ctx.head]).split('\0').filter(Boolean);
    for (const p of lint.shadowedByDefaultPaths(changed)) {
      const blob = spawnSync('git', ['show', `${ctx.head}:${p}`], { maxBuffer: GH_MAX_BUFFER_BYTES, timeout: CALL_TIMEOUT_MS });
      if (blob.error || blob.status !== 0) { unrun.push(`${p} could not be read at the head`); continue; }
      const v = judge(spawnSync('gitleaks', ['stdin', ...flags], { input: blob.stdout, encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES, timeout: SCAN_TIMEOUT_MS }));
      scanned++;
      if (v === 'found') found.push(`in ${p} (a path gitleaks skips by default)`);
      else if (v !== 'clean') unrun.push(`${p}: ${v}`);
    }
  } catch (e) {
    unrun.push(`the exceptions check and the skipped-path scan could not load (${String(e?.message ?? e).slice(0, 160)})`);
  }
  if (found.length) {
    return refuse(`a secret-shaped value ${found.slice(0, 5).join('; ')}`,
      `${ctx.mode === 'pr' ? 'this head is ALREADY PUSHED: if the value is real, rotate it now. ' : 'do NOT publish this head. '}Remove the value from the commits (rewrite them; a later commit that deletes it does not help). A fixture or placeholder: node scripts/lint-gitleaks-allowlist-exact.mjs --entry <file holding the exact value>. To see where: gitleaks git --redact --config .gitleaks.toml --log-opts=${range} .`);
  }
  if (unrun.length) return cnr(unrun.slice(0, 3).join('; '), 'fix the cause named here (a missing node_modules: run from a provisioned worktree), then run again BEFORE publishing');
  return ok(`no secret-shaped value in ${ctx.baseRev}..${ctx.head.slice(0, 12)} (${scanned} skipped-path file(s) scanned by content)${ctx.mode === 'pr' ? '; note this head was already pushed when scanned' : ''}`);
}

/** safe-merge evaluateLocalPredicate over a record that already exists (the "green but not landing" case). */
function checkExistingRecord(ctx) {
  if (ctx.mode !== 'pr' || !ctx.record) return na('no full-run record for this head yet, which is expected before the long test');
  const v = evaluateLocalPredicate({
    repo: ctx.repo, pr: Number(ctx.pr), livePr: { headRefOid: ctx.view.headRefOid, baseRefName: ctx.view.baseRefName },
    record: ctx.record, mainHealth: ctx.mainHealth, bodyChecks: need(ctx.bodyChecks, 'the body checks'),
  });
  return v.ok ? ok('the existing full-run record would be admitted') : refuse(`${v.result}: ${(v.problems ?? []).join('; ')}`, 'see the matching line above; a failed, mismatched or unreviewed record needs its cause fixed and a new full run on the new head');
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

/** Runs every check, whatever the one before it said. A check that throws is COULD NOT RUN. */
export async function runChecks(checks) {
  const rows = [];
  for (const [id, fn] of checks) {
    let r;
    try { r = await fn(); } catch (e) { r = cnr(String(e?.message ?? e).slice(0, 400), 'fix the read named here, then run again'); }
    for (const x of Array.isArray(r) ? r : [r]) rows.push({ id, ...x });
  }
  return rows;
}

/** Prints every row and returns the exit code: 1 when any row is a refusal or could not run. */
export function report(rows, { title, head = null, inputProblems = [], log = console.log }) {
  log(`landing-preflight: ${title}`);
  for (const p of inputProblems) log(`  input not read: ${p}`);
  for (const r of rows) {
    log(`  ${r.status.padEnd(14)} ${r.id}: ${r.detail}`);
    if (r.fix && (r.status === REFUSAL || r.status === CNR)) log(`  ${''.padEnd(14)} fix: ${r.fix}`);
  }
  const refusals = rows.filter((r) => r.status === REFUSAL).length;
  const unrun = rows.filter((r) => r.status === CNR).length;
  const warnings = rows.filter((r) => r.status === WARN).length;
  log(refusals + unrun === 0
    ? `landing-preflight: nothing here would refuse the landing (${warnings} warning(s)). Not covered: the tests themselves, a head that moves, main turning red.`
    : `landing-preflight: ${refusals} refusal(s), ${unrun} check(s) could not run, ${warnings} warning(s). Fix these BEFORE booking the full run.`);
  log(`landing-preflight-result: ${JSON.stringify({ ok: refusals + unrun === 0, refusals, couldNotRun: unrun, warnings, head, rows: rows.map((r) => ({ id: r.id, status: r.status, detail: r.detail })) })}`);
  return refusals + unrun === 0 ? 0 : 1;
}

async function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`landing-preflight: ${e.message}`);
    console.error(USAGE);
    return 2;
  }
  if (args.help) { console.log(USAGE); return 0; }
  const ctx = gather(args);
  // Conflict first: it settles "do not book a run" before anything else is read.
  // The floor before the rest: it reads the record the later checks use.
  const rows = await runChecks([
    ['mergeable', () => checkMergeable(ctx)],
    ['squash-audit', () => checkSquashAudit(ctx)],
    ['stage-b-certified', () => checkStageBMergedTree(ctx)],
    ['fixed-wait-ratchet', () => checkFixedWaitMergedTree(ctx)],
    ['landing-ownership', () => checkLandingOwnership(ctx)],
    ['floor-and-main', () => checkFloor(ctx)],
    ['pr-state', () => checkPrState(ctx)],
    ['base-branch', () => checkBase(ctx)],
    ['secret-scan', () => checkSecretScan(ctx)],
    ['independent-review', () => checkFlaggedReview(ctx, args)],
    ['required-approval', () => checkReviewPolicy(ctx)],
    ['description', () => checkBody(ctx)],
    ['change-class', () => checkChangeClass(ctx)],
    ['constitution-pairing', () => checkPairing(ctx)],
    ['existing-record', () => checkExistingRecord(ctx)],
  ]);
  return report(rows, {
    title: `${ctx.mode === 'pr' ? `PR #${ctx.pr}` : `branch ${args.branch}`}, head ${ctx.head ? ctx.head.slice(0, 12) : 'unknown'}, ${ctx.repo}`,
    head: ctx.head, inputProblems: ctx.inputProblems,
  });
}

// realpath: node gives import.meta.url with symlinks resolved, and argv[1] as typed. Without it a
// run through a symlinked path (/tmp on macOS) printed nothing and exited 0, which reads as a pass.
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main().then((code) => process.exit(code), (e) => {
    console.error(`landing-preflight: unexpected error: ${e?.stack || e}`);
    process.exit(2);
  });
}
