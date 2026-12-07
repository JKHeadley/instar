# Side-Effects Review — Account moves prove resumability before stopping, and report what happened

**Version / slug:** `account-move-continuity-repair`
**Date:** `2026-12-06`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`
**Change class:**
`Change class: capability — ladder: entry: subscriptionPool.swapContinuity`
(The account-move repair itself corrects the 5 Dec moves that started Codex conversations fresh while reporting "conversation preserved"; the PR is classed capability because it also moves the swap work gate's existing ladder entry from its dry-run canary to acting where enabled, per the approved spec.)

## Summary of the change

Implements docs/specs/account-move-continuity-repair.md. `TopicResumeMap` stores one resume slot per framework (Claude in the legacy top-level fields, others under `slots[fw]`, with the account each id was saved under), so a Codex session's id survives a move; a one-time import brings legacy `CodexResumeMap` entries into empty Codex slots. `SessionRefresh.refreshSession` proves resumability BEFORE the stop on an account move (`moveContinuity.proveResumable`: resume id, source file, carrier save + re-read, digest, placement into the target home, bounded time), and refuses (`placement-failed:<why>`, interactive/proactive) or defers (`deferred:no-wall-evidence`, reactive) when it cannot, unless live source-cannot-serve evidence holds (usage wall on a fresh positive reading, expired login, device-limit bench, lost login), in which case it moves and raises a lost-resume attention item. The stop region (audience re-check, carrier re-read, `beforeKill`, rate record, kill) is synchronous, under the conversation lock for Telegram. After the respawn it measures continuity (`pending` / `fresh` / `unknown`; `resumed` is reserved for the first-turn confirmer) and records a row in the new `SwapContinuityStore` (`state/swap-continuity.json`, 0600, excluded from backups, kept out of `swap-ledger.jsonl`). `QuotaAwareScheduler` passes evidence through, returns `outcome: 'deferred'` for waits, reports `swapped-and-resumed` only for `resumed` (others `swapped-<state>`), and writes reactive ledger rows only for true reactive moves. Callers (UsageWallRescue, InteractiveLoginExpiredRecovery, DeviceLimitSessionMover, ProactiveSwapMonitor, never-silent watcher, the swap route) supply evidence and treat a deferral as a wait. The swap route is `interactive-refresh` and computes evidence server-side. `SwapWorkGate` reads Codex busy state from the rollout file; the gate's `dryRun` default becomes false where the gate is enabled. New read route `GET /subscription-pool/swap-continuity`. Awareness entry and a content-sniffing CLAUDE.md wording migration.

Files: src/core/{TopicResumeMap,SessionRefresh,QuotaAwareScheduler,UsageWallRescue,InteractiveLoginExpiredRecovery,DeviceLimitSessionMover,ProactiveSwapMonitor,SwapAntiThrash,SwapWorkGate,CodexResumeMap,ResumeHeartbeat,AgyTopicSessions,QuotaPoller,BackupManager,codexDeviceLimitWiring,claudeResumeTranscript,codexResumeRollout,devGatedFeatures,PostUpdateMigrator}.ts, new src/core/{moveContinuity,moveContinuityWiring,SwapContinuityStore,codexTurnState}.ts, src/monitoring/neverSilent/{NeverSilentWatcher,neverSilentWiring}.ts, src/monitoring/guardManifest.ts, src/messaging/slack/SlackAdapter.ts, src/providers/adapters/openai-codex/observability/sessionPaths.ts, src/users/wireMemoryPrivacy.ts, src/server/{routes,AgentServer}.ts, src/commands/server.ts, src/scaffold/templates.ts, src/data/feature-ladders.json, src/data/awareness/account-move-continuity.md, tests. No SessionManager code (agreed scope with the Echo Bugs owner).

## Decision-point inventory

- Pre-stop proof on an account move (`SessionRefresh.refreshSession`) — add — stop only a conversation proved resumable while the source can serve (invariant: irreversible consequence).
- Proceed without proof on source-cannot-serve evidence (`evidenceHolds` + `recheckSourceCannotServe`) — add — invariant; a model verdict alone never counts.
- Refuse vs defer by caller class (`refuseMove`) — add — interactive/proactive refused, reactive waits.
- Stranded notice on the third consecutive reactive deferral (`StrandedDeferralCounter`) — add — judgment-candidate per spec (floor: no move without evidence; arbiter: the person reading the notice).
- Busy-turn re-probe at the stop (`reprobeBusy`) — add — only where the work gate is live.
- SwapWorkGate Codex legs — modify — Codex busy from the rollout; subagent leg affirmatively empty for Codex.
- Gate `dryRun` default — modify — false where `swapContinuity.enabled`.
- Never-silent swap rung — modify — a deferral skips the rung on the same tick.
- Reactive ledger bookkeeping in the scheduler — modify — by caller class.
- Proactive monitor refusal handling — modify — backoff-only (braked) / cooldown (legacy), no ledger row.

---

## 1. Over-block

- An operator's plain swap of a conversation whose transcript is missing (pruned, or the session never wrote one) is now refused (`placement-failed:source-file-not-found`) instead of moving and silently starting fresh. That is the intended correction, but an operator who wants the move anyway has no "move fresh" flag on this route; the repair route (`targetAccountId`) and `fresh` refresh remain. Acceptable: the refusal message says the session keeps running.
- A proactive move off an account at 85% whose conversation cannot be placed (e.g. target home not writable) is refused and backs off; the session reaches the wall later and the reactive rescue moves it then on wall evidence. Cost: one more restart path through the wall instead of before it.
- An Antigravity move between accounts of different owner principals would be refused (`other-owner`) before stopping. Today no principal resolver is wired, so both sides resolve to the owner, exactly as the spawn path does; the check becomes live when a resolver is.
- The swap work gate now acts where it is enabled (its `dryRun` default is false). On such an agent an operator swap over a live turn is refused with `session-busy` instead of interrupting the turn, and a proactive move waits for the turn to end.
- A Codex session whose rollout the hint-only lookup cannot find reads as indeterminate, which the gate treats as busy: its operator swaps are refused and its proactive moves wait until the gate's ceiling. Rollback for both: `subscriptionPool.swapContinuity.dryRun: true` (read at the consult, no release).
- A Telegram move proved while the topic's audience changes is refused (`resume-save-refused`). Rare and correct.

## 2. Under-block

- Antigravity post-stop copy failure (the `.db` still being written as the old process exits, or a disk error) can still start fresh after the stop; reported `fresh` with the existing notice. Disclosed residual in spec §2.
- Slack conversations have no audience lock in the stop region (no team-access lock exists for Slack); a Slack audience change during the proof window is not re-checked. Same as before this change.
- The stranded counter resets on a completed turn only through the Telegram reply route; a Slack session whose replies go through Slack does not reset it by reply (it resets on a completed move and is removed at session end). A Slack session could therefore reach the third-deferral notice across turns separated by replies. Notice only; no move happens without evidence either way.
- `resumed` is never written by this change: the first-turn confirmer is the Echo Bugs owner's (CMT-2119). Until it registers, rows are `confirmable: false` and moves read `pending` at best; logs and results never claim "preserved" for `pending`.
- Usage-wall evidence from the rescue is re-checked against the pool's last reading; if the banner appears before any reading shows >= 100%, the recheck fails and the move defers until the poller catches up (the rescue already requests a fresh poll on a contradicting reading).

## 3. Level-of-abstraction fit

The proof sits in `SessionRefresh.refreshSession`, the single funnel every session-killing account move flows through, so every caller (scheduler, rescue, movers, monitor, never-silent, route) gets it without duplicating logic. Evidence is produced by each caller (which knows why it is moving) and re-checked at the funnel against live pool state, so a stale caller claim cannot unlock a move. The environment (homes, carriers, locks, process inspection) lives in `moveContinuityWiring.ts`, keeping the decision module pure and testable. The Codex busy signal plugs into the existing `SwapWorkGate` leg structure rather than a parallel gate.

## 4. Signal vs authority compliance

- [x] No — this change has no brittle blocking authority over messages or user actions.

The new refusal is a deterministic safety guard on an irreversible action (stopping a conversation whose resume id would be lost), classified `invariant` in the spec's Decision points section. Its inputs are file existence, byte digests and saved ids, not text heuristics. Its uncertainty direction is "do not stop" while the source can serve, and "move and disclose" when it cannot. The stranded notice is a signal (an attention item), not an authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

The one competing-signals point (when to tell a person a session may be stranded) is a judgment-candidate with a declared floor (no move without evidence) and arbiter (the person) in the spec. The other new checks are invariants on an irreversible action. No new static heuristic at an unclassified competing-signals point.

## 5. Interactions

- **Shadowing:** the proof runs after the work gate consult and the read-only rate check, before `beforeKill`. A proof refusal returns before `recordRefresh`, so it costs no rate budget (spec §2 order). The existing work-gate refusal (`session-busy`) still comes first for its cases.
- **Double-fire:** the proactive monitor's targeted wall escalation already records its own execution; the scheduler now writes reactive rows only for untargeted `reactive-swap`, so the escalation records exactly one row. Continuity refusals never reach `swap-ledger.jsonl`, so the three ladder metrics do not move.
- **Races:** the stop region is synchronous from the carrier re-read to `killSession`, under the Telegram conversation lock (the same non-re-entrant lock a team-access change holds); it is released before the respawn, which takes the same lock. `TopicResumeMap` writes remain whole-file read-modify-write as before.
- **Feedback loops:** a refusal could re-trigger every tick; braked proactive refusals set the failure backoff (`noteContinuityRefusal`), legacy-path refusals set `lastSwapAt`, the rescue's deferral returns its hourly budget but keeps its per-session back-off, the movers keep their cooldown, and after the stranded notice reactive callers short-circuit without re-proving. Never-silent deferrals move to the next rung on the same tick.
- **Strict-path failure recording (spec deviation):** a failed `--resume` on the strict path is recorded on the TopicResumeMap slot (`failedAttempt`) and parked by the next spawn, not on the session record, to keep SessionManager untouched.
- **Answered-since read (spec deviation):** the §3 read walks the file backwards in async 256 KB chunks, bounded at 8 MB, and stops at the first decisive entry (normally inside the last chunk). It does not share the Codex turn-state cache: it runs only when a proof has already failed and evidence is offered, which is rare, so a cache would add state for little saving.
- **Lost-resume attention item:** the spec names "the existing attention item"; none existed for this case, so a new deduped item (`move-lost-resume-<session>`) is raised.

## 6. External surfaces

- New read route `GET /subscription-pool/swap-continuity` (authenticated, read-only, this machine's moves).
- `POST /subscription-pool/swap` result gains `continuity` and may return `placement-failed:*` / `outcome: 'deferred'`; the reason `swapped-and-resumed` now appears only for `resumed`, others read `swapped-<state>` with `swapped: true`.
- New persistent state `state/swap-continuity.json` (0600, account ids only, bounded to 500 rows, excluded from backups).
- `TopicResumeMap` file gains `slots` and a `__meta__` key; version detected per entry; legacy fields unchanged for Claude, so an older build still reads Claude ids.
- Attention items: lost resume on an evidence move, stranded session after three deferrals. The unconfirmed summary only fires once a confirmer registers.
- CLAUDE.md wording for existing agents via content-sniffing migration; new awareness entry.
- Operator surface: no new operator action; reading moves is a question to the agent, which answers from the route.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change — no dashboard, pairing, site, feedback or approval file is touched; the change is server logic, a JSON read route and attention-item text.

## 7. Multi-machine posture (Cross-Machine Coherence)

- `SwapContinuityStore`: machine-local BY DESIGN. machine-local-justification: physical-credential-locality — each row's digest is checked against transcript files inside login homes on this machine's disk; the route reports this machine's moves only.
- `TopicResumeMap` slots: machine-local, unchanged posture (the resume map already lives per machine with the login homes it points into; topic transfer carries conversation via the existing transcript-copy paths).
- Stranded counter, Codex turn-state cache, continuity-refusal backoff: in-memory per machine; a restart forgets them (the next attempt re-proves once).
- Notices: attention items go through the existing attention path (one-voice gating unchanged); they name a session on this machine.
- The move record and its read route exist only on an agent with Telegram or Slack, where account moves of conversations happen; elsewhere the route answers 503 `swap-continuity-unavailable`.
- No generated URLs. Status surfaces: the new route is this-machine scope and says so in its awareness text; no `/status`, `/health`, `/capabilities` or `/channels` answer changes.

## 8. Rollback cost

Code revert and patch release. `state/swap-continuity.json` is ignored by older builds. The `TopicResumeMap` file keeps Claude ids in the legacy fields, so an older build reads them unchanged; `slots` and `__meta__` are ignored by older readers (they read top-level fields only); The `__meta__` key would look like a topic to an older build; its age check reads NaN, so it is neither used nor pruned (harmless). Codex ids imported into slots would be ignored by an older build, which goes back to `CodexResumeMap` (left in place, not deleted). The gate's behaviour change can be rolled back without a release: `subscriptionPool.swapContinuity.dryRun: true`. CLAUDE.md wording reverts on the next update only if the migration is reversed; the new wording is accurate for the old code too (it promises less).

## Conclusion

The review confirmed the order (proof before the rate record and the kill), that refusals stay out of the ledger, and that every caller treats a wait as a wait. Changes made during review: Antigravity helpers moved out of SessionManager into the wiring module (agreed scope), a legacy refresh without deps reports no continuity, the Slack legacy resume record (no framework) is treated as Claude. Flagged residuals: Antigravity post-stop copy failure, Slack has no audience lock and its replies do not reset the stranded counter, `resumed` waits for CMT-2119's confirmer. Fixes from the commit gate: the post-move process read is now asynchronous (no blocking subprocess), new framework names use the shared constants, the stranded pause no longer lifts for offered evidence that fails its live re-check (which could have re-run the proof every tick), and the stranded notice is registered as a self-action controller. Fixes from the second-pass review: device-limit evidence now carries the bench's start time (`deviceLimitSince`) and lost-login evidence the drift's detection time, and wall evidence the reading's time, so the answered-since rule can see a session that kept answering; the answered-since read is async, chunked from the end of the file and stops at the first decisive entry. Fixes from the test-writing pass: the evidence check now locates the source conversation so a session that answered after the wall was observed is not moved on that evidence (it had been passed no file, so the answered-since rule never ran); a Slack save the write gate drops now reports itself as not saved even when the old entry held the same id; the one-time Codex import stays open for a topic whose write was refused by a temporary gate. Clear to ship once the unit lane, the full pre-push suite and the live user-channel proof pass.

## Second-pass review (if required)

**Reviewer:** second-pass reviewer subagent
**Independent read of the artifact: concur**

On re-read, all four earlier concerns are resolved: the PR now declares `Change class: capability — ladder: entry: subscriptionPool.swapContinuity`, which is right for one PR that also turns the gate on (dryRun default flipped to false); device-limit, login-loss and wall evidence now carry the time each problem was seen (`DeviceLimitSessionMover.ts:107`, `ProactiveSwapMonitor.ts:777-786`, falling back to now); §1 lists the gate's new refusals with the rollback; the other-owner bullet is conditional; and the answered-since read is async, chunked and bounded, with its no-cache choice recorded in §5.

## Evidence pointers

Spec and convergence report: docs/specs/account-move-continuity-repair.md, docs/specs/reports/account-move-continuity-repair-convergence.md. Test files listed in the trace.

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `claim-vs-evidence` (a move reported "conversation preserved via --resume" from its own `ok`, without evidence) and the modified self-triggered controllers fall under `unbounded-self-action`.
- **`closure`** — `guard`.
- **`guardEvidence`** — `{ enforcementType: ratchet, citation: tests/unit/self-action-convergence.test.ts and tests/unit/quota-aware-scheduler-continuity.test.ts, howCaught: the scheduler returns swapped-and-resumed only for continuity 'resumed' and maps a legacy boolean to unknown, so a move can no longer claim preservation from its own ok; control-loop edge: a refused or deferred move feeds the next tick's attempt; steady-state bound: refusals back off (failure backoff / lastSwapAt / mover cooldown) and after three reactive deferrals the session is short-circuited until evidence holds or a person acts; settling brake: no move happens without proof or live evidence, so repeated attempts converge to zero stops }`.
- **`gap`** — not applicable.
- **Self-action registration** — the new stranded notice and the proof attempts it brakes are registered as `account-move-continuity-deferral` in `src/testing/selfActionRegistry.ts` (marker in `src/core/moveContinuity.ts`): under a session that can never be proved and evidence that never holds, at most three proof attempts and one notice, then the session is short-circuited before any proof (offered evidence lifts the pause only when its live predicate holds). The changed swap callers keep their registered controllers (`interactive-login-expired-swap`, `device-limit-session-move`, `usage-wall-rescue-move`, `proactive-swap-monitor`); a deferral spends none of their move budgets, and the stranded pause bounds what a deferral can repeat.

## Follow-up: fixes from the first unit lane (Mini, head aff8e509, 1453/1456)

Commit efbfc628. One code change and two test-fixture fixes.

- **Code (`moveContinuity.ts`, `SessionRefresh.ts`).** An unproved move that offered source-cannot-serve evidence located the source conversation file twice: once inside `proveResumable`, once again in `locateSourceForEvidence`. `UnprovedMove` now carries an optional `sourceLookup` (the path, or null when none was found; absent when the proof stopped before looking, e.g. Antigravity or a non-placeable framework), and the evidence check reuses it, falling back to a fresh lookup only when absent. Side effects: one fewer file walk per deferred reactive move; the answered-since rule sees the same file it saw before (same id, same source home, read moments earlier). `no-session-id` reports `sourceLookup: null`, which matches what the fresh lookup would return for that case. No change to what is stopped, refused or reported, and no change to the stranded pause (the suppressed path returns before any proof). Rollback: revert the commit.
- **Tests.** `moveContinuity.test.ts` asserted on a `launchedResumeId` override that was not a spy (now `vi.fn`). `TopicResumeMap-slots.test.ts` read the map file after an import whose every entry the gate refused; that import correctly writes nothing, so the test now accepts an absent file.

## Follow-up: Slack contract-evidence marker (merge onto main cf2d54d7)

This branch changes `src/messaging/slack/SlackAdapter.ts`, so the pre-push contract-evidence gate applies to it. Before this follow-up, the gate passed only because of `CONTRACT-EVIDENCE: EXEMPT` markers left by earlier, unrelated changes. This follow-up adds a marker of its own at `saveChannelResume`, stating why no live contract run applies: the change adds an optional `accountId` to the local channel-resume store (`saveChannelResume` / `peekChannelResume`) and a boolean return. It calls no Slack API method and adds no parameter or response field. The change is a comment only, with no runtime effect. Over-block, under-block, rollback: none.

## Follow-up: two whole-repo checks the unit blocks did not include (Laptop focused run, 6 Dec 19:02)

A focused run with NODE_ENV=test on the merged head (c6a6f339) found two real defects that the 23-file unit blocks never exercised:

- **Ladder registry unreadable.** The rewritten `tracking.plan` text of the `subscriptionPool.swapContinuity` entry in `src/data/feature-ladders.json` was 432 characters. `parseLadderRegistry` refuses any text over 400, which nulls the whole registry, and `MaturationLadder.test.ts` and `machine-coherence-episode-manager.test.ts` failed (`entries[202].tracking`). The text is shortened to 377 characters with the same meaning. Shipped, this would have stopped every agent's maturation ladder from reading its registry.
- **Five unmarked fail-safe catches** in the new `moveContinuity.ts` (4) and `moveContinuityWiring.ts` (1) raised the no-silent-fallbacks count from 493 to 498. Each one already fails toward the safe side: a vanished source file means unproved; a throwing evidence recheck means no evidence; an unreadable transcript defers to the live predicate; an unreadable launch record means `unknown`; an unparseable line is skipped. Each now carries an in-window `@silent-fallback-ok` comment giving that reason. No behaviour change.

Both checks pass after the fix: 5 files, 197 tests, under NODE_ENV=test.

## Follow-up: Mini screen of 751d43b6 (3 failures) and two stale test pins

- **framework-id ratchet:** the branch removes 4 framework-id literals from `TopicResumeMap.ts` (1103 → 1099). The ratchet requires the checked-in baseline to equal the real count, so the baseline is lowered with `--write`. This moves in the good direction.
- **Resume heartbeat, default Codex home:** the existence check used `defaultCodexHome()` (`CODEX_HOME || ~/.codex`). The legacy rollout lookup ignores `CODEX_HOME`, and it is what main checked. Where `CODEX_HOME` points somewhere else (the hermetic test setup does this), the branch stopped finding rollouts that main found. The check now tries the account's home, then `CODEX_HOME` when set, then the legacy lookup default (`findRolloutFileSync(uuid)` with no home), so everything main found is still found. It still never checks every pool home.
- **Resume heartbeat, untagged sessions:** an untagged session again gets main's existence check across every transcript layout. Its id is still written only to the `claude-code` slot, as main did. The branch had narrowed the check to the Claude layout, which changed the bounded-lookup behaviour that `resume-heartbeat-health-concurrency` pins.
- **ResumeHeartbeat.test pins:** two source and call pins still described the pre-§1 shape (no account argument). They now expect the account argument: the heartbeat existence check and Slack save pass the session's account, and all six save-before-kill `findUuidForSession` calls pass framework then account.

Verified with NODE_ENV=test: the 3 Mini failures, ResumeHeartbeat, the five TopicResumeMap files, moveContinuity, moveContinuityWiring, SessionRefresh-move-continuity, no-silent-fallbacks, MaturationLadder and machine-coherence-episode-manager all pass (14 files), and `tsc --noEmit` is clean.

## Follow-up: merge onto main 2898bca9 (7 Dec 00:05)

Main moved from cf2d54d7 to 2898bca9 (#4386 train, #4387). One conflict, in `src/testing/selfActionRegistry.ts`: both sides added an import on the same line (this branch's `StrandedDeferralCounter`, main's `codexNeverStartedDecision`). Kept both. `server.ts`, `routes.ts`, `templates.ts` and `feature-ladders.json` merged automatically. The ladder file parses, the framework-id ratchet is still clean at 1099, `tsc --noEmit` is clean, and 14 focused files pass (self-action convergence/detect/lint/token coverage, ratchet, MaturationLadder, no-silent-fallbacks, ResumeHeartbeat, TopicResumeMap-slots, moveContinuity, moveContinuityWiring, SessionRefresh-move-continuity, the heartbeat integration and e2e files; 1302 tests, NODE_ENV=test).

## Follow-up: Studio full of 33c7fe03 (4 unit failures, 7 Dec 07:25)

The Studio full ran every test and found four unit failures that the Mini's diff-based selection had not run. All four came from this branch:
- **Bare topic ids (topic-ref ratchet):** three new owner-facing texts in `server.ts` (the failed-resume park question and its impact line, and the profile-change Codex record question) printed `topic ${id}` without the name. They now use `topicRef` / `TopicRef`, so the owner sees the topic name. This is a real fix to owner-facing text.
- **Stale source pins (topic-profile-server-wiring):** the pins still described the single-slot calls. They now expect the per-framework forms: `getProvenance(n, CLAUDE_CODE_FRAMEWORK)`, `park(n, reason, CLAUDE_CODE_FRAMEWORK)`, and `setWriteGate((topicId, framework) => …resumeWriteGateFor(topicId, framework))`. A new assertion checks that a claude-code write still goes through `claudeResumeWriteGate`, so the §8(2) guarantee is still pinned. (The `park` pin was masked in the Studio run because the assertion before it failed first.)
- **Slack resume record (slack-resume-guards):** the record now carries `accountId` (null when the session's account is unknown), as §1 intends. The expectation is updated.

Verified (NODE_ENV=test): the three files plus the 14-file focused set, 17 files and 1338 tests passing. `tsc --noEmit` is clean.
