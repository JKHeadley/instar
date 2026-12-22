# Side-Effects Review — Group: ordinary sessions can use the Chief of Staff item and question calls

**Version / slug:** `group-chief-item-callers`

**Change class:** correction — corrects: observed: on the live server on 2026-12-21 an ordinary session that recorded a protective classification got 403 place-bound-session-required, and the project-question route refused a session in its own conversation — surface: the Chief of Staff, reviewer and project sessions can record classifications, reviews, designations, move notices, reports and project questions

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/server/callerConversation.ts, its use in src/server/routes.ts, the full-key mark in src/server/middleware.ts, one lookup in src/core/SessionManager.ts, tests, two awareness files and the design document | this record | one screen of this commit; receipt named in the description |

## Cause

Seven handlers read `res.locals.memorySession`. Only an `mps_` token sets it, and `SessionManager.planMemorySession` issues that token only for a limited audience. An ordinary session holds the full agent key, so `session` was always undefined and every call answered 403. The unit tests passed a ready-made session object and the server test used made-up scoped tokens, so neither met the credential a real session holds.

## Decision points

- **Who the caller is.** Classification: `invariant`; basis: enumerable-domain; evidence: the running sessions of this machine are a finite list the server itself keeps, and the check is equality of a server-issued id and a name against one row of it.
- **A scoped session keeps its own binding.** Headers are not read for it, so they never widen a limited session.
- **Id and name, both.** The Chief of Staff approved a caller that names its session. This asks for more: the id the server issued as well, through the existing `bindCaller`.
- **The conversation comes from the server.** Only the live topic registry counts, and the session and its topic must name each other there. The session's start record is not used, so a released topic is not restored from it.
- **Only the full key opens the header path.** The auth middleware now marks a request that carried the full agent key. A dashboard session, a signed link or a request without auth context has no such mark and is refused.
- **The id must be the live one.** A stored row can briefly outlive its session, and a name comes back with a new id. One tmux lookup, for the named session only, compares the id.
- **The rules on who may do what are untouched.** The route functions still compare the conversation with the root, the project or the reviewer rule.
- **Telegram conversations only.** An ordinary session of another channel is refused, as today. No Chief of Staff act is known to need one.

## Side effects

Calls that were refused can now write: a protective block, a technical classification, a review, a designation, a notice record, a report and a project question. That is what the design promised. A designation still leaves the item with the owner until the notice is confirmed delivered, and the owner's restore wins in any order.

## Self-action
unbounded-self-action: none; the change answers a request and starts nothing.

## Signal vs authority
The check records who acted. It does not prove it: Echo's sessions share one OS user and one key, so one could send another's id and name. The Chief of Staff accepted this on 2026-12-21. For an item that moves, the notice and the one-tap restore cover the result. The other writes, a project question among them, carry no notice; none takes an item off the owner's list by itself.

## Multi-machine posture
machine-local-justification: physical-credential-locality. A session runs on one machine and only that machine's server knows its id. The writes were already limited to the machine that holds the Chief of Staff lease; a session elsewhere is refused there, as before.

## 6b. Operator-surface quality

Not applicable: no page, message or setting changes.

## Rollback cost
Revert the commit. Records already written stay valid.

## Seen before

- **Searched:** the history of the two route files and of the caller check in src/core/trustJourney/prDescriptionCallerBinding.ts
- **Found:** the description route already matches a caller's id and name to a running session
- **Differs:** this uses the same check for the Chief of Staff calls, and adds the conversation from the server's registry

## Related work

The specification's overlap review was redone for the caller rule. Reused: the caller check of the description route. Extended: #4911 and the project-question design, which now share one resolver. Set aside: the session ledger's own write token (off by default, and its file is readable by every session of the same user), #4212, #3411, #3423, #4922 and #4930. About half of the open pull requests were searched by changed file, the rest by title.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 2026-12-21.

Round 1: did not concur. The first draft took the absence of a scoped session as proof of the full key, restored a released topic from the session's start record, and trusted a stored row that could outlive its session. All three are fixed, each with its own case. Round 2: concurs on the code and the test design (97827c43), after 11 resolver checks of its own. It did not run the real-session test and made no live call. The real-session test then passed, 10 of 10, on a separate machine, and the reviewer confirmed on the final code (4e10ab49).
