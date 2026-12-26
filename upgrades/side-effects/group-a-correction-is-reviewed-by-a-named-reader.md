- **Harm:** when the owner corrects the agent, two questions should be answered: which rule was missing, and which step let the mistake through. That review was built, but it only noted what it would do, so no correction was ever reviewed. It could not simply be switched on: "nothing to do here" from the model closed a review that nobody had read, and everything else became a to-do item, an initiative or a card for the owner, one for each correction. Read in the code and its log on 26 December 2026.
- **Smallest change:** the model only proposes. A review stays open until one session named in the settings has answered both questions with a reason, for the revision it read. That session gets one collected note a day at most. The three outputs that went to the owner and the second wiring of the same engine are removed; the change takes away more code than it adds.
- **Left out on purpose:** how corrections are captured and grouped; the routes with the owner's PIN; reviews from before this change; the refusal of a fix without a review, which keeps to noting and now has its own switch; the switch of the whole feature, which stays off until a separate step after the installation; and a line about the reader on the dashboard.

# Side-Effects Review — Group: a correction is reviewed by a named reader, not closed by the model alone

**Version / slug:** `group-a-correction-is-reviewed-by-a-named-reader`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and its log, no correction had been reviewed by anyone: the reviews were only noted, and switched on, the model would have closed them alone or turned them into cards for the owner — surface: GET /class-reviews and the daily job correction-class-review-backstop

## Summary of the change

The store keeps a review open after the model's answer and takes a reader's decision against the revision that was read, in one database statement. The engine hands open reviews to the named session once a day. Tier 2, the middle review level: it changes who may close a review.

## Composition

The single member is upgrades/side-effects/a-correction-is-reviewed-by-a-named-reader.md, with its plain record upgrades/side-effects/a-correction-is-reviewed-by-a-named-reader.eli16.md and its release fragment upgrades/next/a-correction-is-reviewed-by-a-named-reader.md.

## Decision-point inventory

One. A named reader may close an open review, with both answers and a reason. It cannot approve a rule, relax one, or set an outcome or a grade; those stay with the owner's PIN routes, which are unchanged.

## 1. Over-block

A decision without a name, both answers, a reason or the current revision is refused. This is meant; the review stays open and can be answered again.

## 2. Under-block

Any session could give the reader's name. The record marks the name as self-reported, and what such a decision can do is small: close or pass on one open review, visibly.

## 3. Level-of-abstraction fit

Simplest sound route: the review engine and its store, which already hold the two questions. The route only passes the answer on.

## Framework generality

The same for every engine: the reader is a session, whatever engine it runs on, and the handoff is an ordinary message between sessions.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The grouping of corrections and the learned preferences work as before and read nothing from the new field. A correction captured from the owner before the engine exists waits in memory and is passed on as soon as it does.

## 6. External surfaces

One new route for a decision, PATCH /class-reviews/:dedupeKey/decision, for sessions of the same agent. The answer of the daily route gets one more number. No page, no card and no message to the owner.

## 7. Multi-machine posture

Each machine reviews the corrections it captured and hands them to the reader session on the same machine. A decision travels with the record as before, so every machine sees it. If the reader does not run on that machine, nothing counts as handed over and the reviews stay open there.

## 8. Rollback cost

Leave the feature off, or revert the commit. The new columns hurt no older version; decisions already made stay readable in the database.

## Conclusion

No review of a correction is closed without a reader, and none becomes a card for the owner. Counted in the change itself: 219 lines added and 396 removed in the source files. Eight situations were run through the engine, its store and the real ledger with invented corrections on 26 December 2026, among them a correction that comes back, a relaxation without any proposal, and a finished action; each ended as described here. Nothing was tried with real corrections. After the installation and the separate switch, the first real review can be read with its reader, both answers and the reason.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One send that starts by itself: the daily handoff, at most one in twenty hours, stored in the database, however many reviews wait. It is registered with the bound one.

## Evidence pointers

tests/unit/correction-class-review-reader.test.ts, tests/unit/correction-class-review.test.ts, tests/unit/correction-learning-wiring-integrity.test.ts, tests/unit/standards-registry-asset.test.ts, tests/unit/job-scripts/correction-class-review-backstop.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-class-review-verify-done-lifecycle.test.ts. Counted in the change itself: 219 lines added and 396 removed in the source files. Eight situations were run through the engine, its store and the real ledger with invented corrections on 26 December 2026, among them a correction that comes back, a relaxation without any proposal, and a finished action; each ended as described here. Nothing was tried with real corrections. After the installation and the separate switch, the first real review can be read with its reader, both answers and the reason.

## Seen before

- **Searched:** the review engine, its store, both places that started it, its routes and daily job, the grouping of corrections, the ways the server can send a message to a named session, open pull requests and waiting changes.
- **Found:** the record already holds both questions, versions and the owner's decisions, so no second store is needed. The message router already delivers to a named session and says whether the message arrived.
- **Set aside:** a second model that reads the first one's answer. It would again close reviews that nobody has read.
- **Set aside:** a card for the owner for each review. That is the harm, not the cure.
- **Differs:** a reader's decision is a field of its own with a name. It is never stored as the owner's decision and never counts as a grade.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Session Input Is a Principal.** Right, and stated openly: all sessions of an agent share one access key, so the name proves nothing. The record says "self-reported". For that reason such a decision can do little: close or pass on one open review, visibly, with its reason. A rule, a softer rule, an outcome and a grade stay behind the owner's PIN.
- **Verify the State, Not Its Symbol.** The conclusion means what the code can hold: no review closes without a name, both answers, a reason and the exact revision that was read. It cannot prove that someone thought about it. The reason is stored so that anyone can check.
- **Judgment Within Floors.** The interval limits only the message, not the review. The review opens at once, and the reader can read and answer it at any time through the same routes. Twenty hours is one day with room for a job that starts a little early. What the agent has to change at once is not held up by it: the correction itself is stored and used as before.
- **Accepted Intake Must Drain.** A review whose reader does not run on its machine stays open and visible, and the daily step tries again. It was considered to send it to another machine; that needs a decision route that writes into another machine's record. It is left out and named here, because the reader's session is wanted on the machine where the owner's corrections are captured.
- **Never-Waste Feedback.** The correction is on disk in its ledger before the review hears of it. What waits in memory for the few seconds of a start is only the notice to the review. If the server ends in those seconds, the correction is kept and found by its id, and its review opens when it comes back.
- **Capacity Safety — No Unbounded Self-Action.** The daily note repeats as long as reviews are open, and that is wanted: it is the reminder. It is one message in twenty hours, however many reviews wait, it starts nothing else, and it ends with the last answer. It is registered with the bound one.
- **Maturation Path.** The step after the installation has a date and a proof: one real correction reviewed by the named reader, with one early closure that is refused, by 31 December 2026, 18:00 Pacific time. The project that ordered the change keeps that date.

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- Read on 26 December 2026, first on head cb01ca73, then the whole difference on 1c1bfcf4, source and tests.
- The first reading named two ways in which a review could end with the wrong owner: a relaxation without a proposal of the model, and a correction that came back and was then answered by the owner on one question only. Both are repaired, each with a test.
- A second reading by a helper found that a repeated correction keeps its id in the ledger, so a closed review never opened again. Repaired; the test now goes through the real ledger.
- One line was asked for after the PASS, with no new reading: a correction of the owner stays the owner's when the agent notes the same thing itself. It is in, with one assertion.

- The PASS carries to the final head e3a76963 on slot base 7f85f14c, compared line by line: besides the line asked for, only a fixed start time in one test and one renamed action in a test registry, which the first full run had found.

**After the reading:** the design paper called three things a "tracked follow-up" without naming where they are tracked. It now says that they are not part of this design. The state for "revisit later" is described in plain words, with a pointer to its stored names in the code. The program files and the tests are byte for byte those that were read and run.
