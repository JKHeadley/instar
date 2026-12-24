// Change classification (docs/specs/fix-classification.md): the pure, network-free parts.
// Standard-library imports only: safe-merge imports this relative to itself, so a PR cannot
// substitute its own judge (spec §2).
//
// This slice covers the declaration line (§1), the evidence forms (§7), the capability
// routes (§5, parsing only) and the internal-tool registry marker (§1). The GitHub reads,
// the challenge, the switched-off-set guard and the outcome order come in later slices.

/** The one marker line that authorises `surface: internal:` corrections (§1). */
export const INTERNAL_TOOL_MARKER = 'Internal-tool corrections: authorised';

/** The registry article whose section must hold the marker. */
export const MARKER_ARTICLE_HEADING = 'User-Facing Fixes Ship Live';

/** Repositories whose issue, PR and run URLs count as evidence (§7), compared case-insensitively. */
export const EVIDENCE_REPOS = ['jkheadley/instar', 'jkheadley/instar-2'];

const SEP = ' — ';

/**
 * Lines of `text` that a reader actually sees as prose: outside HTML comments (single- or
 * multi-line), backtick or tilde fences (terminated or not) and indented code. Each kept
 * line is returned unchanged, with its 0-based line number.
 */
export function visibleLines(text) {
  const lines = String(text ?? '').split('\n');
  const out = [];
  let fence = null; // { char, len } while inside a fence
  let inComment = false;
  let prevBlank = true;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.replace(/\r$/, '');
    if (fence) {
      const close = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence.char && close[1].length >= fence.len) fence = null;
      prevBlank = false;
      continue;
    }
    // Strip HTML comments, which may open and close on this line or span lines.
    let rest = line;
    let visible = '';
    while (rest.length) {
      if (inComment) {
        const end = rest.indexOf('-->');
        if (end < 0) { rest = ''; break; }
        rest = rest.slice(end + 3);
        inComment = false;
      } else {
        const start = rest.indexOf('<!--');
        if (start < 0) { visible += rest; rest = ''; break; }
        visible += rest.slice(0, start);
        rest = rest.slice(start + 4);
        inComment = true;
      }
    }
    // A blank line resets the indented-code rule; a line that held only a comment leaves it as it was.
    if (visible.trim() === '') { if (line.trim() === '') prevBlank = true; continue; }
    const open = visible.match(/^ {0,3}(`{3,}|~{3,})/);
    if (open) { fence = { char: open[1][0], len: open[1].length }; prevBlank = false; continue; }
    // Indented code: four or more leading spaces (or a tab) after a blank line.
    if (prevBlank && /^( {4,}|\t)/.test(visible)) { continue; }
    out.push({ index: i, text: visible });
    prevBlank = false;
  }
  return out;
}

const refuse = (reason) => ({ ok: false, refusal: { kind: 'policy', reason } });

/** §7: is `ref` an accepted evidence form? `prUrls` are this PR's own URLs, which are refused. */
export function evidenceForm(ref, { prNumber } = {}) {
  const r = String(ref ?? '').trim();
  if (!r) return { ok: false, reason: 'corrects: is empty' };
  if (/^fb-\S+$/i.test(r)) return { ok: true, form: 'feedback' };
  if (/^topic:\d+#\d+$/.test(r)) return { ok: true, form: 'topic' };
  if (/^app:[0-9a-f-]{8,}#\d+$/i.test(r)) return { ok: true, form: 'app' };
  if (/^slack:[A-Za-z0-9]+#\d+(\.\d+)?$/.test(r)) return { ok: true, form: 'slack' };
  if (/^WC-\S+$/.test(r) || /^wc_[0-9a-f]+$/.test(r)) return { ok: true, form: 'work-card' };
  if (/^CMT-\d+$/.test(r)) return { ok: true, form: 'commitment' };
  if (/^initiative:\S+$/.test(r)) return { ok: true, form: 'initiative' };
  if (/^observed:\s*\S/.test(r)) return { ok: true, form: 'observed', advisory: 'observed: evidence is self-reported' };
  const url = r.match(/^https:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/(issues|pull|actions\/runs)\/(\d+)(?:[/?#]\S*)?$/i);
  if (url) {
    const repo = `${url[1]}/${url[2]}`.toLowerCase();
    if (!EVIDENCE_REPOS.includes(repo)) return { ok: false, reason: `corrects: URL is not in ${EVIDENCE_REPOS.join(' or ')}` };
    const kind = url[3].toLowerCase();
    if (repo === 'jkheadley/instar' && (kind === 'pull' || kind === 'issues') && prNumber != null && Number(url[4]) === Number(prNumber)) {
      return { ok: false, reason: 'corrects: names this PR itself, which is not evidence' };
    }
    return { ok: true, form: kind === 'actions/runs' ? 'ci-run' : kind === 'pull' ? 'pr' : 'issue' };
  }
  return { ok: false, reason: `corrects: "${r}" is not an accepted evidence form` };
}

/** §5: parse a capability's ladder routes, `;`-separated. */
export function parseRoutes(spec) {
  const parts = String(spec ?? '').split(';').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return { ok: false, reason: 'ladder: names no route' };
  const routes = [];
  const darkKeys = new Set();
  for (const p of parts) {
    let m;
    if ((m = p.match(/^dark:\s*(\S+)$/))) {
      if (darkKeys.has(m[1])) return { ok: false, reason: `dark: ${m[1]} is listed twice` };
      darkKeys.add(m[1]);
      routes.push({ kind: 'dark', key: m[1] });
    } else if ((m = p.match(/^entry:\s*(\S+)$/))) routes.push({ kind: 'entry', id: m[1] });
    else if ((m = p.match(/^not applicable:\s*(\S.*)$/))) routes.push({ kind: 'not-applicable', reason: m[1].trim() });
    else return { ok: false, reason: `ladder route "${p}" is not dark:, entry: or not applicable:` };
  }
  if (routes.some((r) => r.kind !== 'dark') && routes.length > 1) {
    return { ok: false, reason: 'only dark: routes may be combined with ;' };
  }
  return { ok: true, routes };
}

/**
 * §1: find and parse the single `Change class:` line in a rendered PR body.
 * Returns { ok: true, declaration } or { ok: false, refusal: { kind: 'policy', reason } }.
 * `internalAuthorised` says whether the registry marker is present on current main.
 */
export function parseDeclaration(body, { prNumber, internalAuthorised = false } = {}) {
  const found = visibleLines(body).filter((l) => /^\s*Change class:/.test(l.text));
  if (found.length === 0) return refuse('no Change class: line in the PR description');
  if (found.length > 1) return refuse('more than one Change class: line in the PR description');
  const line = found[0].text.trim().replace(/\s+$/, '');
  const value = line.slice('Change class:'.length).trim();

  if (value.startsWith('correction' + SEP) || value === 'correction') {
    const m = value.match(/^correction — corrects: (.+?) — surface: (.*)$/);
    if (!m) return refuse('a correction must read "correction — corrects: <ref> — surface: <what is fixed>"');
    const ev = evidenceForm(m[1], { prNumber });
    if (!ev.ok) return refuse(ev.reason);
    const surface = m[2].trim();
    if (!surface) return refuse('surface: is empty');
    const internal = /^internal:\s*/.test(surface);
    if (internal) {
      const tool = surface.replace(/^internal:\s*/, '');
      if (!tool) return refuse('surface: internal: names no tool');
      if (!internalAuthorised) {
        return refuse('surface: internal: is not yet authorised by the registry; declare it "capability — ladder: not applicable: <reason>", or wait for the registry PR');
      }
    }
    return { ok: true, declaration: { cls: 'correction', corrects: m[1].trim(), evidence: ev.form, surface, internal, line }, advisories: ev.advisory ? [ev.advisory] : [] };
  }
  if (value.startsWith('capability' + SEP) || value === 'capability') {
    const m = value.match(/^capability — ladder: (.*)$/);
    if (!m) return refuse('a capability must read "capability — ladder: <route>"');
    const r = parseRoutes(m[1]);
    if (!r.ok) return refuse(r.reason);
    return { ok: true, declaration: { cls: 'capability', routes: r.routes, line }, advisories: [] };
  }
  if (value.startsWith('no-behaviour-change' + SEP) || value === 'no-behaviour-change') {
    const m = value.match(/^no-behaviour-change — (\S.*)$/);
    if (!m) return refuse('no-behaviour-change needs a reason: "no-behaviour-change — <reason>"');
    return { ok: true, declaration: { cls: 'no-behaviour-change', reason: m[1].trim(), line }, advisories: [] };
  }
  return refuse('Change class: must be correction, capability or no-behaviour-change');
}

/**
 * §1, fix 5: is the exact marker line present inside the User-Facing Fixes Ship Live
 * article's own section of `registryText` (current main's docs/STANDARDS-REGISTRY.md)?
 * The section runs from the article's heading to the next heading of the same or higher
 * level. Only an exact whole line outside code and comments counts; a CR left on the line
 * by a CRLF file does not match, which is the closed direction.
 */
export function registryMarkerPresent(registryText) {
  const raw = String(registryText ?? '').split('\n');
  let level = 0;
  let start = -1;
  for (let i = 0; i < raw.length; i++) {
    const h = raw[i].match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h && h[2].replace(/[*_`]/g, '').trim() === MARKER_ARTICLE_HEADING) { level = h[1].length; start = i; break; }
  }
  if (start < 0) return false;
  let end = raw.length;
  for (let i = start + 1; i < raw.length; i++) {
    const h = raw[i].match(/^(#{1,6})\s/);
    if (h && h[1].length <= level) { end = i; break; }
  }
  const section = raw.slice(start + 1, end).join('\n');
  // visibleLines strips a trailing \r for its own parsing, so compare against the raw
  // line to keep a CRLF line from matching.
  return visibleLines(section).some((l) => raw[start + 1 + l.index] === INTERNAL_TOOL_MARKER);
}

const stripFlag = (p) => String(p).replace(/\.(enabled|dryRun)$/, '');

/** The ladder entry that covers switched-off key `key`, matched as the coverage test does. */
export function ladderEntryFor(key, entries) {
  return (entries ?? []).find((e) => [e.id, stripFlag(e.flag?.path ?? e.id), ...(e.aliases ?? []).map(stripFlag)].includes(key)) ?? null;
}

const pass = (rule) => ({ verdict: 'pass', rule });
const policy = (rule, reason) => ({ verdict: 'policy', rule, reason });
const transient = (rule, reason) => ({ verdict: 'transient', rule, reason });

/**
 * The class rule (§4 to §6), once every read is done.
 * - `declaration`: a parsed declaration (parseDeclaration(...).declaration).
 * - `set`: { status: 'measured' | 'unmeasurable', added: string[], left: string[] }.
 * - `challenge`: 'none' | 'challenged' | 'unknown' (unknown = unread label events on a confirmed set).
 * - `ladderEntries`: feature-ladders.json entries at the PR head.
 * - `ladderIds`: ids of existing ladder entries, for `entry:` routes (defaults to ladderEntries' ids).
 */
export function judgeClass({ declaration, set, challenge = 'none', ladderEntries = [], ladderIds } = {}) {
  const measured = set?.status === 'measured';
  const added = measured ? [...(set.added ?? [])] : [];
  const left = measured ? [...(set.left ?? [])] : [];
  const cls = declaration?.cls;

  if (cls === 'correction' || cls === 'no-behaviour-change') {
    if (challenge === 'challenged') return policy('challenged', `the PR is challenged, so it must ship as capability with a measured dark: route`);
    if (!measured) return policy('set-guard', `a ${cls} needs a measured switched-off set, and this one is unmeasurable`);
    if (added.length || left.length) {
      return policy('set-guard', `a ${cls} cannot change the switched-off set (added: ${added.join(', ') || 'none'}; left: ${left.join(', ') || 'none'}); declare it a capability`);
    }
    if (challenge === 'unknown') return transient('challenge-unknown', 'the challenge state could not be read in full');
    return pass(`${cls}: set unchanged`);
  }

  if (cls !== 'capability') return policy('declaration', 'no valid Change class: declaration');
  const routes = declaration.routes ?? [];
  const darkOnly = routes.length > 0 && routes.every((r) => r.kind === 'dark');

  // Each declared route passes its own check first (§5).
  if (darkOnly) {
    if (!measured) return policy('dark-route', 'dark: routes need a measured switched-off set');
    const declared = new Set(routes.map((r) => r.key));
    for (const k of declared) {
      if (!added.includes(k)) return policy('dark-route', `dark: ${k} was not added to the switched-off set by this PR`);
      const entry = ladderEntryFor(k, ladderEntries);
      if (!entry) return policy('dark-route', `dark: ${k} has no feature-ladders.json entry at the head`);
      if (entry.disposition !== 'ladder') return policy('dark-route', `dark: ${k}'s ladder entry has disposition ${entry.disposition}, not ladder`);
    }
    const undeclared = added.filter((k) => !declared.has(k));
    if (undeclared.length) return policy('dark-route', `the PR adds switched-off keys it does not declare: ${undeclared.join(', ')}`);
  } else {
    if (challenge === 'challenged') return policy('challenged', 'the PR is challenged, so its only route is a measured dark: one');
    const ids = new Set(ladderIds ?? (ladderEntries ?? []).map((e) => e.id));
    for (const r of routes) {
      if (r.kind === 'entry' && !ids.has(r.id)) return policy('entry-route', `entry: ${r.id} is not an existing ladder entry`);
    }
    if (challenge === 'unknown') return transient('challenge-unknown', 'the challenge state could not be read in full');
  }

  // A challenge never lets a feature be switched on or a switch deleted (§4).
  if (challenge === 'challenged' || challenge === 'unknown') {
    if (left.length && challenge === 'unknown') return transient('challenge-unknown', 'the challenge state could not be read in full, and the PR switches features on');
    if (left.length) return policy('challenged', `a challenged PR cannot switch features on or delete switches (left: ${left.join(', ')})`);
    return pass('challenged: measured dark: routes, nothing left');
  }
  return pass(left.length ? 'capability: unchallenged, left recorded' : 'capability');
}

/** Fixed limits (spec "Fixed limits"). */
export const LIMITS = Object.freeze({ ownCommits: 50, inheritedPrs: 20, prsPerCommit: 100, labelPages: 3, labelsPerPage: 100 });

/**
 * Group promotion (test line "groups", Chief of Staff ruling 2026-12-04 22:28: change class cannot
 * block a green group). A group PR composes up to ten member PRs onto `verify/group-YYYYMMDD-NN`,
 * gets one full verifier run on that exact head, and lands on main as one merge commit. Its own
 * commit count and inherited set are the members', so LIMITS.ownCommits / LIMITS.inheritedPrs do
 * not apply to it, and the change-class outcome is warn-only per member. Ordinary PRs are unchanged.
 * The head must be `verify/group-<8 digits>-<2 or 3 digits>` with optional `-suffix` parts, and the base `main`;
 * the caller also requires a same-repository head and an allowed author before treating it as a group.
 */
// The live group line adds suffixes (-r4, -staged, -stacked on 4 Dec 2026); the same-repo and
// allowed-author checks in change-class-github.mjs are what make the name trustworthy.
export const GROUP_HEAD_RE = /^verify\/group-\d{8}-\d{2,3}(?:-[a-z0-9]+)*$/;
export function isGroupPromotion({ headRef, baseRef } = {}) {
  return typeof headRef === 'string' && GROUP_HEAD_RE.test(headRef) && baseRef === 'main';
}

/** At most this many members are listed (and read) for one group. */
export const GROUP_MEMBER_CAP = 25;

/**
 * The member PR numbers a group PR body names. Convention (documented here because the group body
 * writer lives outside this repo): either list lines `- #123` / `* #123 …`, or one line
 * `Members: #1, #2, #3`. Order kept, duplicates and the group PR itself dropped, capped at
 * GROUP_MEMBER_CAP. Returns { members: number[], truncated: boolean }.
 */
export function parseGroupMembers(body, { self } = {}) {
  const seen = new Set(self == null ? [] : [Number(self)]);
  const all = [];
  const take = (n) => { const v = Number(n); if (Number.isSafeInteger(v) && v > 0 && !seen.has(v)) { seen.add(v); all.push(v); } };
  for (const line of String(body ?? '').split('\n')) {
    const item = line.match(/^\s*[-*]\s*#(\d+)\b/);
    if (item) { take(item[1]); continue; }
    const list = line.match(/^\s*Members:\s*(.*)$/i);
    if (list) for (const m of list[1].matchAll(/#(\d+)\b/g)) take(m[1]);
  }
  return { members: all.slice(0, GROUP_MEMBER_CAP), truncated: all.length > GROUP_MEMBER_CAP };
}

/**
 * The order of outcomes when reads may be incomplete (§6).
 * `reads`:
 * - rateLimited: true if any read hit a REST or GraphQL rate limit (including RATE_LIMITED in an HTTP 200);
 * - ownCommits: { complete, count };
 * - commitLookups: { complete, maxPrsForOneCommit };
 * - supersedes: [{ pr, status: 'ok' | 'missing' | 'error' }];
 * - inheritedCount: PRs in the inherited set (agent and operator PRs sharing commits, plus Supersedes targets);
 * - labels: [{ pr, complete, challengedAt?: string, overCap?: boolean }], one per PR whose label events were read.
 * Returns { outcome: 'rate-limited' | 'transient' | 'policy' | 'ok', challenge?, challengedOn?, challengedAt?, reason? }.
 */
export function resolveReads(reads = {}) {
  if (reads.rateLimited) return { outcome: 'rate-limited', reason: 'GitHub rate limit' };

  // 1. The inherited set, the targets and the caps. Anything incomplete: transient for every route.
  const incomplete = [];
  const facts = [];
  if (!reads.ownCommits?.complete) incomplete.push("the PR's commit list");
  else if (reads.ownCommits.count > LIMITS.ownCommits) facts.push(`more than ${LIMITS.ownCommits} commits; split the PR`);
  if (!reads.commitLookups?.complete) incomplete.push('the commit-to-PR lookups');
  else if ((reads.commitLookups.maxPrsForOneCommit ?? 0) > LIMITS.prsPerCommit) facts.push(`a commit belongs to more than ${LIMITS.prsPerCommit} PRs`);
  for (const s of reads.supersedes ?? []) {
    if (s.status === 'error') incomplete.push(`Supersedes: #${s.pr}`);
    else if (s.status === 'missing') facts.push(`Supersedes: #${s.pr} does not exist`);
  }
  if ((reads.inheritedCount ?? 0) > LIMITS.inheritedPrs) facts.push(`more than ${LIMITS.inheritedPrs} PRs in the inherited set; split the PR`);
  if (incomplete.length) return { outcome: 'transient', reason: `could not read ${incomplete.join(', ')}` };
  if (facts.length) return { outcome: 'policy', reason: facts.join('; ') };

  // 2. Label events on the confirmed set. A challenge found anywhere settles it.
  const labels = reads.labels ?? [];
  const hit = labels.find((l) => l.challengedAt);
  if (hit) return { outcome: 'ok', challenge: 'challenged', challengedOn: hit.pr, challengedAt: hit.challengedAt };
  const over = labels.find((l) => l.overCap);
  if (over) {
    return { outcome: 'policy', reason: `#${over.pr} has more than ${LIMITS.labelPages * LIMITS.labelsPerPage} label events and none is a challenge in the first ${LIMITS.labelPages} pages; close it and open a fresh PR without Supersedes:` };
  }
  if (labels.some((l) => !l.complete)) return { outcome: 'ok', challenge: 'unknown' };
  return { outcome: 'ok', challenge: 'none' };
}

/** Remove `[skip …]`-style tokens (e.g. `[skip ci]`, `[ci skip]`) and collapse to one line. */
export function sanitiseTrailerValue(text) {
  return String(text ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\[\s*(skip\s+[a-z-]+|[a-z-]+\s+skip|no\s+ci)\s*\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * The merge-commit body safe-merge writes (§6, "The decision record is in the merge commit"):
 * one trailer block written by safe-merge itself, ending with the PR commits' Co-authored-by lines.
 * They stand in that same block because GitHub and git read trailers only from the last paragraph.
 * No commit subject or message text is copied, so author text cannot pose as a trailer.
 * - measurement: 'measured' | 'unmeasurable' | 'not-required'
 * - challenge: { state: 'none' | 'challenged' | 'unknown', at?, on? }
 */
export function buildMergeBody({ coAuthoredBy = [], line, rule, verdict, measurement, head, base, challenge = { state: 'none' }, added = [], left = [], groupMembers = [] } = {}) {
  const seen = new Set();
  const coAuthors = [];
  for (const raw of coAuthoredBy) {
    const m = String(raw).match(/^\s*Co-authored-by:\s*(.+?)\s*$/i);
    if (!m) continue;
    const v = sanitiseTrailerValue(m[1]);
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    coAuthors.push(`Co-authored-by: ${v}`);
  }
  const keys = (list) => (measurement !== 'measured' ? 'unmeasured' : list.length ? list.map(sanitiseTrailerValue).join(', ') : 'none');
  const ch = challenge.state === 'challenged' ? `labeled ${sanitiseTrailerValue(challenge.at)} on #${Number(challenge.on)}` : challenge.state === 'unknown' ? 'unknown' : 'none';
  const trailers = [
    `Change-Class: ${line ? sanitiseTrailerValue(line.replace(/^\s*Change class:\s*/, '')) : 'none'}`,
    `Change-Class-Rule: ${sanitiseTrailerValue(rule)}; ${sanitiseTrailerValue(verdict)}`,
    `Change-Class-Measurement: ${measurement}`,
    `Change-Class-Head: ${sanitiseTrailerValue(head)}`,
    `Change-Class-Base: ${measurement === 'measured' && base ? sanitiseTrailerValue(base) : 'none'}`,
    `Change-Class-Challenge: ${ch}`,
    `Switched-Off-Added: ${keys(added)}`,
    `Switched-Off-Left: ${keys(left)}`,
  ];
  // A group promotion: one plain line per member before the trailer block, so the trailers stay last.
  const members = (Array.isArray(groupMembers) ? groupMembers : []).slice(0, GROUP_MEMBER_CAP)
    .filter((m) => Number.isSafeInteger(Number(m?.pr)))
    .map((m) => `Member #${Number(m.pr)} change class: ${m.verdict === 'ok' && m.declared ? sanitiseTrailerValue(m.declared) : 'owed'}`);
  return [...(members.length ? [members.join('\n'), ''] : []), ...trailers, ...coAuthors].join('\n');
}

/**
 * §1: the `**Change class:**` field of a side-effects artifact, or null when the artifact has none
 * (or still holds the template's placeholder). Backticks around the line are removed.
 */
export function artifactChangeClassLine(text) {
  for (const raw of String(text ?? '').split('\n')) {
    const m = raw.match(/^\*\*Change class:\*\*\s*(.*)$/);
    if (!m) continue;
    const v = m[1].trim().replace(/^`+|`+$/g, '').trim();
    if (!v || v.startsWith('[')) return null;
    return v.startsWith('Change class:') ? v : `Change class: ${v}`;
  }
  return null;
}
