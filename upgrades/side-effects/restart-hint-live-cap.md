**Change class:** correction — corrects: observed: an in-session restart refusal handed out a restart command that cancelled a running main check, a session cap change needed a restart, and two starts gave one topic two sessions — surface: in-session restart refusal, PATCH /config, session start

# Side-Effects Review — restart refusal text, live session cap, one session per topic

**Version / slug:** `restart-hint-live-cap`
**Date:** `2026-12-11`
**Author:** `Echo (builder session)`
**Second-pass reviewer:** Echo Bugs session, non-author (see the last section)

## Summary of the change

Part A. `shouldRejectServerLifecycleFromSession` (`src/core/SessionServerGuard.ts`) no longer builds a `launchctl kickstart` command. The decision carries `verifyRun` (`in-flight` / `idle` / `unknown`) and `next`, a plain sentence: the run state, then "Ask the test-line owner for a gap before any restart of this server, and wait for their answer." `readLocalVerifyRunState(stateDir)` makes one read of `<stateDir>/state/local-verify/inflight.json` (the record `LocalVerifyService` writes before a run and removes when it is recorded). On an agent with no local test line (no `state/local-verify` folder), the decision carries no `verifyRun` and `next` reads "Ask your operator for a restart; they can use /restart in the chat." The `supervisorHint`, `uid` and `projectName` fields are gone; the one caller (`rejectIfInsideSession` in `src/cli.ts`) prints `next`.

Part B. `PATCH /config` (`src/server/routes.ts`) validates `sessions.maxSessions` (a whole number from 1 to 200, else 400 before any write), and after the config write calls the new `SessionManager.setMaxSessions(n)`. The response adds `appliedLive: ['sessions.maxSessions']`. `SessionManager.getMaxSessions()` reads the cap in force. The range and the check live in `src/core/configuredMaxSessions.ts`.

Part C. `SessionManager.liveSessionForTopic(topicId, except?)` returns the live session whose record carries that topic id, under any name. It is used by: `POST /sessions/spawn` (409 `topic-has-live-session` naming the session), the dashboard start thunk `createSpawnForTopic` (`src/core/dashboardTopicProfile.ts`, existing `topic-has-session` refusal, wired in `src/commands/server.ts`), and, through `SessionManager.routeTargetForTopic`, the two inbound Telegram paths in `src/commands/server.ts` (the live handler and the queue drain), which deliver to the existing session. They leave the topic registry as it is: the multi-machine session pool may still own the topic on another machine, and session swaps write the registry themselves. Job and headless sessions stamped with a topic never count, a registered session that exists but is still starting keeps its messages, and a session that started before the registered one is never chosen. Lane and orchestrator spawns (which must carry a topic and may share one) are not refused.

## Decision-point inventory

- In-session restart refusal: same decision (reject or not); only the text and fields change.
- `PATCH /config`: one new refusal (an invalid `sessions.maxSessions`), one new live effect.
- `POST /sessions/spawn` with a topic: one new refusal (409).
- `POST /sessions/create` on a topic: the existing `topic-has-session` refusal now also fires when the live session is not the one the registry names.
- Inbound topic message: the target session can now be a live session the registry did not name.

## 1. Over-block

- Part C refuses a topic-bound `POST /sessions/spawn` whenever a live session already carries that topic id. Any caller that deliberately starts a second session bound to a topic that already has a live one (for example a helper given its parent's topic id rather than its own) now gets 409. Lane and orchestrator spawns are exempt. That is the rule the brief asks for; such a caller should send its work to the named session or use a topic of its own. This is the main risk of the change and the first thing to check in review: `git grep -n "topicId" -- '*.sh' src/templates src/data` for callers that pass a parent's topic.
- Liveness is `isSessionAlive` (tmux session present and the agent process running). A live but empty or stuck session still blocks a second start. That is intended: a second session is what the incident was. The stuck session is the watchdog's and the respawn path's to replace.
- Part B refuses a cap above 200 or below 1 that the route used to write. No agent is known to run outside that range.
- Part A: a machine whose local-verify state folder is absent reads `unknown` and is told to treat it as running. That is the safe direction.

## 2. Under-block

- Part C compares records in this machine's state. A second session for the same topic on another machine is not seen here; topic ownership and the duplicate reconciler cover that.
- Two starts in the same instant, before either has written its record, can still both pass the check. The dashboard and inbound paths already hold the `spawningTopics` guard for that window; `POST /sessions/spawn` does not take it. The incident's shape (one start finished, the other arrived later under another name) is covered.
- A session whose record has no topic id (started without one and bound to the topic only in the registry) is not matched by topic id. The registry check that existed before still covers it.
- Part A reads this machine's own run record only. A run this server handed to another machine, a queued run about to start, and a merge in progress are not in it, so `idle` means "no run recorded here at this moment". The text says one can start at any time, and the instruction to ask the test-line owner holds in every state.
- Part A's `in-flight` does not check the record's age or pid. A record left behind by a server that died reads `in-flight` until the next server boot clears it. That errs toward not restarting.

## 3. Level-of-abstraction fit

The topic check is one method on `SessionManager`, the owner of the running-session records and of liveness, and both start paths call it. The cap setter is on the object that enforces the cap. The run-state read sits beside the guard that prints it and reuses the record the restart guard (`PlannedRestartVerifyGuard`) already reads; it does not import the local-verify service.

## 4. Signal vs authority compliance

Part A removes an instruction and adds a read-only signal; it grants nothing. Part B applies a value the route already accepted. Part C adds a refusal based on a recorded fact (a live session with the same topic id), not a judgment, and its effect is "do not start a second one" plus naming the first.

## 4b. Judgment-point check

No competing-signals decision. Each is a fixed rule.

## 5. Interactions

- `chooseTmuxName` / `tmuxNameFor` is unchanged; the new check runs before it and is independent of names.
- The respawn paths (`respawnSessionForTopic`) end the old session before starting the new one, so the old one is not alive when a start is checked. In the inbound handler, a dead registered session with no other live session for the topic takes the respawn path as before.
- When the registered session requires a Codex generation respawn, it is still alive, so the route target is unchanged and the existing replace path runs.
- `routeTargetForTopic` adds no liveness probe in the ordinary case (one record for the topic, registered under its own name). It probes only when another record carries the same topic id.
- `PATCH /config` mixed patches: an invalid cap refuses the whole patch before any write, matching the existing fences. The `monitoring.localVerify`-only and `intelligence.selfActionGovernor`-only early returns cannot carry a `sessions` block.
- Other readers of the cap (`SpawnRequestManager.getMaxSessions`, the resume-queue drainer, the dashboard) already read the live config object the route updates.
- The 409 from `POST /sessions/spawn` uses a `code` field like the capacity refusals. The heavy-work forwarder treats a 409 with a code as a definite refusal, which is correct here.

## 6. External surfaces

- CLI: the in-session refusal prints a different second line. No command is printed.
- `PATCH /config`: new 400 for an invalid `sessions.maxSessions`; new optional response field `appliedLive`.
- `POST /sessions/spawn`: new 409 body `{ error, code: 'topic-has-live-session', topicId, existingSession, existingSessionName }`.
- No config key, no new route, no migration, no agent-installed file. Agent awareness: no awareness entry is added in this change; the 409 body and the refusal text say what to do. An entry under `src/data/awareness/` for the live cap would be a reasonable follow-up.

## 7. Multi-machine posture

Machine-local. The run-state read, the cap and the session records are each machine's own. The topic check never looks at or claims another machine's sessions.

## 8. Rollback cost

Revert the commit. No state, no migration, no config. A cap changed live stays in the config file either way and applies at the next restart, as before.

## Seen before

Searched: git log on origin/main for src/core/SessionServerGuard.ts and for "liveSessionForTopic" and "topic-has-session"; git grep over upgrades/ for "supervisorHint" and "topic-has-session".
Found: 2026-09-27, dashboard-door-model-controls: added the `topic-has-session` refusal and the spawning-topics guard to the dashboard start. 2026-10-14, release 1.3.1353 (standing coordinator sessions): the dashboard topic start treats a mapping to a dead session as absent and refuses on a live mapping. 2026-12-11, #4569: the resume queue reads the configured session cap.
Differs: the earlier refusals match only the session name the registry holds, so two starts under two names for one topic both passed; this change matches on the topic id across all live sessions and covers `POST /sessions/spawn` too. No earlier change touched the in-session restart refusal text or applied a session cap change to the running manager.

## Conclusion

Three small corrections for three observed failures. The one behaviour change with reach is the 409 on a topic-bound spawn; see section 1.

## Evidence pointers

- `tests/unit/server-commands.test.ts`: in flight, idle, unknown (an unreadable record, seven malformed records), no local test line (operator next step, no `verifyRun`), read-only, no restart command in any output, the CLI prints `next`.
- `tests/unit/session-topic-live-guard.test.ts`: `liveSessionForTopic` (any name, other topic, dead record, no topic id, `except`), `routeTargetForTopic`, `createSpawnForTopic` with the check wired (second start refused, other topic starts, dead session does not block), `setMaxSessions` (next spawn obeys, absolute cap follows, invalid values refused).
- `tests/integration/config-patch-session-lever-fence.test.ts`: the PATCH changes the cap the same manager enforces on the next spawn; invalid values refused with nothing written; `POST /sessions/spawn` refuses a second name for one topic, starts another topic, and starts again once the first is dead.
- None of these were run on the build machine (the test line runs them).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (code defects in the restart refusal, the config route and the session start paths; the new tests are the regression guard).

## Second-pass review

**Reviewer:** a fresh Claude Opus helper session for Echo Bugs that did not write this change, one round on the current-main re-cut, 14 Dec 2026 03:27 PT. Verdict: CHANGES NEEDED, four findings, all fixed (see the last section). The earlier reads are kept below for history.

Earlier read: Echo Bugs session (non-author: it wrote the brief, not the code), 2026-12-11 23:50 PT, on every changed source and test file in this change. Verdict: CONCUR.
- Part A: the record path and fields match what LocalVerifyService writes and what PlannedRestartVerifyGuard and ServerSupervisor already read (state/local-verify/inflight.json with pr and attemptToken). An absent record inside a listable folder is idle, because the service removes the record when a run is recorded. Every other failure is unknown. No output names a restart command. The test helper's draft expected an explicit idle record that no producer writes; the reviewer corrected those two tests to the absent-record form.
- Part B: the refusal comes before any write, the setter runs only after the file write succeeds, and stub session managers in route tests are tolerated by the typeof guard.
- Part C: the match is on the topic id, never the name, and only live sessions count. The one agent-side caller that passes a topic to POST /sessions/spawn is the session restorer, which already treats any live session for the topic as present. A 409 there is the intended outcome. The inbound path re-points the registry only when the registered session is dead, so tonight's shape (both alive) keeps the registered name and routes there, while the spawn guard prevents the second start.
- Accepted limit: two spawn calls in the same instant on POST /sessions/spawn can still both pass. Named in section 2.

## Part C fixes after the independent read (00:31 PT, 12 Dec)

The first Turns non-author read found no harm in Parts A and B and three in Part C. All three are fixed (by the Echo Bugs session):
1. The spawn guard never saw a session the spawn route itself started, because a headless record carries no telegramTopicId. liveSessionForTopic now also reads the topic registry binding (sessionNameForTopic, the file the spawn route writes) and counts that session when it is alive. The integration test no longer stamps the topic onto the record: it wires the registry path as the server does and relies on the registry alone.
2. routeTargetForTopic ran a roster scan with a liveness probe on every inbound message. It now returns the registered session after one liveness check when that session is alive, and scans only when the registered session is missing or dead. A unit test asserts no roster read in the ordinary case.
3. A live helper stamped with the topic id could take the topic's messages. Job sessions and headless one-shots are now skipped as message targets. An interactive session stamped with the topic still qualifies, and only when the registered session is dead.

## Re-cut on current main and fresh read (14 Dec 2026)

The harm notes of the earlier screen were lost, so the change was treated as unreviewed, re-cut on current main (it applied with no conflicts) and given one fresh non-author read. Its four findings, all fixed by the Echo Bugs session:
1. The inbound path re-pointed the topic registry before the multi-machine session pool decided which machine owns the topic. An old copy of a moved session could become the registered target on the old machine and take a later fall-back delivery. Fix: the inbound and drain paths no longer write the registry; they only deliver to the live session.
2. During a session swap the new session can exist with its agent not yet running. The router could pick the old session being ended and re-point the registry back to it. Fix: a registered session whose tmux session exists keeps its messages, and a live session that started before the registered one is never chosen.
3. The spawn guard counted job and headless sessions stamped with the topic, which the router ignores, so a start could be refused in favour of a session that never receives the topic's messages. Fix: the guard skips them too. Lane and orchestrator spawns, which must carry a topic and may share their orchestrator's, are not refused.
4. The refusal gave test-line advice to every agent. Fix: only an agent with a local test line gets the run state and the test-line owner sentence; any other agent is told to ask its operator, who can use /restart in the chat.
Tests added: no local test line, a malformed record on a test line, job and helper sessions not counted by the guard, a swap mid-start, an older live session never chosen, a lane spawn on a served topic. A narrow strict type check of the ten changed files is clean.
