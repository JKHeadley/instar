# Side-Effects Review — Group: a recorded job alarm is settled, an unused health record is gone, and one page is corrected

**Version / slug:** `group-recorded-alarm-is-settled`

**Change class:** correction — corrects: observed: between 2026-12-16 and 2026-12-24 the health check's alarms were sent 658 times and never counted as delivered, although the server had recorded them — surface: the attention list no longer says that such an alarm could not be delivered

1. **Harm, one per member:** (1) Between 16 and 24 December 2026 the alarms of the health check were sent 658 times and none counted as delivered, because the server's answer "recorded" was read as a failure; after six tries the agent also reported, wrongly, that the alarm could not be delivered. Of 75 alarms followed from their first try, 60 were recorded this way; the cause of the other 15 is not known. (2) No failure is claimed for the health record per Codex account: nothing ever filled or read it, and it costs reading, compiling and testing on every full run (291 lines, 10 cases), while a page of the documentation says that it works. (3) Since 22 May 2026 a public page says that a sensitive answer in a group goes to a direct message; on 24 December 2026 no running code loads the part that would do it. No case of a person hurt by it is known.
2. **Smallest change:** the answer "recorded" settles an alarm, and a critical alarm that was kept quiet gets the same low entry in the attention list as the lesser ones; the unused file and its test are deleted and its page is corrected; the page about private answers says first what is true today.
3. **Left out:** louder alarms, a new limit on repeats, and sending what piled up; the unused trigger for slow accounts, which receives no readings; connecting the part for private answers, which its owner keeps for later with a tracked action and a date. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Recorded counts as done; a failed sending still repeats | group-recorded-alarm-is-settled.md | upgrades/side-effects/recorded-alarm-is-settled.eli16.md |
| The numbers that really are counted stay | group-recorded-alarm-is-settled.md | upgrades/side-effects/recorded-alarm-is-settled.eli16.md |
| Two pages only; the part itself stays | group-recorded-alarm-is-settled.md | upgrades/side-effects/recorded-alarm-is-settled.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one member changes the reading of one answer in one file, one removes a file that nothing loads, and one corrects two pages of the documentation. One test run serves them, and each can be undone alone.
- **What was run:** the members' own tests, the newer tests that name their files, and the tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program, which finds any forgotten import.
- **Interactions between the members:** none. The alarm code does not load the removed file.
- **Which setting removes it?** None. The quiet setting for job reports stays the only authority over what is sent.

## Side-effects questions

1. **Over-block:** an alarm that was recorded is not sent again while it stays open; before, every repeat was recorded or refused as well, so nobody saw it either.
2. **Under-block:** an alarm that clears and comes back counts as new. If writing the low entry for a critical alarm fails, it is not tried again; the alarm then stands only in the quiet record and the log.
3. **Level of abstraction:** the place where the server's answer is read, with the check that other senders already use; the others are one whole file and two pages.
4. **Signal vs authority:** no permission changes, and no check that ever ran goes away. See docs/signal-vs-authority.md.
5. **Interactions:** an existing notice "could not be delivered" closes when its alarm is recorded. The new entry closes after three clean runs, like the others.
6. **External surfaces:** the attention list can show one low entry for a critical alarm; it sends no message and is not counted in "Needs you". Three pages of the documentation are corrected, one of them so that nobody expects a private answer in a group.
7. **Multi-machine posture:** machine-local by design. An alarm measures its own machine; the attention list is read from all machines together. The removed code never ran.
8. **Rollback cost:** revert the commit, or one member's files. Stored data keeps its form.

## Framework generality

None has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added; an existing repeat ends sooner.

## Tests

- Job alarms: five new cases, one of them through the real adapter and the real "Needs you" rule; one older case expects the disk steward as the owner of a disk alarm.
- Health record: 15,628 unit, 161 integration and 25 end-to-end cases passed on the member joined with main; the 3 known cases of the speech model did not run.
- The two pages about private answers: no test names them; the check of the documentation coverage passes.
- A removal of code that nothing calls has no failing case to show first.

## 6b. Operator-surface quality

No screen or button changes. A disk alarm in the attention list names the disk steward as its owner instead of nobody.

## 6c. Delight the user

A false "could not be delivered" no longer appears for an alarm that was only kept quiet, and the page about private answers advises to ask private things in a direct conversation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the check for a quiet answer exists and other senders use it; the living numbers per Codex account and hour are counted elsewhere.
- **Differs:** the alarm code was written before job reports became quiet by default and was not adapted; nothing is built a second time.

## Constitution check

Checked once for each change on 24 December 2026, every run completed. Job alarms: two possible findings, each machine keeps its own alarms (they measure that machine; the reason is written in the record) and fixed limits remain (older, not changed; repeats now happen only when sending really failed). Health record: no point. Page about private answers: one point, connecting the part had no tracked commitment; the same evening a tracked action with a date was opened for its owner.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A job alarm that was kept quiet is settled

### Summary of the change

Harm. The health check's alarms are repeated for as long as they stay open, up to once an hour: 658 attempts between December 16 and December 24, none counted as delivered. After six failed attempts the agent also reports that the alarm could not be delivered, which is wrong. Job reports are quiet by default, so the server had recorded the alarm and answered "recorded"; the alarm code read that answer as a failure. Of 75 alarms followed from their first attempt, 60 were recorded this way. The other 15 show no record, and their cause is not known.
Smallest change. The answer "recorded" counts as settled. A critical alarm that was kept quiet gets one low entry in the attention list, as the lesser alarms already have, and disk alarms name the disk steward as owner.
Left out. No message to a session, no louder alarms and no new limit on repeats. What piled up is not sent later.

### Decision-point inventory

One existing decision changes: whether an alarm still has to be sent. It stays a fixed check of the server's answer, without a model call.

### 1. Over-block

An alarm that was recorded is not sent again while it stays open. Without this change it was not seen either: every repeat was recorded or refused. If the owner turns the job's reports on while an alarm is open, that alarm is not sent afterwards; the next one is.

### 1b. Simplest robust route

Recognise the existing answer with the existing check isQuietReceipt. Keep.
Ask the quiet setting before sending. Cut: a second place would then decide what is quiet.
Limit equal alarms to one a day. Cut: one alarm is settled once, so the hourly repeats are gone without a new limit.

### 2. Under-block

An alarm that clears and comes back counts as new and is recorded again. The existing pause after three returns in six hours stays.

Fifteen of the 75 alarms followed show no quiet record. Their answers were not logged, so the cause is open. A real failure still repeats and still raises the notice.

If writing the new low entry for a critical alarm fails, it is not tried again; the alarm then stands only in the quiet record and the log. For lesser alarms the next run tries again. No such failure was seen, so no code was added for it.

### 3. Level-of-abstraction fit

The file already knows the outcomes delivered, not delivered and suppressed. "Recorded" is one more, handled where the answer is read. All three ways of sending use the same check: the reply, the answer to an advisory and the fixed sentence.

### Framework generality

The change is framework-agnostic. It launches and addresses no session.

### 4. Signal and authority

The quiet setting stays the only authority over what is sent. This change only accepts its answer. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment by a model. The check reads three fields of the server's answer.

### 5. Interactions

An existing notice "could not be delivered" closes when its alarm is recorded. The new entry for a critical alarm uses the same key and the same clearing as the entries for lesser alarms, so there is one entry per alarm and it closes after three clean runs.

### 6. External surfaces

The log logs/job-anomaly.jsonl can show the outcome "recorded". The attention list can show one low entry for a critical alarm. It is held quiet: no Telegram message, and it is not counted in "Needs you". Entries for disk alarms say "owned by the disk steward" instead of "owned by no owner". No route changes.

### 7. Multi-machine posture

Unchanged. Each machine keeps its own alarms, because an alarm is a measurement of that machine, for example of its own disk. The attention list is read together from all machines, so the entries can be seen from each of them.

### 8. Rollback cost

Revert the commit. The repeats then come back for new alarms. Stored data keeps its form.

### Installed agents

The change is in the server program. No hook, script, skill, default setting or agent briefing changes, so no migration is needed. Alarms open at the update settle at their next attempt.

### Conclusion

Tier 1. About fifteen lines, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; an existing repeat ends sooner.

### Evidence pointers

tests/unit/job-anomaly-pusher.test.ts holds five new cases: recorded on the reply, on the answer to an advisory, on the fixed sentence, recorded after real failures, and the low entry itself, which goes through the real Telegram adapter and the real "Needs you" rule without a message and without being counted. One older case expected "owned by no owner" for the disk alarm and now expects the disk steward.

### Seen before

- **Searched:** the alarm file and its tests, the quiet gate, the reply route, open pull requests with the word job-anomaly.
- **Found:** isQuietReceipt, which other senders already use for the same answer. No open pull request.
- **Differs:** the alarm code was written before job reports became quiet by default and was not adapted.

### Constitution check

One run on this record on December 24, completed, 112 rules, two possible violations. No code was changed.

- **An Instar agent is always a multi-machine entity.** Named because each machine keeps its own alarms and the record gave no reason. The reason is now written in section 7. This change does not alter where alarms are kept.
- **Judgment within floors.** Named because fixed limits remain: hourly repeats, three returns in six hours, three clean runs. They existed before and are not changed here. The repeats now apply only when sending really failed.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (542b534a). The reviewer checked that a failed sending cannot be taken for "recorded", because that answer needs three fields that only a quiet record has; that the low entry comes once and closes after three clean runs; and that all four places that return the result are right. The reviewer pointed out that a failed low entry is not tried again; section 2 says so. After the reading only one cleanup line in the test file changed, because a lint rule asked for it. No type check or test by the reviewer.

## Member: The unused health record per Codex account is gone

### Three questions

1. **Harm removed, and how often:** no failure is claimed. `src/core/CodexAccountHealth.ts` was written on 15 August 2026 and nothing ever filled or read it: only its own test loads it. It costs reading, compiling and testing on every full run (291 lines, 10 test cases), and a page of the documentation tells the reader that it works.
2. **Smallest change:** delete the file and its test, and correct the one page that describes it.
3. **Left out on purpose:** the unused "degradation" trigger in `ProactiveSwapMonitor.ts`. It receives no readings and never fires; the page now says so. Taking it out would change a living file for no counted gain.

### What is known and what is inferred

- Known: the owner of the account choice says on 24 December 2026 that the file is not wanted, and knows no case of the last seven days that needed it.
- Known: `src/core/internalCodexAccount.ts` counts calls, failures and average time per account and clock hour today.
- Known: the record of August shows that the module belonged to a larger order: enrol a second Codex account and move work off a slow one. The enrolment and the choice of the account per call are live and stay.
- Constitution check: 24 December 2026, 17:16 PT, one run, completed, 112 standards, no point.

### What changes

- `src/core/CodexAccountHealth.ts` and `tests/unit/codex-account-health.test.ts` (10 cases) are removed.
- `site/src/content/docs/features/codex-account-pool.md`: one section describes the numbers that really are counted, and one sentence says that no readings reach the trigger for slow accounts.

### 1. Over-block

None.

### 2. Under-block

None.

### 3. Level-of-abstraction fit

The files themselves.

### 4. Signal vs authority compliance

None. No check or permission goes away, because nothing ever asked these files.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The choice of the account, the hold after a used-up limit and the hourly numbers are not touched.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person can see changes.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: unused code is removed.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing runs on any machine that did not run before.

### Team posture
Not touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the file, its review record, open changes on it, and the owner of the account choice
- **Found:** the living numbers per account and hour in `internalCodexAccount.ts`
- **Differs:** nothing is rebuilt; the unused copy goes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24: the code passes; the package is asked for.

## Member: The page about private answers says that this protection is not active yet

### Three questions

1. **Harm removed, and how often:** the public page promises since 22 May 2026 that a sensitive answer in a group goes to a direct message and calls shared groups safe because of it. On 24 December 2026 no running code loads that part. No counted case of a person hurt by it is known; the false statement itself was seen that day.
2. **Smallest change:** the page says first what is true today, and what the part is meant to do. One line in the list of modules says "not connected yet".
3. **Left out on purpose:** connecting the part itself. Its owner wants it kept and names the connection as later work; it has a tracked action with a date. One wrong row about it in the internal list `docs/decision-surface-inventory.md`.

### What is known and what is inferred

- Known: only the tests of the part load it; the setting `privacy.routePatterns`, the check by a language model and the short note "responded privately" that the page named exist nowhere in `src`.
- Known: the page Memory privacy describes what does run: what is remembered about one person stays out of conversations with others. The corrected page links to it.
- Constitution check: 24 December 2026, 17:46 PT, one run, completed, 112 standards, ONE POINT: connecting the protection is left as later work without a tracked commitment. ANSWER: right; the same evening a tracked action was opened for its owner, Identity and Security Levels, with a date (5 January 2027) and with what counts as done. This change only corrects the page.

### What changes

- `site/src/content/docs/features/privacy-routing.md`: rewritten.
- `site/src/content/docs/architecture/under-the-hood.md`: one heading.

### 1. Over-block

None. Nothing is refused or changed in the program.

### 2. Under-block

The protection is still missing. The page now says so.

### 3. Level-of-abstraction fit

On the page that made the promise.

### 4. Signal vs authority compliance

None.

### 4b. Judgment-point check

None in the program.

### 5. Interactions

No program file changes.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A reader learns in the first sentence what to do: ask private things in a direct conversation.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: the page.

### 7. Multi-machine posture
machine-local BY DESIGN: not touched.

### Team posture
it matters most for people who share a group with the agent: they now read that everyone there sees the answer.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every file that names the part, the setting and the note; the history of the page; open changes
- **Found:** the page about memory privacy, which is right
- **Differs:** that one is about what is remembered, this one about where an answer goes.

### Second-pass review

**Reviewer:** Ladder Operations (non-author); Identity and Security Levels asked for the correction. 2026-12-24.
