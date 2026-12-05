# Side-Effects Review — documents carry an explicit unknown audience

**Version / slug:** `docs-audience-unknown`
**Date:** `2026-12-05`
**Author:** `Echo (session echo-one-decision-card)`
**Second-pass reviewer:** `required (access decision for documents); independent reviewer subagent, verdict appended below`

**Change class:** correction — corrects: CMT-2752 — surface: documents treat a conversation whose audience the team record cannot prove as unknown, and refuse owner-reach create, content read and moves there, instead of failing open to owner-only

## Summary of the change

`AgentServer.documentTeamDeps().ownerOnly` returned `true` when the team was on but `teamLog()` was null, and `log.isConfined(ref)` returning `null` (unreadable confined list) fell through to owner-only. Both fail open.

Fix, following Identity's rules (recorded in the project's CMT-2752 map):
1. `src/documents/teamAdapter.ts`: new `Audience = 'owner-only' | 'shared' | 'unknown'`, a pure `resolveAudience(AudienceFacts)` and `audienceOf(team, ref)`. Positive sharing evidence (a person's own conversation, confined, a person's app conversation) gives `shared`. Owner-only needs the team confirmed off, or a healthy, gap-free, non-refusing, readable log naming none of those. Everything else is `unknown`. `TeamView.audience?` and `TeamDeps.audience?` are optional, so older fakes keep the boolean.
2. `src/server/AgentServer.ts`: `documentAudienceFacts(ref)` reads the live facts (`teamOn`, `teamLog()`, `healthState()`, `gaps()`, `teamPuller.refusing()`, `ownerOf`, `isConfined`, `appConversationOwner`); any read that throws gives `unreadable`. `ownerOnly` is now `audience === 'owner-only'`.
3. `src/documents/service.ts`:
   - `facts()`: `everShared` counts only primaries proven `shared`; a separate `sharingUnknown` records primaries that are `unknown` (rule 4: a passing lookup failure is never sharing history).
   - `create()`: owner-reach and bearer callers get `409 audience-unknown` for an unknown primary, before anything is written (rule 2).
   - `setPrimary()`: an unknown destination is refused before the once-shared comparison; an owner-only destination is refused while `sharingUnknown`, since that uncertainty could change the decision; a shared destination is unaffected (rule 3).
   - `waitingOnOwner({sharedTitles:false})`: titles are held back for `sharingUnknown` too.
4. `src/documents/access.ts`: owner-reach content needs `ownerOnly && !everShared && !sharingUnknown`; PIN sessions already needed `ownerOnly`, which is now false on unknown. New `AUDIENCE_UNKNOWN_SENTENCE`.
5. `src/documents/readablePages.ts`: `publishAsDocument` returns null (the caller makes a private page) when the owner conversation itself is refused, instead of throwing an uncaught `DocError`. This also covers an owner conversation proven shared, which used to throw; it now falls back to a private page too (benign: the page is auth-gated).

## Decision-point inventory

- Owner-reach create into a conversation: tightened (unknown refuses).
- Owner-reach and PIN-session content read: tightened (unknown gives metadata only).
- Owner-phone move: tightened for unknown destination or unknown history into owner-only.
These are authority decisions on a deterministic fact (can the team record prove the audience), not brittle heuristics, so blocking authority is appropriate (`docs/signal-vs-authority.md`). Each refusal is a narrowing only; nothing is newly allowed.

## 1. Over-block

- A team-on agent whose team log has `health 'absent'` (team switched on through a team device or a last-good copy, with no log file) now refuses owner-reach documents everywhere until the log is restored. This is the case Identity named as fail-open; the system-page path falls back to a private page so triage and job reports still reach the owner.
- During a gap or a puller refusal (another machine re-checking), owner-reach sessions cannot create documents or read content. Both conditions are transient, and the same window already refuses non-owner writes (`teamRefusal`) and transcripts (`resolveTranscriptAudience`).
- Owner-phone, member and guest decisions are unchanged.

## 2. Under-block

- A conversation is judged at request time; a document created while proven owner-only and shared later is caught by the existing `everShared` rule, unchanged.
- Person grants are read through the confined list (a grant confines the conversation). If a grant row existed without a confine entry, it would still read owner-only, as before; this change does not widen or narrow that.

## 3. Level-of-abstraction fit

The decision moves into one pure function in the documents bridge, fed by the server wiring, mirroring `src/core/transcriptAudience.ts`, which already maps gaps and the puller to "being checked" and a null confined list to "unreadable". Every documents reader goes through `TeamView`, so one change covers create, read, move and system pages.

## 4. Signal vs authority compliance

Compliant: the authority (documents access) consumes a deterministic proof, and the only new behaviour is refusing on missing proof.

## 5. Interactions

- Pull request 4248's default (a decision document lives in the asking conversation when it is owner-only) uses the same `ownerOnly`, so it now picks the asking conversation only on proof; otherwise it falls back to the owner default, which itself refuses with `audience-unknown` if unknown.
- `JobAnomalyPusher` uses `onlyPreferred` and already handled null.
- `documentRoutes` maps `DocError` to `{error, detail}`; the new code passes through unchanged.

## 6. External surfaces

`GET /docs/:id/summary`'s `shared` field still reports `everShared`, so a document whose audience is unknown shows `shared: false` while unknown. Display only; access decisions use `sharingUnknown`.

A new error code `audience-unknown` (409) with a plain sentence. No schema, config or migration change. Documents ship dark on fleet agents (development agents only).

## 7. Multi-machine posture

Machine-local by design for the verdict: each machine decides from its own replicated team log, and a machine whose log is behind (gaps, puller refusing) answers unknown rather than guessing. No new replicated state; `sharingUnknown` is computed at read time and never stored.

## 8. Rollback cost

Revert the commit; no stored data changes, so a revert restores the previous behaviour immediately.

## Tests

- `tests/unit/documents-audience-unknown.test.ts`: the resolver's full decision table; `teamView` both with and without `audience`; create refused leaves no document; read held back then restored with no history; move into unknown refused before once-shared; unknown history refused only into owner-only.
- `tests/unit/documents-readable-pages.test.ts`: a refused owner conversation gives null, not a throw.
- `tests/integration/documents-routes.test.ts`: `POST /docs` into an unknown conversation is `409 audience-unknown` with the sentence, nothing listed; the owner default still creates.
- `tests/e2e/documents-link-boundaries.test.ts`: on the real server with a real team log, owner-reach create works while healthy; with the puller refusing, create is refused, content is held back; the two original fail-opens (team on with `teamLog()` null, and `isConfined` null) refuse with `audience-unknown`; afterwards content returns and `everShared` stays false.

## Second-pass review

Independent reviewer subagent (2026-12-05 03:54 PST): **Concur with the review.** Notes taken: added the two original fail-open cases to the server-wired e2e; made the system-page unit test use an unknown audience; recorded the shared-owner-conversation fallback and the `shared` display field above.

## Rebase onto main 55ca36fe (2026-12-05 04:25 PT)

#4248 landed on main inside #4284 before this change. Its no-primary default (`documentRoutes.ts`, owner-reach session in its own conversation) reads `DocumentService.isOwnerOnly`. That method now asks the explicit audience and accepts only `'owner-only'`, so an `'unknown'` conversation keeps the owner default. A new integration test covers it. The one conflict, in `tests/integration/documents-routes.test.ts`, is resolved: `app()` takes both `ownerOnlyRefs` (from #4248) and `teamOver` (this change).

Fail-closed check of the four new catch blocks (independent reviewer, CONCUR):
- the two `publishAsDocument` owner fallbacks turn a refusal into `null`: no link, or the owner-only private viewer;
- the `teamOn` read becomes `'error'`, which resolves to `'unknown'`;
- the outer facts catch forces `confined: null`, which resolves to `'unknown'`, or `'shared'` only from an earlier successful read; neither is wider than owner-only.

Every audience consumer treats `'unknown'` as not owner-only. The outer catch carries an `@silent-fallback-ok` marker saying it fails closed.

## Source review readbacks (2026-12-05 05:00 PT)

The source reviewer raised two points on a4c67506. Both are fixed in code rather than argued:

1. **Create with an unknown audience is refused for every caller.** Before, only owner-reach and bearer callers were refused. Now scoped sessions in their own place and the owner phone are refused too. The pin-session and msp 403 still comes first. Unit tests cover scoped and owner-phone callers into an unknown conversation, and both still succeed into a known one.
2. **A team switched off after use keeps its sharing history.** `teamOn()` can read false while the log is open (`state().on` false). `resolveAudience` now reads positive history before the team-off answer, and `documentAudienceFacts` reads three things with the team off: the owned map, the confined list (`confined.json` survives `team-off` by design, `TeamAccessLog.ts` header) and app-conversation ownership. A once-shared conversation stays shared. A confined list that is unreadable while the team is off resolves to unknown. A new e2e case shows three outcomes with an open log whose team is off:
   - the owner's own conversation still creates;
   - the once-shared conversation refuses owner-reach create, and its document stays metadata-only with `everShared` true;
   - an unreadable confined list refuses.

Residual: a conversation shared only by a grant that was never confined, and whose grant `team-off` cleared, has no surviving record. Per the team model, a grant always puts the conversation on the confined list, so this case does not arise through the supported paths.

Follow-up (05:00 PT, second readback): with the team off, `documentAudienceFacts` now runs the same reads as with the team on (log, health, gaps, puller, owned, confined, app ownership). `resolveAudience` answers owner-only with the team off only when no log can open, which is what `teamOn()` already uses to mean no sign of a team. Otherwise it needs a complete, healthy, gap-free history, exactly as with the team on. A gapped, unhealthy or unreadable history with the team off is therefore unknown, while the positive sharing it does show still counts. A throw while reading is unknown in both states. Unit tests cover the team-off decision table, and the e2e adds a gapped log with the team off (409 audience-unknown).

## Full-verify regression on b306b5bc, fixed (2026-12-05 07:20 PT)

Full verification of b306b5bc failed five production-init create cases (`tests/e2e/documents-alive.test.ts`, `tests/e2e/documents-decisions-alive.test.ts`) with 409 instead of 201. Cause: a fresh agent opens an empty `TeamAccessLog` whose health is `'absent'`. The second readback's rule (team off with an open log needs health `'ok'`) made that state unknown.

`'absent'` is TeamAccessLog's own verified never-used state: no log file and no last-good snapshot. A lost log with a snapshot loads as `'unreadable'` (`TeamAccessLog.load`). With the team off, `resolveAudience` now treats `'absent'` as complete history. With the team on, `'absent'` stays unknown. Every other protection is unchanged:
- positive sharing still answers first;
- gaps, an unreadable log, an unreadable confined list (`readConfined` returns null when the file is missing after team use) and a refusing puller are still unknown.

The no-log path (team off, `teamLog()` null) now reads `confined.json` on its own, through `TeamConfinement.entries()`. A listed conversation is shared; an unreadable list, or a missing one where there are signs of team use, is unknown. This closes the reviewer's residual (`signsOfTeamUse()` does not read `confined.json`). The unit tests cover the new decision table, and the two failing production-init e2e files are in the focused set.
