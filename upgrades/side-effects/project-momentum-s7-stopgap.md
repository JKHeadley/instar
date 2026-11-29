# Side-Effects Review — Project Momentum step 1, slice S7 (stopgap hand-over, Codex turn ends, wake dedupe)

**Version / slug:** `project-momentum-s7-stopgap`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent subagent, no author context; final verdict Concur (20:56 PT, fourth read, after the Stage-B move)`

## Summary of the change

This is slice S7 of docs/specs/project-momentum-registry-additions.md §5.3, §6 and §7, built on S6. The upgrade note lists the files. It is Tier 2, because it changes who may wake a project: the stopgap steps back for enrolled projects. It also drops duplicate wakes at the receiver. It is dark behind `projectMomentum.enabled`; the routes answer 503 or an empty list while it is off. The Echo-home stopgap change is outside this repository, and was installed with the old script backed up first. Against a server without these routes it behaves exactly as before: the enrolled list reads as off, so every wake is direct.

## Decision-point inventory

- **Who wakes an enrolled project?** Momentum, while its heartbeat is under 30 minutes old and the project's assessment is no more than two intervals overdue. Otherwise the stopgap wakes it. This is an invariant over two server-computed numbers, and its failure direction is safe: any doubt (unreadable coverage, a missing heartbeat) hands the wake back to the stopgap.
- **May a wake request open an episode?** Only when the newest assessment is a stall and the session's work state reads idle. An unreadable or indeterminate state counts as a running turn, so the request is refused.
- **Is this wake a duplicate?** At the receiver: a wake id already delivered, or the same episode delivered within five minutes. A dropped wake counts as delivered.

## 1. Over-block

- The five-minute episode window at the receiver applies between Momentum's own wakes for one episode. Its next attempt follows a check-back (one interval) plus a tick, about six minutes later, so it lands outside the window. A dropped wake counts as delivered, so its check-back still runs.
- A wake request for a session this server can't probe (another machine) is `turn-state-unknown`. With no episode open, the stopgap then wakes it directly on its own idle evidence, as it does today.
- `already-sent` holds the stopgap back for up to one interval after Momentum mints a wake that then fails before it is sent; the stopgap tries again on its next run.

## 2. Under-block

- **Direct stopgap wakes aren't deduplicated at the receiver** (they go through the session-message path). They are held back on the server instead: `already-sent` refuses a direct wake while Momentum's is out or being sent, and a direct wake is recorded as the episode's sent attempt, so Momentum waits for its check-back. A direct wake after a refused claim (`turn-state-unknown` with no episode, or a stale fold) has no Momentum wake to collide with.
- **Codex turn ends need the inbound delivery store** (Stage B). Without it, Codex projects are still re-assessed by the lease holder and woken through the stopgap's request, but no turn end opens or extends their episodes.
- **The heartbeat proves the lease holder's pass ran,** not that every project was assessed; per-project overdue time is the second signal, and an incomplete pass is reported but doesn't change health.

## 3. Level-of-abstraction fit

The routes are thin. Planning is a pure function (`planWakeRequest`) over the replicated union, and the records are minted by the capture runtime that already writes them. Dedupe sits at the Chief of Staff inject executor, the single point every Momentum wake passes through. The Codex rollout lookup reuses the inbound delivery store's existing binding instead of guessing from the sessions directory.

## 4. Signal vs authority compliance

The stopgap's step-back rests on server-computed numbers, and it gives the wake back on any doubt. The dedupe holds blocking authority only over exact repeats (the same id), plus a short window for the same episode. A dropped wake is recorded as delivered, which is true: the session already got one.

## 5. Interactions

- **S6 wake pass:** `already-woken` records the stopgap's direct wake as the episode's sent attempt, so Momentum's check-back and next-attempt rules apply to it.
- **Chief of Staff inject:** the dedupe runs before the inject and records after it. Non-Momentum injects carry no markers and are untouched.
- **The stopgap's existing alarms and waits** (stated checkpoints, holds, PR waits) run before the Momentum dispatch and are unchanged.

## 6. External surfaces

- Three new bearer-only routes. They are off by default.
- Machine-local files:
  - `.instar/state/project-momentum/delivered-wakes.jsonl` (mode 0600): wake ids and episode keys only, capped at 5,000 lines and 7 days.
  - `.instar/state/project-momentum/codex-cursors/` (one small cursor file per rollout).
  - The stopgap's `momentum.json` cache and `momentum-pending-direct.jsonl` in its own state directory.
- One more replicated record type: the heartbeat, on the agent key, once per pass.

## 7. Multi-machine posture

Unified. The enrolled list and coverage are read from the replicated union on whichever server the stopgap asks. The heartbeat is written by the lease holder and read anywhere, with its age taken from the record's own time. Codex capture runs on the machine running the session, into that machine's queue, and the records it produces replicate.

- machine-local-justification: physical-credential-locality. The delivered-wakes ledger records what was injected into sessions running on this machine. A wake is delivered into a session by the machine that holds it, and the ledger guards that delivery. Codex rollout cursors track files on this machine's disk.

## 8. Rollback cost

The instar side is dark by default. Reverting the code removes the routes, the heartbeat, Codex capture and the dedupe. The stopgap change restores from its backup (`.instar/state/handoffs/project-momentum/project-wall-idle-check.py.pre-s7` in the agent home). Against a server without the routes, it already behaves as before.

## Second-pass review

Reviewer: an independent reviewer subagent with no author context, 2026-11-28 20:31 PT, reviewing the uncommitted S7 tree and the installed stopgap change.

First verdict: Concern raised (two critical, three major, nine minor). The findings and their fixes:
1. Codex capture matched `'codex'`; real sessions are `'codex-cli'`. Fixed: the shared `CODEX_CLI_FRAMEWORK` constant, and a fixture using the real value.
2. A wake-authority gap: while Momentum was healthy the stopgap only observed, but Momentum wakes only through an episode, and only a turn end opens one, so a project idle without a stalled turn end was woken by nobody. Fixed: in the healthy case the stopgap asks the server to open or use the episode (without sending anything itself), and Momentum's wake pass sends it. A test covers it end to end.
3. On a stale fold the fallback was refused as `not-stalled` on Momentum's own old data, and `drifting` wasn't accepted. Fixed: in the stale path a `not-stalled` or `turn-state-unknown` refusal lets the stopgap's own idle evidence win; `drifting` counts as a stall; the Chief of Staff note names only projects actually woken.
4. A direct wake could race a Momentum wake. Fixed: `alreadyWoken` answers 409 `already-sent` when Momentum's wake is sent and not yet checked back, or minted within the last interval, and the stopgap doesn't wake then. The stopgap's step-back threshold is four intervals overdue, so Momentum's own 15-minute freshness rule keeps it from waking inside that window. The retry branch goes through the same decision.
5. The turn-state probe read "idle" for a session on another machine. Fixed: a session not on this machine is `turn-state-unknown`, never idle.
6. A rollout line over 2 MB stopped capture. Fixed: the cursor skips past it.
7. The rollout lookup filtered on `updated_at`. Fixed: `created_at`.
8. A partial append duplicated turn ends. Fixed: the cursor commits after each queued turn end.
9. The marker could name a different minute. Fixed: the server's `episodeKey` is used.
10. `passComplete` was written but unread. Coverage now reports it; health still rests on heartbeat age and overdue time (stated in As built).
11. Flag on with no runtime on this machine read as "off". Fixed: 503.
12. A malformed pending line failed every flush. Fixed: dropped.
13. A misplaced doc comment. Fixed.
14. Artifact claims. Fixed in this document (sections 1, 2 and 5 below the fold read with these fixes).

Second verdict (20:39 PT): Concern raised (one new major, two minor). Fixes:
1. A stopgap request opened a second episode instead of matching the open one, because the episode keeps its first idle start while the stopgap's start is its last screen change. Fixed: any open episode is the stall; only progress closes one. A test covers an extended episode, including a session on another machine (no direct wake then: the request uses the episode).
2. The rollout lookup's `created_at` filter missed the delivery that spawned the session. Fixed: match the session's tmux name (`incarnation`) with the binding updated since the start, newest-created first.
3. In stale mode the stopgap's retry was refused `already-sent` by its own first wake. Fixed: only Momentum's own sent or freshly minted wake answers `already-sent`; the stopgap's retry is recorded as a new attempt.

Third verdict (20:43 PT): Concur. The reviewer noted one behaviour change to confirm: with Momentum healthy, an episode whose six attempts were spent would get no more wakes from anyone but the Chief of Staff's own checks. Closed rather than left: the wake request answers 409 `attempts-spent` for such an episode, and the stopgap's own ladder (one wake, one retry, the Chief of Staff alarm) takes it, named in the hourly note. Tested in tests/unit/projectMomentumCaptureRuntime.test.ts.


After the Concur, two test-only and small additions: the `attempts-spent` answer described above (its own test), and tests/e2e/project-momentum-alive.test.ts, the Tier-3 alive test for the Momentum read and stopgap routes through AgentServer.

Push refused, 20:52 PT: the pre-push Stage-B fingerprint check refused the first commit because it changed `src/core/InboundDeliveryStore.ts`, a certified Stage-B source. That change is reverted, along with the matching `SessionManager` accessor. The same read-only query now lives in a new module, `MomentumRolloutLookup.ts`, which opens the store's database read-only. No certified source changes in this slice.


Fourth verdict (20:56 PT), on the moved lookup, the attempts-spent path and the alive test: Concur. The reviewer tested the read-only open beside a live writer: reopen, binds after open, a TRUNCATE checkpoint, and side files absent. Its one suggestion, a check that production defaults to the read-only lookup, is added to tests/unit/project-momentum-wiring.test.ts.
