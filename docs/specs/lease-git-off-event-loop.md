---
title: "Freeze diagnosis, a claim that respects fresh renewals, and bounded spawns: Spec"
slug: "lease-git-off-event-loop"
author: "echo"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: "lease-git-off-event-loop.eli16.md"
status: "draft"
approved: false
tier: 2
parent-spec: "docs/specs/lease-lapse-deferred-role-restart.md"
lessons-engaged:
  - "P20 Verify the State, Not Its Symbol: the Studio's '44s sleep' line is a label. This change records the synchronous waits the thread actually spent, and names them in the log, without letting that record change what the server does."
  - "Foundation audit (CMT-079 rounds 1-7, 2026-11-29): moving the lease's git work off the thread kept colliding with the shared working copy, the registry merge and the git-sync job. That redesign moves to its own spec on a dedicated lease ref (CMT-083). This spec keeps only the parts that carry no lease-path risk, plus one live safety bug the review found."
  - "Round 7 finding: a claim checks only the lease's epoch before writing, so it can override a same-epoch renewal it did not see. That is in today's code."
  - "Round 6 finding: mergeRegistry breaks a same-epoch lease tie by signature bytes, so a merge can keep an older renewal."
---

# Freeze diagnosis, a claim that respects fresh renewals, and bounded spawns

## 1. Problem

Four separate problems, all found while working on the 2026-11-29 Studio freeze and the CMT-079 review.

**A freeze nobody can name.** On 2026-11-29 the Studio's server froze from 09:04:32 to 09:05:14Z, logged "Wake detected after ~42s sleep", failed six health checks and was restarted at 09:05:43Z. The server runs on one JavaScript thread. A synchronous git or tmux call blocks it completely, and a process waiting on a subprocess burns almost no CPU, so `SleepWakeDetector` labels the gap a sleep. CPU starvation looks the same: the Studio was running a full test run at the time. Nothing recorded which synchronous call, if any, was running.

The in-flight marker (`withSyncOp`) cannot help. The detector's interval callback only runs after the blocking call returns, and by then the marker is cleared. Git calls through `SafeGitExecutor.execSync` and `readSync` are not marked at all.

**A claim can override a fresh renewal.** `LeaseCoordinator` decides to claim from its current view, builds a candidate with `fl.buildAcquisition(view.lease, …)`, and calls `store.casWrite(candidate)`. `GitLeaseStore.casWrite` then pulls and compares only epochs (`candidate.epoch <= committedEpoch` refuses). Suppose the holder renewed at the same epoch after the coordinator's view was taken: the renewal has the same epoch and a later expiry. The pre-check passes, and the claim takes a live holder's lease. This is today's code, on every machine using the git lease medium.

**A registry merge can keep an older renewal.** `mergeLease` in `src/core/mergeRegistry.ts` keeps the higher epoch, and on a same-epoch tie keeps the lexically larger signature. `GitSync.resolveRegistryConflict` uses it, so a git-sync conflict between two renewals of the same lease by the same holder can keep the one that expires sooner.

**Four spawn calls can block without bound.** Session spawn finished three seconds before the Studio froze. Its tmux calls are marked and carry timeouts, except four `new-session` calls with none (`SessionManager.ts` lines 5267, 5763, 8848 and 9476 at main 3b3ef4e5). None was running when the detector fired, so the spawn is not the cause on current evidence. An untimed call on the only thread is still the same class of risk (CoS ea5bedff).

## 2. Design

### 2.1 Record blocking time, and name it in the log

A new module, `BlockingIntervalLog`, keeps two things in memory:

- **Per-tick accumulators.** For each kind (`git-network`, `git-local`, `tmux`), the total time spent in synchronous subprocess calls since the detector's last tick, with no lower threshold.
- **A ring of the 32 most recent named entries over 1 second.** Each entry holds the kind, a caller label, the start and end on the monotonic clock (wall clock for the log), and the outcome.

`SafeGitExecutor.execSync` and `readSync` are wrapped to write both, and so are the existing tmux `withSyncOp` sites. Async calls write neither, because they do not block the thread. `GitSyncManager.gitExec` today passes the same `operation` string for every call. It now takes a caller label from its caller, for example `lease.casWrite.push` or `registry-sync.push`.

When `SleepWakeDetector` sees a gap, it logs a diagnosis next to its existing verdict:

- the blocking time recorded inside the gap, and the covered fraction;
- the ring entries that overlap the gap;
- how many named entries were lost if the ring wrapped since the last tick;
- `blocking-interval: unknown` if the process started inside the gap.

**The diagnosis changes nothing the server does.** The sleep or stall verdict, wake recovery, the marker, its file mirror and the supervisor are all unchanged. A next freeze becomes attributable in the log, and that is all this change does. Changing the verdict on this evidence needs suspend evidence from the operating system, which this change does not attempt; the CMT-083 follow-up can.

Lines, from the server process only (CLI commands print nothing new):

- A synchronous network git call (`fetch`, `pull`, `push`, `ls-remote`) logs a start line and an end line with its duration, every time. A call the supervisor kills mid-way still leaves its start line.
- A synchronous local git call logs an end line only when it took longer than 2 seconds.

### 2.2 A claim never overrides a renewal it did not see

`LeaseStore.casWrite` gains an optional second argument, `expected: LeaseRecord | null`, the lease the coordinator's decision was based on.

- The coordinator passes it at every `casWrite` call site: five today, in `advanceEpochForContestedWin`, `acquireIfEligible`, `acquireOnOwnerDecommission` (its `acquisitionBase`), `acquireOnConsent` and `acquireOnHandbackConsent`. A source-scan test pins that every call passes it.
- `LocalLeaseStore` accepts and ignores it.

`GitLeaseStore.casWrite`, after its existing pull and before its existing epoch check, compares the committed lease with `expected`. It refuses the write as a lost compare-and-swap, returning the committed lease as observed, when the committed lease is a **strictly fresher copy of the same lease**:

- the same epoch as `expected`, and
- the same holder, and
- a later `expiresAt`.

Everything else proceeds exactly as today, including the existing refusal of a higher committed epoch. In particular, a committed lease that is older than `expected` (lower epoch, or same epoch with an earlier expiry) does not refuse. On machines with the tunnel medium, the coordinator's view folds in tunnel observations and can legitimately be newer than the git copy. Refusing on any byte difference would block valid claims there.

A refusal costs nothing new. The coordinator already handles a lost compare-and-swap by re-reading and re-deciding. On the next pass its view includes the renewal, and it does not claim.

When the git store is a pair with no remote (`localCommitIsFinal()`), the same check runs against the local copy, which is today's only copy.

### 2.3 Same-epoch ties keep the later renewal

`mergeLease` keeps its rules except one: when both leases have the same epoch **and the same holder**, it keeps the one with the later `expiresAt`. A same-epoch tie between different holders keeps today's signature rule, which only has to be deterministic. Both machines converge on the same result either way, because the rule depends only on the two leases.

### 2.4 The four untimed spawn calls

The four `new-session` calls get a client timeout of 10 seconds. When it fires, the spawn does not assume failure. It runs `has-session` and reads the session's creation time (`session_created`, one-second resolution):

- **Present, and created at or after the spawn's start, rounded down to the second.** tmux created it slowly, and the spawn continues as a success.
- **Present but older.** It existed before this spawn, so the spawn fails with the existing error, exactly as `new-session` would have failed on a duplicate name today.
- **Absent.** The spawn checks once more after 1 second. If the session is still absent, the spawn fails with the existing "Failed to create tmux session" error.

There is no late `kill-session`. Session names are stable per topic or job (`tmuxNameFor`), so a late kill could hit a legitimate respawn. A session tmux creates after the failure is handled by the existing duplicate-session handling on the next spawn, as any orphan is today.

## 3. Security and lease safety

- **No new authority, no new surface.** No route, no config read at runtime, no new git verb. The diagnosis is log lines and in-memory counters.
- **The claim fix only refuses.** It adds one refusal condition and never allows a write that is refused today. Its failure direction is a claim delayed by one coordinator pass, and that only happens when a fresher renewal of the same lease exists.
- **The merge fix can only lengthen a lease toward its holder's latest renewal.** It never changes the holder or the epoch.
- **Lease signatures are checked as today.** The coordinator verifies the signature of any lease it reads.

## 4. Tests

- **`BlockingIntervalLog` and `SleepWakeDetector` (unit, real module):**
  - a 44 s gap with 42 s of `git-network` time logs both ring entries and the covered fraction;
  - a run of 900 ms calls is counted in the fraction with no named entry;
  - a wrapped ring and a just-started process are reported;
  - the verdict and wake recovery are identical with and without the log, on the same inputs.
- **Lines (unit).** A synchronous `push` logs start and end. A local call over 2 s logs an end line. A CLI process logs nothing.
- **Claim fix (unit, `GitLeaseStore` with fake git):**
  - a same-epoch, same-holder lease with a later expiry committed between decision and write is refused, the observed lease is the renewal, and the holder keeps the lease;
  - a committed lease older than `expected` (the git copy lagging a tunnel view) lets a valid claim through;
  - a higher committed epoch is refused, as today;
  - a pair with no remote applies the same check to its local copy.
- **Claim fix (unit, coordinator).** After a refusal, the next pass sees the renewal and does not claim. A source scan asserts every `casWrite` call passes `expected`.
- **Claim fix (integration, real git with a local bare remote).** Two coordinators: the holder renews at epoch N while the claimant's decision is based on the pre-renewal view. The claimant's write is refused, and the holder still holds.
- **`mergeLease` (unit).** A same-holder, same-epoch tie keeps the later expiry, in both argument orders. A tie between different holders is unchanged. `resolveRegistryConflict` with two renewals keeps the later one.
- **Spawn (unit, fake tmux):**
  - a timeout with the session present and newer continues;
  - present but older fails;
  - absent twice fails, and nothing is killed.

Every test file touched is run whole on the exact pushed tree before a test-line slot is requested.

## 5. Rollout and observation

- All four parts ship on for everyone, with no switch.
  - The diagnosis only adds log lines.
  - The claim fix and the merge fix close a live safety bug and only refuse or lengthen.
  - The spawn timeouts bound calls that had no bound.
- **Rollback** is a release revert. None of the parts writes new durable state, so a revert leaves nothing behind.
- **Observation:**
  - diagnosis lines on the Studio and the fleet, whenever a gap is logged;
  - claims refused as stale (`stale-renewal`), counted;
  - spawns that hit the client timeout, by outcome.

## Decision points touched

| decision point | classification | detail |
|---|---|---|
| Claim refusal on a fresher renewal | invariant; basis: irreversible-consequence; evidence: a claim written over a renewal its decision did not see takes a live holder's lease, and two machines can then both act as holder | refuse when same epoch, same holder, later expiry; otherwise today's checks |
| Claim refusal scope | invariant; basis: external-constraint; evidence: the coordinator's view can be newer than the git copy on tunnel-medium machines (effectiveView folds tunnel observations), so a byte-difference rule would block valid claims | strictly fresher copy of the same lease only |
| Same-epoch lease tie in mergeLease | invariant; basis: irreversible-consequence; evidence: the signature-bytes tie can keep the sooner-expiring renewal of the same holder, so a peer may take over a live holder | same holder keeps the later expiry; different holders keep the signature rule |
| Blocking diagnosis | judgment-candidate; floor: no diagnosis; arbiter: accumulators with no threshold, a ring of 32 named entries over 1 s, covered fraction logged | changes nothing the server does |
| Line thresholds | judgment-candidate; floor: no line; arbiter: every synchronous network git call gets start and end lines, and local calls get an end line over 2 s | server process only |
| Spawn client timeout | judgment-candidate; floor: today's unbounded wait; arbiter: 10 s, then the session's actual presence and creation time decide, with one recheck after 1 s and no late kill | four new-session calls |

## Multi-machine posture

- **The lease and the registry: unified,** unchanged. The claim fix and the merge fix change only how each machine decides and merges, the same way on every machine.
- **Diagnosis lines and the in-memory ring: machine-local by nature, not a feature surface.** They describe one process's own thread. They land in that machine's server log, which Post-Mortem already reads across the pool through the signed pool read, so the lines are effectively proxied for anyone who needs them.
- **Mixed pool.** A machine without the claim fix behaves as today. A machine with it refuses one more class of unsafe claim. They interoperate, because the lease record format is unchanged.

## Frontloaded Decisions

1. The scope is the diagnosis, the claim fix, the merge tie fix and the spawn timeouts. The async lease write moves to CMT-083 (dedicated lease ref, draft due 2026-12-04). Decided (CoS 338b098e).
2. The diagnosis changes no verdict and no recovery. Decided.
3. The claim fix refuses only on a strictly fresher copy of the same lease. Decided.
4. The merge tie fix applies only to same-holder ties. Decided.
5. The spawn calls get a 10 s client timeout, `has-session` decides, and there is no late kill. Decided (CoS ea5bedff).
6. Everything ships on, with no switch, because each part only adds logging, refuses an unsafe action, or bounds an unbounded call. Decided.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** not applicable: every part ships on, because each one only logs, refuses an unsafe claim, lengthens a lease toward its own holder's latest renewal, or bounds an unbounded call.
- **test-agent-live:** the claim-fix integration test on two coordinators sharing a real bare remote, and a spawn on a throwaway agent with a tmux wrapper that delays `new-session` past 10 s.
- **dev-agent-live:** Echo's Studio and M5 from release. Check the first diagnosis line on the next logged gap, and the stale-renewal refusal count.
- **graduation criterion:** not applicable: no switch to graduate. Review on 2026-12-15 that diagnosis lines appeared on at least one logged gap, and that no stale-renewal refusal blocked a claim a later pass did not also refuse.
- **fleet:** on at release, with the rest of the release.

## 6. Applicability, alternatives and sunset

- **Async lease git on the shared working copy (CMT-079 revisions 1 to 7).** Seven review rounds each found a new interaction between the lease and the shared working copy, the registry merge and the git-sync job. Round 7 found the git-sync job pushing this machine's own sequence number backwards. The design moves to CMT-083 on a dedicated lease ref. The full revision 7 is at commit e3bc53ca0, and its round log is in `docs/specs/reports/lease-git-off-event-loop-rounds-log.md`.
- **Changing the sleep/stall verdict from the diagnosis.** Deferred. It needs operating-system suspend evidence, and on macOS the clock behaviour during sleep could not be measured during review. The diagnosis alone answers the question the 09:05 freeze left open.
- **Byte-for-byte expected-lease check.** Rejected for the claim fix: tunnel-medium machines legitimately decide from a view newer than git.
- **Sunset:** none. These are permanent fixes.

## 7. Readers and handoffs

- Post-Mortem reads the diagnosis lines when a freeze or a lease lapse is next investigated, alongside the PR 4106 lease-lapse records.
- The Chief of Staff receives the stale-renewal refusal count at the 2026-12-15 review.
- CMT-083 (owner Echo, draft due 2026-12-04) carries the async lease write, starting from revision 7 and round 7's findings.
- Throughput owns the test line. The drills use throwaway agents and no shared test-line slot.
