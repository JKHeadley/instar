# Side-Effects Review — Group: one-time requests are not kept as wishes, and missing measurements are named

**Version / slug:** `group-passing-requests-are-not-kept`

**Change class:** capability — ladder: not applicable: removes an optional review without adding a new switch

1. **Harm, one per member:** (1) An automatic review could turn a passing request into advice that the agent followed long after the request had ended. (2) The growth report could make a missing reading sound like a feature had failed its trial.
2. **Smallest change:** (1) The extra judgment of new corrections, its exception to the repeat rule and the timer that searched older messages are removed. LIVE: on installation. (2) The finding and the summary name the missing measurement, and the group has a neutral heading. LIVE: on installation.
3. **Left out:** (1) The usual review of repeated corrections, failure reports, exact sentences selected by a reader and preferences already saved. (2) The trial dates, thresholds, evidence, decisions and sending schedule.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The optional review that saved a wish after a single mention is gone | group-passing-requests-are-not-kept.md | upgrades/side-effects/passing-requests-are-not-kept.eli16.md |
| A missing measurement no longer reads like a failed trial | group-passing-requests-are-not-kept.md | upgrades/side-effects/passing-requests-are-not-kept.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one removes an automatic review that kept wishes meant for one occasion and one lets a report say when nothing was measured, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the removed review a revert does. For the report a revert does.

## Side-effects questions

1. **Over-block:** A useful wish said once is no longer picked out by itself; a person can still ask the agent to remember it, and a reader can select the exact sentence.
2. **Under-block:** A mistake saved earlier can remain among the saved preferences; the update does not decide what to erase. The report does not supply the missing readings.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new judgment grants or blocks anything; an old request for the removed review is known by its own field and refused. The report decides nothing; a feature without a reading still does not go ahead. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The usual review still receives new corrections. The update removes only the exact old instruction line and leaves a line the owner has edited. The report is sent once for each planned period, so new words alone send nothing again.
6. **External surfaces:** The old setting is ignored, and a request with firstMentionOnly set to true receives HTTP 410; The finding, the summary and the heading in the growth report change.
7. **Multi-machine posture:** Each installation stops the extra review on its update; an older machine can still run it until then if its switch is on. Each machine describes its own readings, as before.
8. **Rollback cost:** revert the commit, or one member's files. The old setting is off by default; the historical column and the saved preferences are left as they are. A missing reading sounds like a failed trial again.

## Framework generality

Saved preferences are the same for claude-code, codex-cli, gemini-cli and any other framework. The report is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The removed review: joined with main, all 747 cases of the 58 named files pass, 563 unit, 108 integration and 76 end-to-end, none skipped. Without the change exactly the three planned cases fail.
- The report: joined with main, all 193 cases of the 20 named files pass, 140 unit, 41 integration and 12 end-to-end, none skipped. Without the change exactly the two planned cases fail.

## 6b. Operator-surface quality

No page changes with the removed review. No page changes with the report; its words do.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The timer that searched older messages is removed. The report starts nothing and is sent as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The reader of selected sentences needs two checks of the removed files; they moved to it unchanged. Missing readings already had their own value; the words lost it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the removed review; one run for the report), every run completed; every point is answered in the member's record: two possible points for the removed review, both answered in the record, no possible point for the report.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A passing request no longer becomes a lasting preference by an automatic review

- **Harm:** an automatic review could turn a passing request into advice that the agent followed long after the request had ended.
- **Smallest change:** remove the extra judgment of new corrections, its exception to the repeat rule and the timer that searched older messages.
- **Left out on purpose:** the usual review of repeated corrections, failure reports, exact sentences selected by a reader and preferences already saved.

### Summary of the change

The change removes the two ways the optional review ran and keeps the checks used to show exact words.

### Decision-point inventory

The usual repeat rule remains. The server identifies an explicit request for the retired operation before starting any review.

### 1. Over-block

An older client must use the normal review deliberately. Other review requests keep working.

### 2. Under-block

An earlier mistake can remain among saved preferences. The update makes no decisions about what to erase.

### 3. Level-of-abstraction fit

Simplest sound route: The server owns capture and review. Selection of an exact sentence stays with the reader.

### Framework generality

Claude Code, Codex and Gemini use the same saved preferences. The change is on the server.

### 4. Signal and authority

No new judgment grants permission or blocks work. A retired request is identified by its explicit field. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The removed model judgment has no replacement in this change.

### 5. Interactions

The normal review still receives new corrections. The reader still checks original words and end dates. The updater removes only the exact old instruction.

### 6. External surfaces

The old setting is ignored. A request with firstMentionOnly set to true receives HTTP 410.

### 7. Multi-machine posture

Each installation stops the extra review on update. An older machine can still run it until updated if its switch is on. No saved file moves between machines as part of this change.

### 8. Rollback cost

Revert and reinstall with the old setting off. The historical column and stored preferences are left intact.

### Conclusion

A single correction can still be useful, without asking an automatic review to decide that it applies forever. A comparison with the original messages found that some requests marked as lasting had a narrower meaning or had since been withdrawn.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer replaces the old search. No new data is stored.

### Evidence pointers

tests/unit/console-dated-preferences.test.ts, tests/unit/own-sentences.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-learning-lifecycle.test.ts. A comparison with the original messages found that some requests marked as lasting had a narrower meaning or had since been withdrawn.

### Seen before

- **Searched:** capture, grouping, routing, storage, startup, upgrades and the two readers of original messages.
- **Found:** the reader of selected sentences still needs the original message and the check for an end date.
- **Differs:** those checks now live with their remaining caller. No general search of old messages runs.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **A single clear wish can be meant to last. Is a fixed number of repeats too strict?** Yes, that can happen, and it is the price named above. The removed step was an attempt to judge exactly this in context, with a second model and with checks for an end and for a permission. It still saved wishes that were meant for one occasion. A wish that is saved by mistake steers every later session, while a wish that is said again is only saved later. Two ways stay for a wish said once: a person can ask the agent to remember it, and a reader can select the exact sentence. How a single correction can count without this mistake is planned separately.
- **Is removing it simpler than keeping it with more safeguards?** The step already had several safeguards, and each mistake that was found asked for another one: a limit in the original message, a later change of mind, a newer note beside an older one. Every one of them meant another question to a model. The older rule needs none of this and was never switched off. So the removal is the smaller and the more reliable way.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026.

1. The two helpers that another reader still needs were compared with the removed files: they moved unchanged.
2. The repeat rule and the review of failure reports work as before, and the old column in existing databases is left alone.
3. An old request for the removed step is refused and cannot start the wider review.
4. An unedited line of the old instructions is removed at an update; a line edited by its owner stays.
5. Two sentences of the design page were made clearer after this reading. No code changed with them.

Tier 1. Runtime file: src/commands/server.ts, src/monitoring/CorrectionAnalyzer.ts, src/monitoring/CorrectionCaptureLoop.ts, src/monitoring/CorrectionLedger.ts, src/monitoring/CorrectionLoopDriver.ts, src/core/ownSentences.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts, src/core/types.ts, src/config/ConfigDefaults.ts, src/data/feature-ladders.json. Retired src/monitoring/correctionFirstMention.ts and src/monitoring/olderWishes.ts.. Test file: tests/unit/console-dated-preferences.test.ts, tests/unit/own-sentences.test.ts, tests/integration/corrections-routes.test.ts, tests/e2e/correction-learning-lifecycle.test.ts.

- **Harm removed.** An automatic review could turn a passing request into advice that the agent followed long after the request had ended.
- **Smallest change.** Remove the extra judgment of new corrections, its exception to the repeat rule and the timer that searched older messages.
- **Left out on purpose.** The usual review of repeated corrections, failure reports, exact sentences selected by a reader and preferences already saved.
- **Over-block and under-block.** A useful request said once can now need a reader to pick it out.
- **Failure.** An old client asking for the retired operation gets a clear error. It cannot start a wider review by accident.
- **Does the server wait?** The timer and extra model call go away. No wait is added.
- **Layer and authority.** No new judgment grants permission or blocks work. A retired request is identified by its explicit field. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation stops the extra review on update. An older machine can still run it until updated if its switch is on. No saved file moves between machines as part of this change.
- **External surfaces.** The old setting is ignored. A request with firstMentionOnly set to true receives HTTP 410.
- **Rollback.** Revert and reinstall with the old setting off. The historical column and stored preferences are left intact.
- LIVE: on installation

### Seen before

- **Searched:** capture, grouping, routing, storage, startup, upgrades and the two readers of original messages.
- **Found:** the reader of selected sentences still needs the original message and the check for an end date.
- **Differs:** those checks now live with their remaining caller. No general search of old messages runs.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **A single clear wish can be meant to last. Is a fixed number of repeats too strict?** Yes, that can happen, and it is the price named above. The removed step was an attempt to judge exactly this in context, with a second model and with checks for an end and for a permission. It still saved wishes that were meant for one occasion. A wish that is saved by mistake steers every later session, while a wish that is said again is only saved later. Two ways stay for a wish said once: a person can ask the agent to remember it, and a reader can select the exact sentence. How a single correction can count without this mistake is planned separately.
- **Is removing it simpler than keeping it with more safeguards?** The step already had several safeguards, and each mistake that was found asked for another one: a limit in the original message, a later change of mind, a newer note beside an older one. Every one of them meant another question to a model. The older rule needs none of this and was never switched off. So the removal is the smaller and the more reliable way.

### Framework generality

Claude Code, Codex and Gemini use the same saved preferences. The change is on the server.

## Member: The growth report says when use was not measured

- **Harm:** the growth report could make a missing reading sound like a feature had failed its trial.
- **Smallest change:** name the missing measurement in the finding and summary. Use a neutral heading for the group.
- **Left out on purpose:** the trial dates, thresholds, evidence, decisions and sending schedule.

### Summary of the change

Separate missing readings from measured results in the displayed text.

### Decision-point inventory

The report uses the existing unknown value. A count of zero is still a measurement.

### 1. Over-block

The text adds no new restriction.

### 2. Under-block

This does not supply the missing readings.

### 3. Level-of-abstraction fit

Simplest sound route: The reporting layer knows whether a reading exists.

### Framework generality

The server behaves the same for all session engines.

### 4. Signal and authority

No new authority. No decision to start, stop or promote work changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model makes a decision in this change.

### 5. Interactions

The publisher compares scheduled time windows, so changing the wording alone cannot resend a completed report.

### 6. External surfaces

The finding, summary and heading in the published report change.

### 7. Multi-machine posture

Each machine describes its own evidence. The delivery record still identifies a report by its scheduled window.

### 8. Rollback cost

Revert and reinstall. No stored data needs conversion.

### Conclusion

The report distinguishes what was measured from what remains unknown. In a live reading, every finding past its review date had an unknown count. Neither a positive count nor a zero could be inferred.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The same scheduled window remains closed after delivery.

### Evidence pointers

tests/unit/GrowthMilestoneAnalyst.test.ts, tests/unit/growth-analyst-darkflag-r7.test.ts. In a live reading, every finding past its review date had an unknown count. Neither a positive count nor a zero could be inferred.

### Seen before

- **Searched:** the growth findings, switch registry, summary, publisher and delivery records.
- **Found:** missing readings already have a distinct value. The displayed wording lost that distinction.
- **Differs:** the report uses that value directly. No new data source is added.

### Constitution check

One completed run, 113 standards, no possible point.

### Second-pass review

**Reviewer:** Ladder Operations. They did not build the change.

**Verdict:** PASS on the code, on 27 December 2026.

1. Thresholds, actions, recorded states, counts and the question who may be promoted are unchanged.
2. The two parts of the summary are counted from the same findings, so they always add up.
3. A missing reading is named as a gap in the measurement, where the old words said that nothing ran.
4. The changed words send no report a second time: the publisher remembers the time window it has covered, not the text.

Tier 1. Runtime file: src/monitoring/GrowthMilestoneAnalyst.ts, src/monitoring/GrowthDigestPublisher.ts. Test file: tests/unit/GrowthMilestoneAnalyst.test.ts, tests/unit/growth-analyst-darkflag-r7.test.ts.

- **Harm removed.** The growth report could make a missing reading sound like a feature had failed its trial.
- **Smallest change.** Name the missing measurement in the finding and summary. Use a neutral heading for the group.
- **Left out on purpose.** The trial dates, thresholds, evidence, decisions and sending schedule.
- **Over-block and under-block.** A missed reading can still delay a decision. The report now explains the gap.
- **Failure.** Missing evidence stays unknown and cannot qualify a feature for promotion.
- **Does the server wait?** No extra wait or scheduled work.
- **Layer and authority.** No new authority. No decision to start, stop or promote work changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine describes its own evidence. The delivery record still identifies a report by its scheduled window.
- **External surfaces.** The finding, summary and heading in the published report change.
- **Rollback.** Revert and reinstall. No stored data needs conversion.
- LIVE: on installation

### Seen before

- **Searched:** the growth findings, switch registry, summary, publisher and delivery records.
- **Found:** missing readings already have a distinct value. The displayed wording lost that distinction.
- **Differs:** the report uses that value directly. No new data source is added.

### Constitution check

One completed run, 113 standards, no possible point.

### Framework generality

The server behaves the same for all session engines.
