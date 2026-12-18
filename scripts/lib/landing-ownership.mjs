/**
 * Who can land this PR after a green full run? An ADVISORY row for scripts/landing-preflight.mjs.
 *
 * The local auto-merger hands a green head to GitHub only for a same-repository PR authored by the
 * account it runs as (readHandoffPrRow). A PR by another author, or from a fork, can pass a full
 * run and still never land through it: #4481 ran 46m23s on 18 Dec 2026, then the hand-off refused it.
 *
 * Routes (Chief of Staff ruling d80e7e6d; Ladder Operations c2bd2cd8; Scaling f9dc16fc):
 * - same-repository PR by the account this machine lands as: the auto-merger lands a green run.
 * - GitHub automatic merge on, read for this PR at this head: GitHub lands it once its checks pass.
 * - the operator's own same-repository PR: 'operator-or-operations'. It stays with the operator
 *   until Operations itself verifies the agent work, the update-only operator commits and a
 *   current-base pass on the pinned head. This row reads no commits and grants no authority.
 * - any other author, or a fork: it stays with the operator.
 * - anything unread, malformed or mismatched: unknown.
 *
 * It NEVER refuses and never reports "could not run": testing a PR on purpose stays allowed.
 *
 * Input: { mode, pr, viewer, operator, view, autoMerge }.
 *   view       the mandatory PR view (author, isCrossRepository, headRefOid), or null.
 *   autoMerge  the SEPARATE optional read { number, headRefOid, autoMergeRequest }, or null when
 *              it failed. It counts only when its number and head equal the PR and the view's head.
 * Output: { status: 'OK' | 'WARNING' | 'NOT APPLICABLE', route, detail }.
 */

const OK = 'OK';
const WARN = 'WARNING';
const NA = 'NOT APPLICABLE';

const login = (s) => (typeof s === 'string' && s ? s : null);
const cap = (s) => `${s[0].toUpperCase()}${s.slice(1)}`;

/** The automatic-merge state, only from a read bound to this PR and head; anything else is unknown. */
export function autoMergeState({ pr, view, autoMerge }) {
  const unknown = (why) => ({ on: null, words: `whether GitHub automatic merge is on for it is unknown (${why})` });
  if (!autoMerge || typeof autoMerge !== 'object') return unknown('the read failed');
  if (!Object.prototype.hasOwnProperty.call(autoMerge, 'autoMergeRequest')) return unknown('the read was malformed');
  const head = login(view?.headRefOid);
  if (autoMerge.number !== pr || !head || autoMerge.headRefOid !== head) return unknown('the read was for another PR or head');
  const req = autoMerge.autoMergeRequest;
  if (req === null) return { on: false, words: 'GitHub automatic merge is not on for it' };
  // Only a plain object that carries who or when enabled it is a request; arrays and empty or odd objects are not.
  const plain = typeof req === 'object' && !Array.isArray(req) && Object.getPrototypeOf(req) === Object.prototype;
  if (!plain || !(login(req.enabledBy?.login) || login(req.enabledAt))) return unknown('the read was malformed');
  const by = login(req.enabledBy?.login) ? ` (enabled by ${req.enabledBy.login}${login(req.enabledAt) ? ` at ${req.enabledAt}` : ''})` : '';
  return { on: true, words: `GitHub automatic merge is on for it at this head${by}` };
}

export function landingOwnershipRow({ mode, pr = null, viewer, operator = null, view, autoMerge = null }) {
  if (mode !== 'pr') {
    return { status: NA, route: 'unknown', detail: 'no PR yet: open it from the account that will land it (the publisher account) before booking a full run' };
  }
  const author = login(view?.author?.login);
  const fork = typeof view?.isCrossRepository === 'boolean' ? view.isCrossRepository : null;
  const me = login(viewer);
  const owner = login(operator) ?? 'the operator';
  const am = autoMergeState({ pr, view, autoMerge });

  if (!author || fork === null || !me) {
    const unread = [!author && 'the PR author', fork === null && 'whether it comes from a fork', !me && 'the account this machine lands as'].filter(Boolean).join(', ');
    return { status: WARN, route: 'unknown', detail: `Ownership unknown: could not read ${unread}. A green full run lands through the auto-merger only for a same-repository PR authored by the account it runs as; confirm the landing route before booking. ${cap(am.words)}.` };
  }
  if (author === me && fork === false) {
    return { status: OK, route: 'auto-merger', detail: `Authored by ${me} in this repository, the account this machine lands as: a green full run hands off to the auto-merger.` };
  }
  const lead = `Authored by ${author}${fork ? ' from a fork' : ''}, not a same-repository PR by ${me} (the account this machine lands as), so the auto-merger will not hand a green run off.`;
  if (am.on === true) {
    return { status: OK, route: 'github-automatic', detail: `${lead} ${cap(am.words)}, so GitHub lands it once its required checks pass; nothing more is needed.` };
  }
  if (!fork && author === login(operator)) {
    return { status: WARN, route: 'operator-or-operations', detail: `${lead} It stays with ${owner} until Operations itself verifies its agent work, that ${owner}'s commits only update the branch, and a current-base pass on the pinned head (ruling d80e7e6d); this check reads no commits and grants nothing. ${cap(am.words)}.` };
  }
  return { status: WARN, route: 'operator', detail: `${lead} ${fork ? 'A fork' : `${author} is not ${owner}`}: an outside change, which stays with ${owner}. ${cap(am.words)}. A green full run here does not land it; testing it on purpose is still allowed.` };
}
