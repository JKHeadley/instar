# Side-Effects Review — Group: no zero that nobody knows, and complete account copies

**Version / slug:** `group-no-zero-that-nobody-knows`

**Change class:** correction — corrects: observed: on 25 December 2026 the Costs page said "No pay-per-use cost" while none of the tokens in the ledger had a price; in December 2026 the log of a server showed repeated refusals of account records it was about to send to the other machines, and in the reproduced case the cause was one usage window with an empty reset time — surface: the headline of the Costs page and the copies of account readings on the other machines of an agent

1. **Harm, one per member:** (1) The Costs page said "No pay-per-use cost" although nobody could know that: on 25 December 2026, on one installation, none of the tokens in the ledger had a price on file. The sum of 0 dollars was missing prices, not a known zero. (2) In December 2026 the log of a server showed repeated refusals of account records it was about to send. The other machines kept an old copy.
2. **Smallest change:** (1) When tokens without a price are in the sum and the sum is 0 dollars, the headline reads "No pay-per-use cost recorded". (2) The sender leaves out a usage window whose reset time is not a readable date; six lines in one function.
3. **Left out:** (1) a real zero, every amount, totals above zero, and the sentence that says how many tokens have no price. (2) the validator, new fields, settings and a migration.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A real zero and every amount read as before | group-no-zero-that-nobody-knows.md | upgrades/side-effects/no-zero-that-nobody-knows.eli16.md |
| The check on outgoing records stays as strict as it was | group-no-zero-that-nobody-knows.md | upgrades/side-effects/no-zero-that-nobody-knows.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A total above zero that also holds tokens without a price reads as before; the line under it names them. A record refused for another reason is still refused and still counted.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** the headline of the Costs page; none a person can see; other machines receive records they did not receive before, in the form they already accept.
7. **Multi-machine posture:** the page reads only its own machine. The change to the account readings is about records that one machine sends to the others: it works on the sending side, and a machine with an older version accepts the records too.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

One change is a word on a dashboard page and one looks at the usage windows of an account record; neither depends on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The headline of the Costs page: without the repair 21 of 23 cases of the test file pass and exactly the two planned ones fail; with it all 356 cases of the 6 named files pass (330 unit, 5 integration, 21 end to end), none skipped.
- The empty reset time: without the repair 18 of 21 cases of the test file pass and exactly the three planned ones fail; with it all 103 cases of the 7 named files pass, none skipped.

## 6b. Operator-surface quality

One other word on one page. No new button.

## 6c. Delight the user

The Costs page does not claim a zero it cannot know. The second change is not visible. The pictures show the page with made-up entries at 390 by 844 pixels.

Before: upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/before-390.png
After: upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One page uses another word, and records are sent only when they change, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all two runs completed; every point is answered in the member's record: one for the Costs page, two, from two runs, for the empty reset time.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page):** upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/before-390.png says "No pay-per-use cost" beside 41k tokens without a price, upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/after-390.png says "No pay-per-use cost recorded".

## Member: The Costs page no longer claims a zero it cannot know

- **Harm:** the Costs page says "No pay-per-use cost" although nobody can know that: on 25 December 2026, on one installation, none of the tokens in the ledger had a price on file. The sum of 0 dollars was missing prices, not a known zero.
- **Smallest change:** when tokens without a price are in the sum and the sum is 0 dollars, the headline reads "No pay-per-use cost recorded".
- **Left out on purpose:** a real zero, every amount, and totals above zero, which read as before. The sentence that says how many tokens have no price stays as it is.

### Summary of the change

buildRecordedCost in costs-model.js picks the words for a sum of 0 dollars by whether any token had no price. Tier 1, the lightest of the review levels: wording on one page, undone by a revert.

### Decision-point inventory

None. The page only words the ledger.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A sum above zero with some tokens without a price keeps "About ..."; the line under it names those tokens.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that words the recorded cost; the headline takes it from there.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The headline adds the time and the machine: "No pay-per-use cost recorded this week on this machine." The tiles and the list are not touched.

### 6. External surfaces

The Costs page of the dashboard: its headline. No route, request, amount or stored data changes. Who sees it does not change: everybody who may already open this dashboard; nothing is shared with anybody else.

### 6b. Operator-surface quality

No control is added or moved. The primary action of the page stays the same. No raw values or ids are shown, and nothing destructive is offered. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The first line of the page is now true, and it does not frighten anybody.

1. Clear visual hierarchy: unchanged; one word more in the headline.
2. One obvious next action: unchanged.
3. Calm spacing and type: unchanged; the headline takes three lines on a phone.
4. No internal ids or raw formatting: unchanged.
5. Polish matched across surfaces: the phone app already makes this difference.

The pictures show the page code of both versions with made-up figures, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone. Real data were used for counting only (see the evidence).

Phone

- Before: upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/before-390.png

![Before: Phone](shots/the-costs-page-does-not-claim-a-zero/before-390.png)

- After: upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/after-390.png

![After: Phone](shots/the-costs-page-does-not-claim-a-zero/after-390.png)

Computer

- Before: upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/before-1280.png

![Before: Computer](shots/the-costs-page-does-not-claim-a-zero/before-1280.png)

- After: upgrades/side-effects/shots/the-costs-page-does-not-claim-a-zero/after-1280.png

![After: Computer](shots/the-costs-page-does-not-claim-a-zero/after-1280.png)

### 7. Multi-machine posture

No state. The page words the ledger of the machine that answers, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The headline claims a zero only when it is known. Counted on 25 December 2026 with the real page in Chrome against a running server, read only: before, "No pay-per-use cost this week on this machine."; after, with the same data, "No pay-per-use cost recorded this week on this machine."

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is opened, sent or repeated by itself.

### Evidence pointers

tests/unit/console-costs.test.ts. Counted on 25 December 2026 with the real page in Chrome against a running server, read only: before, "No pay-per-use cost this week on this machine."; after, with the same data, "No pay-per-use cost recorded this week on this machine."

### Seen before

- **Searched:** the words of this page, their callers and tests, the phone screens, open pull requests, waiting changes and the history of the file.
- **Found:** the phone app already makes this difference: it says "No priced pay-per-use cost" and names the tokens without a price.
- **Differs:** the dashboard now makes it too, in its own words.

### Constitution check

One completed run, 112 standards, one possible point, right and answered in the text; the code stays.

- **Can a reader judge the change from this record alone?** The review level is now explained where it is named, and the record says who sees the page. "As before" stands only beside things that this change does not touch, and each of them is named. The file about signals and authority is in the repository and is named only to say that no authority changes.

The headline was also checked on the real page, read only, with real data: the old and the new words stand in the evidence. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of e304bd5f on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. One change. "Recorded" appears only when tokens without a price exist.
2. A known zero and every amount keep their words.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png were opened by the reviewer. Good: the longer headline wraps cleanly at both widths.

Tier 1. Runtime file: dashboard/console/costs-model.js. Test file: tests/unit/console-costs.test.ts.

- **Harm removed.** The Costs page says "No pay-per-use cost" although nobody can know that: on 25 December 2026, on one installation, none of the tokens in the ledger had a price on file. The sum of 0 dollars was missing prices, not a known zero.
- **Smallest change.** When tokens without a price are in the sum and the sum is 0 dollars, the headline reads "No pay-per-use cost recorded".
- **Left out on purpose.** A real zero, every amount, and totals above zero, which read as before. The sentence that says how many tokens have no price stays as it is.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a sum above zero that also contains tokens without a price keeps its headline; the line under it names them.
- **Failure.** No new way to fail. A spend view that does not answer is worded as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The page words the ledger of the machine that answers, as before.
- **External surfaces.** The Costs page of the dashboard: its headline. No route, request, amount or stored data changes. Who sees it does not change: everybody who may already open this dashboard; nothing is shared with anybody else.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the words of this page, their callers and tests, the phone screens, open pull requests, waiting changes and the history of the file.
- **Found:** the phone app already makes this difference: it says "No priced pay-per-use cost" and names the tokens without a price.
- **Differs:** the dashboard now makes it too, in its own words.

### Constitution check

One completed run, 112 standards, one possible point, right and answered in the text; the code stays.

- **Can a reader judge the change from this record alone?** The review level is now explained where it is named, and the record says who sees the page. "As before" stands only beside things that this change does not touch, and each of them is named. The file about signals and authority is in the repository and is named only to say that no authority changes.

The headline was also checked on the real page, read only, with real data: the old and the new words stand in the evidence. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: An account reading with an empty reset time reaches the other machines

**Date:** 2026-12-25
**Author:** Echo
**Second-pass reviewer:** independent reviewer, not the author

1. **Harm, with its count:** repeated log entries of refused account records in December 2026, all `schema-rejected`, at most one entry per ten minutes. The other machines kept the old reading.
2. **Smallest change:** `projectAccountToMeta` leaves out `fiveHour`, `sevenDay` or `fable` when its `resetsAt` is not a readable date.
3. **Left out on purpose:** no change to the validator, no new field, no setting, no migration.

### Summary of the change

Tier 1, one source file (6 lines) and one test file. `QuotaPoller` writes `resetsAt: ''` for a window that is not running. `validateQuota` needs a readable date and returns null for the whole record. The projection now drops such a window from its own copy.

### Decision-point inventory

- `subscriptionAccountMetaStoreSchema.validate` — pass-through — unchanged; it receives records it can accept.

### 1. Over-block

Nothing new is refused. A window with a real percentage but no reset time is also left out. The old behaviour lost it together with the rest of the record.

### 1b. Simplest robust route

simplestRobustRoute: this is that route. Loosening the validator is no smaller and fails on peers that run an older version.

- No piece beyond it.

### 2. Under-block

A record refused for another reason (an unknown field, a percentage that is not a number in a window with a reset time) is still refused, and is still counted in the evidence log. The antigravity `groups` windows are untouched: their reset time is optional there.

### 3. Level-of-abstraction fit

The projection already decides what crosses to peers and strips local fields in the same place. The poller keeps its empty value, because local pacing reads it.

### 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

It shapes data before an existing strict check.

### 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. "Is this a readable date" is an invariant of the record format.

### 5. Interactions

- **Readers of a missing window:** no code reads the replicated store today; the pool-wide account view asks each machine directly. All three windows are optional in the account type. The dashboard leaves out the bar, the window-aware account choice treats the window as unknown.
- **Change key:** `accountMetaChangeKey` compares the projection, so a window that goes empty counts as a change and is sent once.
- **Double-fire, races, feedback loops:** none. The projection is a pure function on a shallow copy.

### 6. External surfaces

Peers receive records they did not receive before, in the form they already accept. Records are sent only when they change, as before. No operator-facing actions.

### 6b. Operator-surface quality

No operator surface — not applicable.

### 7. Multi-machine posture (Cross-Machine Coherence)

Replicated, through the journal kind `subscription-account-meta`. The repair is on the sending side, so a peer on an older version benefits as soon as the sender is updated. No notices, no URLs, no new durable state. No status surface changes.

### 8. Rollback cost

Pure code change: revert and ship. No stored state to clean; records without a window stay valid.

### Second-pass review

**Reviewer:** an independent reviewer that did not write the change; read the code and every source named here, ran no tests.
**Independent read of the artifact: concur, after one correction.** Code, tests, change class and section 1b (keep) were accepted. Its one concern was the release note, which promised users a benefit they cannot see: the feature is off outside development agents and no screen reads the copies. The note, the overview and the surface line now say so.

### Constitution check

Two runs, both completed, 112 standards each, one advisory finding per run. First run (Rule 3): the user text claimed the correction as available while the evidence says it has not run on a live server; the text is corrected and the evidence line stays. Run on the final text (Rule 57): the list of three windows. These are exactly the three windows for which the validator in the same file requires a reset time, and any other key is refused as before, so the list sets no new limit.

### Self-action

unbounded-self-action: n/a. No loop, timer or retry.

### Seen before

- **Searched:** the store, its tests, the poller and the pull requests that name them (2026-12-25).
- **Found:** #1453 (2026-07-12) added the `fable` window to the same check so that records with it would not be refused; #3408 introduced the note of which windows were blanked, and strips it from the projection.
- **Differs:** neither handled the empty reset time itself.

### Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable.

### Framework generality

The projection handles the accounts of claude-code, codex-cli and gemini-cli alike; it looks only at the usage windows of a record.
