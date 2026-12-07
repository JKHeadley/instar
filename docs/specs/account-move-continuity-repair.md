---
title: "Account-move continuity repair: carry Codex resume ids, prove resumability before the stop, no success after a fresh start"
slug: "account-move-continuity-repair"
author: "echo (echo-subscription-management)"
tracker: "CMT-2117"
eli16-overview: "docs/specs/account-move-continuity-repair.eli16.md"
review-convergence: "2026-12-06T10:52:54.543Z"
review-iterations: 6
review-completed-at: "2026-12-06T10:52:54.543Z"
review-report: "docs/specs/reports/account-move-continuity-repair-convergence.md"
related-work-review-sha256: a40a3ff73205355d463ae96b626ea99aa9a385886a3d71e232e2c56a8fa8db1c
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "codex-cli gpt-5.5 rejected on a ChatGPT login; gemini-cli needs a trusted workspace; attempted round 1 and on the final text"
approved: true
approved-by: "echo (agent self-approval after reading the convergence report docs/specs/reports/account-move-continuity-repair-convergence.md, 2026-12-06 02:55 PST; the spec amends neither the constitution nor a CODEOWNERS-protected path, and no recorded operator instruction reserves it)"
---

# Account-move continuity repair (v7)

An agent can move a running conversation from one subscription account to another. The move stops the conversation and starts it again on the new account, meant to continue where it left off. Today a Codex conversation moved this way always starts fresh, and the system still reports the conversation as preserved. This spec makes every move carry the conversation's resume id, refuses to stop a conversation that cannot be continued while its account can still serve it, and reports what actually happened.

Read against upstream main 08fc2c7c60 (6 Dec 2026). Ruling: Chief 786782fe (placement before stop; refuse before stopping; no success after a fresh start; a real busy-turn gate). Scope agreed with the Echo Bugs owner (b1f40884, 05a93667, de942533, 4346590b): SessionRefresh, SwapWorkGate, QuotaAwareScheduler, TopicResumeMap, the server.ts refresh and resume wiring, and the swap route. No SessionManager code; the Echo Bugs owner keeps first-turn custody and confirmation.

History: v1 ("Codex has no placement") was wrong and replaced after review round 1; v2 ("the Codex lookup checks the default home only") was incomplete and replaced after round 2; v3 was refined after round 3 (Slack and Antigravity carriers, aborted Codex turns, no single-account quota read, the gate's own ladder, and a separate continuity store); v4 after round 4 (evidence that the source cannot serve, by source condition; no Antigravity source-restart promise; bookkeeping by caller class; a re-probe only where the gate is live); v5 after round 5 (per-framework slots in the one resume store, so the orchestrator's park and unpark keep working; evidence checked live at the stop, per kind; content-based Codex placement; refusals kept out of the swap ledger); v6 after round 6, the last round for a change this size (what `remove` does to slots; a one-time import; size-first Codex freshness; a positive wall reading; failed Codex resumes are cleared; the never-silent ladder advances on a wait; the braked pipeline backs off without a ledger row). The round-6 folds were checked by one targeted verification pass, recorded in the convergence report. Corrections to the cause were sent to the Echo Bugs owner and Token Pacing on 6 Dec.

## Parent standards
**Verify the State, Not Its Symbol** (a move must not claim continuity from its own `ok`) and **No Silent Degradation** (a lost conversation must never be reported as preserved).

## Problem statement

1. **A Codex Telegram topic restart has no resume id to read.** `spawnSessionForTopic` reads the resume id only from `TopicResumeMap.getForFramework(topic, framework)` (`server.ts:2085`). Every write to that map is tagged `framework: 'claude-code'` (`TopicResumeMap.ts:193` `save`, `:441` `refreshResumeMappings`), and with the topic-profile orchestrator wired the write gate refuses any topic whose framework is not `claude-code` (`TopicProfileOrchestrator.ts:1680-1682`). `getForFramework(topic, 'codex-cli')` is therefore always null: a Codex topic moved to another account restarts without its thread, on any account. Verified in code by me and independently by the Echo Bugs owner (4346590b); its link to the 5 Dec losses stays a hypothesis until the regression below reproduces it.
2. **The Codex existence check looks only in the default home.** `jsonlExists` checks Codex rollouts with `findRolloutFileSync(uuid)` and no home (`TopicResumeMap.ts:503-512`), and both writers that matter run it before any entry exists and without the session's account (`findUuidForSession`, `:146-149`, from the kill hook at `server.ts:15085-15087`; the heartbeat, `ResumeHeartbeat.ts:65-70, :95`).
3. **Nothing proves resumability before the stop.** `SessionRefresh.ts:637` stops the source; placement runs after (Claude `:717-735`; Codex `placeCodexResumeRollout` and Antigravity in the spawn path, `SessionManager.ts:10101-10145`, `AgyTopicSessions.ts:316-385`).
4. **Success is claimed without evidence.** `SessionRefresh.ts:762` and the Slack branch (`:750-758`) return `ok: true`; `server.ts:26336-26354` turns that into `{ ok, accountId }`; `QuotaAwareScheduler.ts:690/700` logs "conversation preserved via --resume" and returns `swapped-and-resumed`.
5. **The busy-turn gate never acts, and the operator route is waited out.** `consultWorkGate` returns early unless `knobs.enabled` (`SessionRefresh.ts:792`), i.e. `subscriptionPool.swapContinuity.enabled` (dev-agent gated, `server.ts:25722-25732`); even then `dryRun` defaults to true. The plain swap route is classed `reactive-swap` (`QuotaAwareScheduler.ts:535`), which waits out a grace period and proceeds.

## Proposed design

### 1. Resume ids carry their framework and account (fixes 1 and 2)
**Carriers, per platform and framework (the respawn reads exactly one each):**
- Telegram topics, Claude and Codex: `TopicResumeMap` (read at `server.ts:2085`). It is the single resume authority for these topics.
- Slack conversations, Claude and Codex: the Slack adapter's channel resume store (`saveChannelResume` / `getChannelResume` with a framework filter, `SlackAdapter.ts:1302-1356`, read by the Slack respawner at `server.ts:26201-26209`).
- Antigravity, any platform: its own topic store (`AgyTopicSessions`). Antigravity ids are never written to `TopicResumeMap`.

**Changes:**
- **Per-framework slots:** a `TopicResumeMap` topic entry holds one slot per framework (`claude-code`, `codex-cli`), each with its own id, account, provenance, saved time and parked flag, so a Codex save never overwrites the Claude id and the reverse. `getForFramework`, `save`, `park` and `unpark` take the framework and act on that slot. The untyped `get()` / `getProvenance()` return the `claude-code` slot only, which keeps the invariant their callers rely on (the map's doc said it holds only Claude ids); the spawn-feeding untyped callers (`routes.ts:33183, :34571`, the orchestrator's `claudeResume.resumeId` and `ready`) switch to `getForFramework` with the resolved framework. On-disk shape: the file gains `version: 2` and a `slots` map per topic, and keeps the top-level legacy fields mirroring the `claude-code` slot, so an older build reading the file after a rollback still finds every Claude id. A version-1 entry is read as the slot of its tagged framework (untagged = `claude-code`). The version is detected per entry, not per file, so an entry an older build rewrote after a rollback is read correctly on roll-forward.
- **Removing:** `remove(topicId)` with no framework clears every slot of the topic. Every caller that means "start this topic fresh" relies on that: the team-access dropper (a changed audience must never resume the old audience's conversation, `server.ts:8257-8258`), the context-exhaustion fresh starts (`server.ts:2076, :3890, :15829`, `SessionRefresh.ts:646`), the legacy framework and local-model switches (`:2614-2833`) and `:4296`. `remove(topicId, framework)` clears one slot, used by the resume-failure clear and the post-resume handling below.
- **Other untyped readers** switch to the slot of the topic's resolved framework: the resume-queue drainer (`server.ts:13576`), the autonomous liveness reconciler (`:13888`), the reaper's resume capture (`:13758, :14447`) and the resume-failure listener (`:15113-15117`). Frameworks with no slot (Gemini, pi, Grok, Antigravity) are not saved to `TopicResumeMap`, as today.
- **Pruning** runs per slot by age; a topic entry with no slots left is deleted.
- **A failed resume is cleared:** the resume-failure listener compares the failed id with `getForFramework(topic, <failed session's framework>)` and clears that slot with `remove(topic, framework)`. For the strict Codex path, which emits no failure event and keeps the id on purpose for recovery, `spawnSessionForTopic` records the id it attempted in a `try/finally`: on success onto the new session's state record, and when the spawn throws (the strict path throws before a session name is returned, for callers that await the initial injection) onto the topic's newest session record, found by `telegramTopicId`, which the strict path has already marked `failed`; on the topic's next `spawnSessionForTopic`, if the previous session's record is `failed` and its attempted id equals the slot's id, the slot is parked (not deleted, so the existing unpark paths can still recover it), a DegradationReporter event names the topic, and that spawn starts fresh with `continuity: fresh`. No SessionManager code changes.
- `TopicResumeMap.save` and `refreshResumeMappings` record the session's real framework and its subscription account id. The kill hook passes `session.framework` and `session.subscriptionAccountId`; `findUuidForSession(tmux, id, framework, accountId)` uses the account for its existence check; the heartbeat's per-session entries gain the account id (`ResumeHeartbeat.ts`). The other `save` callers (post-spawn save `server.ts:2218`, sentinel kill and pause saves `:22281, :22316`, shutdown and refresh-route saves) pass framework and account too. A save that still arrives without a framework writes only the `claude-code` slot and is gated as a `claude-code` write (`resumeWriteGateFor(topicId, 'claude-code')`), so no untagged path can touch a Codex id or slip past the Claude gate.
- Slack entries gain the account id the same way (`saveChannelResume`), and the Slack heartbeat existence check uses it.
- The write gate becomes per framework: the server installs `resumeWriteGateFor(topicId, framework)` (`TopicProfileOrchestrator.ts:1704-1706`, which routes `codex-cli` to `codexResumeWriteGate` and blocks mid-switch writes) instead of the Claude-only gate. `getForFramework` keeps its framework-mismatch guard.
- **Existence check home:** for `codex-cli`, the home of the recorded account (resolved through the pool, `codexHomeFromConfig`), then the default Codex home, defined everywhere in this spec as the spawn path's own default, `process.env.CODEX_HOME || ~/.codex`. Never every pool home. For a dated (v7) thread id, the lookup is hint-only: a new `hintOnly` option on the rollout lookup reads the dated partitions, records a miss as absent, and neither awaits nor schedules a whole-home enumeration (today's sync lookup schedules one in the background on a miss; the option suppresses it on these paths only). A legacy entry with no account checks the default only, as today. Hint-only lookups are used only where a miss is harmless (the target-side check before a copy, where a miss just means the copy is made). The source-file check in §2 falls back to a full lookup of the session's own home, off the event loop and inside the proof bound, so a rollout outside the hinted partition never causes a false refusal.
- **One store for the orchestrator too:** the topic-profile orchestrator's Codex port (`codexResume.get`, `park`, `unpark`; `TopicProfileOrchestrator.ts:1080, :1119-1120, :1138-1140, :1459-1461, :1857`) acts on the `codex-cli` slot of `TopicResumeMap`, and its Claude port on the `claude-code` slot. The park, kill-failure unpark and breaker-revert unpark logic is unchanged; it now reaches the slot the ordinary respawn reads, so the ordinary respawn and the profile-change respawn cannot pick different ids, and a revert to Codex finds its slot unparked.
- **Which Codex id the orchestrator records at a kill:** the live session's id (`stateSession.claudeSessionId`, which carries the Codex thread id) first, then the slot's existing hook-provenance id if its rollout exists in the account home. The fence scan runs only when both are absent; it scans the session's own account home, and a fence result never overwrites a slot holding a different id (the disagreement is reported once through DegradationReporter instead). After a resume spawn, `spawnSessionForTopic` and the forwarded-spawn route (`routes.ts:33183-33185`) keep the resumed framework's slot instead of removing it, without refreshing its saved time; the heartbeat or the post-spawn save refreshes it only when the new session reports the same id. So a profile change right after a move still finds the id, and an id that fails to resume ages out rather than being kept alive.
- **`CodexResumeMap`:** a one-time import runs only when the file is first converted to version 2, and the file records `codexImportDoneAt` so it never runs again; a slot cleared later (for example by a team-access drop) is never refilled from the old map. It copies each entry that is unparked, under 24 hours old (the map's own expiry), and whose rollout exists in the default home (its entries record no account) into the `codex-cli` slot, only when that slot is empty and through `codexResumeWriteGate`; skipped entries are reported once. After the import nothing reads or writes `CodexResumeMap` (kept on disk for rollback).

### 2. Prove resumability before the stop (serves Verify the State)
Scope: a move to a different account (`accountSwap` set, target account ≠ source account, not `fresh`), on Telegram or Slack. Same-account restarts (stale-login recovery, `server.ts:18767`) are not moves and are unchanged.

Order in `refreshSession`: work gate → rate check (read only) → **resumability proof** → **target placement** → **busy re-probe** (only where the gate is live, below) → `beforeKill` → `recordRefresh` → `killSession`. Everything from `beforeKill` to the kill is synchronous, so `beforeKill` stays "the last synchronous boundary before the kill", and no refusal before `recordRefresh` costs rate budget.

**The proof** (cheap checks, no copying):
- **Resume id:** the live `stateSession.claudeSessionId` (it carries the Codex thread id for Codex sessions, `SessionManager.ts:1660-1667`) or the carrier's entry for the session's framework. For Antigravity, the id is resolved the way the store already resolves it (`captureAgyConversationId` over the entry's run log first, then `entry.conversationId`), and its paths must be contained (`agyConversationPathsContained`).
- **Source file exists** in the session's own home (Claude transcript, Codex rollout, Antigravity `.db`).
- **The respawn will select it:** the id is saved now to the carrier the respawn reads (Telegram: `TopicResumeMap`; Slack: the channel resume store; with framework and account, through the same gate), and that carrier's own read returns the same id (`getForFramework` / `getChannelResume` with the framework filter; for Antigravity, the store's resolution above). A gate refusal (mid-switch, framework mismatch) is a proof failure.
- **Antigravity placement preconditions:** the same checks the spawn path will apply: the source and target owner principals match (`principalOf`; an unreadable principal fails), the source `.db` is placeable (`placementDecision` is not `not-found`), and the target home exists and is writable.

**Target placement** (Claude and Codex): Claude runs `placeResumeTranscript` into the target home; Codex runs `placeCodexResumeRollout` with the session's own home as the only source. A placement error refuses (`placement-error`). The post-stop spawn-path run then finds the source longer and brings the copy up to date. Change in `codexResumeRollout.ts`: freshness is decided by size first, not mtime alone (today `present` is returned when the source mtime is not newer, `codexResumeRollout.ts:61`, which can keep a copy taken while the source was still being written). Rollouts are append-only, so a copy taken while the source grew is always smaller than the finished source. The target is `present` when its size is at least the newest source's (two stats, as cheap as today on every spawn-path run); an append-only rollout that is at least as long already holds every line. Only when the target is smaller does a content check run: if it is a byte-prefix of the source it is replaced in place (copy to a partial file, re-stat the target just before the rename so a target changed since the comparison is not overwritten, then rename over it, with no set-aside copy, the rule `placeResumeTranscript` already uses, `isBytePrefix`); otherwise it takes the existing set-aside path. A larger, newer target is kept, as today. So a move leaves one copy per target account, however many refused attempts preceded it; a copy left in a target the move never reached is one file, and it is listed on the read route. Antigravity's `.db` cannot be copied under a live writer and is placed only by the spawn path after the stop.

**Pre-stop digest:** the SHA-256 of the source's first pre-stop-size bytes is computed in the proof step (streamed off the event loop) and is inside the bound below.

**Bound:** the proof, digest and placement together are bounded to 10 seconds plus 1 second per 50 MB of the source file for each full pass over it (the source check, the digest, the copy and any prefix check: up to four passes); exceeding it refuses (`proof-timeout`) with the source untouched, and the placement is not raced: the bound is checked between steps and a copy already running is awaited before refusing, so no second copy starts while one runs.

**Audience lock** (Telegram and app conversations; Slack has no conversation ref, and a team-access change does not drop Slack resume ids today): the proof's carrier save, and separately the bound re-check plus the synchronous kill, each run inside the conversation's existing lock (`withConversationLock(ref)`, the one a team-access change holds while it retires sessions and drops resume ids). Each region compares the conversation's audience key (`audienceKey(privacy.audienceFor(privacy.placeFor(...)))`, the check `SessionManager.ts:9949-9954` already uses) with a snapshot taken when the proof began; if it changed, the move refuses and nothing is saved, so a proof save can never restore an id that a team-access change dropped. The lock is released right after `killSession`, before the fresh-clear and the respawn, because the respawn takes the same non-re-entrant lock.

**Resume id still bound:** in the synchronous segment just before the kill, the carrier is read again (`getForFramework` / `getChannelResume` / the Antigravity store); if it no longer returns the proven id (a concurrent park or replacement during placement), the move refuses with `resume-save-refused` and the source is untouched.

**Busy re-probe** immediately before `beforeKill`, only where the work gate is live (enabled and not dry-run) and only for interactive callers and proactive callers. Reactive callers that proceed on source-cannot-serve evidence (§3) and same-account recovery skip it. Where the gate is off (today, the fleet), there is no re-probe. There is no inbound hold today (the durable inbound queue is a dark cross-machine custody queue, not a per-topic hold), so a message landing between the re-probe and the kill can have its reply interrupted. No automatic re-send is claimed; the message itself stays in the conversation history the new session receives. This residual is disclosed rather than claimed closed.

**Antigravity after the stop:** the proof checks every precondition the spawn path's copy applies, so a post-stop failure needs a fault that appears between the check and the copy (the `.db` still being written as the old process exits, or a disk error). This is a disclosed residual for Antigravity moves only. If the post-stop copy fails anyway, the spawn path behaves as it does today: it launches fresh on the target and sends its existing notice that the conversation could not be carried. The move reports `continuity: fresh`. This spec does not promise a source restart for that case, because that decision lives in the spawn path, which the Echo Bugs owner keeps.

Placement on the spawn path is not moved; no new copier is written.

### 3. When resumability cannot be proved
Floor: **never stop a conversation we cannot resume while the source can still serve it.**

**Source-cannot-serve evidence** is defined by the source's condition, not by caller class, and is checked live at the stop, not trusted from the caller. `onQuotaPressure` gains an optional `sourceCannotServe: { kind, observedAt }` that is passed through to the refresh. It and `callerClass` are set only by server-side callers; the swap route never reads them from the request body. At the stop, `refreshSession` re-checks the predicate for the kind; a predicate that no longer holds means no evidence. For every kind, the session must also not have answered since `observedAt`: its own file shows no completed turn after that time (Claude: the newest assistant entry that is not an API-error message; Codex: the newest `task_complete` of a turn with no error event). A session that answered has recovered, so the evidence no longer counts. This read goes backwards from the end of the file inside the proof bound, using the same incremental scan cache as §5. If the file cannot be read, the live account predicate alone decides, because it was just re-checked.

| Caller | `kind` | `observedAt` | Predicate re-checked at the stop |
|---|---|---|---|
| `UsageWallRescue` (usage wall seen on this session) | `usage-wall` | the detector's observation time | no provider-measured quota reading (one whose `measuredAt` was not synthesized from a rollout-file read) below the limit is newer than `observedAt`, and a known reset time is still in the future |
| `InteractiveLoginExpiredRecovery` (login-expired screen) | `login-expired` | when the screen was seen | the account is still needs-reauth with cause `cli-login-expired-observed` |
| `DeviceLimitSessionMover` | `device-limit` | the bench time (`deviceLimitSince`) | `isBenched(account)` still holds |
| `ProactiveSwapMonitor` login-loss trigger | `login-loss` | `identityDrift.detectedAt` | `requiresOwnerRelogin(account)` still holds |
| Never-silent swap (`server.ts:21289`) | `login-expired` or `usage-wall` | the verdict time | only when a deterministic signal backs the model's verdict: for an engine-login verdict, the login probe returned `refused` or the account is needs-reauth; for a wall verdict, the positive wall reading (below). Otherwise it passes nothing. |
| `UsageWallRescue` throttle (rate limit) | none | | a throttle is not the account being unable to serve |
| `ProactiveSwapMonitor` degradation trigger and wall escalation (targeted moves) | `usage-wall` only when the positive wall reading holds, else none | that reading's fetch time | the positive wall reading: the account's latest provider-measured reading shows a binding window at or above 100%, was fetched within the last 30 minutes (two poll intervals), and that window's reset time is in the future. Otherwise treated as proactive for the floor. |
| The swap route (operator) | `usage-wall` computed server-side only when the positive wall reading holds for the source account, else none | that reading's fetch time | the positive wall reading |

- **With evidence whose predicate holds, any caller class:** the move proceeds without proof (the source cannot serve, so staying also loses the conversation). It raises the existing attention item naming the topic and the lost resume, and reports `fresh` only if the respawn was observed launching without a resume id, otherwise `unknown`.
- **Without it, interactive (operator moves, repair, balance) and proactive:** refuse before stopping; the source is untouched. Result `{ ok: false, code: 'placement-failed:<why>' }`, `<why>` ∈ `no-session-id`, `source-file-not-found`, `resume-save-refused`, `placement-error`, `proof-timeout`, `busy-at-stop`.
- **Without it, reactive:** `{ ok: false, code: 'deferred:no-wall-evidence' }` <!-- tracked: CMT-2117 -->. A per-session counter of consecutive such waits from the rescue, login-expired and device-limit callers (not the never-silent path, below) (reset by a completed move or a completed turn, removed when the session ends) raises one attention item on the third, naming the session as possibly stranded, instead of proceeding blind. After that notice, reactive callers stop attempting a move for that session until a predicate holds or a person acts, so repeated automatic attempts converge. Targeted moves never count toward it.

**Bookkeeping:**
- `onQuotaPressure`'s `callerClass` accepts `'interactive-refresh'`; the plain swap route passes it.
- Reactive ledger rows (`onReactiveExecuted` / `onReactiveFailed`) are written only when the resolved class is `reactive-swap` and no `targetAccountId` is set, so the monitor's targeted wall escalation (recorded by the monitor itself) is never counted twice, and legacy-proactive and operator moves write no reactive rows.
- Refusals and waits from this spec (`placement-failed:*`, `deferred:*` <!-- tracked: CMT-2117 -->) are not written to `swap-ledger.jsonl` at all. They are counted by code in `SwapContinuityStore` and shown on its read route, so no ladder metric (`work-deferrals` <!-- tracked: CMT-2117 -->, `ceiling-drop-share`, `reactive-failure-rate`) sees them.
- `SwapResult` gains `outcome: 'deferred'` <!-- tracked: CMT-2117 --> for `deferred:*` <!-- tracked: CMT-2117 --> and `busy-at-stop`, passed through every server wrapper (including `server.ts:21289`). Each reactive caller maps it as a wait, not a failure: `UsageWallRescue` neither counts it toward its failure breaker nor sends its gave-up notice; the login-expired and device-limit movers spend no retry budget on it. For the never-silent path, a wait means the swap rung does not apply: the policy gets an input that skips that rung, so on the same tick it moves on to its tell, ask or fallback rung; the wait is not reported as a refused swap and does not count toward the stranded counter.
- Other `placement-failed:*` codes are execution failures for the caller's own backoff. In `ProactiveSwapMonitor`'s braked pipeline they set the failure backoff through a new backoff-only call on the anti-thrash engine (`noteContinuityRefusal`: same exponential formula, no ledger row, no "failing repeatedly" item), and `busy-at-stop` is a wait with no row; on its legacy path (`evaluateLegacy`) such an outcome sets `lastSwapAt`, so the existing `cooldownMs` applies.
- **Effect on the gate's ladder:** `reactive-failure-rate` today also counts legacy-proactive and operator moves. After this change it counts only true reactive moves, so the gate's soak window restarts from this release (the ladder entry's tracking plan says so), rather than mixing the two populations. The tracking plan also names the read route's refusal and wait counts as a quality signal reviewed at graduation, so a gate that keeps preventing real moves is visible even though those outcomes are not ledger rows.

### 4. Honest result (fixes 4)
`RefreshResult` (Telegram and Slack success returns) gains `continuity: 'resumed' | 'pending' | 'fresh' | 'unknown'` and the actual placed `accountId`.
- `pending`: §2 proved resumability; after the respawn the new process's arguments carry resume with the same id (`claude --resume <uuid>` / `codex resume <threadId>` / agy `--conversation=<id>`), read from the live process; and the landed home (which a gated re-place can change, `server.ts:26351-26354`) holds that file.
- `resumed`: `pending` plus the first-turn confirmation. For Claude and Codex: in the landed home the same file still begins with the exact pre-stop bytes (its first pre-stop-size bytes hash to the digest recorded before the stop) and has gained a new user or assistant turn entry beyond the size placed after the stop (recorded at the respawn) and timestamped after the respawn, with no new id, so a late source turn carried over by the post-stop copy cannot count; metadata-only growth does not count. For Antigravity (a SQLite database, where earlier bytes legitimately change): the existing settle signal (`settleAgyMove`: the new session's log shows it resumed the same conversation id).
- `fresh`: the respawn was observed launching without a resume id, or a new id appeared.
- `unknown`: anything above could not be measured, and every legacy boolean `true`. `unknown` never reads as success.
- `server.ts`'s refreshFn wrapper passes `continuity` through. `QuotaAwareScheduler` returns `swapped: true` with reason `swapped-and-resumed` and the "conversation preserved" log ONLY for `resumed`; otherwise `swapped: true` with `swapped-pending`, `swapped-fresh` or `swapped-unknown` (the account did change, so callers that branch on `swapped`, such as `UsageWallRescue.ts:534-540`, keep working). Every caller that logs a preserved or resumed conversation on `swapped` (`ProactiveSwapMonitor.ts:794, :951`, `InteractiveLoginExpiredRecovery.ts:206`, `DeviceLimitSessionMover.ts:102`) logs "moved (continuity: <state>)" from the reason instead. The route passes `continuity` through.
- **Record:** a new small store, `SwapContinuityStore` (`state/swap-continuity.json`, mode 0600, written through the atomic writer), keeps recent moves keyed by topic (or Slack routing key) and new session name: framework, resume id, source and landed account ids, pre-stop size, the SHA-256 of those pre-stop bytes (Claude and Codex; computed once before the stop, streamed off the event loop), move time, state. Account ids only, never a config-home path. It is kept out of `swap-ledger.jsonl`, so the anti-thrash brakes and the gate's ladder metrics, which read that ledger, are unaffected.
- **Before a confirmer exists:** the first-turn confirmer is the Echo Bugs owner's, and it calls `registerContinuityConfirmer()` when it lands (follow-through: CMT-2119 <!-- tracked: CMT-2119 -->). Until then, rows are written as `pending` with `confirmable: false`. They never become `unconfirmed`, raise nothing, emit no DegradationReporter event, and simply age out.
- **Bound:** at most 500 rows. When full, the oldest resolved row (`resumed`, `fresh`, `unknown`, or any `confirmable: false` row) is evicted first; if every row is a confirmable `pending` row, the oldest of those is evicted and counted in the route's `evictedPending` count. A new move's record is never dropped. A confirmable `pending` row older than 30 days becomes `unknown`, with one DegradationReporter event.
- **Read surface:** `GET /subscription-pool/swap-continuity` (registered before `GET /subscription-pool/:id`, so the parameter route cannot capture it) returns the rows newest first with counts by state. A confirmable `pending` row reads as `unconfirmed` once confirmation was actually due and did not come: a new inbound message reached the moved session and an hour passed after it with no confirmation. The inbound time comes from `SwapContinuityStore.noteInbound(key, at)`, called from the Telegram and Slack inbound delivery paths in `server.ts` for a key with a pending row (an in-memory lookup; the row is persisted at most once a minute), and stored on that row. A quiet conversation stays `pending`.
- **Raising unconfirmed moves** (only once a confirmer is registered): a server timer (hourly, no session, no model call) checks the store and raises at most one attention item per check, listing every move that newly became `unconfirmed` (each move listed once ever), so a backlog produces one summary, not a burst.

### 5. The busy-turn gate acts (Chief 786782fe, item 4)
- **Where it is on, it acts:** the gate's `dryRun` default becomes false (`server.ts:25730`, `dryRun: c?.dryRun ?? true` → `false`), so on every agent where `subscriptionPool.swapContinuity.enabled` is on it refuses or defers instead of only logging. Rollback: `subscriptionPool.swapContinuity.dryRun: true` (existing key). The dev-gated registry justification (`devGatedFeatures.ts`, which says it "ships dryRun:true … changes nothing") and the guard manifest row (`guardManifest.ts:352-356`) are rewritten to: it acts on dev agents; the rollback is `dryRun: true`; fleet enablement stays on its ladder.
- **Fleet rollout stays on the gate's own ladder** (`subscriptionPool.swapContinuity` in `src/data/feature-ladders.json`): fleet graduation after a 14-day soak on measured swap-ledger metrics, held today by a 6.7% reactive-swap failure rate. This spec does not bypass that ladder. The protection against losing a conversation does not depend on the gate: §1 to §4 apply on every agent, so a fleet agent without the gate still never stops a conversation it cannot resume while the source can serve.
- **Classes:** the swap route passes `callerClass: 'interactive-refresh'`, so where the gate is live it is refused, not waited out, while a turn or subagent is live; the response says why and that it can be retried. The refresh route's `force: true` is not exposed on the swap route. Proactive defers (existing 30-minute ceiling); reactive keeps its existing grace-then-proceed-with-mitigation. Those values belong to the swap-continuity spec and are unchanged here.
- **Codex turn signal:** the Claude on-screen indicators (`claudeActivityIndicators.ts:41`) are unproven for Codex panes. For Codex sessions the turn leg reads the session's own rollout backwards from the end, in chunks off the event loop, to the most recent `task_started` event (no size cap on the first read, so a turn with large tool output is read in full). The scan keeps, per file (keyed by path, device and inode), the offset it reached and the turn state there, so a later probe reads only bytes appended since; an unchanged file is not re-read, a file that shrank or whose inode changed is read afresh, and a final line without a trailing newline is not consumed. Entries are removed when the session ends and the cache is LRU-bounded to the live sessions. No `task_started` anywhere in the file ⇒ indeterminate. The turn is closed by a `task_complete` or `turn_aborted` event after that `task_started`; when both events carry a `turn_id`, they must match, otherwise the order in the file decides (one Codex session runs one turn at a time); tool calls left unmatched inside a closed turn are ignored. An open turn, or a `function_call` / `custom_tool_call` without matching output inside the open turn, means busy; a closed last turn means idle; an unreadable or unparseable tail means indeterminate (refuse interactive, defer proactive). These event types are already parsed in the codebase (`CodexDeliveryObserver.ts:340-351, :385-389`, `MomentumCodexTurnEnds.ts:68`). No time threshold is used.

## Decision points touched
- Stop only a conversation we can resume while the source can serve — invariant; basis: irreversible-consequence; evidence: a stopped Codex or Claude conversation whose resume id is lost cannot be reopened, and the source could have kept serving it (the 5 Dec Codex moves started fresh).
- Proceed without proof on source-cannot-serve evidence — invariant; basis: irreversible-consequence; evidence: with a usage wall, expired login, device-limit bench or lost login re-checked at the stop, the source cannot answer, so staying also loses the in-flight turn; only moving restores service, and the loss is disclosed. A model verdict alone never counts.
- Busy turns on the fleet where the gate is off — judgment-candidate; floor: unchanged from today (a move may interrupt a running turn); arbiter: the gate's own ladder decides when the busy-turn gate reaches the fleet. This spec adds no new risk there.
- Busy-turn gate — judgment-candidate; argued exemption from an LLM arbiter. Floor: {proceed, refuse, defer}; refuse (interactive) / defer (proactive) on busy or indeterminate; reactive keeps grace-then-proceed. For interactive and proactive callers the gate can only delay.
- Resume write gate per framework — invariant; basis: enumerable-domain; evidence: a resume id belongs to exactly one framework (claude-code or codex-cli), and handing one framework's id to another's CLI fails or resumes the wrong thread; the existing orchestrator gate already enforces it.
- Continuity label — invariant; basis: enumerable-domain; evidence: four states (resumed, pending, fresh, unknown) cover every outcome, each defined by named evidence; the label gates nothing.
- Proof and placement bound, 10 s plus 1 s per 50 MB per pass — judgment-candidate; floor: a timeout refuses with the source untouched and is retried next cycle; arbiter: the read route's refusal counts by code tune the constant.
- Three consecutive reactive waits before the stranded notice — judgment-candidate; floor: no move proceeds without evidence; arbiter: a person reading the notice decides.
- 500 continuity rows, 30-day pending cap, one hour before unconfirmed, hourly check — judgment-candidate; floor: labels and one summary notice only, nothing stopped; arbiter: the route's counts tune them.
- 24 hours for the one-time import — judgment-candidate; floor: the old map's own expiry, so nothing older would have resumed anyway.
- 30 minutes for a fresh wall reading — judgment-candidate; floor: a stale reading means no evidence, so the move refuses or defers with the source untouched; two quota poll intervals.

## Signal vs authority / symbol vs state
- `continuity`: claims the target continues the same conversation. Corroboration: live process arguments plus the file in the landed home (pending); unchanged pre-stop prefix plus a new turn entry, or Antigravity's settle signal (resumed). Unmeasurable: `unknown`.
- "Resumable" before the stop: corroborated by the same carrier save and read the respawn uses, and a real placement into the target home (Claude, Codex) or the spawn path's own preconditions (Antigravity).
- Codex busy: corroborated by the session's own turn events (started, completed, aborted), not a screen pattern or a clock.
- Source cannot serve: a deterministic account or session condition per kind (table in §3), re-checked at the stop; never a model verdict alone.

## Multi-machine posture
- Resume ids and file checks: `machine-local-justification: physical-credential-locality`. They point into login homes on one machine's disk; a move happens on the machine holding both logins, and the respawn reads that machine's stores.
- Continuity rows: `machine-local-justification: physical-credential-locality`. Each row is derived from transcript files inside those login homes, and its digest can only be checked against that disk. `GET /subscription-pool/swap-continuity` reports that machine's moves, like the existing per-machine pool routes. `state/swap-continuity.json` is deliberately left out of backups: a restored row could not be checked against files that are not on the restoring disk.

## Maturation plan
- **test-agent-live:** the unit, wiring, integration and E2E tests above, then the live user-channel proof on a throwaway test agent with demo Telegram and Slack channels, booked through Studio Turns.
- **dev-agent-live:** Echo, from the release that carries it: §1 to §4 are on, and the busy-turn gate acts (Echo already has the gate enabled). Echo's next real Claude and Codex account moves are read on the swap-continuity route.
- **fleet:** §1 to §4 ship on for every agent in the same release (they fix a loss and remove a false success). The busy-turn gate reaches the fleet only through its existing ladder entry, whose soak window restarts from this release.
- **graduation criterion:** on Echo over 14 days, every account move reads pending or resumed on the route except moves with disclosed source-cannot-serve evidence, no move reports success while its respawn launched without a resume id, and no refused move stopped its source.
- **dark-window:** none for §1 to §4. The gate stays dark on the fleet until its ladder graduates it; if the graduation criterion is not met within 14 days of release, the reason is recorded on the CMT-2117 commitment.
- **ladder:** subscriptionPool.swapContinuity

## Rollout and rollback
- §1 to §4 ship on for every agent: they fix a loss and remove a false success. Rollback: revert.
- §5: `dryRun` default false where the gate is enabled; fleet enablement by its existing ladder. Rollback: the existing `dryRun` key.
- Open PR #4118 (a Claude-only refusal of proactive swaps whose transcript cannot be placed) is generalised by this change. When this PR merges, #4118 is closed as superseded with a comment linking this PR <!-- tracked: CMT-2117 -->.
- Agent awareness: a new entry `src/data/awareness/account-move-continuity.md` (why a move was refused; what pending, resumed, fresh, unknown and unconfirmed mean; the new read route), plus a content-sniffing `migrateClaudeMd()` step that rewrites only the sentence saying a move preserves the conversation via `--resume` (`PostUpdateMigrator.ts:13148/13413`, `templates.ts:1115`), and a new version of the login-expired bullet (`INTERACTIVE_LOGIN_EXPIRED_BULLET_V1`, `templates.ts:3003`) whose "(conversation preserved; ...)" becomes "(the conversation continues when it can be proved resumable; the move reports which)", installed through the bullet's existing version-bump migration. The anti-thrash dry-run sentence there is correct and is left unchanged. No new config key.

## Files
`src/core/TopicResumeMap.ts` (slots, version 2), `src/server/routes.ts` untyped spawn readers (`:33183, :34571`), `src/core/ResumeHeartbeat.ts`, `src/core/TopicProfileOrchestrator.ts` (ports on slots; Codex id at kill), `src/core/CodexResumeMap.ts` (boot import source), `src/providers/adapters/openai-codex/observability/sessionPaths.ts` (`findRolloutFile` `hintOnly` option), `src/monitoring/neverSilent/NeverSilentPolicy.ts`, `NeverSilentWatcher.ts`, `neverSilentWiring.ts` (corroborated evidence; skip the swap rung on a wait), `src/core/SwapAntiThrash.ts` (`noteContinuityRefusal`), `src/core/ResumeQueueDrainer.ts` and `src/core/AutonomousLivenessReconciler.ts` wiring (typed reads), `src/messaging/slack/SlackAdapter.ts` (account on channel resume entries), `src/core/SessionRefresh.ts`, `src/core/SwapWorkGate.ts`, `src/core/codexResumeRollout.ts` (size-first freshness, in-place replace), `src/core/QuotaAwareScheduler.ts` (`interactive-refresh`, `sourceCannotServe`, bookkeeping by class), `src/core/ProactiveSwapMonitor.ts`, `src/core/UsageWallRescue.ts`, `src/core/InteractiveLoginExpiredRecovery.ts`, `src/core/DeviceLimitSessionMover.ts` (evidence, `deferred` <!-- tracked: CMT-2117 --> mapping, log wording), `src/core/SwapContinuityStore.ts` (new), `src/core/devGatedFeatures.ts`, `src/monitoring/guardManifest.ts`, `src/data/feature-ladders.json` (gate `dryRunDefault`; tracking plan notes the soak restart), `src/commands/server.ts` (save callers, gate install, never-silent evidence, refreshFn wrapper, default flip), `src/server/routes.ts` (swap route class and `continuity`; new read route), `src/data/awareness/account-move-continuity.md`, `src/core/PostUpdateMigrator.ts`, tests. No SessionManager code.

## Tests (run in a Studio Turns booked lane on the Mini or M5; none on the Laptop)
- **Regression on the real save and respawn wiring (Echo Bugs owner, de942533 and 4346590b), written to fail on current main:** through the server's actual `beforeSessionKill` save and `spawnSessionForTopic` read, on both a plain (non-move) kill and a move: (a) a Codex session whose rollout exists ONLY in its pool home: its thread id is saved tagged `codex-cli` with its account, selected at respawn, and the respawn args carry `codex resume <id>`; (b) a cross-framework write (a Claude id on a Codex topic, and the reverse) and a mid-switch write are refused and never selected; an untagged save does not re-tag a Codex entry; (c) an absent id is not saved and cannot yield `pending` or `resumed`. Plus a Slack Codex case through `saveChannelResume` / `getChannelResume`; an orchestrator Codex profile change on a pool-home topic that reads the same id, including one a second after a resume respawn; on a Codex topic, a fresh switch whose kill fails and a breaker revert each leave the `codex-cli` slot unparked and resumable; a Claude-port read never returns a `codex-cli` id; and a Claude and a Codex id on one topic both survive a switch away and back; a team-access change on a Codex topic leaves no resumable id in any slot, also after a restart (the import does not refill it); a Codex id that fails to resume is cleared (event path) or parked on the next spawn (strict path), and that spawn starts fresh; a team-access change racing a move's proof leaves no id saved. On current main, (a) fails at the save.
- Unit: home choice (recorded account, then `CODEX_HOME || ~/.codex`; no multi-home scan; a v7 id lookup into a large target home makes zero async enumerations); slot storage (version-1 file read; version-2 file keeps legacy Claude fields; untagged save touches only the Claude slot); orchestrator ports on slots; Codex id at kill (live id first, fence only when absent, fence never overwrites a different id); the import (only into an empty slot, skips and reports others, runs only at the version-2 conversion and never again); §2 order (`beforeKill` to kill synchronous; no rate budget on refusal); nothing stopped on any `placement-failed:*`; the proof bound and no second copy while one runs; Codex placement by size first (`present` costs two stats; a copy taken while the source grew is replaced after the stop even when its mtime is newer; a byte-prefix target is replaced in place with no set-aside copy across three refused attempts; a target changed before the rename is not overwritten; a diverging target is set aside); Antigravity proof (principal mismatch, unreadable principal, `not-found`, an id held only in the run log) with no `TopicResumeMap` write; an Antigravity post-stop copy failure reports `fresh`; same-account recovery unchanged; source-cannot-serve: each table row's predicate holding and not holding at the stop; a device-limit account with a successful usage read still proceeds while benched; a never-silent engine-login verdict with probe `ok` passes nothing; a throttle passes nothing; the route and the monitor proceed only on a positive wall reading under 30 minutes old and refuse on a stale or below-limit one; an uncorroborated never-silent verdict advances to the tell rung on the same tick and never reaches the stranded counter; the swap route ignores evidence in the body and computes the wall server-side; a degradation move refuses; no evidence refuses or waits; the notice on the third consecutive wait with retries hours apart; the counter removed at session end; re-probe skipped where the gate is off, for reactive callers with evidence, and for recovery; bookkeeping: operator and legacy-proactive swaps write no reactive rows; a targeted wall escalation records exactly one execution; no refusal or wait from this spec reaches `swap-ledger.jsonl` and the three ladder metrics read the same before and after; `outcome: 'deferred'` <!-- tracked: CMT-2117 --> does not trip the rescue's breaker or gave-up notice; legacy-path `placement-failed:*` sets `lastSwapAt`; braked-path `placement-failed:*` sets the failure backoff and writes no ledger row; legacy boolean → `unknown`; only `resumed` yields `swapped-and-resumed`, the others keep `swapped: true`, and the four caller logs read the continuity state; the Slack branch carries `continuity`; Codex busy signal (open task, open tool call, completed turn, aborted turn with an unmatched call reads idle, no `task_started` anywhere in the file, unparseable tail, unchanged file not re-read; an appended file read only from the kept offset; a replaced file read afresh; a partial last line not consumed); `SwapContinuityStore` (mode 0600; `confirmable: false` rows raise nothing; eviction order and `evictedPending`; 30-day aging; one summary per check with a confirmer); each fixed limit at its boundary.
- Wiring: `continuity` survives the `server.ts` refreshFn wrapper; the per-framework write gate is installed; every `save` caller passes framework and account; each reactive caller passes its evidence.
- Integration: POST /subscription-pool/swap is classed interactive, returns `continuity`, and refuses `busy-at-stop` on a busy fixture where the gate is enabled; GET /subscription-pool/swap-continuity is not captured by `/subscription-pool/:id`, returns rows with account ids and no paths, reads a confirmable pending row with an inbound message over an hour old and no confirmation as `unconfirmed`, and leaves a quiet 24-hour-old pending row `pending`.
- E2E: on the production init path both routes answer 200 (not 503), and a swap of a fixture Codex session in a non-default home leaves the source running when resumability cannot be proved.
- Live user-channel proof: on a throwaway test agent with demo Telegram and Slack channels, a user-role session holds a conversation; the agent moves it between two of the test agent's pool accounts (Claude and Codex); the user-role session asks about something said only before the move. Pass = the answer shows the prior context and the result reads `pending` (or `resumed` once the confirmation exists). Booked through Studio Turns; never the live operator channel.

## Frontloaded Decisions
- One carrier per platform and framework: Telegram Claude/Codex → `TopicResumeMap`, one slot per framework; Slack → channel resume store; Antigravity → its own store. The orchestrator's ports act on the slots; at a kill it records the live id first. `CodexResumeMap` entries are imported once at boot into empty Codex slots and the map is no longer used.
- Every resume save passes framework and account; an untagged save writes only the Claude slot; untyped reads return only the Claude slot.
- Existence checks: the recorded account's home, then `CODEX_HOME || ~/.codex`; no multi-home scan; v7 ids hint-only.
- `remove(topic)` clears every slot; `remove(topic, framework)` one; failed Codex resumes are cleared; the `CodexResumeMap` import runs once, at the version-2 conversion.
- Order: gate → rate check → proof → placement (bounded 10 s + 1 s per 50 MB per pass) → busy re-probe (gate live only) → `beforeKill` → `recordRefresh` → kill.
- Codex placement: the session's own home as the only source; freshness by size first, content only when the target is smaller; a byte-prefix target is replaced in place (partial file, re-stat, rename).
- Antigravity: proof checks owner principal, placeability and target writability; a post-stop copy failure is reported `fresh` with the existing notice; no source restart.
- Source-cannot-serve evidence by condition (usage wall, login expired, device limit, login loss; never-silent only when corroborated; not a throttle, not degradation), with a predicate re-checked at the stop and never taken from a request body; with it any caller proceeds with disclosure; without it interactive and proactive refuse and reactive defers, with a stranded notice on the third consecutive wait.
- Bookkeeping: reactive rows only for an untargeted `reactive-swap`; this spec's refusals and waits stay out of the swap ledger and are counted in `SwapContinuityStore`; `outcome: 'deferred'` <!-- tracked: CMT-2117 --> is a wait for every caller; legacy-path execution failures set `lastSwapAt`; the gate's soak window restarts from this release.
- Never-silent wait: the swap rung does not apply (same-tick move to tell, ask or fallback), not a refused swap, never counted toward the stranded notice. Braked-pipeline refusals: backoff-only, no ledger row.
- Positive wall reading for callers without a detector: provider-measured, binding window at or above 100%, fetched within 30 minutes, reset in the future.
- Legacy boolean success: `unknown`. Every non-failure swap keeps `swapped: true`; logs name the continuity state.
- Continuity rows: `SwapContinuityStore`, 500 rows, mode 0600, account ids only, digest stored (Claude, Codex), separate from the swap ledger, excluded from backups; `confirmable: false` until a confirmer registers; read route registered before `/:id`; `unconfirmed` once a new inbound turn went unconfirmed for an hour; an hourly summary attention item only with a confirmer.
- Gate: `dryRun` default false where enabled; registry texts rewritten; fleet by its existing ladder; the loss protection does not depend on the gate.
- Codex busy signal: turn events back to the last `task_started` (read backwards in full once, then incrementally from the kept offset), closed by `task_complete` or `turn_aborted` (matching `turn_id` when both carry one); no time threshold.
- No inbound hold: the residual window between the re-probe and the kill is disclosed; no automatic re-send is claimed.
- First-turn confirmation follow-through: CMT-2119 <!-- tracked: CMT-2119 -->.

Tracked commitments (frozen excerpts; ledger `docs/specs/carriers/account-move-continuity-repair.json`):

> **CMT-2117** — "Fix the account swap so it uses Codex placement across all Codex homes, refuses before stopping the source when the conversation cannot be placed, never reports success after a fresh start, and makes the busy-turn gate real."
>
> **CMT-2119** — "Account moves report resumed only after the first-turn confirmation calls confirmContinuity in production."

## Related work

```related-work-json
{
  "observedAt": "2026-12-06T10:48:23Z",
  "paths": [
    "src/core/TopicResumeMap.ts",
    "src/core/SessionRefresh.ts",
    "src/core/SwapWorkGate.ts",
    "src/core/QuotaAwareScheduler.ts",
    "src/core/codexResumeRollout.ts",
    "src/core/ProactiveSwapMonitor.ts",
    "src/core/UsageWallRescue.ts",
    "src/core/CodexResumeMap.ts",
    "src/core/SwapLedger.ts",
    "src/core/InteractiveLoginExpiredRecovery.ts",
    "src/core/DeviceLimitSessionMover.ts",
    "src/monitoring/neverSilent/"
  ],
  "keywords": [
    "account swap",
    "resume",
    "continuity",
    "codex resume",
    "swap continuity",
    "placement"
  ],
  "semanticScope": "Account moves that stop a conversation and restart it on another subscription account: resume id storage, pre-stop proof, busy-turn gate, honest continuity result.",
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Laptop agent server listed 2 projects; neither concerns account moves or resume.",
      "locator": "repo:.instar/state",
      "matches": [],
      "matchCount": 0
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs at upstream main 08fc2c7c60 searched for swap, resume, continuity, refresh and placement; three approved specs own the code this change extends.",
      "locator": "repo:docs/specs",
      "matches": [
        {
          "ref": "repo:docs/specs/resume-follows-account.md",
          "decision": "extend",
          "reason": "Owns spawn-path placement (placeResumeTranscript, placeCodexResumeRollout); this spec reuses it before the stop and changes only Codex freshness to size-first."
        },
        {
          "ref": "repo:docs/specs/swap-continuity-antithrash.md",
          "decision": "extend",
          "reason": "Owns SwapWorkGate, the anti-thrash brakes and the gate's ladder; this spec flips the gate's dryRun default where enabled, keeps the ladder, and adds a backoff-only call."
        },
        {
          "ref": "repo:docs/specs/CODEX-RESUME-JSONL-EXISTS-SPEC.md",
          "decision": "extend",
          "reason": "Added the Codex branch of jsonlExists with no home; this spec makes it check the recorded account's home."
        }
      ],
      "matchCount": 3
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open (200 newest) filtered by the paths above: 7 hits; 5 touch only never-silent store/notice code this spec does not change in those functions.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4118",
          "decision": "extend",
          "reason": "Claude-only predecessor: refuses a proactive swap whose transcript cannot be placed and stops claiming preservation on a legacy result. This spec generalises both (all frameworks, interactive callers, continuity states). #4118 is superseded when this PR merges; its brief re-delivery is set aside because the Echo Bugs owner keeps the prepared bootstrap."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3877",
          "decision": "set-aside",
          "reason": "Token Pacing's dark explicit account pin for Codex refresh touches SessionRefresh and SwapWorkGate; a different feature. Merge order coordinated with Token Pacing, which already receives this work's branch and PR."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4212",
          "decision": "set-aside",
          "reason": "Never-silent custody for confined member conversations; does not touch the swap rung this spec changes."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4184",
          "decision": "set-aside",
          "reason": "Never-silent notice retry; does not touch the swap rung."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4138",
          "decision": "set-aside",
          "reason": "Spawn-cap holder certification touching never-silent policy inputs; rebase-only overlap with the new skip-swap input."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4188",
          "decision": "set-aside",
          "reason": "Slow synchronous work recording in the never-silent watcher; unrelated behaviour."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4305",
          "decision": "set-aside",
          "reason": "Batch verification of eight changes touching NeverSilentStore only; unrelated."
        }
      ],
      "matchCount": 7
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged, last 72 hours (143 PRs), filtered by the paths above: 4 hits, read against main 08fc2c7c60 which already includes them.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4209",
          "decision": "reuse",
          "reason": "Antigravity framework (AgyTopicSessions, settleAgyMove) is the carrier this spec's Antigravity proof and confirmation read."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4217",
          "decision": "set-aside",
          "reason": "Never-silent rejected-answer notices; unrelated to the swap rung."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4311",
          "decision": "set-aside",
          "reason": "Verification batch touching NeverSilentStore; unrelated."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3934",
          "decision": "set-aside",
          "reason": "Credential-capacity holds counted as never-silent incidents; unrelated."
        }
      ],
      "matchCount": 4
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Agent project registry (GET /projects) holds 2 projects, none for account moves; the work is tracked as a commitment instead.",
      "locator": "repo:.instar/state",
      "matches": [],
      "matchCount": 0
    }
  }
}
```

## Open questions
*(none)*
