# Side-Effects Review — Group: alerts that arrive, and a health page that is right

**Version / slug:** `group-alerts-arrive-and-readiness-is-right`

**Change class:** correction — corrects: observed: 1,139 of 1,161 successful agent-job runs in seven days stored without output, their alerts dropped; on 2026-12-24 a server that had been ready for 46 minutes still reported messaging as not started, and the check for internal code names reported a plain date and a phone number — surface: a scheduled job's alert and last message; the startup part of the health page; a message with a date or a phone number

1. **Harm, one per member:** (1) 1,139 of 1,161 successful agent-job runs on one machine in seven days were stored without output, and an alert or a note for the next run in them was lost without a word. (2) On 24 December 2026 a server that had been ready for 46 minutes still reported messaging as not started, in one observed boot. (3) The check of outgoing messages took a date such as 2026-12-31 or a phone number such as 415-555-0132 for an internal code name; when no reviewing model could be reached, that held the message back. How often is not known.
2. **Smallest change:** when the terminal is gone, the scheduler takes a job's last message from its transcript, and a job without a topic alerts in the shared alerts topic; one line records the startup step of messaging; a hit for a code name must contain a letter as well as a digit.
3. **Left out:** keeping terminals open after a clean exit, a transcript reader for other frameworks and any change to when a job may notify; receiving messages and every other way of starting; "COVID-19" and "3-to-5-day", which have exactly the shape of real code names. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A finished job's last message comes from its transcript when its terminal is gone | group-alerts-arrive-and-readiness-is-right.md | upgrades/side-effects/alerts-arrive-and-readiness-is-right.eli16.md |
| Messaging is ticked off at startup also where another process receives the messages | group-alerts-arrive-and-readiness-is-right.md | upgrades/side-effects/alerts-arrive-and-readiness-is-right.eli16.md |
| The check for internal code names needs a letter as well as a digit | group-alerts-arrive-and-readiness-is-right.md | upgrades/side-effects/alerts-arrive-and-readiness-is-right.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves all. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** an alert that a job sends passes the check of outgoing messages like every other message. With the third member an alert with a date in it is no longer held back for the date when no model can be reached. Nothing else meets.
- **Which setting removes it?** None.

## Framework generality

The scheduler reads a transcript only where a reader exists, which today is claude-code; jobs on codex-cli and gemini-cli stay as they were. The other two members have no branch on a framework.

## Side-effects questions

1. **Over-block:** none is added. One false reason to hold a message goes away.
2. **Under-block:** an internal name made only of digits and hyphens gets no hint any more; none is known, and the model still reads the whole message.
3. **Level of abstraction:** each change stands in the place that makes the decision already.
4. **Signal vs authority:** no new authority. The code-name check stays a signal for the reviewing model.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the owner gets a notice when a job says that it needs them; the startup part of the health page reads ready; no route, setting or stored format changes.
7. **Multi-machine posture:** each machine reads its own jobs and reports its own start.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored has to be repaired.

## Self-action

unbounded-self-action: no loop, timer or retry is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the changed files, by each member's author (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change was checked on its own on 24 December 2026. Answers:

- **Framework-Agnostic (job messages):** no transcript reader exists for the other frameworks; they stay as they were.
- **Notices Route to the Alerts Topic (job messages):** a topic of its own is made only where no shared alerts topic exists, as before.
- **Live-User-Channel Proof (job messages):** the first real alert after the installation is checked in the feed.
- **Verify the State, Not Its Symbol (readiness):** the new test reads the wiring in the code; the test beside it starts a real send-only connection.
- **Bug-Fix Evidence Bar (readiness):** open, and said so: the right value on a running server can be seen only after its next start with this version.
- **Dates and phone numbers:** two points, both answered in the member's record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A finished job's last message and alert are kept

**HARM (with count):** 1,139 of 1,161 successful agent-job runs on one machine in 7 days were stored without output; an [ATTENTION] or [HANDOFF] in them was lost without a word (reports 607a78fa, 97e7816d, 3502dae5).
**SMALLEST CHANGE:** when the pane is empty, the scheduler takes the final message from the transcript, with the reader the email report already uses. The alert of a job without a topic goes to the shared alerts topic, as its failure alerts do.
**LEFT OUT:** keeping terminals open after a clean exit; a transcript reader for other frameworks; any change to when a job may notify.

**Date:** `2026-12-24`
**Author:** `echo (token-pacing)`
**Second-pass reviewer:** `echo-ladder-operations (reads the change before the seal)`

### Summary of the change

`src/scheduler/JobScheduler.ts`, `notifyJobComplete`: if `captureOutput` gives nothing, `output` becomes the transcript's final assistant message (`renderJobReportForOwner`). The email path calls the same new helper `finalMessage`. A job without a topic reports in the shared alerts topic (`reportTopic`, the rule its failure alerts have); the check for other readers judges that same topic. Tests: `tests/unit/JobScheduler-email.test.ts`. Tier 1: 2 files, 59 lines added; one revert undoes it. One review round, second version after it.

### Decision-point inventory

- on-alert notice in `notifyJobComplete` — modify — a recovered text notifies only with [ATTENTION]; a failure whose text was only recovered stays quiet, as today.

---

### 1. Over-block

No block/allow surface beyond the notice. A failed run whose text was only recovered sends no notice; it sent none before either, and `alertOnConsecutiveFailures` reports repeated failures.

---

### 1b. Simplest robust route

simplestRobustRoute: this is that route. The first proposal, keeping the terminal after a clean exit, also touches liveness, start-failure counting and clean-up of dead terminals.

- the shared alerts topic — harm it prevents: about 20 jobs without a topic would each open a new one at their first alert — ordinary work it can stop: none — without it: a crowd of near-empty topics — keep
- the failure rule in the on-alert condition — harm it prevents: a job that declares its own run failed would post at every failure (69 such runs in 7 days on one machine) — ordinary work it can stop: none that works today — without it: new noise — keep

---

### 2. Under-block

A framework without a transcript reader (Codex) and a session without a recorded session id still store no output. The transcript read is the last 1 MB, the message at most 16 KB, the run record keeps its last 1,000 characters, as before.

---

### 3. Level-of-abstraction fit

Right layer: the scheduler owns the run record and the notice; the transcript reader exists and is reused.

---

### 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

No blocking authority. The change supplies text to rules that already exist.

---

### 4b. Judgment-point check (Judgment Within Floors standard)

No new heuristic. The [ATTENTION] rule is unchanged.

---

### 5. Interactions

- Expected volume, measured on one machine: 81 to 97 final messages with [ATTENTION] in 7 days, about 12 to 14 a day, no job that always reports. Where Quiet by Default is on, they go to the Notifications feed unless the owner chose that job; elsewhere they are messages in the alerts topic.
- Email and Telegram differ for a failed run without [ATTENTION]: email reports it, Telegram does not. That is the behaviour of today for a closed terminal, unchanged.
- Text left in the terminal is still used as it is; a dead terminal is kept only for a failed run and then holds the end of the output.
- The next run's prompt now carries a [HANDOFF] note that used to be lost; that is what the note is for.
- A job set to report always (`telegramNotify: true`) now really reports each run; it was silent when its terminal had closed.
- The redaction for topics with other readers applies to the recovered text too, because it is the same variable.
- Failed runs now have text for the cause classifier; it only labels the event.
- One more read of up to 1 MB at the end of a job, never while it runs.

---

### 6. External surfaces

The run history shows the last message. The owner gets a notice when a job says [ATTENTION], in the job's topic or the shared alerts topic. The first real alert after the installation is checked in the feed. No route, setting or stored format changes.

---

### 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

---

### 6c. Delight the user (Delight the User standard)

No screen.

---

### 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: the run, its transcript and its record are on the machine that ran the job. No new notice kind, no url, nothing to hand over when a topic moves. **Status surfaces:** none.

---

### 8. Rollback cost

Revert the commit. No data to migrate; records written meanwhile stay valid.

---

### Conclusion

A finished job's last message is kept with a reader that already exists. The quiet rules stay.

**Constitution check (final text), answered:**
- Other frameworks stay as they were; no transcript reader exists for them (section 2).
- A topic of its own is still made where no shared alerts topic exists, as before; the change only makes this rarer.
- An install without the reader check has one reader, the owner; the check is not changed.
- Text left in the terminal is used as today (section 5). The 4,000 characters of the email copy are not touched here.
- Delivery through the real channel is checked after the installation with the first real alert (section 6).

---

### Second-pass review (if required)

**Reviewer:** echo-ladder-operations
**Independent read of the artifact:** concur, code of the second version read and passed (24 December 2026, 10:16). The first reading asked for the number of notices, which led to the shared alerts topic. Types are part of the lint: 58 of 58 steps passed.

---

### Evidence pointers

- Focused run on this change joined with main 27b99834: 290 of 290 passed in 20 files, none skipped. The longer list runs with the sealed package.
- `.instar/ledger/job-runs.jsonl`, 24 December 2026: 1,139 empty, 22 with output (successful agent runs, 7 days).
- Replay on the 12 runs with a session record: 12 of 12 have a final message in the transcript.
- `tests/unit/JobScheduler-email.test.ts`: 4 cases red without the change.
- `tests/unit/team-guards.test.ts`: one case reads the text of the scheduler and looked for the old name of the variable in the send. It looks for the new name; what it asks for, the confined-topic check before the first use of the topic, is the same.

---

### Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable.

## Member: A server that only sends is shown as started

- Harm was one incorrect startup status in an observed boot.
- The smallest change records the existing messaging milestone after send-only maintenance starts.
- This leaves polling, server routes, delivery and all other startup branches unchanged.

### Review

- Over-blocking. This writes only an observation. It cannot hold startup.
- Under-reporting. The mark describes local adapter startup. It does not assert that the external listener is available or that any message was delivered.
- Layer. The adapter startup branch owns the milestone, just as the polling branch does.
- Authority. This reuses the existing tracker with no authority over polling or delivery. See docs/signal-vs-authority.md.
- Observability. The health response can show messaging ready. A missing adapter still leaves its field untouched.
- Interactions. The tracker ignores marks after boot completion. A thrown maintenance startup cannot reach this line.
- External effects. No new sends, network calls, routes or stored settings.
- Multiple machines. Send-only includes a standby. Readiness describes its local adapter only.
- Migration and rollback. Existing installs receive the code on update. Revert the commit and restart to restore the old report.

### Seen before

The send-only attention lifecycle test already guards maintenance startup in this branch. The polling branch marks messaging after starting Telegram. The existing no-adapter boot test expects messaging to remain unstarted. This adds the missing send-only wiring check.

### Constitution check

The December 24 check considered 112 standards and raised two points.

- Verify the State, Not Its Symbol. The new regression checks production wiring. It cannot by itself establish runtime delivery. The adjacent test exercises a real send-only adapter without polling. The tracker tests cover how marks survive boot completion. The existing boot lifecycle test checks the unconfigured case through the real health route.
- Bug-fix evidence. The Studio showed the incorrect value at 10:08 Pacific. A new boot of the updated server is needed to confirm the positive case on the live health route. That check is pending. The mark describes only local startup.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A date or a phone number is no code name

- **Harm:** the check of outgoing messages took a date such as 2026-12-31 or a phone number such as 415-555-0132 for an internal code name; when no reviewing model could be reached, that held the message back. How often is not known; the false hit is shown by running the check, and the new cases are red on today's main.
- **Smallest change:** a hit must contain a letter as well as a digit. No existing setting removes the harm without letting far more through, and none is added.
- **Left out on purpose:** "COVID-19" and "3-to-5-day", which have exactly the shape of real code names.

### Summary of the change

Digits alone are no code name. Tier 1, one condition in one runtime file.

### Decision-point inventory

One: does a group of characters look like an internal name. It stays a hint, given by a fixed rule; the reviewing model decides.

### 1. Over-block

Less than before. "COVID-19" and "3-to-5-day" can still be held back while no model can be reached.

### 2. Under-block

A name made of digits and hyphens only gets no hint any more. No such name is known here.

### 3. Level-of-abstraction fit

The condition stands in the check that gave the false hint, beside the one that asks for a digit.

### 4. Signal and authority

The check gives hints and holds nothing back itself. No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is added or taken away. No model call is added.

### 5. Interactions

The other six checks and the one for commitment numbers are unchanged.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — the condition decides about a hint inside the check; no text or screen changes

### 7. Multi-machine posture

The same on every machine: a pure function of the text, nothing is stored.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An ordinary message with a date or phone number goes out also when no model can be reached.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing. No registered class names a false hint of a text check.

### Evidence pointers

tests/unit/GateSignalDetectors.test.ts.

### Seen before

- **Searched:** the history of the check, its test file, and the cases for the time when no model can be reached.
- **Found:** two earlier corrections of the same kind: ordinary hyphenated words without a digit, and the names of web sites.
- **Differs:** the first asks for a digit, and a date or phone number has digits. This is its other half: a digit and a letter.

### Constitution check

One run on these records, completed, two possible violations.

- **Signal vs. Authority, a pattern alone holds a message back when no model can be reached.** True, and older than this change: it is the existing rule for that situation, and it is kept so that no internal text goes out unread. This change only makes it hold back less. Changing the rule itself is a different decision.
- **Judgment Within Floors, a name made of digits only gets no hint any more.** True and stated above. The forms known here, tracker numbers and internal names, contain letters. While a model can be reached it still reads the whole message, so only the hint is gone, not the judgment.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the code, read on the exact code of this change. The tests had not run when it was read; they have since run green on the same code.

1. "A hit now needs a digit and a letter; the uppercase tracker form always has letters, so tracker numbers cannot be lost."
2. "Time patterns are found before this line, unchanged."
3. "The new cases show both sides, also a code name beside a date and one that begins with a date. All four tests that use the check are in the list."

Tier 1. One condition in src/core/GateSignalDetectors.ts. Test file: tests/unit/GateSignalDetectors.test.ts.

- **Harm removed.** Every message to a person is checked first. Normally a model decides, and the code check only gives it hints. When no model can be reached, any hint holds the message back. So a message that only named a date or a phone number did not go out. How often that happened is not known. The false hint itself is shown by running the check.
- **Smallest change.** A hit must contain a letter. No new setting, no list of date forms.
- **Which setting removes it.** None. The setting that lets messages out without a review is much wider.
- **Left out on purpose.** "COVID-19" has the same shape as a real tracker number, and "3-to-5-day" the same shape as a real internal name. Both still count as hits. Telling them apart needs a list of words, and the reviewing model judges them well when it can be reached.
- **Over-block.** Less than before. The two forms above can still be held back when no model can be reached.
- **Under-block.** An internal name made of digits and hyphens only is no longer reported by the code check. No such name is known here: tracker numbers and internal names contain letters. The model still reads the whole message.
- **A code name next to a date.** Still found, and so is a name that begins with a date.
- **Time patterns for scheduled jobs.** Checked before this and unchanged.
- **Layer and authority.** The check gives hints. The decision stays with the model, and with the existing rule for the time when no model can be reached. No new authority. See docs/signal-vs-authority.md.
- **Interactions.** The other six checks, and the second one for commitment numbers, are unchanged. The second one does not report dates or phone numbers either.
- **Multi-machine posture.** The same on every machine: a pure function of the text, nothing is stored.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the check, its test file, and the cases for the time when no model can be reached.
- **Found:** two earlier corrections of the same kind: ordinary hyphenated words without a digit, and the names of web sites.
- **Differs:** the first asks for a digit, and a date or phone number has digits. This is its other half: a digit and a letter.

### Constitution check

One run on these records, completed, two possible violations.

- **Signal vs. Authority, a pattern alone holds a message back when no model can be reached.** True, and older than this change: it is the existing rule for that situation, and it is kept so that no internal text goes out unread. This change only makes it hold back less. Changing the rule itself is a different decision.
- **Judgment Within Floors, a name made of digits only gets no hint any more.** True and stated above. The forms known here, tracker numbers and internal names, contain letters. While a model can be reached it still reads the whole message, so only the hint is gone, not the judgment.
