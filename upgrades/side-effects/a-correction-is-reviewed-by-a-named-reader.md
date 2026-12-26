# A correction is reviewed by a named reader, not closed by the model alone: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and its log, no correction had been reviewed by anyone: the reviews were only noted, and switched on, the model would have closed them alone or turned them into cards for the owner — surface: GET /class-reviews and the daily job correction-class-review-backstop

Tier 1. Runtime file: src/monitoring/ClassReviewStore.ts, src/monitoring/CorrectionClassReview.ts, src/server/AgentServer.ts, src/commands/server.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/config/ConfigDefaults.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/testing/selfActionRegistry.ts, src/monitoring/CorrectionInstanceFixGate.ts, src/scaffold/templates/jobs/instar/correction-class-review-backstop.md, src/scaffold/templates/jobs/instar/scripts/correction-class-review-backstop.mjs. Test file: tests/unit/correction-class-review-reader.test.ts, tests/unit/correction-class-review.test.ts, tests/unit/correction-learning-wiring-integrity.test.ts, tests/unit/standards-registry-asset.test.ts, tests/unit/job-scripts/correction-class-review-backstop.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-class-review-verify-done-lifecycle.test.ts.

- **Harm removed.** When the owner corrects the agent, two questions should be answered: which rule was missing, and which step let the mistake through. That review was built, but it only noted what it would do, so no correction was ever reviewed. It could not simply be switched on: "nothing to do here" from the model closed a review that nobody had read, and everything else became a to-do item, an initiative or a card for the owner, one for each correction. Read in the code and its log on 26 December 2026.
- **Smallest change.** The model only proposes. A review stays open until one session named in the settings has answered both questions with a reason, for the revision it read. That session gets one collected note a day at most. The three outputs that went to the owner and the second wiring of the same engine are removed; the change takes away more code than it adds.
- **Left out on purpose.** How corrections are captured and grouped; the routes with the owner's PIN; reviews from before this change; the refusal of a fix without a review, which keeps to noting and now has its own switch; the switch of the whole feature, which stays off until a separate step after the installation; and a line about the reader on the dashboard.
- **Over-block and under-block.** Over-block: a review whose reader is not running stays open; nothing else waits for it. Under-block: the name of the reader is its own statement, because all sessions share one access key. The record says so, and nothing that belongs to the owner can be decided that way.
- **Failure.** If the model does not answer, the review goes to the reader without a proposal. If the handoff does not arrive, nothing is marked as sent and the next daily step sends it. If no reader is named, nothing is handed over and nothing can be decided; the corrections stay stored and can be found.
- **Does the server wait?** No. A correction is stored first; the model is asked beside it, and the handoff belongs to the daily job.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reviews the corrections it captured and hands them to the reader session on the same machine. A decision travels with the record as before, so every machine sees it. If the reader does not run on that machine, nothing counts as handed over and the reviews stay open there.
- **External surfaces.** One new route for a decision, PATCH /class-reviews/:dedupeKey/decision, for sessions of the same agent. The answer of the daily route gets one more number. No page, no card and no message to the owner.
- **Rollback.** Leave the feature off, or revert the commit. The new columns hurt no older version; decisions already made stay readable in the database.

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

## Framework generality

The same for every engine: the reader is a session, whatever engine it runs on, and the handoff is an ordinary message between sessions.
