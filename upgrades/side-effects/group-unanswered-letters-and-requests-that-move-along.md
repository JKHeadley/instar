# Side-Effects Review — Group: A letter without an answer is noticed, and a request moves with its project

**Version / slug:** `group-unanswered-letters-and-requests-that-move-along`

**Change class:** correction — corrects: observed: The watcher for silent agents wrote a line into its own log, and the session that had sent the letter was not told.; On 29 December 2026 requests stood under projects that had ended or had become part of another one, and in several cases the answer already given was not shown to the model that decides whether a request is done. — surface: letters from one agent to another over the relay and the list of what the owner asked for

1. **Harm, one per member:** (1) The session that had sent a letter kept waiting and did not know that no answer had come. (2) A request that had been answered could stay open and be told as stuck, and reminders about a request went to a project that was already over.
2. **Smallest change:** (1) The existing watcher gets one more way out, a private report to the session that sent the letter. Three columns in the delivery record hold whether an answer was asked for, who sent the letter and when a report was made. (2) The answer of the agent is shown for every request that can be read whole. A request whose project is over gets its project chosen again or follows it into the project it became part of. A kind with its request number in brackets is understood, and of two verdicts on one message the newer one counts after a restart.
3. **Left out:** (1) It starts in practice mode and only writes down what it would report. Letters that go straight to a paired agent bring no report, and neither does a conversation that has moved to another computer. Nothing is sent again. (2) Lasting permissions are a change of their own. The words the model is asked with and the words inside a picture stay as they are. If two projects are joined and that is taken back later, the request stays with the joined project.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The sender can hear of an unanswered agent letter | group-unanswered-letters-and-requests-that-move-along.md | upgrades/side-effects/unanswered-letters-and-requests-that-move-along.eli16.md |
| A request moves with its project, and our answer is read each time | group-unanswered-letters-and-requests-that-move-along.md | upgrades/side-effects/unanswered-letters-and-requests-that-move-along.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both keep something open from being lost: a letter that nobody answered, and a request whose project is over, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** The existing practice switch of the watcher holds the new report back. For the list of requests no setting is added.

## Side-effects questions

1. **Over-block:** Nothing is refused. A letter with an uncertain history brings no report, also when it is really unanswered. A request is not closed because of this change alone. The model still decides, now with the answer in view.
2. **Under-block:** Letters without a delivery record bring no report. If only the list of project records cannot be read, a request can carry another link for that pass. The next pass that reads both lists sets it back. The change is not proven on the real list until somebody has read its first entries.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The server already writes letters to its own sessions. A request in the list gives nobody a right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. With the relay itself down no sender is told, and the notice for the whole relay stays as it is. The list uses the projects the agent already knows.
6. **External surfaces:** No page, button or card. In practice mode only a line in the log, and one sentence in the guide for agents; A request can stand under another project in the list. No page looks different and no new message is sent.
7. **Multi-machine posture:** The computer that sent a letter keeps its delivery record and reports only to a session that runs there. The list travels between the computers of the agent as before.
8. **Rollback cost:** revert the commit, or one member's files. For the report to the sender: leave the practice switch on, or revert. The three columns stay and older code does not read them. For the list of requests: no stored record has a new form, and projects that were chosen or followed stay as they are.

## Framework generality

The watcher runs in the server and is the same for claude-code, codex-cli, gemini-cli and pi-cli. The list is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the eight planned cases of 94 fail. With it all 70960 cases of the 3788 named files pass, and 32 cases that main itself switches off did not run.
- Without the change exactly the sixteen planned cases of 203 fail. With it all 19413 cases of the 128 named files pass.

## 6b. Operator-surface quality

The report to the sender has no page. The list of requests looks the same.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. At most one report for each silent agent in twelve hours, kept across restarts, and each letter is reported once. The model is asked once about a request in a pass, the full pass runs once a day, and the budget of the day ends it in any case.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The sender can hear of an unanswered agent letter: 2026-12-29 #5667 "The sender of a letter that was given up is told"; 2026-12-27 #5438 "An order between sessions closes with the letter that brings its result"; 2026-12-28 #5531 "Letters between sessions that a restart caught are handed over".
  - A request moves with its project, and our answer is read each time: 2026-12-28 #5526 "A request finds its project".
- **Differs:** An earlier change took the card away from the owner. This one gives the news to the session that can act on it. Earlier changes taught the list what is done. This one shows it the answer and the right project.

## Constitution check

Checked for each change by 1 January 2027 (one check for the report to the sender; one check for the list of requests), every run completed; every point is answered in the member's record: One completed check for the report to the sender, its points are answered in the record, One completed check for the list of requests with six possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The sender can hear of an unanswered agent letter

- **Harm:** When another agent stayed silent, the watcher wrote a line into its log and nobody else learned of it. The session that had sent the letter kept waiting. Since an earlier repair took the notice away from the owner, no one received it.
- **Smallest change:** The existing watcher gets one more way out: a private report to the session that sent the letter. Three columns in the existing delivery record hold whether an answer was asked for, who sent the letter and when a report was made.
- **Left out on purpose:** It starts in practice mode and only writes down what it would report. Letters that go straight to a paired agent, without the relay, leave no delivery record and bring no report. A conversation that has moved to another computer gets none either, as until now; it loses nothing it had. Sending again, the answer to a send and the notice about the whole relay are unchanged.

### Summary of the change

A2ARedeliverySentinel gets notifySenders behind the existing practice switch. The delivery record gets three columns. The rollout list counts only lines marked as reports to a sender.

### Decision-point inventory

None by a model. Times, the recorded sender and the history of the conversation decide.

### 1. Over-block

Nothing is refused. A letter with an uncertain history brings no report, also when it is really unanswered.

### 2. Under-block

Letters straight to a paired agent bring no report, because they leave no delivery record. Giving them one would put them into the sending of missed letters, and that could send a letter twice.

### 3. Level-of-abstraction fit

Simplest sound route: the existing watcher, which already knows the waiting letters.

### Framework generality

The watcher runs in the server and writes to a session through the ordinary letter between sessions. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new right. The server already writes letters to its own sessions. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by a model. No model call is added.

### 5. Interactions

With the relay itself down, or when the watcher is not sure of its own connection, no sender is told, and the notice for the whole relay stays as it is. The sending of missed letters is a separate switch and is not touched.

### 6. External surfaces

No page, button or card. One new letter between sessions, in practice mode only a line in the log. The guide for agents no longer says that the owner hears about a silent agent.

### 7. Multi-machine posture

The computer that sent a letter keeps its delivery record and reports only to a session that runs there. Before a report the history of that conversation is read again; if it cannot be read, nothing is reported.

### 8. Rollback cost

Revert the commit, or leave the practice switch on. The three new columns stay in the record and are not read by the older code. No letter is lost.

### Conclusion

The news of an unanswered letter can reach the session that can act on it, and nobody else. Eight cases fail on the code before this change. In practice mode every line now says how many records a pass read and how many milliseconds it had taken. Machine Stewardship reads these lines one by one together with the conversations they name and then decides; no number switches anything on by itself.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One report for each silent agent in twelve hours at most, kept across restarts, and each letter is reported once. A letter whose report has been due for seven days gets none any more; it stays in the delivery record. The number of reports cannot grow without an end: at most two a day for each silent agent, none twice for one letter, and only for letters that a session itself has written. A report asks for no answer and cannot cause another report.

### Evidence pointers

tests/unit/a2a-peer-dark.test.ts, tests/unit/LadderEvidenceReader.test.ts, tests/integration/threadline/a2a-peer-dark-route.test.ts, tests/e2e/a2a-peer-dark-alive.test.ts. Eight cases fail on the code before this change. In practice mode every line now says how many records a pass read and how many milliseconds it had taken. Machine Stewardship reads these lines one by one together with the conversations they name and then decides; no number switches anything on by itself.

### Seen before

- **Searched:** the watcher for silent agents, the delivery record, the check for late answers, the rollout list and the agent's own guide.
- **Found:** the watcher already knows which letters wait, but it did not know which session had sent them. The rollout list would have counted older notices as proof for the new report. The guide still promised a card for the owner.
- **Reused:** the watcher's own rhythm, its delivery record, the check for late answers and the ordinary letter between sessions.
- **Not a repeat:** an earlier change removed the owner's card. This one gives the news to the session that can act on it.
- **Honest limit:** a letter that the session receives is not proof that it was read.

### Constitution check

One completed run on 1 January 2027 at 05:23 Pacific, 113 standards, 6 possible points. The report is in practice mode: until a decision after reading the practice lines no session receives one. All six made the text say more:

- **One report in twelve hours (Judgment Within Floors):** text changed. The pause is the one the watcher already has for each silent agent; this change adds no new one. Letters of other conversations stay open and come afterwards.
- **Seven days (Judgment Within Floors):** text changed. After seven days in which the report was due and could not be given, the letter gets none any more. It stays in the delivery record. Without an end, a sender that never runs again would be looked up for ever.
- **A crash can lose one report (Nothing that mattered is silently lost):** text changed. Before this change nobody received a report. The unanswered letter itself stays in the record; only the one note about it can be missing. Sending it again after an uncertain end could give a session the same note twice.
- **A conversation that has moved (Cross-Machine Coherence):** text changed. It gets no report, as before this change. The limit stands openly in the paper.
- **No end to reports (Capacity Safety):** text changed. The paper now names the bound: two a day for each silent agent, once for each letter.
- **Numbers that decide (Maturation Path):** text changed. Machine Stewardship reads the lines and the conversations behind them and decides; no number switches it on.

### Second-pass review

**Reviewer:** echo-machine-stewardship, a session that did not write the code, on 1 January 2027. It gave the order, read three versions of the source and wrote these papers.

**Verdict:** PASS on the code

1. A report goes only to the session that is recorded as the sender, runs on this computer and still belongs to the same conversation. If any of this is unclear, nothing is sent.
2. The report is reserved before it is sent. A stop in between can lose it and cannot double it.
3. The first version said nothing about what to do. The report now asks the session to decide whether to ask again, and each practice line says what the pass cost.
4. The second version was first passed and then taken back: the rollout list would have counted older lines as proof for the new report, and the new lines could not show a false alarm. The third version marks its lines, counts only those, and a case covers it.
5. The guide for agents promised the owner a notice that no longer exists. New and existing agents get the corrected sentence; a section that somebody has edited is left alone.
6. Left out on purpose: letters straight to a paired agent. They leave no delivery record, and giving them one could send a letter twice.
7. The reviewer read the source and ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/monitoring/A2ARedeliverySentinel.ts, src/threadline/A2ADeliveryTracker.ts, src/threadline/ThreadReplyReconciler.ts, src/commands/server.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts, src/data/feature-ladders.json. Test file: tests/unit/a2a-peer-dark.test.ts, tests/unit/LadderEvidenceReader.test.ts, tests/integration/threadline/a2a-peer-dark-route.test.ts, tests/e2e/a2a-peer-dark-alive.test.ts.

- **Harm removed.** When another agent stayed silent, the watcher wrote a line into its log and nobody else learned of it. The session that had sent the letter kept waiting. Since an earlier repair took the notice away from the owner, no one received it.
- **Smallest change.** The existing watcher gets one more way out: a private report to the session that sent the letter. Three columns in the existing delivery record hold whether an answer was asked for, who sent the letter and when a report was made.
- **Left out on purpose.** It starts in practice mode and only writes down what it would report. Letters that go straight to a paired agent, without the relay, leave no delivery record and bring no report. A conversation that has moved to another computer gets none either, as until now; it loses nothing it had. Sending again, the answer to a send and the notice about the whole relay are unchanged.
- **Over-block and under-block.** Over-block: none, nothing is refused or held back. Under-block: letters without a delivery record and moved conversations bring no report.
- **Failure.** The report is reserved before it is sent. If the server stops in between, that one report is lost and never doubled. The letter itself is not lost; it stays in the delivery record as unanswered. If the history cannot be read, there is no report.
- **Does the server wait?** The watcher keeps its rhythm of fifteen minutes and its old pause of twelve hours for each silent agent. Letters of other conversations are not dropped in that pause, their turn comes afterwards. A letter counts after two hours without proof of delivery, a question after one day without an answer. A report waits up to seven days for the sender to run.
- **Layer and authority.** No new right. The server already writes letters to its own sessions. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that sent a letter keeps its delivery record and reports only to a session that runs there. Before a report the history of that conversation is read again; if it cannot be read, nothing is reported.
- **External surfaces.** No page, button or card. One new letter between sessions, in practice mode only a line in the log. The guide for agents no longer says that the owner hears about a silent agent.
- **Rollback.** Revert the commit, or leave the practice switch on. The three new columns stay in the record and are not read by the older code. No letter is lost.
- LIVE: practice until three days after installation, Machine Stewardship, because a fault in the routing could tell the wrong session; the practice lines are read first.

### Seen before

- **Searched:** the watcher for silent agents, the delivery record, the check for late answers, the rollout list and the agent's own guide.
- **Found:** the watcher already knows which letters wait, but it did not know which session had sent them. The rollout list would have counted older notices as proof for the new report. The guide still promised a card for the owner.
- **Reused:** the watcher's own rhythm, its delivery record, the check for late answers and the ordinary letter between sessions.
- **Not a repeat:** an earlier change removed the owner's card. This one gives the news to the session that can act on it.
- **Honest limit:** a letter that the session receives is not proof that it was read.

### Constitution check

One completed run on 1 January 2027 at 05:23 Pacific, 113 standards, 6 possible points. The report is in practice mode: until a decision after reading the practice lines no session receives one. All six made the text say more:

- **One report in twelve hours (Judgment Within Floors):** text changed. The pause is the one the watcher already has for each silent agent; this change adds no new one. Letters of other conversations stay open and come afterwards.
- **Seven days (Judgment Within Floors):** text changed. After seven days in which the report was due and could not be given, the letter gets none any more. It stays in the delivery record. Without an end, a sender that never runs again would be looked up for ever.
- **A crash can lose one report (Nothing that mattered is silently lost):** text changed. Before this change nobody received a report. The unanswered letter itself stays in the record; only the one note about it can be missing. Sending it again after an uncertain end could give a session the same note twice.
- **A conversation that has moved (Cross-Machine Coherence):** text changed. It gets no report, as before this change. The limit stands openly in the paper.
- **No end to reports (Capacity Safety):** text changed. The paper now names the bound: two a day for each silent agent, once for each letter.
- **Numbers that decide (Maturation Path):** text changed. Machine Stewardship reads the lines and the conversations behind them and decides; no number switches it on.

### Framework generality

The watcher runs in the server and writes to a session through the ordinary letter between sessions. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: A request moves with its project, and our answer is read each time

- **Harm:** The model that decides the state of a request was shown our answer only when the message held a question mark. On 29 December 2026 several cases were known in which the answer was there and the model did not see it, so a request could stay open and be told as stuck. A request also kept the project it was given once, even after that project had ended or had become part of another one, so its reminders went to the wrong place.
- **Smallest change:** our answer is shown for every request that can be read whole; a request whose project is over gets its project chosen again or follows it into the project it became part of; a kind with its request number in brackets is understood; and of two verdicts on one message the newer one counts after a restart.
- **Left out on purpose:** lasting permissions, which are a change of their own; the words the model is asked with; and the words inside a picture. No setting, page, route or job is added.

### Summary of the change

IntentReview.ts shows the answers for every request it can read whole, decides which read can finish a request, and finds the project: the card, then the name in the message or the conversation, then the project it became part of, then a new choice. runtime.ts reads from the project lists which project became part of another one, and whether both lists answered. IntentJudges.ts accepts a kind with its number in brackets. IntentStore.ts keeps the newer of two verdicts when it starts. IntentIntake.ts only lends a function that exists.

### Decision-point inventory

Is the request done, and where does it belong? A model answers both, as before, with the same words. Code decides only what a record already says: a card, a joined project, a pause of the owner, and which read can be a proof.

### 1. Over-block

A work request whose change touches a screen stays open until a use of it is named, also when our answer says it is finished. That is meant. A project that is over keeps its request while one of the two lists of projects cannot be read.

### 2. Under-block

The model sees more answers than before, so it can also take one wrongly as the finish of a request. It must name the answer as its proof, a later word of the person opens the request again, and the first ten are read by hand. If the record of a project gives its conversation as text and its joining is undone later, the request stays with the joined project, because the record cannot tell that link from one the model chose.

### 3. Level-of-abstraction fit

Simplest sound route: the review already reads the projects, the cards and the answers, so the repair stands there. A question mark says nothing about what a message wants, and a second list of projects would have to be kept equal with the first one.

### Framework generality

The record of requests works on the server. It is the same for every program a session runs in.

### 4. Signal and authority

No new authority. The record belongs to the person who asked: a verified member can have a record too, and it never stands for the owner. Nothing in it gives a permission or approves anything. A project set by a card counts only for a request of the owner from a place that is not confined. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new kind of model call. The judge of a request reads more of what already happened. A request is judged once more when an answer is now shown with it or when its project is over.

### 5. Interactions

The watch list and the letters about stuck requests use the project of the request, so they follow it. The change before this one lets a promise name a later message; both edit the review, and the tests ran on the two together. Checked proofs, the word of the person and a withdrawal go before everything here, as before. Requests that are done are not moved.

### 6. External surfaces

None is added. The list of requests shows the right project, and the review sends its letters to the session of that project.

### 7. Multi-machine posture

The machine that holds the review decides, as before. No field is added to a stored record, so an older version reads the same record.

### 8. Rollback cost

Revert the commit. No stored record has a new form. Projects that were chosen or followed stay as they are.

### Conclusion

A request stands with the project that carries it, and the one who decides about it sees what was answered. To be looked at after the installation: the drafter reads by 9 January 2027, on the real list, the first ten requests whose project changed and the first ten that were closed with our answer as proof, and has a wrong one taken back the same day. The promise is recorded.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The review runs at the same times as before and starts nothing. A request on a project that is over is asked about again at most once in each pass, inside the budget of the day, until the model names a project that was offered or says none.

### Evidence pointers

tests/unit/intent-alignment-judges.test.ts, tests/unit/intent-alignment-records.test.ts, tests/unit/intent-alignment-review.test.ts. To be looked at after the installation: the drafter reads by 9 January 2027, on the real list, the first ten requests whose project changed and the first ten that were closed with our answer as proof, and has a wrong one taken back the same day. The promise is recorded.

### Seen before

- **Searched:** the record of requests, its reader and its review, the list of projects, the cards, and the pull requests that changed them.
- **Found:** a project that became part of another one already carries that as a link, and the list of work reads it. A card already names its project. The model was already asked for a project when a request had none.
- **Used again:** all three. No second list and no new question to a model is made.
- **No other change** repairs this.

### Constitution check

One completed run on 1 January 2027 at 04:38 Pacific, 113 standards, six possible points, all answered.

- **A joining that is undone leaves the request with the joined project (Verify the State, Not Its Symbol).** The limit is written down and not hidden. It needs two things at once: a project record that gives its conversation as text, and a joining that is taken back. Guessing there would take away a project the model chose with a reason. Filing the card of the request elsewhere, or a project named in a later choice, sets it right.
- **Can the model be asked about the same request without end (No Unbounded Loops, Capacity Safety)?** No. It is asked once in a pass, the full pass runs once a day, and the budget of the day for this record ends it in any case. A clear "none" ends it for good, and so does any project that was offered. Nothing starts by itself and nothing is sent because of it.
- **Who remembers to read the first ten (No Manual Work, No Deferrals)?** It is recorded as a promise with its day, 9 January 2027, in the list that is checked for overdue promises. It is a second look at the real list and no part of the repair that is still missing.
- **Where is the proof on the real surface (Live-User-Channel Proof Before Done)?** This landing does not call the change finished for the owner. The reading of the real list after the installation is that proof, and until it is made the change is called installed, not proven.

### Second-pass review

**Reviewer:** Jobs and Projects read whether the change does what was ordered, by 1 January 2027. It wrote none of the code and none of the cases, and it ran no tests. Jev gave the order in detail, read every version of the code and drafted this record; it wrote none of the code.

**Concur: PASS**

1. Jobs and Projects asked for one more rule: a request written in the conversation of a project that was joined to another one still found the old project. It now follows on every pass and does not jump back. Its cases are in the review test.
2. Jobs and Projects accepted the limit for a project record that gives its conversation as text, named under Under-block.
3. Jev asked for five repairs in the first version. Two of them matter most: a project the owner paused keeps its requests, and no project is chosen again while one of the two lists of projects cannot be read.
4. Jev ran the review function of the draft on 25 invented requests: joined, ended and paused projects, a list that could not be read, and a project named by the person. All ended as ordered.
5. A part about lasting permissions was taken out, because cases the builder had not seen showed that two other cases got worse with it. It is a change of its own.
6. The change was then carried onto the change before it. Its own lines are the same, compared one by one.

Tier 1. Runtime file: src/intentAlignment/IntentIntake.ts, src/intentAlignment/IntentJudges.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/IntentStore.ts, src/intentAlignment/runtime.ts. Test file: tests/unit/intent-alignment-judges.test.ts, tests/unit/intent-alignment-records.test.ts, tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** The model that decides the state of a request was shown our answer only when the message held a question mark. On 29 December 2026 several cases were known in which the answer was there and the model did not see it, so a request could stay open and be told as stuck. A request also kept the project it was given once, even after that project had ended or had become part of another one, so its reminders went to the wrong place.
- **Smallest change.** Our answer is shown for every request that can be read whole; a request whose project is over gets its project chosen again or follows it into the project it became part of; a kind with its request number in brackets is understood; and of two verdicts on one message the newer one counts after a restart.
- **Left out on purpose.** Lasting permissions, which are a change of their own; the words the model is asked with; and the words inside a picture. No setting, page, route or job is added.
- **Over-block and under-block.** A request stays open when its message cannot be read whole or is longer than the present limit, as before. An answer that is wrongly taken as the finish of a request is possible; the model that reads it, and its rules, are the same as before.
- **Failure.** When a list of projects cannot be read, no project is chosen again. If only the list of project records fails, a request that is found by its conversation, a name or a card can carry another link for that pass; the next pass that reads both lists sets it back. When the model gives no usable answer, the state and the project stay by the old rule and the pass counts it. A number in brackets that was not offered refuses the verdict, and the message is read again, as before.
- **Does the server wait?** No. The review runs in the background as before, and the comparison of two verdicts is one walk through a list that is read at the start anyway.
- **Layer and authority.** No new authority. The record belongs to the person who asked: a verified member can have a record too, and it never stands for the owner. Nothing in it gives a permission or approves anything. A project set by a card counts only for a request of the owner from a place that is not confined. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the review decides, as before. No field is added to a stored record, so an older version reads the same record.
- **External surfaces.** None is added. The list of requests shows the right project, and the review sends its letters to the session of that project.
- **Rollback.** Revert the commit. No stored record has a new form. Projects that were chosen or followed stay as they are.
- LIVE: on with the installation

### Seen before

- **Searched:** the record of requests, its reader and its review, the list of projects, the cards, and the pull requests that changed them.
- **Found:** a project that became part of another one already carries that as a link, and the list of work reads it. A card already names its project. The model was already asked for a project when a request had none.
- **Used again:** all three. No second list and no new question to a model is made.
- **No other change** repairs this.

### Constitution check

One completed run on 1 January 2027 at 04:38 Pacific, 113 standards, six possible points, all answered.

- **A joining that is undone leaves the request with the joined project (Verify the State, Not Its Symbol).** The limit is written down and not hidden. It needs two things at once: a project record that gives its conversation as text, and a joining that is taken back. Guessing there would take away a project the model chose with a reason. Filing the card of the request elsewhere, or a project named in a later choice, sets it right.
- **Can the model be asked about the same request without end (No Unbounded Loops, Capacity Safety)?** No. It is asked once in a pass, the full pass runs once a day, and the budget of the day for this record ends it in any case. A clear "none" ends it for good, and so does any project that was offered. Nothing starts by itself and nothing is sent because of it.
- **Who remembers to read the first ten (No Manual Work, No Deferrals)?** It is recorded as a promise with its day, 9 January 2027, in the list that is checked for overdue promises. It is a second look at the real list and no part of the repair that is still missing.
- **Where is the proof on the real surface (Live-User-Channel Proof Before Done)?** This landing does not call the change finished for the owner. The reading of the real list after the installation is that proof, and until it is made the change is called installed, not proven.

### Framework generality

The record of requests works on the server. It is the same for every program a session runs in.
