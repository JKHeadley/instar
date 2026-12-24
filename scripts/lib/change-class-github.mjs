// GitHub reads for change classification (docs/specs/fix-classification.md §2, §3, §6).
// Standard-library imports only. Every request goes through one injectable `gh` function,
// so tests replay recorded responses and the caller can count requests against a budget.
import { spawnSync } from 'node:child_process';
import { LIMITS, parseDeclaration, registryMarkerPresent, judgeClass, resolveReads, artifactChangeClassLine, isGroupPromotion, parseGroupMembers } from './change-class.mjs';
import { lineRequired, filesEntriesUnion, isTestPath } from './shipped-surface.mjs';

export const CHALLENGE_LABEL = 'class-challenged';
export const MAX_FILE_PAGES = 30; // GitHub's PR file list stops at 3,000 files (100 a page)

export class RateLimitError extends Error {
  constructor(message) { super(message); this.name = 'RateLimitError'; }
}

const RATE_LIMIT_TEXT = /rate limit|secondary rate|abuse detection|HTTP 429/i;

/** The default transport: the `gh` CLI. Returns stdout, throws on failure. */
export function ghCli(args) {
  const r = spawnSync('gh', args, { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(r.error.message);
  if (r.status !== 0) {
    const err = (r.stderr || `gh exited ${r.status}`).trim().slice(0, 300);
    if (RATE_LIMIT_TEXT.test(err)) throw new RateLimitError(err);
    const e = new Error(err);
    if (/HTTP 404|Not Found/i.test(err)) e.notFound = true;
    throw e;
  }
  return r.stdout;
}

/**
 * A counting client over a transport. `requests` counts every HTTP request (every page).
 * GraphQL reports a rate limit as HTTP 200 with errors[].type RATE_LIMITED; that is a
 * RateLimitError too (§2, round 6).
 */
export function makeClient(transport = ghCli) {
  const client = {
    requests: 0,
    rest(path) {
      client.requests++;
      return JSON.parse(transport(['api', path]));
    },
    raw(path) {
      client.requests++;
      return transport(['api', path, '-H', 'Accept: application/vnd.github.raw']);
    },
    graphql(query, vars = {}) {
      client.requests++;
      const args = ['api', 'graphql', '-f', `query=${query}`];
      for (const [k, v] of Object.entries(vars)) args.push(typeof v === 'number' ? '-F' : '-f', `${k}=${v}`);
      const out = JSON.parse(transport(args));
      const errors = out?.errors ?? [];
      if (errors.some((e) => e?.type === 'RATE_LIMITED' || RATE_LIMIT_TEXT.test(String(e?.message ?? '')))) {
        throw new RateLimitError('GraphQL rate limit');
      }
      if (errors.length) throw new Error(`GraphQL error: ${String(errors[0]?.message ?? 'unknown').slice(0, 200)}`);
      return out.data;
    },
  };
  return client;
}

const LABEL_QUERY = `query($owner:String!,$name:String!,$number:Int!,$after:String){repository(owner:$owner,name:$name){pullRequest(number:$number){timelineItems(itemTypes:[LABELED_EVENT],first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{... on LabeledEvent{createdAt label{name}}}}}}}`;

/**
 * §6: read up to 3 pages of label events for one PR. A challenge found in the pages read
 * settles it; more pages left with no challenge is `overCap`. A failed read is `complete: false`.
 * A RateLimitError propagates.
 */
export function readLabelEvents(client, repo, pr) {
  const [owner, name] = repo.split('/');
  let after = null;
  try {
    for (let page = 0; page < LIMITS.labelPages; page++) {
      const vars = { owner, name, number: Number(pr) };
      if (after) vars.after = after;
      const data = client.graphql(LABEL_QUERY, vars);
      const items = data?.repository?.pullRequest?.timelineItems;
      if (!items) return { pr, complete: false };
      const hit = (items.nodes ?? []).find((n) => n?.label?.name === CHALLENGE_LABEL);
      if (hit) return { pr, complete: true, challengedAt: hit.createdAt };
      if (!items.pageInfo?.hasNextPage) return { pr, complete: true };
      after = items.pageInfo.endCursor;
    }
    return { pr, complete: true, overCap: true };
  } catch (e) {
    if (e instanceof RateLimitError) throw e;
    return { pr, complete: false };
  }
}

/** `Supersedes: #<n>` lines in a body, outside nothing in particular (a plain line form). */
export function supersedesTargets(body) {
  const out = [];
  for (const m of String(body ?? '').matchAll(/^\s*Supersedes:\s*#(\d+)\s*$/gim)) out.push(Number(m[1]));
  return out;
}

function readSupersedesChain(client, repo, startBody, self) {
  const visited = new Set([Number(self)]);
  const queue = supersedesTargets(startBody);
  const results = [];
  while (queue.length) {
    const n = queue.shift();
    if (visited.has(n)) continue;
    if (results.length > LIMITS.inheritedPrs) break; // over the cap already: a policy refusal, no more reads
    visited.add(n);
    try {
      const pr = client.rest(`repos/${repo}/pulls/${n}`);
      results.push({ pr: n, status: 'ok' });
      for (const t of supersedesTargets(pr.body)) if (!visited.has(t)) queue.push(t);
    } catch (e) {
      if (e instanceof RateLimitError) throw e;
      results.push({ pr: n, status: e.notFound ? 'missing' : 'error' });
    }
  }
  return results;
}

/** Is this file-list entry's change to package.json only its `version` line? */
export function packageJsonPatchVersionOnly(patch) {
  if (typeof patch !== 'string' || !patch) return false;
  const changed = patch.split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  // Top level only (package.json's two-space indent): a dependency literally named "version" is deeper.
  return changed.length > 0 && changed.every((l) => /^[+-] {2}"version"\s*:\s*"[^"]*",?\s*$/.test(l));
}

function readContent(client, repo, path, ref) {
  const f = client.rest(`repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`);
  if (typeof f?.content !== 'string' || (f.encoding !== 'base64' && f.encoding !== 'utf8')) throw new Error(`${path}: no inline content`);
  return Buffer.from(f.content, f.encoding === 'base64' ? 'base64' : 'utf8').toString('utf8');
}

/**
 * Everything safe-merge needs from GitHub for one PR, in one pass.
 * `allowedLogins`: the agent's and the operator's logins; only their open PRs are followed.
 * Returns { pr, mainSha, files, packageJsonVersionOnly, filesLists, registryText, reads, requests }.
 * Throws RateLimitError on any rate limit (the caller maps it to deferred:rate-limited).
 */
const SHA_RE = /^[0-9a-f]{40}$/i;

/** Stage 1 (§3): what the PR changes, at one main commit. Enough to decide whether a line is required. */
export function readSurfaceEvidence({ repo, pr, client = makeClient() }) {
  const view = client.rest(`repos/${repo}/pulls/${pr}`);
  if (!view || typeof view !== 'object' || !SHA_RE.test(String(view.head?.sha ?? ''))) throw new Error('the PR read returned no head commit');
  const mainSha = client.rest(`repos/${repo}/commits/${encodeURIComponent(view.base?.ref ?? 'main')}`)?.sha;
  if (!SHA_RE.test(String(mainSha ?? ''))) throw new Error("could not read main's head commit");

  // The PR's file list, at most 30 pages.
  const files = [];
  let filesComplete = true;
  for (let page = 1; page <= MAX_FILE_PAGES; page++) {
    const batch = client.rest(`repos/${repo}/pulls/${pr}/files?per_page=100&page=${page}`);
    if (!Array.isArray(batch)) throw new Error('the PR file list answered something other than a list');
    files.push(...batch);
    if (batch.length < 100) break;
    if (page === MAX_FILE_PAGES) filesComplete = false; // 3,000 or more: GitHub stops here
  }
  const pkg = files.find((f) => f.filename === 'package.json');
  const packageJsonVersionOnly = pkg ? packageJsonPatchVersionOnly(pkg.patch) : null;

  // package.json#files from main and from the head, and the registry, all at one main commit.
  const readFilesList = (ref) => { try { return JSON.parse(readContent(client, repo, 'package.json', ref)).files ?? []; } catch (e) { if (e instanceof RateLimitError) throw e; return null; } };
  const filesLists = { main: readFilesList(mainSha), head: readFilesList(view.head?.sha) };
  return {
    // A rename's old path counts too: renaming shipped code out of a shipped folder removes it (second pass, finding 3).
    view, mainSha, files: [...new Set(files.flatMap((f) => [f.filename, f.previous_filename].filter((x) => typeof x === 'string' && x)))], filesComplete, packageJsonVersionOnly, filesLists,
    pr: { number: Number(pr), body: view.body ?? '', headSha: view.head?.sha, baseRef: view.base?.ref, author: view.user?.login, createdAt: view.created_at },
  };
}

/** Stage 2 (§1, §6): the registry marker at the same main commit, and the challenge reads. */
export function readChallengeEvidence({ repo, pr, view, mainSha, files = [], allowedLogins = [], client = makeClient() }) {
  const allowed = new Set(allowedLogins.map((l) => String(l).toLowerCase()));
  // The registry is read raw: the JSON contents API returns no content above 1 MB (second pass, minor).
  let registryText = null;
  try {
    const raw = client.raw ? client.raw(`repos/${repo}/contents/docs/STANDARDS-REGISTRY.md?ref=${encodeURIComponent(mainSha)}`) : readContent(client, repo, 'docs/STANDARDS-REGISTRY.md', mainSha);
    registryText = typeof raw === 'string' ? raw : null;
  } catch (e) { if (e instanceof RateLimitError) throw e; }

  // §1: side-effects artifacts in the PR, read at the head (at most 3), for the reviewed line.
  const artifacts = [];
  for (const f of files.filter((p) => /^upgrades\/side-effects\/[^/]+\.md$/.test(p) && !/\.eli16\.md$/.test(p)).slice(0, 3)) {
    try { artifacts.push({ path: f, text: readContent(client, repo, f, view.head?.sha) }); }
    catch (e) { if (e instanceof RateLimitError) throw e; artifacts.push({ path: f, text: null }); }
  }

  // The PR's own commits (one page: more than 50 is a policy refusal anyway).
  let ownCommits = { complete: false };
  let commits = [];
  try {
    const got = client.rest(`repos/${repo}/pulls/${pr}/commits?per_page=100`);
    if (Array.isArray(got)) { commits = got; ownCommits = { complete: true, count: got.length }; }
  } catch (e) { if (e instanceof RateLimitError) throw e; }

  // Open agent or operator PRs sharing a commit.
  const siblings = new Set();
  let commitLookups = { complete: ownCommits.complete, maxPrsForOneCommit: 0 };
  if (ownCommits.complete && commits.length <= LIMITS.ownCommits) {
    for (const c of commits) {
      try {
        const prs = client.rest(`repos/${repo}/commits/${c.sha}/pulls?per_page=100`);
        if (!Array.isArray(prs)) throw new Error('commit lookup answered something other than a list');
        commitLookups.maxPrsForOneCommit = Math.max(commitLookups.maxPrsForOneCommit, prs.length >= 100 ? LIMITS.prsPerCommit + 1 : prs.length);
        for (const p of prs) {
          if (p.number === Number(pr) || p.state !== 'open') continue;
          if (allowed.has(String(p.user?.login ?? '').toLowerCase())) siblings.add(p.number);
        }
      } catch (e) {
        if (e instanceof RateLimitError) throw e;
        commitLookups = { ...commitLookups, complete: false };
      }
    }
  }

  const supersedes = readSupersedesChain(client, repo, view.body, pr);
  const inherited = new Set([...siblings, ...supersedes.filter((s) => s.status === 'ok').map((s) => s.pr)]);
  inherited.delete(Number(pr));

  // Label events: only once the set is confirmed and within the caps (§6 order).
  let labels = [];
  const setConfirmed = ownCommits.complete && commitLookups.complete && supersedes.every((s) => s.status !== 'error');
  const withinCaps = (ownCommits.count ?? 0) <= LIMITS.ownCommits && inherited.size <= LIMITS.inheritedPrs && supersedes.every((s) => s.status !== 'missing');
  if (setConfirmed && withinCaps) {
    // The label currently on the PR counts too, even if its history were lost (round 6, n2).
    const current = (view.labels ?? []).some((l) => l?.name === CHALLENGE_LABEL);
    const own = readLabelEvents(client, repo, pr);
    labels.push(current && !own.challengedAt ? { ...own, complete: true, challengedAt: own.challengedAt ?? 'current label' } : own);
    for (const n of inherited) labels.push(readLabelEvents(client, repo, n));
  }

  return {
    coAuthoredBy: commits.flatMap((c) => String(c?.commit?.message ?? '').split('\n').filter((l) => /^\s*Co-authored-by:/i.test(l))),
    registryText,
    artifacts,
    reads: { ownCommits, commitLookups, supersedes, inheritedCount: inherited.size, labels },
  };
}

/** The commits' Co-authored-by lines, for a merge body when stage 2 did not run. */
function readCoAuthors(client, repo, pr) {
  const got = client.rest(`repos/${repo}/pulls/${pr}/commits?per_page=100`);
  return Array.isArray(got) ? got.flatMap((c) => String(c?.commit?.message ?? '').split('\n').filter((l) => /^\s*Co-authored-by:/i.test(l))) : [];
}

/** Both stages, in one call (used by tests and by callers that want everything). */
export function readChangeClassEvidence({ repo, pr, allowedLogins = [], client = makeClient() }) {
  const surface = readSurfaceEvidence({ repo, pr, client });
  const challenge = readChallengeEvidence({ repo, pr, view: surface.view, mainSha: surface.mainSha, files: surface.files, allowedLogins, client });
  const { view: _v, ...rest } = surface;
  return { ...rest, ...challenge, requests: client.requests };
}


/** The repositories this check applies to, compared case-insensitively (§2). */
export const CHANGE_CLASS_REPOS = ['jkheadley/instar'];

/**
 * Fixed dates written in the implementing PR (§ Frontloaded Decisions, "Effective date"):
 * CUTOVER is its expected merge day; ADVISORY_END is 14 days later. A PR created before
 * CUTOVER gets the line as advisory until ADVISORY_END.
 */
export const CUTOVER = '2026-11-30';
export const ADVISORY_END = '2026-12-14';

const OUTCOME = { policy: 'refused:change-class-policy', transient: 'refused:change-class-transient', 'rate-limited': 'deferred:rate-limited' };

function refusal(kind, reason, extra = {}) {
  const lead = kind === 'rate-limited'
    ? 'safe-merge: DEFERRING — GitHub rate limit; this ends the tick and waits for the reset'
    : kind === 'transient'
      ? 'safe-merge: REFUSING (transient) — the change-class check could not finish its reads'
      : 'safe-merge: REFUSING — change class';
  return { result: OUTCOME[kind], kind, reason, message: `${lead}: ${reason}`, ...extra };
}

/**
 * A group promotion's change-class outcome: never a refusal and no commit or inheritance cap.
 * Each member PR named in the group body (see parseGroupMembers) has its own body read once and
 * its declaration parsed; a member with no valid line, or whose read fails or is rate limited, is
 * recorded as `owed` with the reason. Nothing here throws. `view` is the group PR's REST view when
 * the caller already has it.
 */
export function groupChangeClass({ repo, pr, client, view = null }) {
  let v = view;
  if (!v) { try { v = client.rest(`repos/${repo}/pulls/${pr}`); } catch { v = null; } }
  const headSha = SHA_RE.test(String(v?.head?.sha ?? '')) ? v.head.sha : null;
  const { members: numbers, truncated } = parseGroupMembers(v?.body ?? '', { self: pr });
  const clip = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  let limited = false;
  const members = numbers.map((n) => {
    if (limited) return { pr: n, declared: null, verdict: 'owed', reason: 'not read: GitHub rate limit' };
    try {
      const m = client.rest(`repos/${repo}/pulls/${n}`);
      const decl = parseDeclaration(m?.body ?? '', { prNumber: n });
      return decl.ok
        ? { pr: n, declared: decl.declaration.cls, verdict: 'ok', reason: clip(decl.declaration.line) }
        : { pr: n, declared: null, verdict: 'owed', reason: clip(decl.refusal?.reason ?? 'no valid Change class: line') };
    } catch (e) {
      if (e instanceof RateLimitError) { limited = true; return { pr: n, declared: null, verdict: 'owed', reason: 'not read: GitHub rate limit' }; }
      return { pr: n, declared: null, verdict: 'owed', reason: clip(`could not read the member PR: ${e?.message ?? e}`) };
    }
  });
  // The group's own commits name the original authors; a failed read lands without them.
  let coAuthoredBy = [];
  if (!limited) { try { coAuthoredBy = readCoAuthors(client, repo, pr); } catch { /* the names are not worth a refusal */ } }
  const changeClass = { mode: 'group-warn-owed', members, ...(truncated ? { truncated: true } : {}), ...(v ? {} : { note: 'the group PR could not be read; no members listed' }) };
  return {
    pass: true,
    group: true,
    changeClass,
    record: {
      coAuthoredBy, line: null, rule: 'group promotion: members judged warn-only', verdict: 'pass', measurement: 'not-required',
      head: headSha, base: null, mainSha: null, challenge: { state: 'none' }, added: [], left: [], groupMembers: members,
    },
  };
}

/**
 * §2: the trusted change-class check. Returns null when it does not apply, a refusal object
 * ({ result, kind, reason, message }) when the PR may not merge, or { pass: true, record } with
 * what the merge-commit trailers need.
 * - `set`: the Local Verify record's switchedOff field, or undefined (counts as unmeasurable).
 * - `now`: for the advisory window.
 */
export function changeClassRefusal({ repo, pr, set, allowedLogins = [], client = makeClient(), now = new Date(), ladderEntries, readLadderEntries, headRef, baseRef, headAuthor, isCrossRepository }) {
  if (!CHANGE_CLASS_REPOS.includes(String(repo).toLowerCase())) return null;
  // A branch name alone is not proof of a group: any branch or fork can take the name. A group must
  // also come from this repository and be opened by an allowed login (second-pass review, 4 Dec 2026).
  const trusted = (login) => typeof login === 'string' && allowedLogins.some((a) => String(a).toLowerCase() === login.toLowerCase());
  // A group promotion is recognised from the caller's refs before any read, so a failed read
  // cannot turn it into a refusal (Chief of Staff ruling 2026-12-04: change class cannot block a green group).
  if (isGroupPromotion({ headRef, baseRef }) && isCrossRepository === false && trusted(headAuthor)) return groupChangeClass({ repo, pr, client });
  const attempt = (fn) => {
    try { return { value: fn() }; } catch (e) {
      if (e instanceof RateLimitError) return { refusal: refusal('rate-limited', e.message) };
      return { refusal: refusal('transient', `could not read the PR from GitHub: ${String(e.message).slice(0, 200)}`) };
    }
  };
  const s1 = attempt(() => readSurfaceEvidence({ repo, pr, client }));
  if (s1.refusal) return s1.refusal;
  const ev = s1.value;
  if (isGroupPromotion({ headRef: ev.view?.head?.ref, baseRef: ev.view?.base?.ref })
    && String(ev.view?.head?.repo?.full_name ?? '').toLowerCase() === String(repo).toLowerCase()
    && trusted(ev.view?.user?.login)) return groupChangeClass({ repo, pr, client, view: ev.view });
  if (!ev.filesComplete) return refusal('policy', 'more than 3,000 changed files; GitHub cannot list the whole diff, so split the PR');

  const entries = filesEntriesUnion(ev.filesLists.main ?? [], ev.filesLists.head ?? []);
  // package.json counts only for a change other than `version`, judged from its patch (§3).
  const paths = ev.packageJsonVersionOnly ? ev.files.filter((f) => f !== 'package.json') : ev.files;
  const req = lineRequired({ paths, filesEntries: entries });
  // An unread files list matters only for a changed path nothing else already decides (§3):
  // then there is no safe answer, so it is transient.
  if (!req.required && (ev.filesLists.main === null || ev.filesLists.head === null)) {
    const undecided = paths.filter((p) => !isTestPath(p) && !/^(docs|tests)\//.test(p));
    if (undecided.length) return refusal('transient', 'could not read package.json#files from main or the PR head');
  }
  const headRecord = { head: ev.pr.headSha, base: set?.base ?? null };
  const coAuthors = () => attempt(() => readCoAuthors(client, repo, pr)).value ?? [];
  if (!req.required) return { pass: true, record: { coAuthoredBy: coAuthors(), measurement: 'not-required', rule: 'no shipped surface', verdict: 'pass', line: null, ...headRecord, mainSha: ev.mainSha } };

  const advisory = ev.pr.createdAt && ev.pr.createdAt < CUTOVER && now.toISOString() < ADVISORY_END;
  const s2 = attempt(() => readChallengeEvidence({ repo, pr, view: ev.view, mainSha: ev.mainSha, files: ev.files, allowedLogins, client }));
  if (s2.refusal) return s2.refusal;
  Object.assign(ev, s2.value);
  const decl = parseDeclaration(ev.pr.body, { prNumber: Number(pr), internalAuthorised: registryMarkerPresent(ev.registryText ?? '') });
  // An internal-tool correction refused only because the registry could not be read is transient (second pass, minor).
  if (!decl.ok && ev.registryText === null && /surface: internal:/.test(String(ev.pr.body))) {
    return refusal('transient', 'could not read docs/STANDARDS-REGISTRY.md from main to check the internal-tool marker');
  }
  if (!decl.ok) {
    if (advisory) return { pass: true, advisory: decl.refusal.reason, record: { coAuthoredBy: ev.coAuthoredBy ?? [], measurement: 'not-required', rule: 'advisory (created before cutover)', verdict: 'pass', line: null, ...headRecord, mainSha: ev.mainSha } };
    return refusal('policy', `${decl.refusal.reason} (required because the PR changes ${req.because.slice(0, 3).join(', ')})`);
  }

  // §1: the line the second-pass reviewer judged is the line that merges.
  for (const a of ev.artifacts ?? []) {
    if (a.text === null) return refusal('transient', `could not read ${a.path} at the head`);
    const reviewed = artifactChangeClassLine(a.text);
    if (reviewed !== null && reviewed !== decl.declaration.line) {
      return refusal('policy', `the PR body's Change class line differs from the one in ${a.path}; the reviewed line must be the merged line`);
    }
  }
  const reads = resolveReads(ev.reads);
  if (reads.outcome !== 'ok') return refusal(reads.outcome, reads.reason);

  const measuredSet = set && set.status === 'measured' ? set : { status: 'unmeasurable', added: [], left: [] };
  // The ladder registry at the head is read only when a class is judged (§5).
  const entriesNow = ladderEntries ?? (typeof readLadderEntries === 'function' ? readLadderEntries() : []);
  if (!Array.isArray(entriesNow)) return refusal('transient', 'could not read src/data/feature-ladders.json at the head');
  const verdict = judgeClass({ declaration: decl.declaration, set: measuredSet, challenge: reads.challenge, ladderEntries: entriesNow });
  if (verdict.verdict !== 'pass') {
    const when = reads.challenge === 'challenged' ? ` (class-challenged applied ${reads.challengedAt} on #${reads.challengedOn})` : '';
    return refusal(verdict.verdict, `${verdict.reason}${when}`);
  }
  return {
    pass: true,
    advisories: decl.advisories,
    record: {
      coAuthoredBy: ev.coAuthoredBy,
      line: decl.declaration.line,
      rule: verdict.rule,
      verdict: 'pass',
      measurement: measuredSet.status,
      ...headRecord,
      mainSha: ev.mainSha,
      challenge: reads.challenge === 'challenged' ? { state: 'challenged', at: reads.challengedAt, on: reads.challengedOn } : { state: reads.challenge },
      added: measuredSet.added ?? [],
      left: measuredSet.left ?? [],
    },
  };
}
