---
title: "Freeze diagnosis, newest-renewal merges, and bounded spawns: Spec"
slug: "lease-git-off-event-loop"
author: "echo"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: "lease-git-off-event-loop.eli16.md"
status: "approved"
tier: 2
parent-spec: "docs/specs/lease-lapse-deferred-role-restart.md"  # the file's own name <!-- tracked: CMT-083 -->
lessons-engaged:
  - "P20 Verify the State, Not Its Symbol: the Studio's '44s sleep' line is a label. This change records the synchronous waits the thread actually spent, and names them in the log, without letting that record change what the server does."
  - "Foundation audit (CMT-079 rounds 1-7, 2026-11-29): moving the lease's git work off the thread kept colliding with the shared working copy, the registry merge and the git-sync job. That redesign moves to its own spec on a dedicated lease ref (CMT-083). The claim-over-renewal fix, a live safety bug, also could not be separated safely from that foundation (narrow rounds 1-6) and goes to its own small PR (CMT-088). This spec keeps only the parts with no lease-claim risk."
  - "Round 6 finding: mergeRegistry breaks a same-epoch lease tie by signature bytes, so a merge can keep an older renewal."
approved: true
approved-by: "Echo Agent Management, 2027-01-01: approved after the focused Codex and Constitutional reviews and the disposition of the conformance findings."
cross-model-review: "codex-cli:gpt-6"
review-convergence: "2027-01-01T23:45:39.096Z"
review-iterations: 1
review-completed-at: "2027-01-01T23:45:39.096Z"
review-report: "docs/specs/reports/lease-git-off-event-loop-convergence.md"
related-work-review-sha256: a808c98405ed7ca374060c2f180753f8d3c027f4b7cf35f2206e169be3be6d55
---

# Freeze diagnosis, newest-renewal merges, and bounded spawns

## 1. Problem

Three separate problems, all found while working on the 2026-11-29 Studio freeze and the CMT-079 review. A fourth, a claim that can override a renewal it did not see, is real and in today's code, but its fix touches the coordinator's liveness inputs and the shared working copy. After six narrow review rounds it moves to its own small PR (CMT-088, due 2026-12-03), with every finding from those rounds as input.

**A freeze nobody can name.** On 2026-11-29 the Studio's server froze from 09:04:32 to 09:05:14Z, logged "Wake detected after ~42s sleep", failed six health checks and was restarted at 09:05:43Z. The server runs on one JavaScript thread. A synchronous git or tmux call blocks it completely, and a process waiting on a subprocess burns almost no CPU, so `SleepWakeDetector` labels the gap a sleep. CPU starvation looks the same: the Studio was running a full test run at the time. Nothing recorded which synchronous call, if any, was running.

The in-flight marker (`withSyncOp`) cannot help. The detector's interval callback only runs after the blocking call returns, and by then the marker is cleared. Git calls through `SafeGitExecutor.execSync` and `readSync` are not marked at all.

**A registry merge can keep an older renewal.** `mergeLease` in `src/core/mergeRegistry.ts` keeps the higher epoch, and on a same-epoch tie keeps the lexically larger signature. That rule gives the same answer in any merge order, but the larger signature has nothing to do with which record is newer. Its only caller is `GitSync.resolveRegistryConflict`. So a git-sync conflict between two records of the same lease by the same holder can keep the older one. That older record can be a long planned-restart window, which `renewToTtlNow` deliberately replaced with a shorter one at the same epoch, because the store must never keep an unmarked long-expiry record (`LeaseCoordinator.ts` near 2327). It can also be a lease that its own tombstone (`expiresAt = now`) superseded.

**Four spawn calls can block without bound.** Session spawn finished three seconds before the Studio froze. Its tmux calls are marked and carry timeouts, except four `new-session` calls with none (`SessionManager.ts` lines 5267, 5763, 8848 and 9476 at main 3b3ef4e5). It had finished before the freeze began, so the spawn is not the cause on current evidence. An untimed call on the only thread is still the same class of risk (CoS ea5bedff).

## 2. Design

### 2.1 Record blocking time, and name it in the log

Every server enables `monitoring.blockingDiagnosis` by default at startup. An explicit setting survives updates. Set it to `false` and restart the server to disable collection. The server sends no notification.

Use the total to rule measured calls in or out as contributors. A small total rules them out as a full explanation. Even a large overlap cannot establish why a call took so long. Compare the existing freeze attribution report (`[event-loop] freeze`, from `eventLoopSpans`) for file and database work. It also includes program timings from `BlockingIntervalLog`, so adding the two reports can count the same work twice. A call that never returns contributes no completed duration.

`BlockingIntervalLog` keeps two things in memory:

- **Per-tick accumulators.** The log totals the duration and count of completed synchronous calls by kind and caller since the last detector tick. Even brief calls count.
- **A bounded list of long calls.** The log keeps the first 256 calls lasting at least one second per tick, including the kind, caller, timing and outcome.

`SafeGitExecutor.execSync` and `readSync` are wrapped to write both, and so are the existing tmux `withSyncOp` sites. Other programs started through that wrapper are recorded as kind `other`. Unlabelled calls share the name `withSyncOp`, which gives their time without identifying individual callers. Async calls write neither, because they do not block the thread. `GitSyncManager.gitExec` today passes the same `operation` string for every call. It now takes a caller label from its caller, for example `lease.casWrite.push` or `registry-sync.push`.

When `SleepWakeDetector` sees a gap, it logs a diagnosis next to its existing verdict:

- total recorded time and its fraction of the window. A process can be suspended or starved of CPU during a measured call;
- up to six callers with the largest totals and up to six of the most recent retained long calls, with their start times and durations;
- how many later entries were dropped after the list filled since the last tick. The totals still include those calls;
- `blocking-interval: unknown` if the process started inside the gap;
- when the fraction is low, the words `unattributed (CPU starvation, suspend, or synchronous work outside subprocess calls)`, so a reader is not misled by a small number.

Ring timestamps and the detector's gap are compared on the same monotonic clock.

**The diagnosis changes nothing the server does.** The sleep or stall verdict, wake recovery, the marker, its file mirror and the supervisor are all unchanged. The next freeze gets a record of which synchronous calls overlapped it, and that is all this change does. Changing the verdict on this evidence needs suspend evidence from the operating system, which this change does not attempt; the CMT-083 follow-up can. <!-- tracked: CMT-083 -->

Lines, from the server process only (CLI commands print nothing new):

- Synchronous network Git calls (`fetch`, `pull`, `push`, `ls-remote`, `clone`) log a start and an end. If the server exits during a call, its start line can still help.
- A synchronous local git call logs an end line only when it took longer than 2 seconds.

### 2.2 Same-epoch ties: one total order, latest re-sign wins

`mergeLease` replaces its same-epoch signature tie with one total order over lease records: compare **epoch**, then **holder** (machine id, lexically), then **nonce**, then **signature** bytes.
- Within one holder at one epoch, the record with the higher nonce wins, which is the latest re-sign. That includes a deliberately shortened window and a tombstone.
- Between holders at one epoch, which should never happen, the lexically larger machine id wins. That rule exists only to be deterministic.

Because this is a total order on records, any number of replicas merging any number of records in any order converge on the same winner. The old signature rule converged too. Its defect is that it could pick an older re-sign. Two tests cover this:
- a same-holder fixture where the older record has the larger signature, which must lose;
- three same-epoch records (two from holder A, one from holder B) merged in every order.

**Signatures and nonces in the merge.** `mergeLease` does not verify signatures, today or after this change. A same-holder, same-epoch record with a forged higher nonce would win the merge. The coordinator's signature checks on the lease it reads are unchanged, so this is the same exposure as today's forged higher epoch: anyone who can write to the remote can already do that. The nonce is restart-safe. `nextNonce()` is the larger of its counter plus one and wall-clock milliseconds, seeded from this machine's own verified lease. It is not the registry `syncSequence` that round 7 found going backwards.

**Different holders at one epoch.** The merge does not decide who won an epoch. The compare-and-swap at write time did, and a contested tie is resolved by `advanceEpochForContestedWin` moving to a higher epoch, which the merge then keeps on epoch alone. Until then the machine-id rule only has to make every machine keep the same record.

**Mixed pool.** An un-upgraded machine still breaks ties by signature. Until the whole pool runs this release, an old machine resolving a conflict can republish an older re-sign of the same lease. When the holder keeps renewing, its next re-sign supersedes that record within one renew interval. After a tombstone, or while the holder is partitioned, no later re-sign may come, and the older record can stand until it expires. That is today's behaviour on every machine, not something this change introduces. A machine that was partitioned during the rollout and reconnects on the old version can still do this until it updates. That exposure exists today and is unchanged.

### 2.3 The four untimed spawn calls

Each of the four `new-session` calls now:
- already passes `-e INSTAR_SESSION_ID=<fresh id per spawn>`. That id is the attempt identity; no new variable is added;
- gets a client timeout of 10 seconds, enforced with `killSignal: 'SIGKILL'`, so a client that ignores `SIGTERM` still returns control to the thread.

Only a timeout error takes the new path. Any other tmux error keeps today's handling. On a timeout, the spawn runs `show-environment -t =<name> INSTAR_SESSION_ID`, with a 5-second limit, also enforced with `SIGKILL`. The worst case on the thread is therefore 15 seconds. That is far below the roughly 60 seconds of failed health checks after which the supervisor restarts the server.

- **The value equals this attempt's id.** tmux created this spawn's session slowly, and the spawn continues as a success.
- **Anything else** (absent session, a different id, or the lookup itself timed out) means creation is **unconfirmed**. The spawn throws a distinct error, "tmux session creation unconfirmed after 10 s", which the callers' existing failure handling catches like any spawn error. It logs the outcome as `unconfirmed`, never as a definite failure.

There is no recheck and no late kill. Session names are stable per topic or job (`tmuxNameFor`), and a session could be adopted after this spawn gave up, so killing anything later could hit a session someone now owns. If tmux creates the session after an unconfirmed spawn, the existing duplicate-session handling deals with it on the next spawn for that name, as it does with any orphan today. The `unconfirmed` log line names the attempt id, so such a session can be traced to its spawn.

All four sites are inside `try` blocks today, so a thrown failure reaches the existing failure path.

## 3. Security and lease safety

- **No new authority, no new surface.** No route, no config read at runtime, no new git verb. The diagnosis is log lines and in-memory counters.
- **The merge fix keeps each holder's latest re-sign.** It never changes the epoch. Between two holders at the same epoch, which should not occur, the winner is decided by machine id instead of signature bytes.
- **No lease-claim path changes.** `casWrite`, `acquireIfEligible`, the liveness inputs and every claim path are untouched. The only lease-related change is which record a git-sync conflict keeps.

## 4. Tests

- **`BlockingIntervalLog` and `SleepWakeDetector` (unit, real module):**
  - a 44 s gap with 42 s of `git-network` time logs both ring entries and the covered fraction;
  - a run of 900 ms calls is counted in the fraction with no named entry;
  - a full list with later entries dropped and a just-started process are reported;
  - the verdict and wake recovery are identical with and without the log, on the same inputs.
- **Lines (unit).** A synchronous `push` logs start and end. A local call over 2 s logs an end line. A CLI process logs nothing.
- **`mergeLease` (unit).**
  - A same-holder fixture where the older record has the larger signature: the older record loses.
  - Three same-epoch records (two from holder A with different nonces, one from holder B), merged in all six orders, give one winner.
  - A shortened window with a higher nonce beats the longer window with a lower one.
  - `resolveRegistryConflict` with two re-signs keeps the higher nonce.
- **Spawn (real tmux, throwaway agent):**
  - A wrapper that ignores `SIGTERM` and sleeps 30 seconds stands in for `tmux new-session`, with a prompt identity lookup. The thread resumes within 10 seconds plus a 500 ms margin, measured by a 100 ms timer.
  - A stalled `show-environment` alone resumes within 5 seconds plus the margin.
  - Both stalled together resume within 15 seconds plus the margin.
  - A wrapper that creates the session at 12 seconds is logged `unconfirmed` with its attempt id, and nothing is killed.
- **Spawn (unit, fake tmux):**
  - A timeout where the session carries this attempt's id continues.
  - A same-name session with another id, none, or a timed-out lookup is logged `unconfirmed`, returns the existing error, and nothing is killed.
  - A non-timeout tmux error keeps today's path.

Every test file touched is run whole on the exact pushed tree before a test-line slot is requested.

## 5. Rollout and observation

- The merge fix and the spawn bounds ship on for everyone, with no switch.
- Gap diagnosis is on by default for every server. Both new installations and updates retain explicit choices.
  - The merge fix keeps each holder's latest re-sign on upgraded machines.
  - The spawn timeouts bound calls that had no bound.
- **Rollback.** Set `monitoring.blockingDiagnosis` to `false` and restart to disable diagnosis alone. Reverting the release alone may leave a saved default in place.
- **Observation:**
  - diagnosis lines on the Studio and the fleet, whenever a gap is logged;
  - git-sync registry conflicts resolved, and how many were same-holder same-epoch ties;
  - spawns that hit the client timeout, by outcome.

## Decision points touched

| decision point | classification | detail |
|---|---|---|
| Same-epoch lease order in mergeLease | invariant; basis: irreversible-consequence; evidence: the signature-bytes tie can keep an older re-sign (a long window the coordinator shortened, or a tombstoned lease), and a pairwise rule can diverge across three replicas | total order: epoch, holder, nonce, signature |
| Blocking diagnosis | judgment-candidate; floor: no diagnosis; arbiter: per-kind and per-caller accumulators with no threshold, the first 256 timed entries of at least one second since the last tick, with a count of later entries dropped, covered fraction logged | changes nothing the server does |
| Line thresholds | judgment-candidate; floor: no line; arbiter: every synchronous network git call gets start and end lines, and local calls get an end line over 2 s | server process only |
| Spawn client timeout | judgment-candidate; floor: today's unbounded wait; arbiter: 10 s creation and 5 s lookup, each SIGKILL-enforced (worst case 15 s on the thread, a quarter of the roughly 60 s supervisor window), then the attempt id decides success or unconfirmed; no recheck and no late kill | four new-session calls |
| Spawn attempt identity | invariant; basis: enumerable-domain; evidence: the session either carries this attempt's id or it does not; a creation-time check cannot tell same-second or concurrent same-name sessions apart | INSTAR_SESSION_ID, already set at creation |

## Multi-machine posture

- **The lease and the registry: unified,** unchanged. The merge fix changes only how each machine resolves a registry conflict, the same way on every machine.
- **Diagnosis lines and the in-memory ring: machine-local by nature, not a feature surface.** They describe one process's own thread. They land in that machine's server log, which Post-Mortem already reads across the pool through the signed pool read, so the lines are effectively proxied for anyone who needs them.
- **Mixed pool.**
  - The lease record format is unchanged, so machines with and without this release interoperate.
  - Merge ties resolve the new way only on upgraded machines (§2.2), so the merge fix is complete once the whole pool runs the release.

## Frontloaded Decisions

1. The scope is the diagnosis, the merge tie fix and the spawn timeouts. The async lease write moves to CMT-083 (dedicated lease ref, draft due 2026-12-04). The claim-over-renewal fix moves to its own small PR, CMT-088, due 2026-12-03, because it could not be separated safely from the liveness inputs and the shared working copy. CoS 338b098e asked for exactly this fallback. Decided.
2. The diagnosis changes no verdict and no recovery. Decided.
3. `mergeLease` uses a total order: epoch, holder, nonce, signature. Decided.
4. The spawn calls carry an attempt id and get a 10 s client timeout. The attempt id decides the result. There is no recheck sleep and no late kill. Decided (CoS ea5bedff).
5. The merge fix and spawn bounds ship without switches. Gap diagnosis defaults to on and respects an explicit opt-out.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** The initial restriction to development agents has ended.
- **test-agent-live:** three drills on throwaway agents. In the first, a deliberately slow synchronous git call (a wrapper that sleeps 20 seconds) freezes the thread with the diagnosis on, and the logged diagnosis names that call and its covered fraction. In the second, a tmux wrapper delays `new-session` past 10 s. In the third, `resolveRegistryConflict` runs on two real clones.
- **dev-agent-live:** The independent readings of 31 December 2026 found that measured calls did not explain the full pause and that the diagnostic named no cause. See the convergence report.
- **graduation criterion:** Two independent readings confirmed that the isolated drill, measured cost and real gap met the requirements below.
  - the test-agent drill names the induced slow call correctly;
  - a unit benchmark measures the wrapping's cost per synchronous call directly, not inferred from load-sensitive latency. The reviewer judges it against the Studio's measured synchronous call rate. The floor is that total added time stays under 0.1 percent of wall time at that rate;
  - development agents have logged diagnosis lines on real gaps, and a reviewer has checked at least one against the server log around it.

- **fleet:** All servers enable diagnosis at startup unless explicitly disabled. The merge fix and spawn bounds remain independent.
- **ladder:** monitoring.blockingDiagnosis

## 6. Applicability, alternatives and sunset

- **Async lease git on the shared working copy (CMT-079 revisions 1 to 7).** Seven review rounds each found a new interaction between the lease and the shared working copy, the registry merge and the git-sync job. Round 7 found the git-sync job pushing this machine's own sequence number backwards. The design moves to CMT-083 on a dedicated lease ref. The full revision 7 is at commit e3bc53ca0, and its round log is in `docs/specs/reports/lease-git-off-event-loop-rounds-log.md`.
- **Changing the sleep/stall verdict from the diagnosis.** Deferred to CMT-083. <!-- tracked: CMT-083 --> Distinguishing suspension from a blocked call needs operating system evidence. The timing record alone cannot settle that question.
- **The claim-over-renewal fix in this PR (narrow revisions 1 to 6).** Moved to CMT-088. Each round closed one gap and found another, all in the same place: the coordinator's liveness inputs (which have several readers, including the Chief of Staff's command check) and the shared working copy. Round 6 still found an empty decision view and a missed same-epoch acquisition slipping past the check, plus shared nonce maps suppressing tunnel freshness. The full narrow revision 6 is at commit 44486a6dc, and every finding is in the rounds log.
- **Sunset:** none. These are permanent fixes.

> **CMT-083** — "I will draft the dedicated lease ref spec, which moves the async lease write onto its own git ref so it no longer shares the working copy, registry merge and git-sync job with the lease."

## 7. Readers and handoffs

- Post-Mortem reads the diagnosis lines when a freeze or a lease lapse is next investigated, alongside the PR 4106 lease-lapse records.
- The graduation review covered the isolated delay, measurement overhead and a real gap.
- CMT-088 (owner Echo, due 2026-12-03) carries the claim-over-renewal fix as its own small PR, starting from narrow revision 6 (44486a6dc) and the narrow rounds' findings.
- CMT-083 (owner Echo, draft due 2026-12-04) carries the async lease write, starting from revision 7 and round 7's findings. Its first requirements are:
  - the git-sync job pushing this machine's sequence number backwards;
  - a renewal reaching the remote after a claim's comparison;
  - a rejected claim commit that a later sync merges and publishes;
  - a claim push whose acknowledgment is lost.
- Throughput owns the test line. The drills use throwaway agents and no shared test-line slot.

## Related work

```related-work-json
{
  "observedAt": "2027-01-01T21:48:31Z",
  "paths": [
    "src/core/BlockingIntervalLog.ts",
    "docs/specs/lease-git-off-event-loop.md"
  ],
  "keywords": [
    "blockingDiagnosis",
    "freeze diagnosis",
    "lease git"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "locator": "evidence:project-momentum/gap-final-1229/current-170.tsv",
      "evidence": "Read the freeze-diagnosis row of the rollout inventory.",
      "limit": "Scoped to the diagnostic owner and current rollout list.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "monitoring.blockingDiagnosis",
          "decision": "extend",
          "reason": "Graduate the existing diagnostic using its recorded criteria."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "locator": "repo:docs/specs/lease-git-off-event-loop.md",
      "evidence": "Read the existing diagnostic design, alternatives and the two commitments it names (CMT-083 and CMT-088).",
      "limit": "Scoped to the existing design and the two commitments it names.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "lease-git-off-event-loop",
          "decision": "extend",
          "reason": "Keep timing attribution separate from the sleep or stall verdict."
        },
        {
          "ref": "CMT-083",
          "decision": "set-aside",
          "reason": "Async lease writes change execution; this change only records timing."
        },
        {
          "ref": "repo:docs/specs/event-loop-freeze-attribution.eli16.md",
          "decision": "reuse",
          "reason": "The existing freeze report receives these timings and can identify other work; this diagnostic adds the measured overlap and retained long calls."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "Ran Instar claim-check on three changed paths and two diagnostic keywords with a seven-day merged search.",
      "locator": "repo:src/commands/server.ts",
      "limit": "Uses the claim-check result set. Shared-file matches were screened by title and do not establish line-level compatibility.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#5842",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(accounts): stopped sign-in repairs go on, and one owner mark can be checked addresses a separate behavior from freeze timing."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "Ran Instar claim-check on three changed paths and two diagnostic keywords with a seven-day merged search.",
      "locator": "repo:src/commands/server.ts",
      "limit": "Uses the claim-check result set. Shared-file matches were screened by title and do not establish line-level compatibility.",
      "matchCount": 18,
      "matches": [
        {
          "ref": "#5841",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(agent): Large files are checked and a stopped setup ends calmly addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5840",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(agent): Promises and conversations find a session or computer in time addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5838",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(telegram-origin): say when an answer waits on a machine that does not respond addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5837",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(messages): a stop written in the app is judged as in Telegram addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5836",
          "decision": "set-aside",
          "reason": "Shared server composition path. feat(owner): your phone shows the PIN, and your own project pages start and come back addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5832",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(context-budget): the Context Budget page lets other requests through addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5826",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(work): Work names waits as waits and shows recent work on every project addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5825",
          "decision": "set-aside",
          "reason": "Shared server composition path. feat(agents): agents can check their time estimates, and reply checks keep a place addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5821",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(agents): Daily jobs and project tracking go on when a computer changes over or sleeps addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5820",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(agents): The check between computers covers two more lists, and a better number is progress addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5818",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(messages): a letter that stopped waiting is sent again once, or its sender is told addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5815",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(agents): A letter without an answer is noticed, and a request moves with its project addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5806",
          "decision": "set-aside",
          "reason": "Shared server composition path. feat(work-board): record where an agent put away started work addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5799",
          "decision": "set-aside",
          "reason": "Shared server composition path. feat(monitoring): let a quick model look first at long-running commands addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5797",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(agent): open promises are handed on, and a session hears first of a takeover gap addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5796",
          "decision": "set-aside",
          "reason": "Shared server composition path. feat(agent): answered questions leave the list, and a learned note can be taken out addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5795",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(agent): long project histories stay readable, unfinished pairings are noted addresses a separate behavior from freeze timing."
        },
        {
          "ref": "#5794",
          "decision": "set-aside",
          "reason": "Shared server composition path. fix(updates): wait for disk space before downloading a version addresses a separate behavior from freeze timing."
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "repo:src/data/feature-ladders.json",
      "evidence": "Read the registered diagnostic and its graduation requirements.",
      "limit": "Scoped to this feature’s registry entry.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "monitoring.blockingDiagnosis",
          "decision": "reuse",
          "reason": "Use the existing switch, detector and evidence criteria."
        }
      ]
    }
  }
}
```
