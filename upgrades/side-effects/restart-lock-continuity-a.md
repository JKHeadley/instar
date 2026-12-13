# Side-Effects Review — Sessions a restart ended are listed (restart-lock-continuity part A)

**Version / slug:** `restart-lock-continuity-a`
**Date:** `2026-11-18`
**Author:** `echo`
**Second-pass reviewer:** `independent subagent (session lifecycle touched)`
**Reviewer:** echo-project-momentum and independent reviewer census_review concur with Mini screening of the December 12 module revision.
**Change class:** correction — corrects: CMT-1940 — surface: the list of sessions a restart ended and its machine-local review marker

## Summary of the change

Before the boot purge rewrites the records of sessions that died with the previous boot, each agent writes a census of the records that were alive (running or starting, started before this OS boot) to `state/boot-session-census/<bootAt>.json`. It writes once per OS boot; a server restart in the same boot keeps the first file. The census is classified from each session's own record, by id:
- `ended`, `ended (unconfirmed)` or `running`;
- marked `open work`, `autonomous (reconciler)`, `autonomous (reconciler dark)`, `none` or `unknown`;
- labelled by age, with `topicCurrentlyActive`.

It is served at `GET /sessions/boot-census` (with `?since=`), with `POST /sessions/boot-census/reviewed` for the daily reader. Fifteen minutes after start, one degradation per boot names ended sessions with open work that have not come back. Files are kept until reviewed; a backlog over 200 is reported and nothing is dropped. Files: `src/core/BootSessionCensus.ts` (new), `src/core/bootSessionCensusStartup.ts` (new: the startup wiring), `src/commands/server.ts` (one call before the purge, one after), `src/server/routes.ts`, `src/data/awareness/boot-session-census.md`, and tests. Spec: `docs/specs/restart-lock-continuity.md` part A, converged in 6 rounds and approved by the Chief of Staff (msg 4f877632).

## Decision-point inventory

- **Census membership.** Invariant: a reading of record status and `startedAt`. It blocks nothing.
- **Open-work mark.** A reading from the existing `commitmentQualifies` predicate, without the 6-hour creation window. It starts nothing.
- **Notice.** Once per boot, through the existing degradation path.

## 1. Over-block

None: nothing is blocked. The census only reads.

## 2. Under-block

- A session whose record was already rewritten before this code runs is not in the census. The census sits immediately before `purgeDeadSessions`, and nothing earlier rewrites a dead session's record.
- A Mac whose boot time cannot be read writes no census, and the route says so.

## 3. Level-of-abstraction fit

- The census lives in the session layer at the purge, the one place every machine passes through at boot. That covers the M5 too, where machine maintenance is off.
- It reuses `parseBootTime`, `commitmentQualifies`, `DegradationReporter` and `SafeFsExecutor`.

## 4. Signal vs authority compliance

Signal only. No decision gains authority; the notice is informational.

## 4b. Judgment-point check

- The open-work mark reuses the existing predicate.
- The 15-minute settle and the 200-file backlog limit are constants from the approved spec.

## 5. Interactions

- **Purge:** runs before `purgeDeadSessions` and only reads. `startServer` awaits `captureBootSessionCensusAtStartup` immediately before the purge and calls `armBootSessionCensusNotice` immediately after it; each helper catches its own errors, so a census failure never stops startup.
- **startServer size (TS2563):** the wiring lives in its own module, so the giant function gains two statements and an import, not ~62 lines (Chief ruling b1fabd26, 12 Dec 08:45).
- **Resume queue:** none in phase 1; the route does not depend on it.
- **Autonomous reconciler:** its topics are marked, never doubled.
- **DegradationReporter:** the feature key includes the boot time, so the per-feature mute cannot hide a later boot's notice.

## 6. External surfaces

- Two new routes, both behind bearer auth: `GET /sessions/boot-census` and `POST /sessions/boot-census/reviewed`.
- One owner-facing degradation at most per boot.
- A new state folder.

## 6b. Operator-surface quality

The notice is one sentence. It names the topics, says what happens now (they resume on the next message), and says that automatic revival is phase 2.

## 7. Multi-machine posture

- **Machine-local by design** (`hardware-bound-resource`): the census describes this machine's own tmux sessions.
- It is readable from any machine through that machine's own route. The review marker writes only to the local census directory, which is excluded from Git sync. A failed activity lookup is reported as unknown and suppresses a notice for that entry.

## 8. Rollback cost

- Revert the change. The census folder is inert to old code and can be left in place.
- No migration and no config keys.

## Conclusion

The change reports which sessions a restart ended and writes its own local census and review markers. It leaves session revival to the next message in the topic.

## Second-pass review (if required)

### December 12 startup module review

Project Momentum and census_review independently reviewed the extraction in tree 583081def0 on 370643e42a. Both concur with Mini screening. The server captures the census before cleanup, arms the notice afterward and reads the tracker only when the timer fires. The persisted marker suppresses a second report on a later server start in the same boot. The census reports a signal and cannot revive or block a session. The timer wrapper measures the synchronous callback only. It does not measure subsequent asynchronous work.

The regression tests cover separate instances sharing one boot directory and failures while reading session data. This was a source review. Type checking, the startup flow-depth measurement and test execution remain with Turns.


Concern raised (independent reviewer): (1) POST /sessions/boot-census/reviewed had no try/catch, so a failed write could become an unhandled rejection and restart the agent; (2) the route passed no machine id to the open-work predicate while the notice passed cjOwnMachineId, so a peer-replicated commitment counted on one and not the other. Both fixed: try/catch with operatorError; both paths use the mesh self id. Re-check: see below.

### December 12 module revision


The two startup blocks moved from `startServer` into `src/core/bootSessionCensusStartup.ts`. Preserved: the census is awaited before the purge; the notice is armed after it; the commitment tracker is read through a closure only when the timer fires (it is declared later in `startServer`); the timer is unref'd and now wrapped in `timedTick('server:bootCensusNotice', ...)` for freeze attribution; each helper catches its own errors; the census module is still loaded dynamically inside the try. The wiring test now checks the two call sites' order around the single purge call and the helper's behaviour strings; a new unit file drives the helpers, including a second server start in the same OS boot that must not send a second notice.

## Evidence pointers

- `tests/unit/boot-session-census.test.ts`: 14 passed in the focused run before the final sync-exclusion change. The final patch adds directory and file exclusion coverage in `tests/unit/file-classifier.test.ts` for the Mini screen.
- `tests/unit/boot-session-census-startup.test.ts` (new, written, not yet run): capture before purge, error isolation, cross-instance once-per-boot notice, lazy objects and unref timer.
- `tests/integration/boot-census-routes.test.ts` and `tests/e2e/boot-census-wiring.test.ts`: for Local Verify.
Re-check: "Concur with the review. Both fixes are correct, and I found nothing new."

### December 12 repair review

Reviewer: restart_report_review (independent read-only reviewer)

Concur with the review. The census directory and its contents are excluded from Git sync, including when Git reports the directory as a single untracked item. An unreadable activity lookup cannot trigger a notice for that entry. The reviewer inspected the narrower repair and the regression cases. The classifier, route and wiring checks remain in the Mini screen.

## Seen before

- Searched: "boot census", "boot-census", "sessions a restart ended" in upgrades/ and docs/specs/, and the git log of origin/main 370643e42a for the same words.
- Found: only this change's own files (spec docs/specs/restart-lock-continuity.md part A, first side-effects review 2026-11-18, repair review 2026-12-12); none found on main.
- Differs: this revision keeps the same behaviour but moves the startup wiring out of startServer into bootSessionCensusStartup.ts, and adds a cross-instance same-boot notice test.
