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

**A claim can override a fresh renewal.** `LeaseCoordinator` decides to claim from its current view, builds a candidate with `fl.buildAcquisition(view.lease, …)`, and calls `store.casWrite(candidate)`. `GitLeaseStore.casWrite` then pulls and compares only epochs (`candidate.epoch <= committedEpoch` refuses). Suppose the holder renewed at the same epoch after the coordinator's view was taken. The renewal has the same epoch and holder, a higher nonce (every re-sign takes `nextNonce()`, which only rises per holder and is signed), and a later expiry. The pre-check passes, and the claim takes a live holder's lease. This is today's code, on machines that renew through git, which means machines with no tunnel medium. With a tunnel, renewals travel over the lease wire and reach the claimant's view that way. The git copy then holds only the acquisition, so this fix has no effect there, and CMT-083 covers that path.

**A registry merge can keep an older renewal.** `mergeLease` in `src/core/mergeRegistry.ts` keeps the higher epoch, and on a same-epoch tie keeps the lexically larger signature. That rule gives the same answer in any merge order, but the larger signature has nothing to do with which record is newer. Its only caller is `GitSync.resolveRegistryConflict`. So a git-sync conflict between two records of the same lease by the same holder can keep the older one. That older record can be a long planned-restart window, which `renewToTtlNow` deliberately replaced with a shorter one at the same epoch, because the store must never keep an unmarked long-expiry record (`LeaseCoordinator.ts` near 2327). It can also be a lease that its own tombstone (`expiresAt = now`) superseded.

**Four spawn calls can block without bound.** Session spawn finished three seconds before the Studio froze. Its tmux calls are marked and carry timeouts, except four `new-session` calls with none (`SessionManager.ts` lines 5267, 5763, 8848 and 9476 at main 3b3ef4e5). None was running when the detector fired, so the spawn is not the cause on current evidence. An untimed call on the only thread is still the same class of risk (CoS ea5bedff).

## 2. Design

### 2.1 Record blocking time, and name it in the log

A new module, `BlockingIntervalLog`, keeps two things in memory:

- **Per-tick accumulators.** For each kind (`git-network`, `git-local`, `tmux`), the total time spent in synchronous subprocess calls since the detector's last tick, with no lower threshold.
- **A ring of the 32 most recent named entries over 1 second.** Each entry holds the kind, a caller label, the start and end on the monotonic clock (wall clock for the log), and the outcome.

`SafeGitExecutor.execSync` and `readSync` are wrapped to write both, and so are the existing tmux `withSyncOp` sites. Async calls write neither, because they do not block the thread. `GitSyncManager.gitExec` today passes the same `operation` string for every call. It now takes a caller label from its caller, for example `lease.casWrite.push` or `registry-sync.push`.

When `SleepWakeDetector` sees a gap, it logs a diagnosis next to its existing verdict:

- the time inside the gap that overlapped instrumented synchronous calls, and that fraction. This is overlap, not proof of cause: a starved or suspended process also overlaps whatever call was outstanding;
- the ring entries that overlap the gap;
- how many named entries were lost if the ring wrapped since the last tick;
- `blocking-interval: unknown` if the process started inside the gap;
- when the fraction is low, the words `unattributed (CPU starvation, suspend, or synchronous work outside subprocess calls)`, so a reader is not misled by a small number.

Ring timestamps and the detector's gap are compared on the same monotonic clock.

**The diagnosis changes nothing the server does.** The sleep or stall verdict, wake recovery, the marker, its file mirror and the supervisor are all unchanged. The next freeze gets a record of which synchronous calls overlapped it, and that is all this change does. Changing the verdict on this evidence needs suspend evidence from the operating system, which this change does not attempt; the CMT-083 follow-up can.

Lines, from the server process only (CLI commands print nothing new):

- A synchronous network git call (`fetch`, `pull`, `push`, `ls-remote`) logs a start line and an end line with its duration, every time. A call the supervisor kills mid-way still leaves its start line.
- A synchronous local git call logs an end line only when it took longer than 2 seconds.

### 2.2 A claim never overrides a renewal it did not see

`LeaseStore.casWrite` gains an optional second argument, `expected: LeaseRecord | null`: the lease the coordinator's decision was based on. `LocalLeaseStore` accepts it and ignores it.

**Only the eligibility-decided claim passes it.** `acquireIfEligible` passes `view.lease`. This is the claim made because the coordinator judged the holder expired or not renewing, which is exactly the decision a missed renewal makes wrong. The other four call sites pass `null` and keep today's checks:
- `advanceEpochForContestedWin` acts once per tie between two named claimants.
- `acquireOnConsent`, `acquireOnHandbackConsent` and `acquireOnOwnerDecommission` take over from a live holder that a signed consent or permit has already authorized. `acquireOnHandbackConsent` spends its single-use token before writing.

These paths have no next pass, and the holder's liveness is not what they decide on. A refusal there would just fail a handover the holder agreed to. A source-scan test pins which call sites pass `expected` and which pass `null`.

`GitLeaseStore.casWrite`, after its existing pull and before its existing epoch check, compares the committed lease with `expected`. It refuses the write as a lost compare-and-swap with reason `stale-renewal`, returning the committed lease as observed, only when all of the following hold:

- `expected` is not null;
- the committed lease has the same epoch and the same holder as `expected`, and a **higher nonce**. Nonces only rise per holder and are part of the signed record, so a higher nonce means a later re-sign: a renewal, a shortened window, or a tombstone. A later re-sign makes the claim's decision stale whichever way the expiry moved;
- the committed holder is not this machine. A machine reclaiming its own lease is never refused on its own newer record. Otherwise a renewal saved locally whose push failed would keep `selfIssued` behind the store and refuse every later reclaim;
- the committed lease's signature verifies (`FencedLease.verifyLease`). A record with a bad signature never causes a refusal.

Everything else proceeds exactly as today, including the existing refusal of a higher committed epoch. A committed lease that is older than `expected` never refuses. On machines with the tunnel medium, the coordinator's view folds in tunnel observations and can legitimately be newer than the git copy.

**A verified later re-sign is proof the holder is alive.** `acquireIfEligible` retries a lost claim in the same call (its `while (true)` loop). On that second pass, `canAcquire` could still say `holder-presumed-dead` or `holder-not-renewing`, because a git renewal moves neither the registry `lastSeen` nor `freshObservedMonoMs`. So a refusal alone would be undone a moment later. When the store returns `stale-renewal`, the coordinator therefore does three things:
- it stamps `freshObservedMonoMs` for that holder with the current monotonic time, which is the same signal a tunnel observation sets;
- it keeps that holder out of the presumed-dead set while the holder's committed nonce keeps rising;
- it ends the call, returning false.

The next tick decides from the refused-against record. If that record is a live renewal, the holder is not claimable. If it is a tombstone or a shortened window that has since expired, a claim based on it is legitimate.

**The push is bound to the commit that was inspected.** The comparison reads the lease at the remote-tracking commit the pull just brought in, `<inspected>`. The claim's push carries `--force-with-lease=refs/heads/<branch>:<inspected>`, so the remote accepts it only if it has not moved since that inspection. Without this, another process could pull a renewal into the shared working copy between the comparison and the commit, and the claim would then be a fast-forward on top of the renewal. `GitSync.commitAndPush` gains an optional expected-remote argument for this. Its other callers are unchanged.

**A rejected claim is never published later.** Today, a rejected claim push leaves the claim commit in the local branch. The follow-up pull-rebase then conflicts on `registry.json`, and that error is swallowed. The next `GitSync.sync()` aborts the stuck rebase, merges, and resolves through `mergeLease`. Because the epoch is compared first, the claim at N+1 beats the renewal at N, and the claim is pushed after all. This is today's code.

So when the claim's push fails, `casWrite` first checks that HEAD is still exactly the claim commit it just made, by comparing commit ids. If it is, it runs `git reset --keep HEAD~1` before the follow-up pull. That is local and synchronous, and it keeps any other local changes. If HEAD is anything else, it does not touch the branch. It reports `claim-commit-not-at-head` through `DegradationReporter` and returns lost.

**Summary of the outcomes.** The store does not retry. A refusal returns a lost compare-and-swap with the observed renewal, and so does a rejected push. Either way the claim is never published, then or later.

### 2.3 Same-epoch ties: one total order, latest re-sign wins

`mergeLease` replaces its same-epoch signature tie with one total order over lease records: compare **epoch**, then **holder** (machine id, lexically), then **nonce**, then **signature** bytes.
- Within one holder at one epoch, the record with the higher nonce wins, which is the latest re-sign. That includes a deliberately shortened window and a tombstone.
- Between holders at one epoch, which should never happen, the lexically larger machine id wins. That rule exists only to be deterministic.

Because this is a total order on records, any number of replicas merging any number of records in any order converge on the same winner. The old signature rule converged too. Its defect is that it could pick an older re-sign. Two tests cover this:
- a same-holder fixture where the older record has the larger signature, which must lose;
- three same-epoch records (two from holder A, one from holder B) merged in every order.

**Mixed pool.** An un-upgraded machine still breaks ties by signature, so until the whole pool runs this release, the same conflict can resolve differently on an old machine. The fix is complete once every machine has it. Until then it removes the problem on upgraded machines, which is where git-sync conflicts are resolved for their own copies.

### 2.4 The four untimed spawn calls

Each of the four `new-session` calls now:
- carries a unique attempt id as a session environment variable (`new-session -e INSTAR_SPAWN_ATTEMPT=<uuid>`, supported since tmux 3.0; installed machines run 3.x);
- gets a client timeout of 10 seconds.

Only a timeout error takes the new path. Any other tmux error keeps today's handling. On a timeout, the spawn runs `show-environment -t =<name> INSTAR_SPAWN_ATTEMPT`, with the same 5-second limit as other tmux calls:

- **The value equals this attempt's id.** tmux created this spawn's session slowly, and the spawn continues as a success.
- **Anything else** (absent session, a different id, or a session from before the id existed) **means the spawn failed** with the existing "Failed to create tmux session" error. A session from someone else, including a same-name session from another spawn, is never mistaken for this one.

There is no recheck sleep, so nothing waits on the thread beyond the two bounded tmux calls. There is no late `kill-session`. Session names are stable per topic or job (`tmuxNameFor`), so a late kill could hit a legitimate respawn. If tmux creates the session after a failure, the existing duplicate-session handling deals with it on the next spawn, as it does with any orphan today.

All four sites are inside `try` blocks today, so a thrown failure reaches the existing failure path.

## 3. Security and lease safety

- **No new authority, no new surface.** No route, no config read at runtime, no new git verb. The diagnosis is log lines and in-memory counters.
- **The claim fix only refuses or withdraws.** It adds one refusal condition, an exact push expectation, and the removal of a claim commit that has already been rejected. None of these allows a write that is refused today. Removing the commit touches only a commit this call just made, verified by id. It runs only on the eligibility-decided claim. It never refuses a reclaim of this machine's own lease, and never acts on a record whose signature fails. At worst, a claim is delayed by one tick, and only when a validly signed, later re-sign of the same lease exists.
- **The merge fix keeps each holder's latest re-sign.** It never changes the epoch. Between two holders at the same epoch, which should not occur, the winner is decided by machine id instead of signature bytes.
- **Signatures.** The claim check verifies the committed record before refusing on it. Today's read path (`effectiveView` over `store.read()`) does not verify, and this spec does not change that. Anyone who can write to the git remote could already hold off claims with a higher epoch.

## 4. Tests

- **`BlockingIntervalLog` and `SleepWakeDetector` (unit, real module):**
  - a 44 s gap with 42 s of `git-network` time logs both ring entries and the covered fraction;
  - a run of 900 ms calls is counted in the fraction with no named entry;
  - a wrapped ring and a just-started process are reported;
  - the verdict and wake recovery are identical with and without the log, on the same inputs.
- **Lines (unit).** A synchronous `push` logs start and end. A local call over 2 s logs an end line. A CLI process logs nothing.
- **Claim fix (unit, `GitLeaseStore` with fake git):**
  - A later re-sign by the same holder at the same epoch (higher nonce), committed between decision and write, is refused as `stale-renewal`. The observed lease is the re-sign, and the holder keeps the lease. This covers a longer renewal, a shortened window and a tombstone.
  - A committed record older than `expected` (lower nonce, the git copy lagging a tunnel view) lets a valid claim through.
  - A committed record held by this machine is never refused (the failed-push reclaim case).
  - A committed record with a bad signature does not refuse.
  - `expected = null` behaves exactly as today.
  - A higher committed epoch is refused, as today.
- **Claim fix (unit, coordinator).**
  - A refusal while the holder was presumed dead or not renewing ends the call with no claim, and stamps the holder as observed alive.
  - On the next tick, a still-live renewal is not claimed. An expired tombstone or shortened window may be claimed. These are separate cases.
  - A consent handover during an active renewal still succeeds, because the consent paths pass `null`.
  - A source scan pins that only `acquireIfEligible` passes `expected`.
- **Claim fix (integration, real git with a local bare remote).**
  - (a) The holder renews at epoch N before the claimant's pull, while the claimant decided on the pre-renewal view: refused.
  - (b) The claimant is paused after the comparison. The holder's renewal is pushed, and also pulled into the claimant's working copy by a separate process. The claimant resumes, and its push is rejected by the expectation and returns lost. Its claim commit is removed.
  - (c) After (b), one full `GitSync.sync()` runs on the claimant. The remote still holds the renewal.
  - In all three cases the holder still holds.
  - (d) If HEAD has moved past the claim commit, the branch is left alone and the degradation event is reported.
- **`mergeLease` (unit).**
  - A same-holder fixture where the older record has the larger signature: the older record loses.
  - Three same-epoch records (two from holder A with different nonces, one from holder B), merged in all six orders, give one winner.
  - A shortened window with a higher nonce beats the longer window with a lower one.
  - `resolveRegistryConflict` with two re-signs keeps the higher nonce.
- **Spawn (unit, fake tmux):**
  - A timeout where the session carries this attempt's id continues.
  - A same-name session with another id, or none, fails.
  - An absent session fails, and nothing is killed.
  - A non-timeout tmux error keeps today's path.

Every test file touched is run whole on the exact pushed tree before a test-line slot is requested.

## 5. Rollout and observation

- All four parts ship on for everyone, with no switch.
  - The diagnosis only adds log lines.
  - The claim fix and the merge fix close a live safety bug on upgraded machines. The claim fix only refuses, and the merge fix keeps each holder's latest re-sign.
  - The spawn timeouts bound calls that had no bound.
- **Rollback** is a release revert. None of the parts writes new durable state, so a revert leaves nothing behind.
- **Observation:**
  - diagnosis lines on the Studio and the fleet, whenever a gap is logged;
  - claims refused as stale (`stale-renewal`), counted;
  - spawns that hit the client timeout, by outcome.

## Decision points touched

| decision point | classification | detail |
|---|---|---|
| Claim refusal on a later re-sign | invariant; basis: irreversible-consequence; evidence: a claim written over a re-sign its decision did not see takes a live holder's lease, so two machines can both act as holder | refuse when same epoch, same holder, higher nonce, valid signature, holder not this machine |
| Claim refusal freshness field | invariant; basis: enumerable-domain; evidence: nonces rise strictly per holder and are signed (LeaseCoordinator nextNonce; tombstone comment "strictly > our last renewal nonce"), while expiry can move either way (renewToTtlNow shortens it, a tombstone sets it to now) | nonce, never expiry |
| Claim refusal scope | invariant; basis: external-constraint; evidence: consent, handback, decommission and contested-win paths act once on an authorized or named claim (handback spends its token first), and the coordinator's view can be newer than git on tunnel machines | only acquireIfEligible passes expected; never refuses this machine's own lease; never refuses on an older committed record |
| Refusal as proof of life | invariant; basis: irreversible-consequence; evidence: acquireIfEligible retries a lost claim in the same call, and presumed-dead or not-renewing signals do not move on a git renewal, so without this the refusal is undone on the next pass | stamp freshObservedMonoMs, exclude from presumed-dead while the nonce rises, end the call |
| Claim push expectation | invariant; basis: irreversible-consequence; evidence: another process can pull a renewal into the shared working copy between comparison and commit, making the claim a fast-forward over it | --force-with-lease to the inspected remote-tracking commit |
| Undo a rejected claim commit | invariant; basis: irreversible-consequence; evidence: a rejected claim commit left in the branch is later merged by GitSync.sync and wins on epoch (mergeRegistry compares epoch first) | reset --keep HEAD~1 only when HEAD is exactly the claim commit; otherwise report and leave the branch |
| Same-epoch lease order in mergeLease | invariant; basis: irreversible-consequence; evidence: the signature-bytes tie can keep an older re-sign (a long window the coordinator shortened, or a tombstoned lease), and a pairwise rule can diverge across three replicas | total order: epoch, holder, nonce, signature |
| Blocking diagnosis | judgment-candidate; floor: no diagnosis; arbiter: accumulators with no threshold, a ring of 32 named entries over 1 s, covered fraction logged | changes nothing the server does |
| Line thresholds | judgment-candidate; floor: no line; arbiter: every synchronous network git call gets start and end lines, and local calls get an end line over 2 s | server process only |
| Spawn client timeout | judgment-candidate; floor: today's unbounded wait; arbiter: 10 s, then the session's attempt id decides success or failure; no recheck sleep and no late kill | four new-session calls |
| Spawn attempt identity | invariant; basis: enumerable-domain; evidence: the session either carries this attempt's id or it does not; a creation-time check cannot tell same-second or concurrent same-name sessions apart | INSTAR_SPAWN_ATTEMPT set at creation |

## Multi-machine posture

- **The lease and the registry: unified,** unchanged. The claim fix and the merge fix change only how each machine decides and merges, the same way on every machine.
- **Diagnosis lines and the in-memory ring: machine-local by nature, not a feature surface.** They describe one process's own thread. They land in that machine's server log, which Post-Mortem already reads across the pool through the signed pool read, so the lines are effectively proxied for anyone who needs them.
- **Mixed pool.**
  - A machine without the claim fix behaves as today. A machine with it refuses one more class of unsafe claim. They interoperate, because the lease record format is unchanged.
  - Merge ties resolve the new way only on upgraded machines (§2.3), so the merge fix is complete once the whole pool runs the release.

## Frontloaded Decisions

1. The scope is the diagnosis, the claim fix, the merge tie fix and the spawn timeouts. The async lease write moves to CMT-083 (dedicated lease ref, draft due 2026-12-04). Decided (CoS 338b098e).
2. The diagnosis changes no verdict and no recovery. Decided.
3. The claim fix runs only on `acquireIfEligible`. It refuses only on a validly signed, higher-nonce re-sign of the same lease by another holder. A refusal is treated as proof of life and ends the call. The claim's push carries an expectation of the inspected remote commit. A rejected claim's own commit is removed when it is exactly at HEAD. Decided.
4. `mergeLease` uses a total order: epoch, holder, nonce, signature. Decided.
5. The spawn calls carry an attempt id and get a 10 s client timeout. The attempt id decides the result. There is no recheck sleep and no late kill. Decided (CoS ea5bedff).
6. Everything ships on, with no switch, because each part only adds logging, refuses an unsafe action, or bounds an unbounded call. Decided.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** not applicable: every part ships on, because each one only logs, refuses an unsafe claim, keeps each holder's latest re-sign, or bounds an unbounded call.
- **test-agent-live:** the claim-fix integration test on two coordinators sharing a real bare remote, and a spawn on a throwaway agent with a tmux wrapper that delays `new-session` past 10 s.
- **dev-agent-live:** Echo's Studio and M5 from release. Check the first diagnosis line on the next logged gap, and the stale-renewal refusal count.
- **graduation criterion:** not applicable: no switch to graduate. A review on 2026-12-15, registered as a tracked commitment when the PR merges, counts two things on development agents:
  - diagnosis lines on logged gaps;
  - `stale-renewal` refusals, each logged with the refused-against holder and nonce. The next `acquireIfEligible` decision line also carries the nonce it decided on, so a reviewer can check that each refusal was followed by a pass that did not claim, or by a claim at a later lease state;
  - `claim-commit-not-at-head` events, which should be zero.
- **fleet:** on at release, with the rest of the release.
- **ladder:** not applicable: on-by-default lease safety and diagnosis fixes with no switch.

## 6. Applicability, alternatives and sunset

- **Async lease git on the shared working copy (CMT-079 revisions 1 to 7).** Seven review rounds each found a new interaction between the lease and the shared working copy, the registry merge and the git-sync job. Round 7 found the git-sync job pushing this machine's own sequence number backwards. The design moves to CMT-083 on a dedicated lease ref. The full revision 7 is at commit e3bc53ca0, and its round log is in `docs/specs/reports/lease-git-off-event-loop-rounds-log.md`.
- **Changing the sleep/stall verdict from the diagnosis.** Deferred. It needs operating-system suspend evidence, and on macOS the clock behaviour during sleep could not be measured during review. The diagnosis alone answers the question the 09:05 freeze left open.
- **Byte-for-byte expected-lease check.** Rejected for the claim fix: tunnel-medium machines legitimately decide from a view newer than git.
- **Freshness by expiry.** Rejected in narrow round 1: a shortened window and a tombstone are newer but expire sooner.
- **Applying the check on the consent and decommission paths.** Rejected in narrow round 1: those paths act once on an authorized takeover, so a refusal would just fail the handover.
- **Sunset:** none. These are permanent fixes.

## 7. Readers and handoffs

- Post-Mortem reads the diagnosis lines when a freeze or a lease lapse is next investigated, alongside the PR 4106 lease-lapse records.
- The Chief of Staff receives the stale-renewal refusal count at the 2026-12-15 review.
- CMT-083 (owner Echo, draft due 2026-12-04) carries the async lease write, starting from revision 7 and round 7's findings.
- Throughput owns the test line. The drills use throwaway agents and no shared test-line slot.
