# Side-Effects Review — Project Momentum step 1, slice S9 (the §10 replay, and the product gaps it found)

**Version / slug:** `project-momentum-s9-replay`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent subagents with no author context (code review + two replay-log readings); verdicts recorded below`

## Summary of the change

This is slice S9 of docs/specs/project-momentum-registry-additions.md, built on S8 (#4099). It is dark behind `projectMomentum.enabled`.

**The replay (§10).**
- tests/unit/momentum-replay.test.ts runs all 51 §10 situations; the titles in tests/replay/momentum/cases.json are verbatim from the spec.
- The code under test is real: capture, wake, wait-check, judge, command runner, spend ledger, fold, the read and write routes, and the wake ledger. They share one in-memory store that validates every record with the production schema (tests/replay/momentum/world.ts).
- Only the outer edges are scripted: the model, the source reads, the Chief of Staff claim, and the sandbox runner. R10 uses an isolated copy of the real host test semaphore.
- Each case's expectations are written before it runs.
- Controls are included where a "no" alone would prove nothing:
  - the agent's own push counts as progress (R30);
  - a changed CI result counts as progress (R26);
  - a judge that says "blocks" on unreadable evidence is never asked (R02).
- R01 replays the four recorded stall timelines from their sources.
- Scoring sections cover the §10 requirements:
  - wake decisions against the stopgap's rule;
  - done verdicts against the fixed default;
  - wait verdicts against labelled evidence;
  - self-judged verdicts, reviewed after an outage, with the tripwire.
- Six stopgap cases run Echo's installed script through a scripted server. Where that script is absent they skip, and the reason is in the test name.

**Awareness and ladder.**
- Awareness: src/data/awareness/project-momentum.md.
- Ladder: the `projectMomentum` entry in src/data/feature-ladders.json reads feature-evidence rows that settled wakes now write (sent, turn-started, lost, refused, declined). Settles count only for a recorded send. A refusal or deferral counts once per wake id.

**Product gaps the replay and its reviews found, all fixed here:**
1. **Progress on shared PRs (§6).** Shared-PR churn counted as progress.
   - The PR reader keeps its `STATE:HEAD` fingerprint, so stored fingerprints and artifact hashes are unchanged, and also reports the exact head commit's author.
   - Capture composes `STATE:HEAD:AUTHOR`. A state change counts. A new head counts only when its commit is by one of the agent's logins.
   - An unknown login or author is couldn't-check, never a stall.
   - The login is read with `gh api user` and retried with backoff.
   - An old two-part baseline still compares by head.
2. **Dependencies (§3).** A dependency on another project's node, or on a wait, was ignored.
   - A live cross-project target becomes a dependency wait. The judge looks at it like any wait (first look, per-node disposition).
   - A missing or dropped target is reported and holds nothing.
   - Own-project qualified ids resolve locally. Anything else is reported as `unresolved`.
   - An edge to a wait adds the node to that wait's holds under a new revision, so the judge rules on it.
3. **Re-filed waits (§4.1).** A wait re-filed after a not-real verdict re-blocked its nodes.
   - The rule is applied per node: a node the standing judge ruling released stays uncovered when the new wait's evidence is a subset of the released revision's evidence.
   - So renaming the wait, reordering or repeating evidence, or adding other nodes doesn't re-block it.
4. **Nothing runnable (§3).** An unfinished root with nothing runnable and nothing waiting is now judged as a `root-idle` wait.
   - "Not real" makes the root count as owed work, so it stalls and wakes.
   - "Real" leaves the project alone.
5. **Dropping (§3).** Dropping a node needs a judge verdict. Until the judge accepts a drop for that node revision, a session-written `dropped` counts as open work.
6. **Released nodes (§4.3).** A not-real verdict that releases a node now re-assesses the project at once (`MomentumCaptureService.released`). The re-assessment may open a stall episode from the last turn end, so the release wakes it.
7. **Pause (§4.2).** An owner-paused project gets no stop-records.
8. **Unreadable evidence (§5).** A wait whose cited evidence can't be read at all gets a couldn't-check record, with no model call. It never gets a verdict.
9. **Unjudged waits (§4.1).** A wait whose every look so far came back couldn't-check now shows `unjudged`.
10. **Fencing.** Untrusted text can no longer close or open its `<untrusted-data>` fence: tags inside it are defanged.
11. **Waking a busy session (§5.3).** The receiving side drops a Momentum wake for a session that is definitely mid-turn (`dropForRunningTurn`, in the Chief of Staff inject executor).

12. **Own identity (second review, critical).** An agent's commits often carry an email that no GitHub account links, so the head commit has no login. The reader now reports that email, and the agent's identities include its `git config user.email`. An own push then counts as progress, where before every own push read as couldn't-check.
13. **Edge-extended revisions.** Re-filing and edges agree on revisions: rulings recorded under an edge-extended revision (`<base>+<hash>`) are matched to their base. An edge added later keeps the base ruling for nodes already decided, and holds only the new ones.
14. **Self-judging synthetic waits.** The self-judgment route never offers dependency or root-idle waits: only the judge looks at them.
15. **Ghost holds.** A held id that names no node holds nothing. "Covering", for the root-idle look, means holding an unfinished node that exists, so a ghost hold can't suppress that look.
16. **Done nodes and drops.** A done node with a proposed drop stays done.
17. **Revision churn.** Dependency revisions use a coarse status class, and the root-idle revision hashes only the unfinished part of the tree, so harmless edits don't re-ask the judge.
18. **Pause, quota and probes.**
    - An unreadable pause writes no stop-record.
    - A quota-cleared release re-assesses and wakes like any release.
    - The tripped-source probe keys on the judge's `recheckAt` (it was keyed on the review deadline, days away).
19. **Unresolved cross-project targets.** A missing or dropped cross-project target becomes a dependency wait the judge rules on, instead of silently holding nothing (replication lag is safe).
20. **Unjudged-only holds.** A node held only by waits no look has settled reads as unknown. The verdict is couldn't-check, and the next assessment stays scheduled. It never reads as idle.
21. **The receiving-side gate is one function.** `gateInject` (dedupe, then the mid-turn drop) is used by the Chief of Staff inject executor and driven directly by the replay.

The spec gains an As built (S9) note. Its ladder line now names the entry id. The e2e alive test now drives the write route through AgentServer as well.

Found and moved to its own slice, because no slice of the build plan covered it: slice S12 (§4.3 states). It covers:
- owner-wait cards through `ChiefOfStaffWaitCards`;
- `waitFacet: all-held`;
- "last verified at T";
- the three-couldn't-checks-make-it-unknown rule;
- the drifting/stalled label.

## Decision-point inventory

All of these are invariants with deterministic floors. Each is the spec's own rule.

- **Does a changed PR count as progress?** A state change counts. The agent's own new head counts. Anything else isn't progress. Unknown authorship is couldn't-check.
- **Does a dependency hold a node?**
  - A live cross-project target holds until the judge rules.
  - A missing or dropped target holds nothing.
  - A wait edge holds per the judge's per-node disposition.
- **Does a re-filed wait cover a node?** Not when the judge released that node and the new evidence adds nothing.
- **Is "nothing runnable" real?** It is a judge candidate. The floor is held until the first look, and couldn't-check holds.
- **Is a drop accepted?** It is a judge candidate. The floor keeps the node open until the drop is accepted.
- **Is the evidence readable?** Deterministic. Unreadable means couldn't-check, with no call.
- **Is the session mid-turn at the receiving end?** Deterministic. Only a definite `working` drops the wake. Idle or indeterminate delivers it, as before.

## 1. Over-block

- **Unknown authorship.** A push by a login the agent doesn't know, or before the login is known, is couldn't-check. The project can't be judged stalled on it, so it may wait one extra assessment.
- **Proposed drops.** Until the judge rules, a proposed drop keeps the node open, so the project may be woken once about a node it meant to drop. The wake brief tells it to record a wait or continue.
- **Root-idle look.** It costs at most one judge call per tree shape. The revision changes only when the tree changes.

## 2. Under-block

- **Shared login.** Every session of one agent shares its GitHub login. Another session of the same agent pushing to a PR this node names counts as progress. No source records per-session pushes today. This is documented in `sourceProgressed`.
- **Cross-project depth.** Cross-project status is folded one level deep. A cycle across projects shows as two dependency waits for the judge, not as a cycle.

## 3. Level-of-abstraction fit

Each fix sits where its decision already lives: the reader and capture for progress, the fold for what is runnable and held, the judge for verdicts, and the receiving executor for delivery. Synthetic waits reuse the whole wait path: first look, dispositions, recheck and spend. No second mechanism was added.

## 4. Signal vs authority compliance

No new blocking authority. The fold's runnable answer and the judge's verdicts were already the authorities. The changes make them follow the spec. Feature-evidence rows are signals.

## 5. Interactions

- **Fingerprints.** Every stored fingerprint keeps its format. Capture's composed PR fingerprint adds the author, and a two-part baseline compares by head, so an upgrade never reads as progress.
- **View shape.** Synthetic waits appear in the fold's `waits` with `synthetic` set. The neutral bearer view lists them like any wait. Wait ids are `dep.<hash>` or `idle.<hash>`, and the objectives are server text.
- **Judge pass.** It now also rules on proposed drops. Each call goes through the same spend ledger and caps.
- **Executor.** The Chief of Staff inject executor reads the session's work state only for texts carrying a Momentum wake marker.

## 6. External surfaces

- A `gh api user` call at start, retried with backoff until it succeeds.
- Feature-evidence rows (Momentum on only).
- A new ladder entry, an awareness paragraph, and judge prompts for dependency, root-idle and drop looks.

## 7. Multi-machine posture

Unified. The fold reads the replicated union, and cross-project status comes from the same union. Drop and dependency rulings are replicated judge records.

- machine-local-justification: operator-ratified-exception: the shared feature-evidence log (`logs/feature-evidence.jsonl`, src/monitoring/FeatureEvidenceLog.ts) is the ladder's existing per-machine evidence source, used the same way by every ladder entry.

## 8. Rollback cost

Dark by default. Reverting restores the old rules. Records written meanwhile (drop and dependency rulings, synthetic-wait judgments) are ignored by the old fold, because they name waits it doesn't know. The replay and the ladder entry are test and data only.

## Second-pass review

First code review (22:30 PT, no author context): Concern raised, with one critical, three major and six minor findings. All were fixed as items 1 to 3 above and in the evidence rows:
- the dependency-wait hold on missing targets;
- wait edges ruled by the judge;
- head-commit author with login retry, and unknown as couldn't-check;
- fingerprint format unchanged;
- per-node refile through `judgmentsFor`;
- the nested fold cached;
- qualified own ids;
- ladder ratios;
- a test name.

First replay readings (22:32 PT, two independent readers, no author context): both rated most cases weak or partly proven. The fixes:
- expectations that could never fail were removed: owner cards move to S12;
- progress controls and wrong-answer judges were added;
- races are now staged: R10 on the real semaphore, R13 with an accepted claim starting a turn, R27 at the receiving executor;
- the fence check is strict, and a break-out is tried;
- R01 now uses the recorded timelines;
- the §10 scoring sections were added.

They also named product gaps, now items 4 to 11.

Second code review (22:59 PT): Concern raised, with one critical, three major and several minor findings. Fixed as items 12 to 21. Two are accepted and documented:
- A wake the receiving side drops counts as sent for the ladder. Its check-back then settles it turn-started, which is accurate: the session was working.
- Another session of the same agent pushing to a PR this node names counts as progress, because they share one identity and no source records per-session pushes.

Second replay readings (22:58 PT): reader A rated about 33 of 51 demonstrated, and reader B rated most proven. The weaknesses they named are fixed:
- **Real Chief of Staff pacing.** The replay now runs the Chief of Staff's own `foldProjectCheckState` pacing with the real default loop config, instead of a claim stub that always says started. R03 shows wakes at 0, 24 and 72 hours and then park. R23 shows the next wake after the backoff.
- **R01.** Its woken sessions resume, and the rest of each recorded window is shown quiet.
- **Real paths.** R39 runs the server's real stopgap path. R27 runs the real receiving gate. R30b runs the production PR reader on recorded `gh` answers, including an unlinked email.
- **The judge service.** R29 runs the judge service for the first look and for the other project's done ruling.
- **Other cases.** R14 writes from two machines. R05 hands over a minted, unsent wake. R41 asserts one freshness record with the turn's time across two restarts. R09 opens its episode through the server path. R49 records refusal reasons. R33 asserts the exact read schedule and the probes after the breaker.
- **Scoring.** The stopgap rule is read from the installed script.

Third code review (23:19 PT): Concern raised, with seven major and nine minor findings. Third replay readings (23:20 PT): both readers answered "not yet sufficient". Reader A found the most serious product bug of the night: a due re-assessment that found a stall never opened an episode, so a project that made progress, ended its turn and went quiet was never woken again. That is the 28 Nov quiet window.

Product fixes:
- **Due re-assessments.** A due re-assessment now opens the episode and wakes the project (§5.3).
- **Own identity.** It now returns null (couldn't-check) until the GitHub login has loaded. A commit email alone would misread an own push whose email is linked to the account.
- **Dependency waits.**
  - Revisions are now the edge plus the other node's status class, so editing the node keeps the ruling.
  - At most 8 per project. Past the cap an edge is reported and holds nothing, so piled-up references can't keep a project out of "stalled".
  - The review deadline of a dependency or root-idle wait rolls forward from its latest ruling, so it is looked at again every day.
- **Unreadable evidence.** The floor fires only after a read was attempted and failed. A source not read yet in this process (after a restart or a lease move) is skipped, with no record. After 3 unreadable couldn't-checks the judge rules on the objective alone, so a dead reference can't hold its nodes as unknown forever.
- **Unjudged holds.** A node held only by unjudged waits counts as runnable only if it is open, its dependencies are met and it is not in a cycle. Nodes added to a wait by an edge read as unjudged until the judge rules on them.
- **Drops.** Drop rulings are keyed on node content (its acceptance hash), so edits keep an accepted drop and a rejection stands until the content changes. A dependency on an accepted-dropped node counts as met.
- **Author hashing.** The capture fingerprint stores the PR author as a short hash, so a long email can't break the re-assessment backoff.
- **Stopgap coverage.** A project never assessed is due from its enrollment, so a scheduler frozen before the first look shows overdue to the stopgap.
- **Fold cost.** The re-filing check indexes judgments per wait.
- **Spec.** The As built note now narrows the §6 claim (same-agent sessions share an identity) and names the open repeat-wake cadence point.

Accepted and documented, unchanged:
- Wakes the receiver drops are counted as sent for the ladder; the check-back still settles them correctly.
- The probe-timing change also applies to sources that aren't tripped, because reading at the judge's recheck time is intended.

Found and moved to S12 (a Chief of Staff pacing change, needing its agreement): on Echo the restart backoff uses a 24-hour cadence. A second stall on the same day is detected and its wake held (recorded as declined) until about a day after the first wake. S12 proposes a one-hour floor after trusted progress for Momentum projects.

Harness fixes:
- **R01** now asserts that the second stall after the resume is detected, and that its wake is sent or visibly held by the Chief of Staff's backoff.
- **R13** stages the real lost acknowledgement: the Chief of Staff starts the wake, then the reply throws.
- **R16** stages an open episode, then the pause.
- **R05** uses a separate wake service for the new holder.
- **R19** runs the real path guards (`commandPathGuards`, now shared with the runtime) on a real temporary tree with a symlink out.
- **R21 and R43** take coverage from the server's real `coverage()` over heartbeat and freshness records.
- **Wake scoring** decides the stopgap with its own code on each fixture's screen text (its BUSY, IDLE_MIN and stated-checkpoint logic, through stopgap_probe.py).

Fourth code review (23:36 PT, read-only; it found nothing that would fail to compile): Concern raised, with four major and seven minor findings. Fixed:
- **No mid-turn wakes from re-assessments.** A re-assessment opens a stall episode only after a real turn end at least one interval old, so a wake can't land mid-turn or at enrollment. The episode is dated at that moment, so a reopened stall never overwrites a closed episode's key or inherits its spent attempts.
- **Long turns aren't counted as lost.** A check-back on a session the owning machine reports as working is pushed one interval on, never marked lost. This is `sessionWorking`, wired from `SessionManager.checkSessionWorkState`.
- **A GitHub login that never loads.** After 30 minutes it is reported once, through the DegradationReporter, and the commit-email identity is used.
- **No invented Chief of Staff progress.** The replay no longer writes Chief of Staff progress check-events; production writes those only from the Chief of Staff's own check.
- **Replica-stable dependency cap.** The cap is decided in a stable order (node id, then edge), so every replica gives the same answer.
- **Drops under the done tripwire.** Proposed drops are ruled even while the done tripwire is tripped.
- **Progress on unjudged-held nodes counts.**
- **Housekeeping fixes.**

The test-only booked run at 23:37 to 23:38 PT, after the third round's edits, had 485 of 492 unit and replay tests passing, 24 of 24 integration and 5 of 5 e2e. The 7 failures came from the third round's re-assessment change and from fixture errors:
- **R09, R20 and the capture-runtime wiring test:** fixed by the round-four guard.
- **R33:** the objective-only look now happens at most once per wait revision.
- **R47:** a healthy Momentum keeps its re-assessments current in the case.
- **R19:** the fixture now uses the agent home itself and its `.instar`.
- **R01:** re-checked in the next run.

The next booked run follows, then fourth readings.

## Round 5 (29 Nov, 00:11 PT): fifth code review and fourth readings

Reader A4 and reader B4 each answered "no" on the replay, and the fifth code review raised a concern (three major findings, six minor). Fixed:

**Code**
- **Reserved wait ids.** A session could file a wait under a dependency-wait or root-idle id (`dep.` or `idle.` plus a hash it can compute) and shadow that wait's ruling. That would leave its nodes covered permanently. `validateWait` now refuses both prefixes, and the fold ignores any stored wait that uses one.
- **A lost release is recovered.** When a project read `idle` (no next assessment) and its `released()` re-assessment was lost, nothing brought it back. The cause can be a restart, an incomplete union or a failed write. `dueKeys` now includes an idle project whose fold has a runnable, uncovered node, or a node held unjudged.
- **An unjudged hold reads unknown, never idle.** The root of a root-idle wait isn't runnable by its dependencies, so an unjudged hold read `idle` and closed the episode. Now a planned or active node held only by unjudged waits counts as runnable and unknown, giving couldn't-check with the next look scheduled.
- **A couldn't-check never replaces a settled ruling** on the same revision. It only moves the next recheck time.
- **Lost acknowledgements (R13).** A claim that throws is recorded as still minted (`claim-unconfirmed`), never as refused. It is never resent, and its check-back settles it.
- **No wake while a session is mid-turn.** When the owning machine reports the session as working, the wake waits. No attempt is spent, so no Chief of Staff restart or backoff is used on an inject the receiver would drop. After an hour of that, the wake is sent anyway, in case the turn is hung. Check-back postponements for a working session are capped at three, then the wake is settled as before.
- **No stall without a turn-end baseline.** A re-assessment opens an episode only when every stalled node's sources have a turn-end baseline. After a first turn end there is no baseline yet, so a re-check reading "no change since my last look" is not a stall since the previous turn end (§6). This was what produced R01's early wakes.
- **Objective-only rulings are provisional.** A ruling made with the evidence unreadable carries `objectiveOnly: true` and is rechecked within the hour, so the source keeps being probed. The judge rules on the evidence once it reads (§4.2). It is still at most one model call per revision.
- **The stopgap wake route honours an owner pause.** It returns `409 owner-paused` and writes nothing. The installed Echo stopgap now treats that answer as skip on both of its branches; the edit went to a new file, which was moved over the old one.
- **The 30-minute GitHub-login fallback no longer guesses.** It reports once, and pushes stay couldn't-check (§5: never guess).
- **The contradicting comment** about the episode's date is gone.

**Harness**
- **R01** replays every recorded turn, with no invented resume or progress. The session counts as working through its recorded run of turns and idle after it. The case asserts the first wake lands at or after the recorded stall and within 15 minutes of the session going idle, and that no inject is dropped. The second-stall pacing is covered by R23 and R03.
- **R13** expects the wake recorded as minted and then turn-started, with no refused record.
- **R33** expects the provisional ruling, continued probes at its recheck times within the ceiling, bounded reads, and still one judge call.
- **The world** models a session's working state and the receiver's drop (`inject-dropped`).

**Answered, not changed**
- A re-assessment opening a stall after a progress turn and one interval of quiet is intended: it is the 28 Nov fix (§5.3). Its frequency is paced by the Chief of Staff backoff, and S12 brings that to an hour after progress.
- The remaining harness limits, named by the readers, stay documented as limits. Each is covered, if at all, by other cases or by later slices:
  - R26 does not exercise the check-result path.
  - R19's sandbox is stubbed.
  - R25 injects no crash.
  - R39 and R47 have no pending intent first.
  - The "correct judge" for scoring reads the state from the prompt.
  - The wake-scoring labels are the author's own.
- **To S12:** owner cards (R04, R12 and R35 hold trivially until then), drifting versus stalled, and the 1-hour floor.

New unit tests:
- the reserved ids;
- a couldn't-check alongside a settled ruling;
- a lost claim;
- the mid-turn hold and its one-hour bound;
- the capped check-back postponements;
- no stall without a baseline;
- an idle project coming due again.

## Round 6 (29 Nov, 00:57 PT): sixth code review and fifth reading

The sixth code review raised a concern: three major findings and four minor. Reader A5 answered "no, narrowly", with one blocking bug. Fixed:

- **The baseline gate now actually requires a previous turn end** (blocking, per A5). In round 5 the gate read the current turn end's own fingerprints, so a re-check one interval after a first turn end still opened an episode. It now needs both a previous turn end (`baseLastTurnEndAt`) and that turn end's baseline for every stalled node's sources. R01 now models the session as idle between turns, with working only in the ten minutes before each turn end, so the gate alone is what keeps a wake from coming early. It also asserts that no stop episode opens before the recorded stall.
- **The owner pause is checked before planning.** The stopgap wake route answers `409 owner-paused` before any other refusal reason, so `turn-state-unknown` or `not-enrolled` can never fall through to the stopgap's direct wake. An unreadable pause counts as paused, and it is wired from the Chief of Staff loop. A new integration test covers both cases, and the stopgap-routes integration file joins the focused list.
- **A working session at the check-back means the wake landed.** The wake is settled as `turn-started` (reason `session-working`), never as lost, so no attempt is spent on an inject the receiver would drop. The next attempt waits for a turn end after the wake. The mint-time hold for a working session is measured from the first time the episode was held, not from the stall. The three-deferral cap is gone.
- **Objective-only rulings lapse.** An objective-only ruling never counts as settled (`everSettled`). The next couldn't-check on the same revision replaces it, so the wait reads as unknown again, not as covered. The node reads couldn't-check: never woken on a guess, never shown as covered.
- **`heldUnjudged` applies only to a planned or active node outside a cycle.** Done and cyclic nodes no longer cause `dueKeys` write churn.
- **A lost-reply wake (minted, `claim-unconfirmed`) counts as already sent** by the stopgap route until its check-back, so no second wake goes out.

Not changed:
- An expired self-judged keep followed by a couldn't-check can read as settled (minor 2). This is narrow, because self-judging happens only during a recorded outage. It goes to S12 with the "last verified" states.
- The sandbox (R19), crash injection (R25), the check-result path (R26) and the pending intent before a direct wake (R39) remain documented harness limits.

## Round 7 (29 Nov, 01:18 PT): seventh code review and sixth reading

The seventh code review raised a concern with two major findings. Reader A6 answered "no, narrowly", with one blocking finding. Fixed:

- **A session that always reads as working can't hide a stall.** The work-state probe reads "working" whenever a non-baseline child process exists under the pane, such as a background shell. A wake settled as `turn-started` with reason `session-working` now waits at most an hour for a turn end. After that the next attempt goes out without a second hold, and the attempts cap hands the project to the Chief of Staff. A unit test covers the hour and the second attempt.
- **A dead reference can't keep its nodes unknown forever.** The objective-only look can now repeat, at most once a day per wait revision and only after another three unreadable looks. Only an evidence-based ruling settles the floor. An objective-only ruling that holds nodes lapses at the next couldn't-check. One that releases nodes stands, because releasing is the side that exposes a stall. **R33b** (a source down for 30 hours) shows two judge calls, 24.25 hours apart. R33 (6 hours) still shows one.
- **The pause is checked before the readiness and union gate** (A6's blocking finding). The stopgap wakes directly on a 503, so the wake-request route now answers `409 owner-paused` even while the union is incomplete or Momentum isn't running on that machine. Integration tests cover both. A wiring test pins the `routes.ts` pause wiring.
- **Evidence reasons.** An unconfirmed mint settled by a working session records `wake-unconfirmed-settled`, not `wake-turn-started`.

Not changed, documented:
- **A settled `blocks` ruling whose evidence later becomes unreadable stays covered** (minor 1). This is not worse than before. The S12 "3 couldn't-check in a row → unknown + CoS note" item addresses it.
- **`app:` conversations get no mid-turn work-state read** (minor 2). The receiver's `gateInject` still drops a wake for a working session there.
- **A narrow cross-machine double episode before replication** (minor 5).
- **Freshness written before any turn end** carries a placeholder `lastTurnEndAt`. The baseline gate's fingerprint check keeps it inert.

## Round 8 (29 Nov, 01:32 PT): eighth code review

The review raised a concern: one major finding and seven minor ones. Fixed:

- **The mid-turn hold uses durable times.** It is measured from the later of the episode's stall and the session's last turn end, both durable, so a restart or a lease move never restarts the hour. The in-memory map is gone, which also fixes the small leak (minor 6). A unit test rebuilds the wake service partway through the hour.
- **The hold bypass applies only while no turn has ended since the session-working wake** (minor 3). After a real turn end, the hold applies again.
- **A settled `blocks` ruling lapses after three looks in a row that couldn't read its evidence** (minor 2, the gaming path of removing or hiding the cited evidence). The wait then reads unknown, never covered. Other couldn't-check reasons, such as a judge timeout, never make a ruling lapse. A unit test covers both cases.
- **R33b** now also asserts that the held node reads unknown, never covered, between the daily objective-only looks (minor 1). The Round 7 wording is corrected here: a dead reference whose objective-only look keeps answering `blocks` keeps the node unknown, visible as couldn't-check, never as covered. S12's "3 couldn't-check in a row → unknown + Chief of Staff note" brings it to the Chief of Staff.

Not changed, documented:
- **The `evidence-not-read-yet` skip can starve under the 50-source pass bound** (minor 4). It is unlikely, and S12's streak note is the backstop.
- **The re-assessment side of the baseline gate is covered by R01**, not by a unit test (minor 5).
- **The pause check follows the `enabled()` 503** (minor 7). With Momentum off, the stopgap never calls the route, so this is harmless.

The booked run at 01:33:44 to 01:34:45 PT was green: 503 of 503 unit and replay tests, 35 of 35 integration, 5 of 5 e2e, and tsc.

## Second-pass review (final)

Reviewer: an independent subagent with no author context. It was the ninth code review, at 01:43 PT on 29 Nov 2026, and it read the exact uncommitted tree the booked run at 01:33:44 tested. It also checked every Round 8 claim against the code.

**Concur with the review.** No major issue. The minor findings it accepted are listed below:
- **A receiver's drop of a wake for a session pinned as working is scored as `wake-turn-started`.** That inflates the ladder's turn-started ratio. It is bounded at 6 attempts, and the episode stays open and visible. To be fixed with the ladder metrics before the dev-agent-live rung (CMT-2399 review).
- **A narrow cross-machine race:** a re-assessment written before a remote turn-end replicates can settle a pending wake as lost. This is the same class as Round 7 minor 5.
- **A session pinned as working that also ends no-progress turns at least hourly is held for as long as that continues.** The open episode is the visible signal, and S12's drifting label and note address it.
- **A PR whose head commit is past the commit-list limit, or has no author identity, reads couldn't-check.** That is visible and never treated as progress.
- **The re-assessment side of the baseline gate is covered by R01**, not by a unit test.
- **Extra fold work in `dueKeys`** (performance only).

## Merge-verification follow-up, 30 November 2026

The read-only Codex rollout lookup now registers its process-lifetime SQLite handle after a successful open and unregisters it before explicit close. The registry can dispose of the handle during server shutdown. A partial open still falls back to the idle checker and releases any handle it obtained. This change keeps the existing read-only database access, state format, and machine-local lookup. The accompanying architecture guide documents project records, wait checks, wakes, and priorities. The rollback is a code revert, with no data migration.

Independent reviewer concurrence on tree `39ebae5c` confirmed the shutdown lifecycle and the documentation. On Studio Node 22.23.5, SQLite load, type-checking, and all 31 tests across the SQLite registry, rollout lookup, and Momentum wiring files passed. Documentation class coverage passed at 55%.

## Hook and store wiring verification

Momentum's existing turn-end listener now uses the standard hook consumer wiring. The D2 inventory and test include the opt-in listener. The existing replicated kind uses the same named registration pattern as the other stores so the reconciler inventory can account for it. The event gate, session-incarnation checks, data format, and replicated-store policy remain unchanged. There is no data migration. Both changes can be reverted together.

An independent reviewer concurred on `c7c04d54`. On Studio Node 22, type-checking and 57 tests across the hook consumer, reconciler, Momentum wiring, capture runtime, and fallback files passed.
