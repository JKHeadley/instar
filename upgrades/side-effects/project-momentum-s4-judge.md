# Side-Effects Review — Project Momentum step 1, slice S4 (the judge)

**Version / slug:** `project-momentum-s4-judge`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `required (a judgment authority and a write route); see Second-pass review below`

## Summary of the change

This is slice S4 of docs/specs/project-momentum-registry-additions.md §5. The upgrade note lists the files. It builds on S3, whose branch it extends.

Tier 2: a model-backed judgment authority, a new write route, and a spend surface. Size: 6 new source files and about 8 edited, with tests at the unit, integration and wiring levels.

## Decision-point inventory

- **Is a wait real (per node)?** A judgment-candidate.
  - Floor: couldn't-check is never negative. A missing or unparseable answer is recorded as couldn't-check, and every node stays held. A node is released only once every wait holding it says not-blocking. A judgment counts only for the wait revision it judged.
  - Arbiter: the wait-judgment entry point. During a server-recorded outage, the project may judge itself, and the judge reviews that later.
- **Does a check prove a result?** A judgment-candidate.
  - Floor: the ruling is asked once per acceptance hash, only for an active node. Any change to the result, the check, the done item or `isFix` clears it. A fix needs a check that reproduces the failure, then shows it gone.
- **Is a node done?** A judgment-candidate.
  - Floor: the parser downgrades "done" to not-done without a passing, server-written check result. A session-written result never triggers a ruling.
  - Self-judged dones: they need a check accepted before the outage, a passing server-written result, a node that is not the root, and no owner-confirmed done item. They are provisional and never free the root or another project. The judge's ruling wins.
- **Judge outage.** A judgment-candidate.
  - Floor: only 3 consecutive transport errors or timeouts open it. Admission refusals and unparseable answers never count. A budget-refused probe freezes it, which stops new self-judged dones. After 4 hours, self-judged dones and keep renewals stop. It closes on the first answer.
- **Tripwire.** Tighten-only.
  - A trip puts its judgment type on its fixed default: no calls, waits kept, nodes not done. It is recorded, so it holds until the maturation review clears it in config.

## 1. Over-block

- A new wait holds its nodes until its first look. This is the conservative side the spec asks for, but it means a project with a wait recorded and no judge reachable can't run that wait's nodes until the outage rules let it self-judge.
- A node mapped to any done item is treated as owner-confirmed, so it is never self-judged. The done-item mapping isn't read yet, so this is broader than the spec's "an `owner-confirms` done item". It errs safe.
- A tripwire with no data never trips. With a single disagreeing review, it trips: the spec sets no minimum count, and thin evidence trips toward the fixed default. Only a settled judge verdict after a self-judged one counts as a review, never a couldn't-check. Evidence from before a maturation review's clearance never re-trips it, and the clearance is read live.
- A tripped wait tripwire stops wait judgments. It does not stop a deterministic quota clear: that is an authoritative reading, not a judgment (§4.2).

## 2. Under-block

- The judge can be wrong in a project's favour. Its not-blocking verdict releases nodes in the fold. Acting on that (waking a project) is S6's, through the existing attempt path and its brakes.
- A self-judged keep lasts no longer than the judge's last `recheckAt` for that wait revision, or one wait-check interval when the judge never set one. Renewal is decided from the raw history: any earlier self-judged keep under the same outage counts, expired or not. So after 4 hours no keep can be renewed.
- An open outage allows self-judging only while the judge is still probing it. If the newest persisted outage state is more than three probe intervals (15 minutes) old, no lease holder is watching it, so the route treats the outage as not open and nothing may be self-judged on it.
- A self-judged wait or done record counts only when its outage id matches an outage the server recorded: a `judge-outage` record under the agent-wide key, written by `server`. An opened outage gets its own record, so the id stays provable after the rolling state is compacted.

## 3. Level-of-abstraction fit

The judge reuses the shared routing (`evaluate`, balanced tier), Momentum's own `LlmQueue`, the spend ledger from S3 and the existing decision-quality seam. The planner is a pure function, so the route stays thin. The runtime wiring moves into one module, `src/server/projectMomentumRuntime.ts`. That keeps `server.ts` under the compiler's control-flow analysis limit, which S4's additions inline would have passed.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. The judge is the arbiter named in the spec's decision-point table, under deterministic floors that hold the real authority. Its records are signals: in this slice nothing wakes a project or closes a card because of them. The fold derives status from them, and S6 acts.

## 4b. Self-heal before notify

No operator notice is added. The outage recorder's probe is the self-heal.

## 5. Interactions

- **Spend:** the judge spends from the `momentum-judge` 40% reserve (120 of 300 cents by default), in fenced blocks. It is capped per call at 3 cents (wait), 5 cents (accept and done) or 1 cent (probe), and at 20 calls per pass.
- **No calls during an outage:** while an outage is open, only the probe calls, every 5 minutes. Nothing is written for a skipped call.
- **No repeat questions:**
  - A wait is judged on its first look, on a change seen in a fresh wait-check pass, at its `recheckAt`, or once per review-deadline crossing. Each pass is consumed once.
  - A couldn't-check wait rechecks on the source backoff: 3 minutes doubling to 30.
  - A couldn't-check acceptance or done ruling is recorded with a retry time: 30 minutes doubling to a day.
  - A quota clear is written once, while the wait still stands.
- **Timer:** the judge runs on its own timer at the wait-check interval, with a re-entry guard. It reads the wait check's last pass and each source's last state.
- **Fold:** the fold change makes held nodes not runnable. No consumer acts on `runnable` yet; S6 does.
- **Records:** writes go through the shared `ReplicatedRecordEmitter`. A dropped write is lost until the next pass re-derives it, because every write here is recomputable.

## 6. External surfaces

- One new POST route, off by default. It needs the session's bind token and an open outage.
- Model calls on the balanced tier while the feature is on, capped as above.

## 6a. Left to S6, tracked on the run's task list (task 6)

These parts of §5.3 need S6's wake and Chief of Staff paths:
- the one Chief of Staff note when an outage passes 4 hours, with held nodes shown as `unjudged`;
- flagging the dependents of a reopened node for a recheck;
- recording each judge-versus-self disagreement as a graded decision.

In S4 the records needed for each are written: outage state, reopened rulings, and review pairs that the tripwire already reads. S6 consumes them.

## 6b. LLM registries

`momentum-judge` is registered in each place a new model call must be:
- the category map, as a sentinel;
- the routing registry document;
- the decision-quality census, with two decision points, each under its own suffixed key (`momentum-judge/wait`, `momentum-judge/done`). Both are wired: the evaluate call carries a provenance block with a prompt hash, its length and the judgment kind, never the text;
- the bench-coverage maps: untrusted input; judges claims (`completionClaim`); parser contract `tests/unit/MomentumJudgment.test.ts`; exposure to person and agent content; bench pending in wave 3, with its reason in the pinned list.

## 7. Multi-machine posture

Unified. Judgments, the outage state and trips are replicated records.
- The judge runs only on the lease holder. At every tick and pass it adopts the newest persisted outage state that is newer than its own last write. So a new holder continues the old holder's outage, and a returning former holder doesn't act on a stale copy.
- Every change to the outage state is persisted: streak, open, close, freeze and probe time.
- The self-judging route reads the outage from that persisted state on the same complete read, never from one machine's memory. Every machine therefore gives the same answer.
- Spend is seeded from the union.

## 8. Rollback cost

Dark by default. Turning `projectMomentum.enabled` off in the live config stops both services at the next tick. Reverting the code removes them. The records stay inert, and older readers ignore them.

## Second-pass review

Reviewer: an independent reviewer subagent with no author context, 2026-11-28 17:30 PT, reviewing the uncommitted S4 tree.

First verdict: Concern raised (critical). The outage that allows self-judging was held only in each machine's memory and seeded once at boot. So after a lease move, a former holder kept accepting self-judged ends with no limit. Meanwhile the judge's own couldn't-check records cancelled self-judged verdicts on the lease holder and tripped the tripwire.

Each finding is fixed:
- **C1:** the outage is read from persisted state by the route and re-adopted by the judge; the fold accepts only recorded outage ids.
- **M1:** the newest record wins, a couldn't-check never displaces or reviews a self-judged verdict, and the test that locked in the old behaviour is replaced.
- **M2:** no calls during an outage; couldn't-check retry times; recheck and deadline-crossing rules; pass consumption; the quota clear written once.
- **M3:** renewal from the raw history, and the judge's `recheckAt` carried through.
- **M4:** only the newest result counts.
- **M5:** the root counts only judge-confirmed dones, and the neutral view shows `doneProvisional` plus wait `ended` and `unjudged`.
- **M6:** every outage change is persisted, with an `update` event.
- **M7:** evidence from before a clearance is ignored, and the clearance is read live.
- **m1:** listed in §6a for S6.
- **m2:** the done floor needs an artifact hash, the probe is booked at 1 cent, and the quota clear under a trip is stated.

Second verdict (17:38 PT, same reviewer, fresh read): twelve of the thirteen fixes held. One loop was left: a post-outage review that kept coming back couldn't-check had no backoff. There were also two minor points: the tripwire didn't apply the recorded-outage filter, and a persisted open outage could outlive the judge. All three are fixed, with a new test for the review backoff.

Third verdict (17:41 PT, same reviewer, fresh read): all three hold, with the stale-outage timing checked (a watched outage is rewritten at least every 6 minutes, and the cut-off is 15). One small note is accepted: the age is measured on the writing machine's clock, so drift shifts the cut-off a little.

Concur with the review
