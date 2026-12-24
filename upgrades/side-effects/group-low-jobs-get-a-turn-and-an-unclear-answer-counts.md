# Side-Effects Review — Group: low-priority jobs get a turn, and an unclear answer counts

**Version / slug:** `group-low-jobs-get-a-turn-and-an-unclear-answer-counts`

**Change class:** correction — corrects: observed: low-priority jobs that never started while usage was only estimated (three reports); and on 2026-12-24 one computer's log shows 34 answers of the stop check thrown away within four hours as faults, each with the rule "unclear" and the decision "allow" — surface: low-priority scheduled jobs run again on agents without a real usage reading, and the health page no longer reports a problem because of such an answer

1. **Harm, one per member:** (1) Three reports name low-priority jobs that never started while usage was only estimated and stood at 200 percent for days. (2) 34 usable answers of the stop check were thrown away as faults within four hours on one computer on 24 December 2026, and the health page reported a problem.
2. **Smallest change:** with an estimate only, one low-priority job an hour may start, counted by real starts; the answer "unclear" with the decision "allow" counts as unclear, and every other contradiction stays a fault.
3. **Left out:** any change to the estimate itself, a count of low-priority work that is not a scheduled job, the wording of the question to the model, and a setting. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One start an hour while usage is only estimated | group-low-jobs-get-a-turn-and-an-unclear-answer-counts.md | upgrades/side-effects/low-jobs-get-a-turn-and-an-unclear-answer-counts.eli16.md |
| One pair of rule and decision counts as unclear | group-low-jobs-get-a-turn-and-an-unclear-answer-counts.md | upgrades/side-effects/low-jobs-get-a-turn-and-an-unclear-answer-counts.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One decides which scheduled job may start, the other reads the answer given when a session stops.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** low-priority work still waits up to an hour while usage is only estimated. The stop check refuses nothing.
2. **Under-block:** only scheduled jobs count as starts; other callers have their own limits. A real contradiction in an answer of the stop check stays a fault.
3. **Level of abstraction:** both changes sit in the rule that made the wrong decision.
4. **Signal vs authority:** no new authority. After an unclear answer the session stops, as it does after a fault. See docs/signal-vs-authority.md.
5. **Interactions:** the 5-hour limit still stops every start. Because fewer answers count as faults, the stop check pauses less often and can notice another session that stopped too early.
6. **External surfaces:** a new reason names the hourly start. No route, setting or stored format changes.
7. **Multi-machine posture:** machine-local by design: each machine has its own reading, its own hour and its own check.
8. **Rollback cost:** revert the commit, or one member's files. Nothing has to be repaired.

## Framework generality

Framework-agnostic: both members work on the scheduler's and the check's own decisions, with no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no loop, timer or retry. At most one low-priority start an hour where there was none.

## 6b. Operator-surface quality

No page or button changes. The health page no longer names a problem that was none.

## 6c. Delight the user

Small jobs run again without anybody having to look for the reason.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the bound for low-priority work under an unknown reading was written for a state expected to pass; the check for contradictions in answers was written for answers that are worthless.
- **Differs:** no earlier change gave such jobs a turn or read this pair as unclear.

## Constitution check

Checked once for each change on 24 December 2026. Low-priority jobs: three advisory findings; two led to corrections (only a real start uses up the hour, and the test runs the real scheduler), one is answered in the record. Stop check: one run, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Low-priority jobs get their turn

**HARM (with count):** 3 reports (6b5b35c7, f7a2401b, f8deed5e): low-priority jobs with "zero triggers ever" while usage was only estimated, stuck at 200 percent for days.
**SMALLEST CHANGE:** in the one rule for untrusted readings, one low-priority job an hour may start.
**LEFT OUT:** any change to the estimate itself; a setting.

**Date:** `2026-12-24`
**Author:** `echo (token-pacing)`
**Second-pass reviewer:** `echo-ladder-operations (reads the change before the seal)`

### Summary of the change

`src/monitoring/QuotaTracker.ts`, `boundedDegradedDecision`: low priority was refused every time; now it is allowed once an hour has passed since the last low-priority start, which `src/scheduler/JobScheduler.ts` reports. The first hour after a restart refuses, as before. Tests: `tests/unit/quota-tracker-pool-aware.test.ts`. Tier 1: 3 files; one revert undoes it. One review round: the first version opened one minute an hour, and a caller that only asks could have used it up.

### Decision-point inventory

- `QuotaTracker.boundedDegradedDecision` — modify — one low-priority start an hour instead of none.

---

### 1. Over-block

Low-priority work still waits, and an agent with many such jobs runs only one an hour, whichever asks first. A skipped job is retried after 1, 5, 15, 30, 60 and 120 minutes and then at its next time.

---

### 1b. Simplest robust route

simplestRobustRoute: this is close to it. Letting low priority always run would be two lines less, but the approved design (POOL-AWARE-QUOTA-THROTTLE-SPEC, section 4) wants the unknown case bounded.

- the one start an hour — harm it prevents: unbounded starts while the real usage is unknown (seen 15 June 2026 from the other side) — ordinary work it can stop: low-priority jobs for up to an hour — without it: no bound — keep

---

### 2. Under-block

Only scheduled jobs count as starts. Low-priority work begun by other callers (the feedback executor, requests from another session) is allowed while the hour is open and does not close it; those callers have their own limits.

---

### 3. Level-of-abstraction fit

Right layer: one rule already serves the file reading and the account pool. "Forever" was never intended: the spec speaks of shedding low priority as a cap for a degraded reading, a state that was expected to pass.

---

### 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

The rule already decided; it becomes less strict. No new authority.

---

### 4b. Judgment-point check (Judgment Within Floors standard)

A fixed bound on resource use, not a judgment between competing signals. The 5-hour wall stays the floor.

---

### 5. Interactions

- The scheduler's queue asks once before and once at the start: both come before the start is counted.
- The memory check runs before this rule and is unchanged.
- A restart begins a new hour; an agent restarted more often than hourly would stay as today.

---

### 6. External surfaces

Skip reasons stay the same; a new allow reason names the hourly start. No route, setting or stored format.

---

### 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

---

### 6c. Delight the user (Delight the User standard)

No screen.

---

### 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each machine has its own reading and its own hour, and a job runs on one machine only. **Status surfaces:** none.

---

### 8. Rollback cost

Revert the commit. The time is kept in memory only.

---

### Conclusion

The careful rule stays; it no longer means never.

**Constitution check (final text), answered:**
- (On the first version.) One start an hour is a plain bound, not a measure of capacity; capacity cannot be measured in this state.
- A caller that only asks no longer uses anything up; the change was made for this point.
- The test now runs the real scheduler, from the refusal to the start.

---

### Second-pass review (if required)

**Reviewer:** echo-ladder-operations
**Independent read of the artifact:** concur, code of the third version read and passed (24 December 2026, 10:17). The first reading found that a caller that only asks could use up the hour; now only a start does. Types are part of the lint: 58 of 58 steps passed.

---

### Evidence pointers

- Focused run on the Studio, 24 December 2026, joined with main 6b294d70: 640 of 640 passed in 32 files; the list includes every test that reads the text of the two changed source files.
- Reports 6b5b35c7, f7a2401b, f8deed5e.
- `tests/unit/quota-tracker-pool-aware.test.ts`: 1 case red without the change (the wall case is green on both).

---

### Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable.

## Member: An unclear answer is an answer

- **Harm:** 34 answers of the stop check were thrown away as faults within four hours on one computer on 2026-12-24, all because the model named the rule "unclear" and wrote "allow"; each made a fault entry, and the health page reported a problem.
- **Smallest change:** this one pair counts as what the rule says, unclear; every other contradiction stays a fault. No existing setting removes the harm, and none is added.
- **Left out on purpose:** the wording of the question to the model, and a new column that keeps the model's own word beside the result.

### Summary of the change

One contradiction between decision and rule is read by its rule. Tier 1, one runtime file.

### Decision-point inventory

One: is the model's answer usable. It stays a fixed rule over a fixed list of rules and decisions.

### What happens in both cases

Before: the pair was a fault, and after a fault the route answers "allow", so the session stopped. After: the pair is "unclear", and the session stops as well, because only "continue" keeps a session going. So nobody is let go who was held before. The pair "unclear" with "continue" stays a fault. A person gets no message about this answer in either case. In the figures faults fall and "unclear" rises by the same number from the day of the install.

### 1. Over-block

Nothing is refused or held.

### 2. Under-block

If the model meant "allow" and named the wrong rule, the record says "unclear". The session stops in both cases.

### 3. Level-of-abstraction fit

The line stands where the answer is read, directly before the comparison of decision and rule.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The judgment stays with the model. No model call is added.

### 5. Interactions

Such an answer no longer counts towards the pause after several faults in a row, and it ends such a row. It is kept for a short time for the same stop, as a plain "unclear" already is. The check is therefore awake more often, and in that time it can give a real "continue" for another stop: that session is kept going, or its owner hears of it.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no text or screen changes; only the number of faults behind the health page falls

### 7. Multi-machine posture

The same on every machine: a pure function of the answer.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A usable answer is used. The proof on a live server is that this fault no longer appears in the log after the install.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing. No registered class names a usable answer that is counted as a fault.

### Evidence pointers

tests/unit/UnjustifiedStopGate.test.ts.

### Seen before

- **Searched:** the history of the check, its tests, the route that uses it, and the hook that runs when a session stops.
- **Found:** a change of the same day to the hook, about finished turns; it does not touch the reading of the answer. Also the rule that "unclear" never sends a message to a person.
- **Differs:** neither concerns an answer whose decision and rule do not fit together.

### Constitution check

One run on these records, completed, two possible violations.

- **Verify the State, Not Its Symbol, the answer ends a row of faults.** The pause of the check exists for answers that cannot be used. This one can: it is complete, it names a rule from the fixed list, and the rule has one meaning. A model that only produced this pair would show in the figures as a rise of "unclear". It could not let anything through, because the session stops after a fault as well.
- **Decision Provenance, the word "allow" is not kept beside "unclear".** True: the stored row shows the rule and the decision "unclear", and not that the model had written "allow". Before this change the row held neither a rule nor a decision, so it says more now than before. Keeping both would need a new column. The two kinds of "unclear" cannot be told apart in the figures, and that is stated here.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the code, read on the exact code of this change. The tests had not run when it was read; they have since run green on the same code.

1. "The hook holds a session only on 'continue' with a reminder, and 'escalate' sends nobody a message."
2. "These answers no longer count as faults, so the check is awake more often. In that time it can give a real 'continue' for another stop. That is what the check is for."

The second point was missing in the first draft of the records. The author has added it to all of them.

Tier 1. One line of logic in src/core/UnjustifiedStopGate.ts. Test file: tests/unit/UnjustifiedStopGate.test.ts.

- **Harm removed.** When a session stops, a model judges whether the stop was right. It gives a decision and a rule. In 34 cases within four hours on one computer it named the rule "unclear" and said "allow". The check calls that a contradiction, throws the answer away, writes a fault entry, and the health page shows a problem. Several faults in a row also switch the check off for a while.
- **Smallest change.** This one pair counts as what the rule says: unclear. Every other contradiction stays a fault.
- **Which setting removes it.** None.
- **Left out on purpose.** The wording of the question to the model. Changing it would change all answers, not only these.
- **Does a session stop now that was kept going before? No.** Before: the answer was a fault, and after a fault the session stops. After: the answer is "unclear", and after "unclear" the session stops too. Only the decision "continue" keeps a session going, and the pair "unclear" with "continue" stays a fault.
- **The same in both modes.** In the mode that only watches, the session has its reply before the model answers. In the mode that acts, the session is held only on "continue".
- **Does a person get a message because of this answer? No.** "Unclear" goes to the log only. A person hears only about "continue" in the watching mode.
- **What is recorded.** The answer is stored as "unclear" with its rule. Before, it was stored as a fault without a rule. The daily figures count it under "unclear" instead of under faults, so the figures for faults fall and those for "unclear" rise from the day of the install. That the model had written "allow" beside the rule is not stored.
- **A row of faults.** Such an answer no longer counts towards the pause of the check. It proves that the model can be reached and is read, so it ends a row of faults. The check is therefore awake more often. In that time it can give a real "continue" for another stop: that session is then kept going in the mode that acts, or the owner hears of it in the mode that watches. That is what the check is for.
- **The same stop asked twice.** A valid answer is kept for a short time and used again. This now includes "unclear" from this pair, as it already did for a plain "unclear".
- **Over-block.** Nothing is refused or held.
- **Under-block.** If the model meant "allow" and named the wrong rule, the record says "unclear" where "allow" was meant. The session stops in both cases.
- **Layer and authority.** The check reads the model's answer. It gets no new power. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same on every machine: a pure function of the answer.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the check, its tests, the route that uses it, and the hook that runs when a session stops.
- **Found:** a change of the same day to the hook, about finished turns; it does not touch the reading of the answer. Also the rule that "unclear" never sends a message to a person.
- **Differs:** neither concerns an answer whose decision and rule do not fit together.

### Constitution check

One run on these records, completed, two possible violations.

- **Verify the State, Not Its Symbol, the answer ends a row of faults.** The pause of the check exists for answers that cannot be used. This one can: it is complete, it names a rule from the fixed list, and the rule has one meaning. A model that only produced this pair would show in the figures as a rise of "unclear". It could not let anything through, because the session stops after a fault as well.
- **Decision Provenance, the word "allow" is not kept beside "unclear".** True: the stored row shows the rule and the decision "unclear", and not that the model had written "allow". Before this change the row held neither a rule nor a decision, so it says more now than before. Keeping both would need a new column. The two kinds of "unclear" cannot be told apart in the figures, and that is stated here.
