# Side-Effects Review — graph transport failures name their cause

**Version / slug:** `graph-transport-cause`

**Change class:** correction — corrects: observed: on 12 Dec 2026 Studio main checks graph-native-member-loss-store failed its first pass with a bare `TypeError: fetch failed` from GraphWitnessClient (20:34Z) and conversation-graph-replication-runtime with `graph-peer-unavailable` (10:56Z), neither saying timeout or reset — surface: GraphWitnessClient.request, ConversationGraphReplicationRuntime peer request, ConversationGraphDefault.peerRaw fallback

## Summary of the change

- New `src/core/transportFailureClass.ts`: maps an error to one fixed label (timeout, aborted, reset, refused, unreachable, closed, other) from its name and its cause's code. It never returns any of the error's own text.
- `src/core/GraphWitnessClient.ts`, `request`: a `TypeError` from `fetch` is rethrown as a `TypeError` with the message `fetch failed: witness transport <label>` and the original as `cause`. A timeout or abort passes through untouched.
- `src/server/ConversationGraphReplicationRuntime.ts`, the peer request loop: the per-endpoint catch keeps the label of the last thrown failure (`invalid-response` for our own `graph-*` refusals of the answer), and the final error becomes `graph-peer-unavailable-<label>`. With no thrown failure (only non-OK answers, or no allowed endpoint), it stays `graph-peer-unavailable`. The request line with the 5 s timeout is untouched, so this does not conflict with the graph peer deadline car (#4637), which changes that line.
- `src/server/ConversationGraphDefault.ts`, `peerRaw`: the per-endpoint catch also keeps the last failure's label, the same way. The bare fallback `graph-bootstrap-peer-unavailable` keeps its exact message (so the exact-match retry, `GRAPH_DEFAULT_ERROR_CODES` and `restoreFailureCode` are unaffected) and gains a `cause` of `graph peer transport <label>`, which vitest prints as "Caused by". Added after #4654's run (12 Dec 18:00 PT) failed with this bare fallback: a helper read found a transport error from the live in-process peer before any response, not a deadline, and could not tell reset from refused.
- `tests/unit/transportFailureClass.test.ts`: the mapping table, a non-error and unknown codes, and a real refused connection through the witness client (still a TypeError, message names `refused`, original cause kept).

Harm prevented: a graph first-pass failure that costs the main check its clean reference cannot be fixed while its record cannot tell a timeout from a reset. Chief 15:36: cut it now, every occurrence without its cause is a data point lost.

## Decision points
- **Same behavior:** the same requests fail at the same points; the retry loop over endpoints is unchanged. Only the message text changes.
- **Matchers kept:** every matcher found matches by substring: `fetch failed` (uncaughtExceptionPolicy, SessionManager) and `graph-peer-unavailable` (the integration test's `toThrow`). No source code compares either message exactly. The suffixed peer code still fits the route reason pattern `^[a-z0-9-]{1,96}$`, so a route reports it as before, just more specific.
- **No private text:** labels are a fixed set; the cause object stays attached only as `cause`, as fetch already does.
- **Error type kept:** the witness error stays a `TypeError`, so any `instanceof TypeError` handling is unchanged.

## Code-list check

`tests/unit/conversation-graph-default-report-throttle.test.ts` reads the fixed codes thrown in ConversationGraphDefault.ts with `new Error('graph-x')`. With the cause argument added, that pattern missed `graph-bootstrap-peer-unavailable` (screen 846, red). The pattern now also accepts `new Error('graph-x', …)`. The code list itself is unchanged: the code is still thrown, now with a cause.

## Self-action
unbounded-self-action: closed. No new action.

## Signal vs authority
No change: a failed transport still grants nothing.

## Multi-machine posture
A peer on an older build sees the same refusals; only local error text changes.

## Rollback cost
Revert the commit. No state change.

## Seen before

Searched: fetch failed | graph-peer-unavailable | transportFailureClass | error cause code (graph source, this week's main-check logs, today's cars)
Found: the graph-framing-error-split car (same day: one lumped code split into named codes) and the origin-hold-log car (fixed labels for a held send's cause, never the error's text)
Differs: those named an internal state or a held send. This names a network failure's kind at the two graph transport sites the graph readiness read found silent.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 12 Dec 2026 15:41 PT: CONCUR on exact tree dea98330.

> No exact matcher found for the old peer unavailable or generic fetch message in scoped callers; fixed label leaves existing authorization, response verification and timeout paths. No tests run.

**Reviewer (peerRaw addition):** Scaling the Test Line, an independent session that wrote none of this change, 12 Dec 2026 18:43 PT: CONCUR on exact tree 7e0673c0.

> The fallback keeps its exact message for retry and restoreFailureCode. Unverified replies, policy blocks and empty candidate lists still take precedence. The new cause carries only a fixed label from the last caught failure, with no raw text or endpoint. A starting-only 503 sequence still has no cause, by design.
