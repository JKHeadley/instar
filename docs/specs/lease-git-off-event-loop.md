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
- the committed lease's signature verifies (`FencedLease.verifyLease`). A record with a bad signature never causes a refusal. `GitLeaseStoreDeps` gains a `verifyLease` dependency, wired from the `fencedLease` that `server.ts` already builds just before the store. A wiring test proves the store gets the real verifier, not a stub.

Everything else proceeds exactly as today, including the existing refusal of a higher committed epoch. A committed lease that is older than `expected` never refuses. On machines with the tunnel medium, the coordinator's view folds in tunnel observations and can legitimately be newer than the git copy.

**A verified git re-sign counts as renewal freshness.** With liveness on, the presumed-dead check (`leaseLiveness.ts` around 136-151) treats a holder as alive when a router receipt or a renewal observation is fresh. Today only a tunnel observation stamps renewal freshness (`freshObservedMonoMs`, `LeaseCoordinator.ts` around 717). A renewal that arrives through git never does. So a claimant that has already pulled a holder's renewal can still judge that holder presumed dead or not renewing, and claim a lease the holder signed and is still inside. Whether that happens depends only on whether the claimant saw the renewal before or during its write.

This spec closes that gap with a separate, narrowly read piece of evidence. Stamping git observations into `freshObservedMonoMs` itself would change at least four other readers, and the review found each one: the Chief of Staff's `holderFresh` command check, the `holder-not-renewing` takeover (which today fails closed without a tunnel stamp), the solo-captain `allPeersPresumedGone` input, and the boot-hold dead set. So git observations get their own map, `gitRenewalObservedMonoMs`.

**When it is stamped.** Whenever the coordinator reads a lease from the git store (`effectiveView` over `store.read()`, and the observed record of a `stale-renewal` refusal), it stamps `gitRenewalObservedMonoMs[holder]` with the current monotonic time only if all of these hold:
- the holder is not this machine;
- the record's signature verifies;
- it is unexpired;
- this process has already seen an earlier record from that holder, and this record is newer by the existing `(epoch, nonce)` comparison, through the same `lastObservedNonce` and `lastObservedNonceEpoch` maps the tunnel fold-in uses.

The first record seen from a holder after a restart only sets the baseline and stamps nothing. A first read proves who signed the record, not that the holder signed anything recently. So a restart cannot manufacture liveness, and an acquisition-only git copy on a tunnel machine stamps nothing.

**Who reads it.** One reader treats it as alive-evidence, and one treats it as a veto. Nothing else reads it.
- **The presumed-dead check** in `leaseLiveness.peerDead` treats a holder as alive when `gitRenewalObservedMonoMs` is within `failoverThresholdMs` **and** the stamped record has not expired. The expiry lives in the same map entry and is checked against the wall clock. Only this new path uses that wall-clock check; tunnel freshness stays as it is.
- **The `holder-not-renewing` takeover** treats a fresh git stamp as a **veto**: a holder with a fresh git stamp is not "not renewing". A git stamp never starts or feeds that takeover's clock, so on git-only machines that takeover stays closed exactly as today.

`freshObservedMonoMs`, `freshRenewalWithin`, `lastRenewalObservedMono`, the Chief of Staff's `holderFresh`, `allPeersPresumedGone`, the solo-captain hold and the boot-hold dead set are all unchanged. A source-scan test pins `gitRenewalObservedMonoMs` to its two readers.

**A refusal ends the attempt.** When the store returns `stale-renewal`, `acquireIfEligible` returns false instead of retrying in its loop. The refusal's observed record has the higher nonce, so it stamps the git map, as long as the record from the decision had already set a baseline for that holder. The next tick then decides from a view that contains the renewal. `peerTakeoverEligible()`, the hint that wakes acquisition on a fast pull, reads the presumed-dead result, so it stops waking acquisition for that holder too.

**The remaining residual.** After a claimant restart, it needs to see two git records from a holder before the git map can vouch for that holder. Until then, a claim decided on a presumed-dead verdict over an unexpired record is possible, exactly as today. The in-write refusal still catches a renewal that arrives during the claim's own pull.

`casWrite`'s result type gains an optional `reason` field, which carries `stale-renewal`.

**What this fix does not change.** The claim's commit and push stay exactly as today: no new git operation, flag or reset. Three pre-existing hazards of claiming on the shared working copy stay open:

- a renewal that reaches the remote after the comparison makes the claim's plain push fail as non-fast-forward, as today;
- a rejected claim commit stays in the local branch, and a later `GitSync.sync()` can merge it and win on epoch;
- a push whose acknowledgment is lost has an unknown outcome.

Round 3 showed that fixing these on the shared working copy brings new risks. A forced push with an expectation can overwrite history after a half-failed pull, the `push -u` fallback skips the expectation, and a reset can fail or race. They are now the first requirements of CMT-083, where a claim built and pushed from a dedicated lease ref avoids them by construction. This spec closes the larger, more common gap: a claim decided on a stale view of a holder that renewed, whether the claimant saw the renewal before deciding or during its write.

### 2.3 Same-epoch ties: one total order, latest re-sign wins

`mergeLease` replaces its same-epoch signature tie with one total order over lease records: compare **epoch**, then **holder** (machine id, lexically), then **nonce**, then **signature** bytes.
- Within one holder at one epoch, the record with the higher nonce wins, which is the latest re-sign. That includes a deliberately shortened window and a tombstone.
- Between holders at one epoch, which should never happen, the lexically larger machine id wins. That rule exists only to be deterministic.

Because this is a total order on records, any number of replicas merging any number of records in any order converge on the same winner. The old signature rule converged too. Its defect is that it could pick an older re-sign. Two tests cover this:
- a same-holder fixture where the older record has the larger signature, which must lose;
- three same-epoch records (two from holder A, one from holder B) merged in every order.

**Signatures and nonces in the merge.** `mergeLease` does not verify signatures, today or after this change. A same-holder, same-epoch record with a forged higher nonce would win the merge, and the reader then refuses to act on it, because the claim check and the git renewal map both verify. That is the same exposure as today's forged higher epoch: anyone who can write to the remote can already do that. The nonce is restart-safe. `nextNonce()` is the larger of its counter plus one and wall-clock milliseconds, seeded from this machine's own verified lease. It is not the registry `syncSequence` that round 7 found going backwards.

**Mixed pool.** An un-upgraded machine still breaks ties by signature, so until the whole pool runs this release, the same conflict can resolve differently on an old machine. The fix is complete once every machine has it. Until then it removes the problem on upgraded machines, which is where git-sync conflicts are resolved for their own copies.

### 2.4 The four untimed spawn calls

Each of the four `new-session` calls now:
- already passes `-e INSTAR_SESSION_ID=<fresh id per spawn>`. That id is the attempt identity; no new variable is added;
- gets a client timeout of 10 seconds, enforced with `killSignal: 'SIGKILL'`, so a client that ignores `SIGTERM` still returns control to the thread.

Only a timeout error takes the new path. Any other tmux error keeps today's handling. On a timeout, the spawn runs `show-environment -t =<name> INSTAR_SESSION_ID`, with a 5-second limit, also enforced with `SIGKILL`. The worst case on the thread is therefore 15 seconds. That is far below the roughly 60 seconds of failed health checks after which the supervisor restarts the server.

- **The value equals this attempt's id.** tmux created this spawn's session slowly, and the spawn continues as a success.
- **Anything else** (absent session, a different id, or a session from before the id existed) **means the spawn failed** with the existing "Failed to create tmux session" error. A session from someone else, including a same-name session from another spawn, is never mistaken for this one.

There is no recheck sleep, so nothing waits on the thread beyond the two bounded tmux calls. There is no late `kill-session`. Session names are stable per topic or job (`tmuxNameFor`), so a late kill could hit a legitimate respawn. If tmux creates the session after a failure, the existing duplicate-session handling deals with it on the next spawn, as it does with any orphan today.

All four sites are inside `try` blocks today, so a thrown failure reaches the existing failure path.

## 3. Security and lease safety

- **No new authority, no new surface.** No route, no config read at runtime, no new git verb. The diagnosis is log lines and in-memory counters.
- **The claim fix only refuses or delays.** It adds one refusal condition and one piece of alive-evidence, the git renewal map. Only the presumed-dead check reads that map, and it can only veto the not-renewing takeover. It adds no git operation, never allows a write that is refused today, and changes no other reader of liveness or freshness, including the Chief of Staff's command check.
- **Failover delay, stated precisely.** A refusal ends one attempt. A git stamp then keeps a holder from being presumed dead for at most `failoverThresholdMs` after the last observed re-sign, and never past that re-sign's expiry. A holder that signed a renewal and then died is therefore claimable once its git stamp lapses or its lease expires, whichever comes first, just as it would be if the renewal had arrived over the tunnel. It runs only on the eligibility-decided claim. It never refuses a reclaim of this machine's own lease, and never acts on a record whose signature fails. At worst, a claim is delayed by one tick, and only when a validly signed, later re-sign of the same lease exists.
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
  - A refusal ends the call with no claim.
  - Case 1, renewal seen before deciding, with a baseline already set: a verified, unexpired, newer git re-sign stamps the git map, the holder is not presumed dead, and there is no claim.
  - The first record after a restart sets the baseline only, and stamps nothing.
  - An acquisition-only git copy stamps nothing.
  - This machine's own records never stamp.
  - A fresh git stamp vetoes `holder-not-renewing`, but cannot open that takeover where no tunnel stamp exists.
  - `freshRenewalWithin`, the Chief of Staff's `holderFresh` check, `allPeersPresumedGone` and the boot-hold dead set behave exactly as before for the same inputs.
  - A source scan pins the git map to its two readers.
  - Case 2, renewal seen during the write: the claim is refused, and the next tick sees the stamped renewal and makes no claim.
  - After a restart, the residual is stated: the in-write refusal still catches a renewal that arrives in the claim's own pull.
  - A re-read with no higher nonce stamps nothing, and a holder that stops renewing becomes presumed dead on today's schedule.
  - An expired record (a tombstone or a run-out window) stamps nothing, and the lease is claimable on expiry.
  - A record with a bad signature stamps nothing.
  - A consent handover during an active renewal still succeeds, because the consent paths pass `null`.
  - A source scan pins that only `acquireIfEligible` passes `expected`.
- **Claim fix (integration, real git with a local bare remote).**
  - (a) The holder renews at epoch N before the claimant's pull, while the claimant decided on the pre-renewal view: refused.
  - The holder still holds in case (a).
  - (b) The holder's renewal is acknowledged by the remote after the claimant's comparison. The claimant's push is then rejected as non-fast-forward, and the remote's lease is the holder's renewal.
  - The later-merge and lost-acknowledgment hazards are named as CMT-083 requirements and not asserted here.
- **`mergeLease` (unit).**
  - A same-holder fixture where the older record has the larger signature: the older record loses.
  - Three same-epoch records (two from holder A with different nonces, one from holder B), merged in all six orders, give one winner.
  - A shortened window with a higher nonce beats the longer window with a lower one.
  - `resolveRegistryConflict` with two re-signs keeps the higher nonce.
- **Spawn (real tmux, throwaway agent):** a wrapper script that ignores `SIGTERM` and sleeps 30 seconds stands in for `tmux new-session`. The thread resumes within 10 seconds plus a small margin, measured by a 100 ms timer. The same check runs for `show-environment`.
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
| Git re-sign as alive-evidence | invariant; basis: irreversible-consequence; evidence: presumed-dead with liveness on is router receipt or renewal freshness (leaseLiveness.ts), and only tunnel observations count today, so a claimant can take a lease the holder signed and is still inside; freshObservedMonoMs has other readers (ChiefOfStaffActionProtocol holderFresh, holder-not-renewing, allPeersPresumedGone, boot hold), so git evidence must not enter it | separate gitRenewalObservedMonoMs, stamped only on a verified, unexpired, newer record after a baseline, never for self; read only by presumed-dead (alive within failoverThresholdMs and before the record's expiry) and as a veto on holder-not-renewing |
| Refusal ends the call | invariant; basis: irreversible-consequence; evidence: acquireIfEligible retries a lost claim in the same loop, so a refusal must end the call or the retry can claim | return false on stale-renewal |
| Same-epoch lease order in mergeLease | invariant; basis: irreversible-consequence; evidence: the signature-bytes tie can keep an older re-sign (a long window the coordinator shortened, or a tombstoned lease), and a pairwise rule can diverge across three replicas | total order: epoch, holder, nonce, signature |
| Blocking diagnosis | judgment-candidate; floor: no diagnosis; arbiter: accumulators with no threshold, a ring of 32 named entries over 1 s, covered fraction logged | changes nothing the server does |
| Line thresholds | judgment-candidate; floor: no line; arbiter: every synchronous network git call gets start and end lines, and local calls get an end line over 2 s | server process only |
| Spawn client timeout | judgment-candidate; floor: today's unbounded wait; arbiter: 10 s, then the session's attempt id decides success or failure; no recheck sleep and no late kill | four new-session calls |
| Spawn attempt identity | invariant; basis: enumerable-domain; evidence: the session either carries this attempt's id or it does not; a creation-time check cannot tell same-second or concurrent same-name sessions apart | INSTAR_SESSION_ID, already set at creation |

## Multi-machine posture

- **The lease and the registry: unified,** unchanged. The claim fix and the merge fix change only how each machine decides and merges, the same way on every machine.
- **Diagnosis lines and the in-memory ring: machine-local by nature, not a feature surface.** They describe one process's own thread. They land in that machine's server log, which Post-Mortem already reads across the pool through the signed pool read, so the lines are effectively proxied for anyone who needs them.
- **Mixed pool.**
  - A machine without the claim fix behaves as today. A machine with it refuses one more class of unsafe claim. They interoperate, because the lease record format is unchanged.
  - Merge ties resolve the new way only on upgraded machines (§2.3), so the merge fix is complete once the whole pool runs the release.

## Frontloaded Decisions

1. The scope is the diagnosis, the claim fix, the merge tie fix and the spawn timeouts. The async lease write moves to CMT-083 (dedicated lease ref, draft due 2026-12-04). Decided (CoS 338b098e).
2. The diagnosis changes no verdict and no recovery. Decided.
3. The claim fix runs only on `acquireIfEligible`. It refuses only on a validly signed, higher-nonce re-sign of the same lease by another holder. A verified, unexpired, newer git re-sign seen after a baseline stamps a separate git renewal map. Only the presumed-dead check reads it, and it can only veto the not-renewing takeover. A refusal ends the call. The claim's commit and push are unchanged; the post-comparison race, the rejected-claim commit and the lost acknowledgment go to CMT-083. Decided.
4. `mergeLease` uses a total order: epoch, holder, nonce, signature. Decided.
5. The spawn calls carry an attempt id and get a 10 s client timeout. The attempt id decides the result. There is no recheck sleep and no late kill. Decided (CoS ea5bedff).
6. Everything ships on, with no switch, because each part only adds logging, refuses an unsafe action, or bounds an unbounded call. Decided.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** not applicable: every part ships on, because each one only logs, refuses an unsafe claim, keeps each holder's latest re-sign, or bounds an unbounded call.
- **test-agent-live:** the claim-fix integration test on two coordinators sharing a real bare remote, and a spawn on a throwaway agent with a tmux wrapper that delays `new-session` past 10 s.
- **dev-agent-live:** Echo's Studio and M5 from release. Check the first diagnosis line on the next logged gap, and the stale-renewal refusal count.
- **graduation criterion:** not applicable: no switch to graduate. A review on 2026-12-15, registered as a tracked commitment when the PR merges, counts three things on development agents:
  - diagnosis lines on logged gaps;
  - `stale-renewal` refusals, each logged with the refused-against holder and nonce and the decision reason (`current-lease-expired`, `holder-presumed-dead`, `holder-not-renewing`), counted per reason. The next `acquireIfEligible` decision line also carries the nonce it decided on, so a reviewer can check that each refusal was followed by a pass that did not claim, or by a claim at a later lease state;
  - git renewal stamps, by holder, and presumed-dead verdicts they prevented.
- **fleet:** on at release, with the rest of the release.
- **ladder:** not applicable: on-by-default lease safety and diagnosis fixes with no switch.

## 6. Applicability, alternatives and sunset

- **Async lease git on the shared working copy (CMT-079 revisions 1 to 7).** Seven review rounds each found a new interaction between the lease and the shared working copy, the registry merge and the git-sync job. Round 7 found the git-sync job pushing this machine's own sequence number backwards. The design moves to CMT-083 on a dedicated lease ref. The full revision 7 is at commit e3bc53ca0, and its round log is in `docs/specs/reports/lease-git-off-event-loop-rounds-log.md`.
- **Changing the sleep/stall verdict from the diagnosis.** Deferred. It needs operating-system suspend evidence, and on macOS the clock behaviour during sleep could not be measured during review. The diagnosis alone answers the question the 09:05 freeze left open.
- **Byte-for-byte expected-lease check.** Rejected for the claim fix: tunnel-medium machines legitimately decide from a view newer than git.
- **Freshness by expiry.** Rejected in narrow round 1: a shortened window and a tombstone are newer but expire sooner.
- **Holding claims until the refused-against record's expiry (narrow revision 4).** Rejected in narrow round 4. The hold depended on when the claimant saw the renewal, did not survive a restart, and could outlive a later shortening. Treating a verified git re-sign as renewal freshness fixes the cause instead.
- **Binding the claim push to the inspected commit and undoing a rejected claim commit (narrow revision 3).** Rejected in narrow round 3, and moved to CMT-083: on the shared working copy, a forced push with an expectation can overwrite history after a half-failed pull, the `push -u` fallback skips the expectation, and a reset can fail or race.
- **Applying the check on the consent and decommission paths.** Rejected in narrow round 1: those paths act once on an authorized takeover, so a refusal would just fail the handover.
- **Sunset:** none. These are permanent fixes.

## 7. Readers and handoffs

- Post-Mortem reads the diagnosis lines when a freeze or a lease lapse is next investigated, alongside the PR 4106 lease-lapse records.
- The Chief of Staff receives the stale-renewal refusal count at the 2026-12-15 review.
- CMT-083 (owner Echo, draft due 2026-12-04) carries the async lease write, starting from revision 7 and round 7's findings. Its first requirements are:
  - the git-sync job pushing this machine's sequence number backwards;
  - a renewal reaching the remote after a claim's comparison;
  - a rejected claim commit that a later sync merges and publishes;
  - a claim push whose acknowledgment is lost.
- Throughput owns the test line. The drills use throwaway agents and no shared test-line slot.
