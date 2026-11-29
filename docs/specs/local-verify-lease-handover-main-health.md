---
title: "Local Verify: a lead handover alone does not make main suspect"
slug: "local-verify-lease-handover-main-health"
author: "echo"
status: draft-convergence-failed
convergence: "NOT converged. Six rounds run on 2026-11-28 (the cap for this size): five internal lenses plus codex-cli gpt-6.2-astra each round. Round 6: the internal lenses raised no design points; the outside model raised 3, all about crash durability of main-health.json (see Left behind). No convergence tag. Not approved. The decision on how to proceed is with the Chief of Staff."
build-parked: "2026-11-28 by the Chief of Staff (session messages 42f61800 and 72fb0cd5): converge now; the build waits for the Post-Mortem lease-lapse cause, due 2026-11-29 12:00 PST"
date: 2026-11-28
parent-spec: "local-verify-merge-authority"
parent-principle: "Verify the State, Not Its Symbol"
eli16-overview: local-verify-lease-handover-main-health.eli16.md
---

# Local Verify: a lead handover alone does not make main suspect

## Problem statement

When the verifier lease comes back to a machine after another machine held it, `MainHealth.load` puts `main` into `main-suspect` (reason `lease-epoch-gap` or `lease-foreign`) until a full `main` verify is green. While `main` is suspect, merges are limited to the repair exception of the parent spec (a pull request whose green record is based on `main`'s current head), and the one verify slot goes to `main` first.

Measured on the coordinator (the Studio), from `logs/local-verify.jsonl`, Pacific time:

| Lease lost | Holder in between | Lease back | Epoch | `main` head at return | Last green head | `main` suspect until | Hold |
|---|---|---|---|---|---|---|---|
| Fri 27 Nov 21:06:02 | Mac Mini (`m_4cbc0d4a`) | 21:22:37 | 23837 to 23840 | `4185b651` (release commit of `f0c9fbd2`, the merge of pull request 4032) | `481f346c` | 22:42 | 80 min |
| Sat 28 Nov 09:02:24 | Mac Mini (`m_4cbc0d4a`) | 09:23:48 | 23840 to 23843 | `3c1501ac` (release commit of `8690917b`) | `8690917b` | 11:35 | 132 min |
| Sat 28 Nov 17:58:24 | Mac Mini (`m_4cbc0d4a`) | 18:12:12 | 23843 to 23845 | `5f435864` | (`main` was already red) | | |

In none of the three did `main` move while the lease was away (`git log origin/main --first-parent`: no commit between 20:42:53 and 21:22 on Friday, none between 08:02:34 and 10:28:18 on Saturday morning).

The two completed holds differ in one way that matters:

- **Saturday morning:** `main`'s head was the release commit of the head this machine had verified green at 08:40. Nothing on `main` was unverified. The `main` verify that followed (of `3c1501ac`, finished 10:05) re-tested content this machine had already passed, and failed on a known flaky test. The two after it (finished 11:05 failed, 11:35 green) were of `95305b7e`, the merge of pull request 4051 at 10:28, and were owed whatever the lease did. The 08:40 green was this machine's own run under the verifier it was still running at 09:23: the M5 Pro had been fenced out since 03:16, `mainOnPeers` was off until 16:57, and the Studio ran one install (1.3.2128) from its 07:50 restart until 16:22; the 09:12 restart was a role change on the same install.
- **Friday:** `main` carried one merge (pull request 4032) that this machine had not yet verified. A `main` verify was owed whatever the lease did.

This spec removes the first kind of hold. It does not touch the second.

**The same pattern over a week.** From all four log files, 22 to 28 November: the Studio acquired the lease after a foreign holder 14 times. Ten of those put a healthy `main` into `main-suspect`, for 1,165 minutes in total; for comparison, holds started by a first failure of a `main` verify were 15 episodes and 915 minutes. Two of the ten were of the first kind (the head was the release commit of the last green head): Monday 23 Nov 11:01 (391 minutes, two failed `main` verifies inside it) and Saturday 28 Nov 09:23 (132 minutes). The other eight (642 minutes) had an unverified change on `main` at the hand-back. Script: `.instar/reports/pipeline-strategy/lease-holds.py` in the Pipeline Strategy reports. For the Monday case it was not checked that the stored green was a local one under the same verifier.

The parent spec accepted the cost on the grounds that "a lease move is rare compared with a restart" (docs/specs/local-verify-merge-authority.md:239). Three moves in two days show it is not rare enough to ignore.

Two causes are being worked elsewhere and are not treated here:

- why the Studio's lease renewal lapses (Post-Mortem session, diagnosis due Sunday 29 Nov 12:00 PST);
- making the Mac Mini ineligible for the lead lease while the Studio is alive (Machine Stewardship, Chief of Staff decision 28 Nov 18:02).

Those reduce how often the lease flaps away and back. This spec reduces what a flap costs when `main` is already verified. It gives nothing to a true failover: a machine that takes the lease for the first time has no green head of its own, and a machine that returns after the other holder merged finds a head it has not verified. Both are left exactly as today (see "Left behind").

The cause, at `origin/main` 5f435864:

- `StatusReconciler.pass` (src/localVerify/StatusReconciler.ts:400-404) calls `onAcquired` when this machine holds the lease and did not before, or the epoch changed. `onAcquired` (lines 343-351) sets `foreignHolder` when it saw another holder while it was not the holder, and calls `LocalVerifyService.onLeaseAcquired`.
- `onLeaseAcquired` (src/localVerify/LocalVerifyService.ts:1652-1660) calls `MainHealth.load({ foreignHolder, epoch })` and sets `mainObs.immediate = true`, so a `main` verify is enqueued at the first head read.
- `MainHealth.load` (src/localVerify/mainHealth.ts:391-417): on `foreignHolder`, or a stored epoch that is neither the new epoch nor one less, it sets `main-suspect` with reason `lease-foreign` or `lease-epoch-gap`, and makes the age of the oldest unverified merge unknown. The comment gives the reason: "Another machine held the lease in between: what merged meanwhile is not known here".
- `main`'s head is read after that, in the same pass (`readMainHead`, StatusReconciler.ts:420, then `noteMainHead`). So the rule never looks at the one fact that says whether anything is unverified.

## Proposed design

Parent standard: *Verify the State, Not Its Symbol*. Today's rule treats a symbol (the lease changed hands) as proof of a state (`main` may hold something unverified) without reading the state, which is one read away.

One sentence: after a handover, if `main`'s head is the head this machine itself last verified green (or the release commit of that head), nothing on `main` is unverified by this machine, so its earlier healthy judgement is restored. In every other case the behaviour is today's.

`lastGreenHead` is already in this machine's `main-health.json`, written in the same atomic write as each green verify, and already restored by `load` after a restart. But the watermark does not say who produced that green: with `mainOnPeers` on, a peer's `main` result can set `lastGreenHead` (LocalVerifyService.ts:4396-4397, "peers can write `lastGreenHead`"), and a green from before a verifier or policy change is not one the current rules would reuse (the journal index filters on both, LocalVerifyService.ts:1818).

So one optional field is added, `lastGreenBy`, written by `MainHealth.onVerify` in the same write as `lastGreenHead`: `{ source: 'local' | 'peer', verifierVersion, policyHash }`. `onVerify` gains one optional parameter `by` for it, passed by `completeMain` from the record it holds and its own `source` parameter (LocalVerifyService.ts:4973, `'peer'` only from the import path at 3589; the `onVerify` call is at 5079). A `main` verify never uses borrowed helpers or first parts (4628-4629, 5188), so a local green is wholly this machine's. `MainHealth` keeps the value in memory beside `lastGreenHead` and every watermark write carries it, including writes that change only the age; a green without `by` clears it. `load` restores it with the head from this machine's own watermark and clears it otherwise (so the head another machine's watermark leaves in memory at mainHealth.ts:411 never carries one). The version stays `v: 1`. A watermark written before this build has no `lastGreenBy`, so no check is armed until this machine's next local green: fail closed.

A second optional field, `mainVerifyOpen`, records that a local `main` verify has started and its verdict is not yet in the file. Its purpose is the crash case: if this machine fails a `main` verify and dies before the verdict is written, or dies mid-verify, the file would otherwise still say healthy with a valid `lastGreenBy`. A watermark with `mainVerifyOpen` set arms no check. Its rules:

- **Set** by `MainHealth.noteVerifyStarted(head, attemptId)` when this machine starts a `main` verify of its own: an entry with `kind === 'main'` that is not a peer attempt served for another coordinator (the same test the service applies at LocalVerifyService.ts:4708; the `started` audit at 4706 also fires for peer attempts, which end through `finishPeerAttempt` and never reach `onVerify`). A `main` verify dispatched to a peer sets nothing: no local run is open.
- **Durable before the run.** The write is the atomic watermark write followed by an `fsync` of the file and its directory, and the verify's child process is spawned only after it returns. If the write or the sync fails, the watermark file is removed (as the existing failure handling does for a non-healthy state), the verify still runs, and a missing file arms no check. So a power loss after a verify has started can leave either a file with the marker or no file, never the earlier eligible file.
- **Cleared** only by the verdict of that same local attempt: an `onVerify` call whose `by.source` is `local` and whose attempt id matches. A peer's result arriving meanwhile, and any other write, leave it in place.
- **Carried** like `lastGreenBy`: held in memory, restored by `load` from this machine's own watermark, and written with every watermark write (head changes, age changes, `load`'s own rewrite) until cleared.
- **Left set on purpose** when a local `main` verify ends with no verdict: an `error` (which returns before `onVerify`, LocalVerifyService.ts:5027-5036), a cancelled or shutdown-interrupted run, a rejected record. The file then says a verdict is missing, which is true, and no check is armed until the next local `main` verdict clears it. This is the restrictive direction and costs only the feature, not correctness.

One restore per green. `lastGreenBy` also carries `kept: true` once a restore has relied on it; a watermark whose `lastGreenBy.kept` is true arms no check (`already-kept`). The next local green writes a fresh `lastGreenBy` without it. So a given local green can defer its repeat verify once: a second handover on the same quiet head goes through today's full verify, and repeated handovers cannot keep postponing it.

### 1. At a foreign acquisition, arm a check

`MainHealth.load` keeps today's result on `foreignHolder` or an epoch gap: `main-suspect`, reason `lease-foreign` or `lease-epoch-gap`, age unknown. Merging is closed from that instant, as now.

Every call of `load` first discards any check that is armed. Then, when all of the following hold, this `load` arms a new one, held in memory only:

- this call is a foreign acquisition (`foreignHolder`, or an epoch gap);
- the watermark read at this `load` was written by this machine (`machineId` equal);
- its state was `healthy`;
- it carries a `lastGreenHead` that passes `isValidSha`;
- its `lastGreenBy` says `source: 'local'`, with `verifierVersion` and `policyHash` equal to this process's current ones;
- it has no `mainVerifyOpen` (no local `main` verify started whose verdict was never recorded);
- its `lastGreenBy.kept` is not set (this green has not already been relied on by a restore);
- the switch (section 4) resolves to `observe` or `on`.

The check remembers that `lastGreenHead`, the epoch of this acquisition, the time it was armed, the switch value it was armed under, and its own identity (a fresh object per arming, so code that awaits can tell afterwards whether the same check is still the armed one).

If the call is a foreign acquisition and a condition fails, no check is armed and one audit line says why: `main-health-handover-suspect`, `why` one of `not-own-watermark`, `prior-not-healthy`, `no-green-head`, `green-not-local` (a peer's green, an older verifier or policy, or no `lastGreenBy`), `verify-open`, `already-kept`, `switch-off`. A prior state of `main-suspect` or `main-red` is never restored by this design.

Because `onAcquired` runs before any `noteMainHead` of a new holding period, and calls `load`, a lease that is lost and regained always passes through `load` and so always ends an older check. No lease-lost hook is added.

### 2. With the switch `on`, the acquisition `main` verify waits for the check

Today `onLeaseAcquired` sets `mainObs.immediate = true`, and the first head read enqueues a `main` verify.

**`observe` changes nothing about that.** The verify is enqueued exactly as today. The check only counts reads beside it, and every way an `observe` check can end (would-keep, a differing head, the deadline, a verify result arriving first, a new `load`) only writes an audit line: it enqueues nothing, cancels nothing and changes no state. A verify usually takes about 30 minutes and the check about two, so the check usually finishes first; when a verify restored at boot finishes sooner, the check ends as `verify-first` and nothing else happens.

**With `on`**, while a check is armed the service does not make an enqueue decision in `noteMainHead`: it skips only the enqueue decision. It still records the head it read (`mainObs.head` and `mainObs.since`, which today are assigned inside the decision path at LocalVerifyService.ts:1688-1689, and which the merge handoff's base test, `isCurrent` and `retargetStaleMain` read), leaves `handled` and `immediate` as `onLeaseAcquired` set them, and feeds the head to the check. When a check ends without a restore, the ordinary decision is made at once for the head just read, in the same call or, when the ending came from the awaited `commitInfo`, in its continuation, which is where today's release test enqueues too (LocalVerifyService.ts:1703-1705). `immediate` is still set, so that decision enqueues.

The wait has a deadline that does not depend on reads succeeding: `MAIN_VERIFY_LIMITS.unhealthyDebounceCapMs` (10 minutes, the existing cap on how long an unhealthy `main` waits for its head to settle) after arming. It is checked in the service's own tick (the one that calls `noteUnverifiedAge`, LocalVerifyService.ts:3687), because a reconcile pass can return before it reads the head (StatusReconciler.ts:379, 415). At the deadline the check ends with `why: deadline`. If the mode is `on` and this machine still holds the lease at the remembered epoch (section 3), the `main` verify is enqueued at once for the last head successfully read since acquisition, as `enqueueMain(sha, 'head-changed')`; if it does not, nothing is enqueued, because a machine that is not the holder enqueues no `main` verify today either, and the next acquisition's `load` starts afresh. The same lease test guards the enqueue made from the `commitInfo` continuation. the ordinary rule replaces a pending entry if the head then reads differently. If no read has succeeded since acquisition there is no head to enqueue, which is today's behaviour for failed reads.

A `main` verify that is already queued or running when the check is armed (for example one restored from the queue at boot) is kept and never cancelled; its result arrives through `onVerify`, which ends the check (section 3).

### 3. Confirm, then restore

Each `noteMainHead(sha)` with a check armed:

- the read failed (`null`): the check waits. It neither counts nor ends.
- `sha` is neither the remembered `lastGreenHead` nor a release commit of it: the check ends. `main` stays suspect as today. Audit `main-health-handover-suspect`, `why: head-not-green`, with both heads.
- `sha` is the remembered `lastGreenHead`: the read counts.
- `sha` is another head: the service asks `commitInfo(sha)` and applies the existing pure rule `releaseCollapsesInto(info, new Set([lastGreenHead]))` (mainHealth.ts:286): the subject is a release commit, it has exactly one parent and that parent is `lastGreenHead`, and every file is a release-only file. If it returns `lastGreenHead`, the read counts. If `commitInfo` fails or the rule returns null, the check ends as `head-not-green`. `commitInfo` is awaited; when it returns, the read counts only if the same check object is still the armed one (a verify result or a new `load` may have ended it meanwhile), and the lookup's result is remembered for that head so it is made once per check. This is the same test the service applies to release commits today (LocalVerifyService.ts:1693-1712), with the covered set reduced to the one head whose green record is on disk; it does not depend on the in-memory collapse map, which a restart empties.

All counted reads must be of the same head. If a counted read is of a different qualifying head than the reads before it (the green head on one read and its release commit on the next, which is an ordinary sequence when a release lands during the check), the count restarts at that read with the new head, and the deadline of section 2 is unchanged. The check completes when there are at least three counted reads and the first and the latest are at least `MAIN_VERIFY_LIMITS.unhealthyDebounceMs` (2 minutes) apart, and, read again at that moment after every await: the same check object is still armed, and this machine still holds the lease at the remembered epoch. `MainHealth` has no lease seam, so the service makes that read with its existing `leaseState()` (LocalVerifyService.ts:2364) and only then asks `MainHealth` to restore. That is this machine's own view of the lease, which can lag a lease that has just expired elsewhere. That is the same view that gates every status post and merge offer today, so the restore has exactly the authority those actions have and no more: a machine that wrongly believes it holds the lease can already post and offer merges until it notices. Narrowing that window is the lease-lapse work, not this spec.

On completion with the switch `on`, in one step:

- `MainHealth` writes `state: healthy`, reason `handover-head-green`, the same `lastGreenHead`, and `lastGreenBy` with `kept: true` added, and clears the age of the oldest unverified merge and `unknownSince` (nothing is unverified: the head is the green head or its release commit). When the head is a release commit, `MainHealth` also remembers it in memory as the green head's release alias, and `noteHeadObserved` treats that one head as it treats `lastGreenHead` (mainHealth.ts:500): it starts no age. The alias is dropped at the next green or the next `load`. Without this, the next pass would restart the 3-hour clock on a head that carries nothing unverified. `onChange` fires as for any state change, so held pull requests are released by the path that releases them when `main` clears.
- The service brings its own records into line, so that the verify it just avoided is not re-created later by a record that still says "unverified":
  - the `main` schedule: `mainObs.handled = sha`, `mainObs.firstUnverifiedAt = null`, `mainObs.immediate = false`, `mainObs.oldestUnverifiedAt` re-read from `MainHealth`; `noteMainHeadVerified(lastGreenHead)`; for a release commit, `releaseAlias.set(sha, lastGreenHead)`;
  - peer trust and the second clock (SEC-113 D2.2). When another holder was seen, peer trust has already been reset (LocalVerifyService.ts:2397-2410): the anchor is null and the next head read starts `notLocallyVerifiedAt` (1684-1686). A check can also arm on an epoch gap with no foreign holder seen, where that reset may not have happened and an anchor from before the gap may still stand. So the restore makes the state the same in both cases: if an anchor is present it applies the same reset (`loseTrustHolding`, 2550, with a third reason value of its own, `handover-restore`, and its own item-closing text), and it never sets an anchor. The reset replaces the trust state, so `notLocallyVerifiedAt` is restarted by the next head read, and `noteLocallyVerified(this.trust(), lastGreenHead)` is called after the reset on the re-read state, never on a reference taken before it. The existing corroboration rule therefore enqueues one local `main` verify of the restored head when the refresh age passes (2429-2443; the age is the smaller of 2.5 hours and 3 hours less 1.5 times the 90th-percentile run time, 2 hours when fewer than ten runs are on record: about two hours), and that green re-anchors this machine. Until then `peerMainRoutingAllowed` answers `no-anchor`, so no peer is given `main` on the strength of a restore. The restore records the green head with `noteLocallyVerified(trust, lastGreenHead)` and `saveTrust()` only so that the release-collapse and retarget rules treat it as covered, which it is.

  So the restore does not remove the repeat verify: it moves it from the moment of the hand-back, when it holds merging closed, to about two hours later, when `main` is healthy and merging continues while it runs. If a new head merges first, that head's ordinary verify re-anchors instead and the repeat never runs.
- Audit `main-health-handover-kept` with the head, the green head, both epochs and the number of reads.

With the switch `observe`, nothing is restored and nothing was deferred (section 2): the audit line is `main-health-handover-would-keep` and the check ends. In `observe` the watermark stays suspect until that verify is green, so a second handover inside that time reports `prior-not-healthy`; `observe` therefore undercounts what `on` would do.

A check also ends, with no restore, at its deadline (section 2), when a `main` verify result arrives (`onVerify`), when `load` runs again for any reason, or when the process restarts (the check is in memory; the watermark on disk says suspect).

### 4. The switch

`monitoring.localVerify.handoverHeadCheck`: `off`, `observe` or `on`. It is late-bound like the other Local Verify settings: `liveConfig.get('monitoring.localVerify.handoverHeadCheck', <default>)` in the wiring block (src/localVerify/localVerifyWiring.ts, beside `mainOnPeers`), passed to `MainHealth` as a seam `handoverMode(): 'off' | 'observe' | 'on'` and read at each `load`. A change applies at the next acquisition with no restart. A value that is not one of the three reads as `off`, with the audit line `main-health-handover-suspect`, `why: switch-off`, `value` as read.

The default when the key is absent is `observe` on every agent at ship, and `observe` changes no behaviour (section 2), so the feature is dark on the fleet. The default is raised by role in code, never per install. The first raise, for development agents, threads `config.developmentAgent` into the Local Verify wiring and resolves the default as `resolveDevAgentGate(undefined, config) ? 'on' : 'observe'` (src/core/devAgentGate.ts; this form satisfies `scripts/lint-dev-agent-dark-gate.js`, a hand-rolled test of the flag does not). There is no three-value precedent for that gate in `src`; this is the first. The later raise for all agents changes the fallback to `on`. Each raise is its own small change after the evidence in the maturation plan. No config migration is needed: absent is valid.

### 5. What stays exactly as it is

- A machine that takes the lease with no watermark of its own, or with another machine's, enters `main-suspect`.
- A return to a head this machine has not verified green stays suspect until a green `main` verify, including a head that only this machine's own unverified merges produced (Friday above).
- The journal-backed index, the operator-holds note, the release-collapse rule and the 3-hour `unverified-too-long` rule are untouched.
- Peer trust is reset on a foreign holder independently of health (LocalVerifyService.ts:2397-2410), and a restore does not set an anchor, so `peerMainRoutingAllowed` still answers no until this machine re-anchors with a `main` verify of its own: a restored `healthy` does not let a peer's `main` result count.
- `main-red` is still cleared only by a green verify of the red head or a descendant.

### What is read, what it proves, and what it does not

| | |
|---|---|
| Symbol read | The commit id of `main`'s head from `readMainHead` (an uncached GitHub call, reconcilerSeams.ts:132), compared for exact equality with this machine's stored `lastGreenHead`; or, for one release commit above it, the commit's subject, single parent and file list from `commitInfo`. |
| State it is taken to prove | That `main`'s content now is content this machine itself verified green under its current verifier and policy (`lastGreenBy`), plus at most one release-only commit. It does not rest on what this machine saw before losing the lease, or on anything the other holder did or recorded. |
| Corroboration | At least three successful reads of the same head spanning two minutes; the green record is this machine's own, written in the same write as the verify result; the lease and its epoch are re-read at the moment of restoring. |
| When it cannot be measured | A failed head read, a failed `commitInfo`, an absent or malformed `lastGreenHead`, an unreadable or foreign watermark, an unknown switch value: `main` stays suspect and merging stays closed, which is today's behaviour. Never treated as equal. |

Two cases stated plainly:

- This machine's own watermark can be older than its last verdict if it crashed between a verdict and its write. Today a foreign acquisition does not depend on that file, because it demands a fresh green; this design does depend on it, so `mainVerifyOpen` (section "Proposed design") makes the file say when a verdict may be missing, and such a file arms no check.
- The other holder may have verified the same head and seen it fail. This design does not judge why: it could be a flaky test or a break that only shows on that machine. This machine does not learn of that result under today's rule either, because health and journals are machine-local; today it responds by running its own verify of content it has already passed. What this design gives up is that one repeat verify, on the strength of this machine's own recorded pass of the same content. It does not claim the head is free of machine-specific or intermittent failures, which a single local pass never established before the handover either.
- A merge started by the other holder can land after the restore. The lease fence on merges is a check made before a merge attempt is spawned (src/monitoring/GreenPrAutoMerger.ts:708-731), and an attempt can run for up to 25 minutes, so the repeated reads do not exclude it; they absorb a stale head read and nothing more. This residual exists today as well, after any suspect state clears. When it happens the next read is an ordinary head change while healthy: a `main` verify is queued, and the 3-hour rule bounds how long it can stay unverified.

### What this would have done on the measured days

- **Saturday 09:23:** the watermark was this machine's, healthy, `lastGreenHead` `8690917b`. The head read `3c1501ac`, a release commit whose single parent is `8690917b`. After three equal reads, at about 09:26 (a replay estimate: it assumes three successful reads and no `main` verify already queued at the hand-back), `main` is healthy again and no `main` verify is queued for that head. What the log shows: a `main` verify of `3c1501ac` ran from 09:35 to 10:05 and failed on a flaky test. Under the rule, and on the replay's two conditions, that verify would not have run then and `main` would not have been suspect on its account. What is not claimed: the later course of the morning. Pull request 4051 merged at 10:28, and the verifies that finished at 11:05 and 11:35 were of that new head (`main-record` lines, head `95305b7e`), owed under the ordinary rules whatever happened earlier. The saving is therefore that verify slot at that moment (the repeat verify of the green head would have come due about two hours later, at around 11:25, and the merge at 10:28 would have replaced it with its own) and the hold from 09:26 to at least 10:28; the number of extra merges was not replayed. The stored green was eligible: local, and under the verifier still running at 09:23 (see the problem statement).

**How often this will apply.** One of three measured handovers was eligible. The other two were not (an unverified merge; a red `main`). Handovers happen because the Studio's lease renewal lapses, three times in two days at present; excluding the Mac Mini changes who picks the lease up, not whether it is dropped. Over the week 22 to 28 November it was one confirmed eligible handover (Saturday) and one possible (Monday, provenance unchecked) out of ten suspect-causing handovers. From that one-week sample the forecast is one or two eligible handovers a week until the lapse is fixed, and close to none after, when this becomes insurance for a failover-and-back with nothing merged in between. A second limit: a green is eligible only while the verifier fingerprint is unchanged, and the fingerprint is a hash over the verifier's import graph (src/localVerify/verifierVersion.ts:9-17), so an update that touches that graph makes the stored green ineligible until the next local green. How often releases change it was not measured here.
- **Friday 21:22:** the head was a release commit of an unverified merge. `head-not-green` on the first read; behaviour as it was.
- **Saturday 18:12:** the prior state was `main-red`. No check; behaviour as it was.

## Decision points touched

| Decision | Classification |
|---|---|
| After a foreign lease acquisition, whether `main` stays `main-suspect` or the prior healthy state is restored (`MainHealth`, the handover check) | invariant; basis: enumerable-domain; evidence: the inputs are whether the prior watermark is this machine's and healthy with a green head that is local under the current verifier, not already relied on, and with no local verify open (each yes or no), and whether each head read is that green head, a release-only commit directly on it, something else, or unreadable. Each combination has one fixed outcome, and every unknown or unreadable input keeps today's suspect state. Commit-id equality is exact, and the release-commit test is the existing pure rule with a one-element covered set. Incident behind it: Saturday 28 Nov 09:23, when `main` at the release commit of the head verified green at 08:40 was made suspect and re-verified (one 30-minute run, failed on a flaky test); the hold lasted until 11:35, the later part of it for a merge at 10:28. |
| How many equal reads, over how long, before restoring | invariant; basis: irreversible-consequence; evidence: a restore re-opens merging, and a merge cannot be taken back, so the floor is more than one read. One read of GitHub's head can be out of date just after a push. Three reads spanning two minutes is the constant that already gates the same re-opening elsewhere (`MAIN_VERIFY_LIMITS.unhealthyDebounceMs`, mainHealth.ts:108-116); it is an inherited conservative default, not a measured bound on GitHub's staleness. It costs about two minutes per handover against a 30-minute verify, and it rejects no legitimate case: a correct restore is only delayed. If a stale read outlasts it, the outcome is an ordinary head change while healthy, bounded by the 3-hour rule. |
| How long the acquisition `main` verify may wait for a check (`on` only) | invariant; basis: irreversible-consequence; evidence: while the verify is not queued, a `main` that really is broken stays unexamined, and merging stays closed with nothing working to re-open it; a liveness bound is therefore required and must not depend on head reads succeeding. Ten minutes is the existing cap on waiting for an unhealthy `main`'s head to settle (`unhealthyDebounceCapMs`), reused unchanged. Every ending at the bound falls back to today's behaviour, so it rejects no legitimate case: a check that would have completed later is replaced by the verify it was trying to avoid. |
| When the default is raised (`observe` to `on` for development agents, then for all) | judgment-candidate; floor: never raised for a role while a contradiction on that role is unresolved (a kept handover followed by a real break on the kept head whose cause has not been found and fixed), and never without at least one live would-keep or kept handover read against the log; arbiter: the session operating the test line, recorded by the Chief of Staff; fallback: the default stays where it is. |

## Multi-machine posture

Two optional stored fields, `lastGreenBy` and `mainVerifyOpen`, in `state/local-verify/main-health.json`, a store already declared machine-local (`src/data/state-coherence-registry.json`, category `local-verify-main-health`). The check reads it with `lastGreenHead` and keeps its own state in memory on the lease holder.

`lastGreenHead`, `lastGreenBy` and `mainVerifyOpen` as used by the check are machine-local by design. The parent merge-authority spec keeps `main` health and journals per machine, and a new holder re-verifies rather than trusting another machine's record (docs/specs/local-verify-merge-authority.md:187, 239); that spec was approved by the operator and shipped in the commit named below, which also introduced the `local-verify-main-health` store. The design depends on the value being this machine's own verdict: a copy from another machine would be that machine's verdict, and `load` already ignores a watermark whose `machineId` is not its own.

machine-local-justification: operator-ratified-exception 5708ebe34bd2fabe7c0471561438e52e1a5e5d5b

`monitoring.localVerify.handoverHeadCheck` is not a machine-local surface: its default is resolved in code by the agent's role, the same on every machine of an agent. An operator can still set the key in one machine's config, as with any setting; nothing in the design relies on machines differing.

A machine that never held the lease, or holds it for the first time, has no green head of its own and behaves as today. That is the true-failover case and is deliberately out of scope (see "Left behind").

## Failure modes

| Case | Behaviour |
|---|---|
| Watermark unreadable, another machine's, or without `lastGreenHead` | No check. Suspect, as today. |
| The stored green came from a peer, from an older verifier version or policy, or has no `lastGreenBy` (a watermark from before this build) | No check (`green-not-local`). Suspect, as today, until this machine's next local green. |
| This machine crashed or lost power during a local `main` verify, or after it failed and before the verdict was written | The watermark carries `mainVerifyOpen`, or was removed because the marker could not be made durable. No check. Suspect, as today. |
| A peer's `main` result arrives while a local `main` verify is open | `mainVerifyOpen` stays: only the matching local verdict clears it. |
| This machine, on standby, serves a `main` verify for the interim holder | No marker is set: it is a peer attempt, not this machine's own verify. |
| A second handover on the same green head, with no local `main` verdict in between | No check (`already-kept`). Full verify, as today. |
| A release commit lands on the green head during the check | The count restarts at the release commit; the deadline does not move. |
| Epoch gap with no foreign holder seen, and an anchor still standing | The restore applies the trust reset itself, so peer routing is refused and the corroboration verify comes due as in the foreign-holder case. |
| Head reads keep failing, or stop succeeding after one equal read | The deadline ends the check after ten minutes and the `main` verify is enqueued for the last head read, if any. |
| A verify result or a new `load` arrives while `commitInfo` is awaited | The awaited result is dropped: it is applied only if the same check object is still armed. |
| Prior state suspect or red | No check. State as today. |
| Head read fails | The check waits, up to its 10-minute deadline; `main` stays suspect and merging stays closed, with no time limit on that, as today. No `main` verify is enqueued from a failed read, as today. |
| Head is not the green head or its release commit | Check ends at that read. Suspect, and the `main` verify is enqueued in that call or its continuation (in `observe` it was enqueued already). |
| `commitInfo` fails for a head that is not the green head | Check ends as `head-not-green`. As today. |
| Two commits above the green head, both release commits | `releaseCollapsesInto` needs the parent to be the green head, so the upper one fails. Check ends. As today. |
| A stale read returns the green head once, just after a merge landed | A later read inside the span differs and the check ends. If every read in the span is stale, the restore happens and the next fresh read is an ordinary head change while healthy (see "What is read"). |
| A foreign merge lands after the restore | Ordinary head change while healthy. Accepted residual, present today. |
| A `main` verify result arrives while a check is armed | The check ends; `onVerify` decides, as today. |
| The lease is lost and regained, or the epoch changes, during a check | The next `load` discards the check. At completion the lease and epoch are re-read, so a check never completes for a holding period that has ended. |
| The process restarts during a check | The check is gone; the watermark on disk says suspect; the boot path enqueues the `main` verify as today. |
| The lease flaps repeatedly | Each foreign acquisition starts from the watermark as it then is: healthy with a green head after a restore, so a new check runs; suspect otherwise, so none runs. The age of the oldest unverified merge is not moved. A green can be relied on by one restore only (`kept`), so a second handover on the same head runs today's full verify and the repeat verify cannot be postponed indefinitely. |
| Write of the restore fails | Existing handling (`main-health-write-failed`). The file on disk keeps this machine's suspect watermark, so the next boot starts suspect. |
| Switch value unknown | Reads as `off`. Audited. |
| `observe` | No state change and no change to when the `main` verify is enqueued. One audit line. |
| After a restore, `main` stays quiet for hours | Healthy throughout. One local corroboration verify of the restored head runs at the refresh age (about two hours) and re-anchors; the 3-hour rule is fed by the same clock and is satisfied by that green. If that verify fails, the ordinary first-failure rule applies. |
| A `main` verify ends in `error` while a check is armed | The check ends: the service ends it in the `error` branch of `completeMain` (5027-5036), which does not reach `onVerify`. The error is retried by the existing rule, and `mainVerifyOpen` stays set until a local verdict. |

## Tests

Unit, `tests/unit/localVerify/mainHealth.test.ts`:

- `onVerify writes lastGreenBy with lastGreenHead in one write; load restores it from this machine's watermark only`
- `foreign acquisition with own healthy watermark and a local green under the current verifier arms a check and is still suspect`
- `a peer-produced green, a green under another verifierVersion or policyHash, or a missing lastGreenBy arms no check (green-not-local)`
- `noteVerifyStarted writes mainVerifyOpen with the attempt id and syncs before returning; the matching local verdict clears it in one write; a watermark with it set arms no check (verify-open)`
- `a peer result between a local start and a restart leaves mainVerifyOpen set, also when both target the same sha`
- `mainVerifyOpen survives a head change, an age-only write and load's own rewrite; crash, boot load, foreign load: verify-open`
- `a failed marker write or sync removes the watermark file; the next foreign load arms no check`
- `error, cancelled and rejected local main runs leave mainVerifyOpen set until the next local verdict`
- `a restore marks lastGreenBy.kept; a second foreign acquisition on the same green arms no check (already-kept); a new local green clears it`
- `crash recovery: an older healthy watermark with mainVerifyOpen for the green head, three equal reads: stays suspect`
- `green head on the first read, its release commit on the next: the count restarts and the restore needs three reads of the release commit; the deadline is unchanged; in on and in observe`
- `the deadline ends a check whose reads all fail, and one whose reads fail after a first equal read`
- `a commitInfo result that returns after the check ended is dropped`
- `boot loads, then a foreign load, still arm the check` (the measured path: a restart between loss and return)
- `three successful equal reads spanning two minutes restore healthy with the age cleared`
- `equal, failed, equal at 0, 60 and 120 seconds does not restore; a third equal read does`
- `three equal reads inside two minutes do not restore`
- `a head that is neither the green head nor its release commit ends the check and stays suspect`
- `a release commit directly on the green head counts; commitInfo failure, two parents, a non-release file, or a parent that is not the green head ends the check`
- `prior suspect, prior red, no green head, other machine's watermark: no check, each with its audit reason`
- `epoch gap without foreignHolder behaves the same as foreignHolder`
- `any later load discards an armed check, including a same-machine load`
- `completion re-reads the lease and epoch and does not restore when either changed`
- `a verify result ends an armed check`
- `observe: would-keep is audited, the state stays suspect, and the main verify was enqueued at the first read as today`
- `observe compared with off across deadline expiry and an early verify result: identical queue operations and timing`
- `on: the lease is lost after one equal read and the machine is still standby at the deadline: nothing is enqueued`
- `off, and an unknown switch value: no check, audited`

Unit, `tests/unit/localVerify/LocalVerifyService.test.ts`:

- `on: with a check armed, noteMainHead enqueues no main verify and does not call decideMainHeadEnqueue; observe: it enqueues as today`
- `the deadline fires from the service tick when reconcile passes return before reading the head`
- `noteVerifyStarted is called for a local main entry and not for a peer attempt or a main dispatched to a peer`
- `an error result ends an armed check from the error branch of completeMain`
- `the restore-time trust reset runs before noteLocallyVerified, and the green head is in locallyVerified afterwards`
- `restore on a release commit, then quiet: no main verify until the refresh age, one local corroboration verify then, healthy throughout and no unverified-too-long when it is green, with mainOnPeers on and off`
- `restore leaves notLocallyVerifiedAt and the null anchor alone and records the green head as locally verified; peer main routing stays refused`
- `epoch gap with foreignHolder false and a standing anchor: the restore resets trust, peer routing is refused, and the local corroboration verify comes due`
- `on: mainObs.head equals the head read on every pass while a check is armed, and at the restore`
- `every watermark write carries lastGreenBy, including an age-only write`
- `a check that ends on a differing read enqueues the acquisition main verify in that call or its continuation`
- `at the deadline the main verify is enqueued for the last head read, with later reads all failing`
- `a failing verify delivered while commitInfo is pending decides health; the check does not restore afterwards`
- `a restore enqueues no main verify, marks the head handled, and releases held pull requests through onChange`
- `a main verify already queued at boot is kept, and its result ends the check`
- `after a restore, a new head is handled as a head change while healthy`
- `after a restore, peer main routing is still refused until this machine re-anchors`

Unit, `tests/unit/localVerify/StatusReconciler.test.ts`:

- `onAcquired runs before noteMainHead in the pass that regains the lease`

Integration, `tests/integration/local-verify-routes.test.ts`: the status route shows state `healthy` and reason `handover-head-green` after a restore, and `main-suspect` with `lease-foreign` when the head is not green.

Integration, `tests/integration/local-verify-handover.test.ts` (new): the real `StatusReconciler` and `LocalVerifyService` on a temporary state directory with seam fakes for the lease, the head and `commitInfo`: lose the lease, restart the service, re-acquire with a foreign holder; once with the head at the release commit of the green head (restored, no `main` verify queued), once with an unverified head (suspect, `main` verify queued).

End to end, `tests/e2e/local-verify-lifecycle.test.ts`: one case beside the existing watermark cases: a stored healthy watermark with a green head, boot through the real wiring, foreign acquisition, head at the green head: healthy once three reads span two minutes with the switch `on`; suspect with the key absent.

Replay check (not a test file): the three measured handovers fed from the audit log through the pure decision report would-keep for Saturday 09:23 only.

## Frontloaded Decisions

1. Restore only when `main`'s head is this machine's own last green head or one release-only commit directly on it. A head with any unverified merge, even this machine's own, is left to today's rule. This removes the need to store what the machine saw before the handover.
2. Only a prior `healthy` state is restored. Suspect and red are left to today's rules.
3. Two optional stored fields, same file, same writer, version unchanged: `lastGreenBy` (who produced the green, under which verifier version and policy, and whether a restore has already relied on it) and `mainVerifyOpen` (a local `main` verify started and its verdict not yet written; made durable with an `fsync` before the run starts). A watermark without the first, with `kept` set, or with the second, arms no check. The check itself is in memory; a restart during it costs time, never safety.
4. The confirmation is at least three successful equal reads spanning the existing `unhealthyDebounceMs`. No new number.
5. While a check is armed the acquisition `main` verify is deferred, by at most the existing `unhealthyDebounceCapMs` (10 minutes), and it is enqueued in the same pass in which a check ends without a restore. After a restore none is enqueued. A `main` verify already queued or running is kept, never cancelled.
6. One switch, three values, late-bound through `liveConfig` and passed as a seam. Absent means `observe` at ship. The default is raised by role in code, never by editing one install's config.
7. The suspect state has no time limit when head reads fail, as today. The check does: 10 minutes, after which the verify is enqueued for the last head read, if any.
8. The build also updates, in the same change: the three places that say the watermark only ever restricts, each rewritten to name this one restore: the header of `src/localVerify/mainHealth.ts` ("it can only make admission stricter"), the description of `local-verify-main-health` in `src/data/state-coherence-registry.json`, and the sentence at docs/specs/local-verify-merge-authority.md:187 about a different machine's lease entering `main-suspect`; a feature-notes entry `src/data/awareness/local-verify-handover-head-check.md` covering the key, its three values, the reason `handover-head-green` and the three audit events; and a row in `src/data/feature-ladders.json` with `flag.path` `monitoring.localVerify.handoverHeadCheck`.
9. Audit event names are fixed here: `main-health-handover-suspect` (with `why`), `main-health-handover-would-keep`, `main-health-handover-kept`.
10. The restore defers this machine's repeat verify of the green head to the existing corroboration rule (about two hours later, while healthy); it does not waive it, it sets no trust anchor, and one green can be deferred this way only once.

## Maturation plan

- **test-agent-live:** the first rung where a real restore happens. A throwaway agent on a throwaway repository, with the key set to `on` in its own config, the real lease mechanism moved between two of its machines (not a faked seam), and real open pull requests held by the suspect state. Head at the green head and at its release commit: healthy after the third read, the held pull requests released, no `main` verify queued, still healthy three hours later. Head unverified: suspect until a green `main` verify. This rung is where the not-green branch is proven; no live occurrence of it is required later.
- **dev-agent-live:** entered only after the test-agent rung above has passed. Development agents run `observe` from the merge, which changes no behaviour. Evidence for raising the development-agent default to `on`: the replay check above, and one deliberate handover on the development agent's test line, reported would-keep and read against the log by the session operating the test line. The handover is a request to Machine Stewardship, sent as a handoff when the build merges and recorded in the Pipeline Strategy plan with its date; the proposed slot is the first change window after the merge (planned build Monday 30 Nov; window Tuesday 1 Dec 13:00 PST). Its preconditions are part of the request: at least one local green `main` verify under the new build first (otherwise the result is `green-not-local`); no merge while the other machine holds the lease; and, because `observe` restores nothing, acceptance that the handover itself costs one ordinary suspect hold on the live line.
- **fleet:** `observe` until the development-agent default has been `on` with kept handovers and none contradicted; the judgement and its floor are the last row of "Decision points touched".
- **graduation criterion:** as the two rungs above; each rung's evidence is its own.
- **dark-window:** from merge to the development-agent raise, planned Tuesday 1 Dec. If Machine Stewardship cannot run the deliberate handover that day, the operating session names the new date in the Pipeline Strategy plan; the window is not left open without one.
- **ladder:** monitoring.localVerify.handoverHeadCheck

## Rollback

Set `monitoring.localVerify.handoverHeadCheck` to `off`: the next acquisition behaves as today, with no restart. Or revert the commit: the older build ignores both new fields and drops them at its next write.

## Left behind

- **True failover and returns after a foreign merge.** A machine with no green head of its own, or one that returns to a head it has not verified, still pays the full hold. Reducing that needs trust in another machine's `main` verdict (signed, with a matching verifier fingerprint), which is the peer-trust design's territory (docs/specs/local-verify-peer-result-trust.md) and a larger safety argument. Not started here. Owner and date set by the Chief of Staff on 28 Nov (session message 42f61800): the Pipeline Strategy session sizes it from the lease data after the Mini exclusion, due Tuesday 1 Dec 12:00 PST. First number: 8 of the week's 10 suspect-causing handovers, 642 minutes. <!-- tracked: CMT-2414 -->
- **A head carrying this machine's own unverified merge (Friday).** A `main` verify is owed in that case; the saving would only be letting pull requests continue while it runs, and it would re-open merging on an unverified head. Left out on the security review's finding.
- **The flaky first failure of `main` verifies:** the confirming re-run on a free peer, Throughput, Sunday 29 Nov.
- **Why the lease flaps, and the Mac Mini's eligibility:** owned elsewhere (see the problem statement).
- Precision items from round 1 not worked in beyond one-line edits: the registry has no lint for its field list; ordinary watermark writes are atomic but not synced; only the `mainVerifyOpen` write is, because it is the one a later restore depends on.

- **Open at the round cap (round 6, outside reviewer; all about power loss at an exact moment, not ordinary operation).** (1) If the `mainVerifyOpen` write fails, the removal of the file is itself not synced, so a second fault can leave the earlier eligible file. (2) The acquisition's suspect write and the restore's `kept` write are not synced, so a power cut just after a restore can let the same green be relied on twice. (3) A `main` verify dispatched to a peer sets no marker, so a peer failure accepted and then lost in a crash before the verdict write leaves the older local green eligible. The common root: the design trusts a file whose ordinary writes are not durable. The direct fix is to make every watermark write durable (sync the file and its directory on every write, and write a marker for dispatched attempts too), which is a change to the parent's storage contract and belongs in its own small spec. Not decided here.
- Precision items from round 6 not worked in: the marker write must sit before the child is spawned (beside the durable-intent write at LocalVerifyService.ts:4636-4641), with the in-memory marker set before the write is attempted; the attempt id is `QueueEntry.id` and belongs in `onVerify`'s `by`; the failure-mode row on repeated flaps should say no check runs after a restore (`already-kept`); spawn failure joins the cases that leave the marker set; behaviour of a directory sync where it is unsupported.

The commitment that carries the true-failover item above (frozen excerpt from the registry, 2026-11-28):

> **CMT-2414** — "Chief of Staff 28 Nov 18:21 (session message 42f61800): size the true-failover case of the verifier lease yourself by Tuesday 1 Dec, from the lease data after the Mini exclusion :: Pipeline Strategy sizes it: how often a real failover or a return-after-foreign-merge happens after the Mini exclusion (18:11 on 28 Nov) and the Post-Mortem lapse fix, and what each costs in held testing; numbers and a "

## Open questions

*(none)*
