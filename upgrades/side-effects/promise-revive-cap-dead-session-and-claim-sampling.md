# Side-Effects Review — promise escalation counts a dead bound session as gone and caps revives per day; claim sampling holds until the check can act

**Version / slug:** `promise-revive-cap-dead-session-and-claim-sampling`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: promise escalation treated a session that is still bound to the topic but dead as a live holder, so its promise was never escalated, and nothing capped how many sessions escalation could revive in a day; and the completion-claim check stopped sampling as soon as dryRun was lifted, although it still blocks nothing until its failure gate is met — surface: PromiseBeacon session-loss check and revive path, CompletionClaimVerifier sampling

## Summary of the change

These are items 1 and 3 of the 8 Dec gap-fix fixes car, which never landed, rebuilt on current main. Main has since given every promise its epoch at creation (CMT-2821). So car B's other item-1 change (a promise adopting the live session's epoch) is superseded and is left out, together with its two tests.

- `src/monitoring/PromiseBeacon.ts`:
  - A live epoch is read only from a session that is alive (`isSessionAlive`). A session still bound but dead now counts as gone, so its promise escalates. Before, it was "bound, so present" and never escalated.
  - A rolling 24-hour revive cap covers all promises (`maxRevivesPerDay`, default 6). It is kept in `escalation-revives.json` so it survives a restart. An unreadable log counts as full (fail closed). A held revive is audited as `daily-cap-hold` and goes to Rung 2 (the honest status message to the person), the same as the global spawn budget; the existing CMT-2821 re-arm retries the revive later.
  - The header comment describes the epoch check accurately.
- `src/commands/server.ts`: one config pass-through line (`maxRevivesPerDay`). It adds no new branches.
- `src/monitoring/CompletionClaimVerifier.ts` (item 3): sampling admits every turn only when the check can act (`!isObserveOnly()`: dryRun off AND the failure gate met). Before, it admitted every turn once dryRun was off. Docs follow in types.ts and devGatedFeatures.ts.
- Tests:
  - `tests/unit/PromiseBeacon-escalation.test.ts`: a promise never seen with a live session is never escalated; the daily cap holds further revives across promises and across a restart, and a held promise reaches Rung 2.
  - The e2e, integration and user-output-off tests now mark their dead-session fixtures as not alive. Those fixtures model a dead session, and the old `alive: true` only worked because liveness was not read.
  - `tests/unit/completion-claim-sampling.test.ts` checks that lifting dryRun alone keeps the sample.

## Seen before

Searched: promise escalation revive burst no daily cap | bound dead session never escalates promise | claim sampling stops when dryRun lifted before gate met (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-06-06 memory shipped_phantom_uuid_sentinel_fix_935.md (a phantom claudeSessionId root cause); 2026-12-02 memory lesson_deadline_owner_idle_midpoint_check.md; 2026-06-09 memory finding_autoswap_is_reactive_only_no_proactive_prelimit_swap.md; 2026-06-03 memory autonomy_loop_fix_and_codex_recovery_wip.md
Differs: #935 fixed where the session id comes from; this change fixes reading an id from a dead session. The other hits are unrelated. CMT-2821 (on main) fixed epoch stamping and re-arming, and this builds on it. Neither added a revive cap or a liveness check.

## Decision-point inventory

- Escalate a promise: now also when the bound session is dead (it was never, before). It is still gated by `escalation.enabled`, is dry-run by default, and is now capped at 6 real revives a day.
- Sample a claim turn: full admission only once the check can act.

## 1. Over-block

The cap can hold a 7th genuine revive in a day. That promise still gets the Rung 2 status to the person, the revive is retried when the window frees, and every hold is audited.

## 2. Under-block

The epoch check still escalates on a rotated live session (main's rule). The double-spawn detector already decides whether a revive spawns.

## 3. Level of abstraction

Both are at the decision site inside each module.

## 4. Signal vs authority

The revive cap narrows a spawn authority. Counting a dead bound session as gone widens escalation, but escalation is a gated, dry-run-default, capped path that revives the session the promise belongs to.

## 5. Interactions

Liveness is now a trigger: one transient false from the tmux liveness check can escalate a live promise. That is bounded by the double-spawn detector (it holds a revive while a live session holds the topic) and by revalidation before a spawn.

The revive log is a new state file under the agent's state folder, written before a spawn, so a failed write spawns nothing. The legacy path (escalation off) now compares only against a live session's epoch, so a dead bound session no longer marks a promise violated there.

## 6. External surfaces

A revived session may write into its own conversation, which was already the case; the cap bounds that at 6 a day. Sampling only changes model-call volume.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface changes.

## 6c. Delight the user (Delight the User standard)

No page, text or layout changes, so there are no screenshots.

## 7. Multi-machine posture

Machine-local by design: each machine's beacon revives only its own sessions, and the revive log caps that machine's spawns. Promises themselves already follow the existing commitment replication.

## 8. Rollback cost

One revert. The revive log file is harmless if left behind. No data migration.

## Second-pass review

**Reviewer:** Small Failures, an independent session that wrote none of this change, 13 Dec 2026 12:43 PT: HOLD on the first tree (246670f7). A daily-cap hold only audited and returned, so on a mass-reap day the 7th and later promises got no revive and no status message for up to 24 h. Fixed: the cap now goes to Rung 2 like the global budget, with a test. Everything else CONCUR from source (live-only epoch; fullyGone on a dead bound session; cap log written before the spawn and failing closed; dry run does not consume the cap; the dropped adopt-epoch rule is superseded by CommitmentTracker's creation stamp; sampling follows isObserveOnly). The Interactions line on liveness as a trigger is theirs. Delta read on 12884ae0, 13 Dec 2026 12:45 PT: CONCUR from source on car B items 1 and 3 after the daily-cap hold was routed to Rung 2 (hold lifted).
