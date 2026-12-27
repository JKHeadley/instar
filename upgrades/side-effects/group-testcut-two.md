# Side-Effects Review — Tests Of Copied Code Run The Real Code

**Version / slug:** `group-testcut-two`
**Change class:** no-behaviour-change — only test files change: tests that ran on a copy of the code, repeated another test or waited for real seconds, counted on 26 December 2026

## What this change holds

Harm. Nineteen test files had copied a piece of the program into themselves and tested the copy, or tested nothing of ours at all. They stay green whatever happens to the real code. Other cases repeat a check made elsewhere.
Smallest change. The copies are replaced by calls of the real code, with stand-ins only at the edges (terminal, network, clock). Repeated cases go. 310 case titles go, 39 come in (a case with a list of inputs counts once). A table in the review file names what still covers each removed case.
Left out. No test that alone guards data, money, access or messages goes. Tests that were suspected and turned out to be needed stay as they were.

## Decision points

None. Tests decide nothing in the running program.

## Over-block and under-block

Named and accepted: the order "agent identity before the history" in a new session was only ever tested on a copy and has no real case now, because the program offers no way in for a test.

## Failure modes

A removed case could have been the only one for a fault nobody thought of. Every removed case was therefore compared with its cover by a second reader, and each group is one commit that can be taken back alone.

## What still covers each removed case

"In place" means: the same file now runs the real code, or one case holds the assertions of several.

| test file | cases out / in | what still covers it |
|---|---|---|
| unit/dashboard-secretsTab.test.ts | 1 / 0 | "fetches /secrets/pending" |
| unit/dashboard-tab-url-state.test.ts | 3 / 0 | "commitments: updateUrlState → handleDeepLink returns to commitments"; "blockers: updateUrlState → handleDeepLink returns to blockers"; "subscriptions: updateUrlState → handleDeepLink returns to subscriptions" |
| unit/doorway-scan-job-template.test.ts | 1 / 0 | "ships OFF by default (dark — a scheduled session-spawner is a deliberate opt-in)" |
| unit/init-iterativeConvergingAuditSkill.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/init-rollbackFromArtifactSkill.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/init-subscriptionSigninSkill.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/init-verifyClaimSkill.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/interactive-session-cap.test.ts | 2 / 0 | tests/unit/session-manager-behavioral.test.ts: "blocks interactive session when absolute limit is reached"; tests/unit/session-resume.test.ts: "places --resume after --dangerously-skip-permissions"; tests/unit/session-manager-confined-spawn.test.ts: "an ordinary spawn is unchanged (bypass permissions, project dir, the agent token)" |
| unit/lint-awareness-entry-registry.test.ts | 1 / 0 | tests/unit/lint-chain-completeness.test.ts: "every required lint is present in the chain" |
| unit/llm-decision-grading-job-template.test.ts | 1 / 0 | "ships ON by default so registered outcome evidence cannot remain permanently ungraded" |
| unit/mesh-coherence-wiring.test.ts | 1 / 0 | "the recheck runs in the named peerPresenceTick callback, dev-gated on the NESTED ?.enabled"; "reads both tuning knobs (warmupGraceMs + emitCap) — not dead config" |
| unit/org-init.test.ts | 2 / 0 | "creates ORG-INTENT.md with correct template" |
| unit/resource-sampler-wiring.test.ts | 3 / 0 | tests/e2e/resources-summary-lifecycle.test.ts: "GET /resources/summary is alive (200, not 503) with a real summary shape"; tests/e2e/resources-summary-lifecycle.test.ts: "GET /resources/samples is alive (200) and paginated"; tests/unit/ResourceSampler.test.ts: "computes an aggregate = server + all sampled sessions"; tests/unit/ResourceSampler.test.ts: "samples session PIDs via the injected pid sampler and records per-session rows" |
| unit/scheduler-queue-edge.test.ts | 10 / 0 | tests/unit/job-scheduler-edge.test.ts: "builds prompt for "skill" type with args"; tests/unit/job-scheduler-edge.test.ts: "builds prompt for "prompt" type job"; tests/unit/job-scheduler-edge.test.ts: "runs a "script" type job directly WITHOUT spawning a model session"; tests/unit/JobScheduler.test.ts: "does not dequeue duplicates"; tests/unit/job-scheduler-edge.test.ts: "sorts queued jobs by priority (critical first)"; tests/unit/job-scheduler-edge.test.ts: "re-adds job to queue when quota check fails during processQueue"; tests/unit/JobScheduler.test.ts: "keeps simultaneous %s timers when the first admission reloads an unrelated edit"; tests/unit/job-scheduler-edge.test.ts: "triggers a never-run job that has genuinely outlived its interval"; tests/unit/job-scheduler-edge.test.ts: "tracks multiple consecutive failures"; tests/unit/JobScheduler.test.ts: "skips when paused"; tests/unit/JobScheduler.test.ts: "resume processes pending queue" |
| unit/session-async-monitor.test.ts | 2 / 0 | tests/unit/session-manager-is-session-alive-async-tristate.test.ts: "returns INDETERMINATE on a timed-out has-session — the line-2576 regression guard (NOT false)"; tests/unit/session-manager-is-session-alive-async-tristate.test.ts: "monitorTick marks a session completed when isSessionAliveAsync returns false" |
| unit/session-error-nudge.test.ts | 6 / 0 | tests/integration/idle-error-classifier-production-wiring.test.ts: "exports exactly the 11 documented patterns"; tests/integration/idle-error-classifier-production-wiring.test.ts: "captures the wider 45-row window (RATE_LIMIT_SETTLED_CAPTURE_LINES) for the idle-error scan"; "arms the per-episode nudge guard before nudging and sets it after"; "re-arms the nudge on recovery (NOT once-per-session-forever) so a long run survives repeated transient errors"; tests/unit/session-reap-detect.test.ts: "only kills when both idle prompt AND no active processes" |
| unit/session-reap-detect.test.ts | 7 / 0 | tests/unit/session-manager-behavioral.test.ts: "reaps sessions whose tmux process has died"; tests/unit/session-manager-behavioral.test.ts: "emits sessionComplete when session tmux process dies"; tests/unit/session-manager-behavioral.test.ts: "throws when max sessions reached"; tests/unit/session-manager-behavioral.test.ts: "reuses existing session if tmux session exists"; "waitForClaudeReady recognizes Claude and Codex interactive prompt characters" |
| unit/setup-wizard-completeness.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/stale-version-prevention.test.ts | 9 / 0 | "health endpoint does NOT read version from config directly"; "server.ts initializes ProcessIntegrity BEFORE it starts the AutoUpdater"; tests/unit/ProcessIntegrity.test.ts: "runningVersion NEVER changes even if disk version changes"; tests/unit/StaleProcessGuard.test.ts: "detects drift when current value differs"; tests/unit/ForegroundRestartWatcher.test.ts: "STILL acts on expired flags — stale process is worse than late restart" |
| unit/telegram-log-rotation.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/telegram-message-injection.test.ts | 3 / 0 | tests/unit/session-telegram-inject.test.ts: "writes long messages under the project-local Telegram inbound directory"; tests/integration/redelivery-marker-injection.test.ts: "names the topic in the unmarked `[telegram:N "name"] [Long message saved to …]` reference line" |
| unit/watchdog-set-e-capture.test.ts | 1 / 0 | "has no capture followed by a bare $? on the next line" |
| unit/whatsapp-setup-issues.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/ws22-learnings-wiring.test.ts | 4 / 0 | tests/unit/LearningsReplicatedStore.test.ts: "learning-record is in JOURNAL_KINDS (the static half)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} OMITS enabled in ConfigDefaults so the gate decides (no baked-in false)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} is registered in DEV_GATED_FEATURES (not DARK_GATE_EXCLUSIONS)"; tests/unit/evolution-manager-learning-replication.test.ts: "emit-on-write: an injected emitter receives a put for the persisted learning" |
| unit/ws23-relationships-wiring.test.ts | 3 / 0 | tests/unit/RelationshipsReplicatedStore.test.ts: "relationship-record is in JOURNAL_KINDS (the static half)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} OMITS enabled in ConfigDefaults so the gate decides (no baked-in false)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} is registered in DEV_GATED_FEATURES (not DARK_GATE_EXCLUSIONS)" |
| unit/ws24-knowledge-wiring.test.ts | 4 / 0 | tests/unit/KnowledgeReplicatedStore.test.ts: "knowledge-record is in JOURNAL_KINDS (the static half)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} OMITS enabled in ConfigDefaults so the gate decides (no baked-in false)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} is registered in DEV_GATED_FEATURES (not DARK_GATE_EXCLUSIONS)"; tests/unit/knowledge-manager-replication.test.ts: "emit-on-ingest: an injected emitter receives a put for the ingested source" |
| unit/ws25-evolution-actions-wiring.test.ts | 4 / 0 | tests/unit/EvolutionActionsReplicatedStore.test.ts: "evolution-action-record is in JOURNAL_KINDS (the static half)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} OMITS enabled in ConfigDefaults so the gate decides (no baked-in false)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} is registered in DEV_GATED_FEATURES (not DARK_GATE_EXCLUSIONS)"; tests/unit/evolution-manager-action-replication.test.ts: "emit-on-add: an injected emitter receives a put for the added action" |
| unit/ws26-user-topicop-wiring.test.ts | 3 / 0 | tests/unit/UserRegistryReplicatedStore.test.ts: "user-record is in JOURNAL_KINDS (the static half)"; tests/unit/TopicOperatorReplicatedStore.test.ts: "topic-operator-record is in JOURNAL_KINDS (the static half)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} OMITS enabled in ConfigDefaults so the gate decides (no baked-in false)"; tests/unit/state-sync-stores-dark-gate.test.ts: "${store} is registered in DEV_GATED_FEATURES (not DARK_GATE_EXCLUSIONS)" |
| unit/ws52-account-follow-me-wiring.test.ts | 1 / 0 | tests/unit/subscription-account-meta-store.test.ts: "the registration is coupled to JOURNAL_KINDS (no kind without its validator)" |
| e2e/presence-proxy.test.ts | 2 / 1 | In place. Two stalled Tier 3 cases joined into one run; all assertions of both stay. Also: "describes a stall without asking the user to unstick it, and getState exposes tier3FiredAt for StallTriageNurse coordination" |
| integration/duplicate-build-guard-gates.test.ts | 1 / 0 | "an overlap verdict lands in warnings[] (⚠️) with exit 0 — NEVER errors[]" |
| integration/graph-source-loss-sender-session.test.ts | 1 / 0 | "cold rebinds a Source-only held original through the actual accepted LOSS ACT without minting an original ACK"; tests/integration/graph-source-sender-transfer-consumer.test.ts: "consumes an actual held sender stage into Source-backed transfer without history body arrays or duplicate parts" |
| integration/imessage-review-blockers.test.ts | 3 / 0 | No cover, and none was lost: the three cases about session names worked the name out themselves and ran no code of ours, so they could never turn red |
| unit/JobScheduler.test.ts | 1 / 0 | "triggers a known job" |
| unit/UpdateChecker.test.ts | 1 / 0 | "returns saved state after a check" |
| unit/autonomous-stop-hook-completion-discipline.test.ts | 1 / 0 | "a nonce-valid marker classified EXTERNAL → exit + JSONL row + attention item" |
| unit/autonomous-stop-hook-idle-backoff.test.ts | 1 / 0 | "quick consecutive stops raise the counter (0 → 1 → 2) without sleeping" |
| unit/autonomous-stop-hook-realcheck.test.ts | 1 / 0 | "judge MET + verify FAIL → block + reason carries the clamped, DATA-labeled output"; "round-trip: a met-inducing echo in the NEXT turn does not grant exit while the real check fails"; "a real command exiting 1 → block + its output captured" |
| unit/branch-manager.test.ts | 8 / 0 | "default file threshold is 2"; "default line threshold is 10"; "one count at or over its threshold is enough when the other is given and below"; "respects custom fileCountThreshold from config"; "respects custom lineCountThreshold from config"; "updates timestamp" |
| unit/localVerify/stackedStart.test.ts | 2 / 0 | "never attaches to an ordinary dependent entry that is already queued, and leaves it ordinary"; "never reuses an ordinary record or cached result: a stacked request runs fresh on the pinned base"; "keeps the changed parent pin after the stack ends" |
| unit/localVerify/stalePreviewStacked.test.ts | 1 / 0 | "a dependent head first seen by the stack proof's re-read is observed there, still fails the proof and keeps that time at a later observation" |
| unit/refresh-jobs.test.ts | 1 / 0 | "running refresh twice produces same result" |
| unit/release-cut-diff.test.ts | 1 / 0 | "ACCEPTS a real release cut (package.json + lock version bump, fragment → versioned guide)" |
| unit/resume-queue-drainer.test.ts | 1 / 0 | "does not resume until requiredCalmTicks consecutive normal ticks" |
| unit/serendipity-capture.test.ts | 3 / 1 | In place. Two repeated cases removed; three rate-limit cases joined into one run of seven captures, all assertions kept. Also: "creates a JSON file with correct schema"; "allows up to maxPerSession findings, blocks the next one, and counts per session, not globally" |
| unit/standards-coverage-ratchet.test.ts | 1 / 0 | "does not turn an old last-audited timestamp into a permanently-red expiry gate" |
| e2e/compaction-telegram-context.test.ts | 8 / 0 | "canonical compaction injects awareness and preserves raw topic history"; "generated compaction injects awareness and preserves raw topic history" |
| e2e/delivery-reliability-server-pairing.test.ts | 1 / 0 | In place. File deleted: its only case is expect(true).toBe(true), staged once to satisfy the commit gate. |
| e2e/launchd-crash-loop-prevention.test.ts | 21 / 5 | In place. The two pasted old boot wrapper scripts are replaced by the ones installBootWrapper really writes; the same 5 cases run against each; cases that only tested xattr, node or the operating system are gone. Also: tests/unit/UpdateChecker-event-loop.test.ts: "still refuses a candidate whose code does not parse"; tests/unit/UpdateChecker-event-loop.test.ts: "accepts a working candidate and lets timers run during its checks" |
| integration/stop-gate-autonomous-topic-resolution.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/SlackWorkspaceMode.test.ts | 20 / 7 | In place. The four copied helpers are gone; the real SlackAdapter is built for the defaults and gets real message events for mention filtering and stripping; repeats folded. |
| unit/WebSocketManager.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/cli-add-commands.test.ts | 16 / 1 | In place. 16 cases on retyped logic replaced by 1 that runs dist/cli.js four times on one config; the source check on JSON.parse stays. |
| unit/context-no-truncation.test.ts | 13 / 4 | In place. The copied bootstrap builder is gone; the real spawnSessionForTopic builds the prompt and the test reads what the session would read. |
| unit/core/WorktreeManager-clone-default.test.ts | 2 / 2 | In place. The copied decision is replaced by the real private method; the two cases that only ran plain git now create a workspace through the real WorktreeManager on each path. |
| unit/cors-middleware.test.ts | 4 / 0 | tests/unit/middleware-behavioral.test.ts: "sets Access-Control-Allow-Origin for localhost origin"; tests/unit/middleware-behavioral.test.ts: "does NOT set Access-Control-Allow-Origin for external origins"; tests/unit/middleware-behavioral.test.ts: "responds 204 to OPTIONS preflight from localhost" |
| unit/external-operation-gate-hook.test.ts | 16 / 3 | In place. The copied classifier is gone; the hook text PostUpdateMigrator installs is run in-process with a stand-in process and server, and its request to the server is checked. |
| unit/imessage-session-injection.test.ts | 9 / 3 | In place. All cases computed tag, hash and tracker themselves; now the real injectIMessageMessage and clearIMessageInjectionTracker run, only the tmux typing is captured. |
| unit/server-down-notification-rate-limit.test.ts | 2 / 1 | In place. The copied rate limiter class is replaced by the real TelegramLifeline, driven by its supervisor's serverDown/serverUp events, with a real restart reading the saved state file. |
| unit/session-name-sanitize.test.ts | 12 / 1 | In place. 12 cases (11 on a copy, 1 text check) replaced by one table of 8 names through the real plannedTmuxSessionName(). Also: tests/unit/security.test.ts: "source file sanitizes session names" |
| unit/session-timeout.test.ts | 3 / 0 | tests/unit/session-manager-behavioral.test.ts: "includes maxDurationMinutes when provided"; tests/unit/session-manager-terminate.test.ts: "age gate: quoted "esc to interrupt" left on an idle pane does not keep it alive ⇒ age-killed"; tests/unit/session-timeout-activity-aware.test.ts: "still references the wall-clock timeout (the kill path itself is preserved)" |
| unit/supervisor-health-check.test.ts | 6 / 0 | tests/unit/ServerSupervisor-sleep-wake.test.ts: "keeps legacy ordinary and wake limits for undefined (5 misses wait, the 6th restarts; wake restarts at 2)"; tests/unit/ServerSupervisor-sleep-wake.test.ts: "takes the dead-session recovery path without waiting for misses"; tests/unit/supervisor-cpu-starvation-defer.test.ts: "restarts IMMEDIATELY when the process is dead, regardless of load" |
| unit/telegram-autospawn-history.test.ts | 9 / 2 | In place. 9 cases on a copy replaced by 2 through the real POST /internal/telegram-forward; file kept in place because a spec names it. |
| unit/telegram-unanswered-detection.test.ts | 10 / 1 | In place. The TypeScript copy of the hooks' Python is gone; the two hooks PostUpdateMigrator really installs are run with a stand-in curl on 5 conversations each; repeats folded. |
| unit/telemetry-worker-validation.test.ts | 56 / 7 | In place. The copied validation functions and constants-only cases are gone; every case now drives the fetch handler of scripts/telemetry-worker/worker.js against an in-memory KV; repeats folded into tables. |

## Cases that came in with the repair of a real bug

Looked up case by case: the commit that first brought each removed case, and whether it names a repair. A case written for a real bug goes only if another test turns red for the same bug. Where that was not shown, the case is back in its file, word for word.

**Not dropped but moved: every check stands, with the same input, inside another case.**

- e2e/presence-proxy.test.ts: "describes a stall without asking the user to unstick it" -> joined case 'describes a stall ..., and getState exposes tier3FiredAt...'
- e2e/presence-proxy.test.ts: "getState exposes tier3FiredAt for StallTriageNurse coordination" -> joined case 'describes a stall ..., and getState exposes tier3FiredAt...'
- unit/JobScheduler.test.ts: "runs all jobs when no machine identity is set" -> in 'triggers a known job' (same steps)
- unit/localVerify/stackedStart.test.ts: "a parent push keeps the original child blocked" -> in 'keeps the changed parent pin after the stack ends' (same steps; only the pushed sha literal differs)
- unit/release-cut-diff.test.ts: "a release cut passes ONLY via the exemption: its fragment deletion no longer counts as a fragment" -> in 'ACCEPTS a real release cut ...'
- unit/serendipity-capture.test.ts: "allows up to maxPerSession findings" -> joined 'allows up to maxPerSession findings, blocks the next one, and counts per session'
- unit/serendipity-capture.test.ts: "blocks findings beyond maxPerSession" -> joined 'allows up to maxPerSession findings, blocks the next one, and counts per session'
- unit/serendipity-capture.test.ts: "counts per session, not globally" -> joined 'allows up to maxPerSession findings, blocks the next one, and counts per session'

**Could never turn red, whatever happens to our code:**

- unit/watchdog-set-e-capture.test.ts: "under set -e the // form survives a failing command and the bare form does not". runs only inline bash strings; no project file can change its result. It runs only shell text written in the case, so `expect(run('rc=0\nx=$(f) // rc=$?')).toContain('after rc=2')` and `expect(run('x=$(f)\nrc=$?')).not.toContain('after')` depend on the machine's bash alone: no repo change can turn them red (a missing or non-POSIX bash could).
- integration/imessage-review-blockers.test.ts: "two phone numbers with same last 6 digits produce different session names". hashes local literals with node's crypto only. Both sides come from node's `crypto.createHash('sha1')` on literals written in the case; no product code is loaded, so `expect(name1).not.toBe(name2)` compares hashes of two fixed different numbers and cannot change with the repo.
- integration/imessage-review-blockers.test.ts: "session names are deterministic for the same sender". hashes local literals with node's crypto only. Both sides come from node's `crypto.createHash('sha1')` on literals written in the case; no product code is loaded, so `expect(hash1).toBe(hash2)` hashes the same literal twice and is always equal.
- integration/imessage-review-blockers.test.ts: "email senders also produce unique names". hashes local literals with node's crypto only. Both sides come from node's `crypto.createHash('sha1')` on literals written in the case; no product code is loaded, so ``expect(`im-${hash1}`).not.toBe(`im-${hash2}`)`` compares hashes of two fixed different addresses and cannot change with the repo.

**Tests of copied code:** in one run the faults were put back into the program, one for each file. All eleven files turned red, 27 cases (small Mac, 27 December 2026, receipt scr-jtccopiesR2-ed20d5cc). The old tests worked on their own copy of the code, so none of these faults could reach them (found by reading, not by a run).

| fault put back | what turned red |
|---|---|
| the history is left out of a new Telegram session | telegram-autospawn-history, 1 case |
| the history is cut after 4,000 characters | context-no-truncation, 2 |
| "server down" is reported again at every flap | server-down-notification-rate-limit, 3 |
| only the newest unanswered message is known | telegram-unanswered-detection, 6 |
| other web pages may read the answers of the server | middleware-behavioral, 3 |
| the server is restarted as quickly after sleep as before | ServerSupervisor-sleep-wake, 3 |
| Slack messages that do not mention the agent are answered | SlackWorkspaceMode, 2 |
| brackets stay in the name of an iMessage sender | imessage-session-injection, 1 |
| counting messages with a wrong time are accepted | telemetry-worker-validation, 2 |
| after a memory cut the unanswered messages are lost | compaction-telegram-context, 2 |
| the start program no longer waits longer after each crash | launchd-crash-loop-prevention, 2 |

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, only tests change and no action is added.

## Signal vs authority

Unchanged. No check and no permission of the program changes; only tests.

## Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** open and landed changes that remove tests, and the reader notes of the second lane.
- **Found:** earlier single removals of copied tests; an earlier cut had once taken sign-in tests out by mistake, so each cover is named here.
- **Differs:** the covers are listed case by case.

## Constitutional review

One run on 27 December 2026, 113 standards, four possible findings, each answered:

- **Twelve cases on session names seemed to be covered only by a look at the source text.** The table was wrong, not the test: the same file now cleans eight names with the real code. The counter had overlooked lists of cases written over several lines. It is repaired, and all rows were counted again.
- **No case for "identity before the history".** True, and named above. The old cases tested a copy of the code, so nothing that worked is lost. A case of the real start of a session would need a way into the program that does not exist; this change touches tests only.
- **The WhatsApp row said "no case removed" and "five cases removed".** Right: the note was older than the commit, those cases had been put back. The count from the commit was correct, and rows without a removed case no longer repeat such notes.
- **The limit of findings per session has no measured reason.** The limit is a rule of the program and older than this change. The test only holds it as it is.

## Second-pass review

**simplestRobustRoute** Outcome: each fault is caught once, by a test of the real code. Failure prevented: a green copy beside broken code, and minutes of every landing spent on repetition. Simpler route: deleting without naming covers would be shorter and unsafe. Guard: the named covers stay in the full run.

**Reviewer:** Readers who had not written the changes read every changed file against its old version. Repeated cases (S1670 and S1671): PASS on f53900a1 and 6b63842c, one case restored. Tests of copied code (S1672): three small repairs named and made, a fourth found in the second reading and made; PASS on 10172ebb. All on 27 December 2026.

A second reader and the builder then compared, file by file, the number of removed cases with the number of named covers. Two cases had no cover and are back, word for word: one of the follow-me test, one of the secrets page (5e9a6005). For two more files the table was corrected. Nothing else changed after the first reading.
