# Side-Effects Review — Group: three checks keep what they judged, and a short message reaches Codex unchanged

**Version / slug:** `group-judged-input-kept-and-short-message-unchanged`

**Change class:** correction — corrects: observed: on 28 December 2026 the records of three model checks held only sizes and fingerprints of what was judged, so nobody could say afterwards whether a verdict was right, and on 28 December 2026 Codex completed a word of a typed one-line message, so that a piece of a command in it arrived with the name of a skill — surface: the local record of model decisions on a development agent, and what is written to a Codex session

1. **Harm, one per member:** (1) A model judges whether a command hangs, what a message changes in a conversation, and whether a sentence credits a person rightly. Of what it was shown the record keeps only sizes and fingerprints, so such a verdict cannot be checked afterwards. (2) A message of one line was typed into Codex key by key. Codex offers names of skills and files while somebody types, and took one of them into the text. In a repeat with the same text only three of six typed messages arrived; pasted, six of six arrived unchanged.
2. **Smallest change:** (1) On a development agent these three checks keep the changing parts of what the model was shown and its whole answer, masked, in the part of the local record that is never served. LIVE: on with the installation, on development agents. (2) Every message for Codex is pasted, as messages of several lines always were. Its own commands, the empty text and what a person types at the terminal view are still typed. LIVE: on with the installation.
3. **Left out:** (1) The questions to the models, the verdicts, the other checks and the removal after 14 days stay as they are. On any other agent nothing more is kept than before. (2) Messages of several lines, messages with tabs, and everything for Claude and the other programs stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| On a development agent three checks keep what they judged, masked and on that machine only | group-judged-input-kept-and-short-message-unchanged.md | upgrades/side-effects/judged-input-kept-and-short-message-unchanged.eli16.md |
| A short message to a Codex session arrives word for word | group-judged-input-kept-and-short-message-unchanged.md | upgrades/side-effects/judged-input-kept-and-short-message-unchanged.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a developer see afterwards whether three model checks judged rightly, and one stops Codex from putting its own words into a short message, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the kept input a revert does, or the existing switch. For the short message a revert does.

## Side-effects questions

1. **Over-block:** A copy that cannot be masked or is too large is missing. A sentence that a person types at the terminal view is still typed, so Codex can still complete a word of it; the same way carries the answer to an open question.
2. **Under-block:** Ordinary private words are not masked; the copy stays on the machine and is removed after 14 days. What Codex itself does with a pasted text is not in our hands; in six pasted repeats none was changed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the copy cannot change, delay or stop a decision. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the masking fails, input and answer both stay out and the decision goes on unchanged. If the switch cannot be read, nothing is kept. A pasted text waits one and a half seconds before Return, as long messages do.
6. **External surfaces:** The local record of model decisions; its served view shows less than before for these three checks; None.
7. **Multi-machine posture:** The copy stays on the machine that judged; the view over all machines does not carry it. The input line belongs to the terminal of the session on its machine.
8. **Rollback cost:** revert the commit, or one member's files. Nothing more is kept; copies made until then go with the usual removal. The switch can also be turned off without a restart. Short messages are typed again; nothing is stored.

## Framework generality

The checks run in the server and are the same for every engine. The one place that types into a terminal knows which program runs there; the condition is for Codex only.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The kept input, joined with main, on 28 December 2026: without the change but with the new tests exactly the 14 planned cases of 93 fail. With it all 5270 cases of 288 files pass, taken over two runs; one new case was repaired between them, no source line changed.
- The short message, on 28 December 2026: no case fails in 17 test files with 283 cases on Linux, and three of them with 178 cases are green on a Mac as well. Without the change exactly one changed case fails.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats more often; no new model call is made. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Two other checks keep their input this way already; these three did not. Texts with a line break or a tab were pasted already; short ones were not.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the kept input; one run for the short message), every run completed; every point is answered in the member's record: One completed run for the kept input on 28 December 2026 with six points; all are answered in its record, One completed run for the short message on 28 December 2026 with two findings; one corrected the text, none changed the code.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Three checks keep what they judged, masked and on this machine only

- **Harm:** a model judges whether a command hangs, what a message changes in a conversation, and whether a sentence credits a person rightly. Of what it was shown the record keeps only sizes and fingerprints, and of its answer the first characters. A reading on 28 December 2026 found that such a verdict cannot be checked afterwards. For two checks the record also did not say which conversation it was about.
- **Smallest change:** on a development agent these three checks keep the changing parts of what the model was shown, without our own instructions, and its whole answer, masked, in the part of the local record that is never served. The first characters of the answer leave the served part. The stuck-command check and the note before a compaction also keep the number of the conversation.
- **Left out on purpose:** the questions to the models, the verdicts, the other checks, the size limit of a record and its removal after 14 days stay as they are. On any other agent nothing more is kept than before.

### Summary of the change

One small file holds the copy: it asks the existing switch, masks the input and hands it on in the private part of the record. The router adds the whole answer only when that part is there. The recorder masks the answer, and for these three checks it never writes the first characters of an answer into the served part, whether or not a copy was kept. The conversation is read from the terminal of the judged session and, before a compaction, only when session and terminal still belong together.

### Decision-point inventory

None. No verdict depends on the copy.

### 1. Over-block

A copy that cannot be masked completely, or that would make the record too large, is left out as a whole. The record says which of the two it was.

### 2. Under-block

Masking knows the shapes of keys and passwords. A private sentence stays readable in the local file until it is removed.

### 3. Level-of-abstraction fit

Simplest sound route: the record that keeps such copies already for two other checks.

### Framework generality

The checks run in the server, whatever engine a session uses. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

It writes into a local record. It cannot change, delay or stop a decision. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The outgoing check and the stop check keep their copies as before. The switch of the outgoing check now covers these three as well. The daily limit of records for each check stays, so not every decision has one.

### 6. External surfaces

The local record of model decisions. The served view shows less than before for these three checks.

### 7. Multi-machine posture

The private part stays on the machine that judged. The view over all machines hands on named fields only, and this part is not among them.

### 8. Rollback cost

Turn the switch toneGate.replayInput.enabled off, without a restart, or revert the commit. Copies made until then go with the usual removal.

### Conclusion

With invented text, three checks can be judged afterwards on the machine that made them, and nothing of it leaves that machine. The copy adds no model call and no second file. A record stays below 64 KiB, as before: a copy that would go over it is left out and marked.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A record and its copy are removed together after 14 days.

### Evidence pointers

tests/integration/stop-gate-replay-input-provenance.test.ts, tests/unit/DecisionQualityRecorderImpl.test.ts, tests/unit/PreCompactionFlush.test.ts, tests/unit/attribution/AttributionJudge.test.ts, tests/e2e/decision-quality-alive.test.ts. The copy adds no model call and no second file. A record stays below 64 KiB, as before: a copy that would go over it is left out and marked.

### Seen before

- **Searched:** the record of model decisions, the outgoing check and the stop check that keep their input already, and open pull requests on the same files.
- **Found:** both use the same private part of the record. The outgoing check has a switch for it that only a development agent can turn on.
- **Reused:** that private part, that switch, the masking of the outgoing check and its mark for an incomplete copy.
- **Not a repeat:** 14 cases fail without this change.
- **Honest limit:** masking removes what looks like a key or a password. Ordinary private words stay, on this machine, until the record is removed.

### Constitution check

One completed run on 28 December 2026 at 16:08 Pacific, 113 standards, six possible points, all answered. None of them asks for another change of the code.

- **Do the daily limit, the size limit and the removal after 14 days lose evidence (Observable Intelligence, twice Judgment Within Floors)?** Yes, some, and all three are older than this change and stay as they are. The 14 days are a setting of the agent. For private text they also have a purpose of their own: a masked copy still holds ordinary private words and should not lie there without an end. A copy that does not fit is left out as a whole and marked, so that nobody grades half of a text. Not every decision has a copy, and the record says so.
- **Can the fixed instructions be found again (Decision Provenance)?** Not from the copy alone. They are part of the published program and the same for every agent, so they stand in the version that was running on that day. Only the parts that change, and could not be found again later, are kept.
- **Why only on an agent that is used for development (Maturation Path)?** Because the copy holds private words. That this stays so is a decision and no practice period: on another agent nobody grades these verdicts, so the copy would have no use there.
- **Is the simplest route shown (Occam's Razor)?** Yes, under level of abstraction: the private part of the record that already keeps such copies for two other checks. No new store, no new switch and no new route.

### Second-pass review

**Reviewer:** Identity and Security, a session that wrote none of the code, the cases or this record, read it on 28 December 2026.

**Verdict:** PASS

1. The first reading found that the message check would also have kept our fixed instructions. Now only the changing parts are kept, taken from the same strings that go into the prompt.
2. An earlier state and up to three candidate replies are kept only when they were really sent. Nothing is looked up for the copy.
3. The first characters of an answer stay out of the served part for these three checks on every new record, also when no copy is kept.
4. The new cases match the change, and the version without the change differs only in the source.

Tier 1. Runtime file: src/core/judgedInputCapture.ts, src/core/JudgmentProvenanceLog.ts, src/core/DecisionQualityRecorderImpl.ts, src/core/IntelligenceRouter.ts, src/core/decisionQualityTypes.ts, src/core/TopicIntentExtractor.ts, src/core/PreCompactionFlush.ts, src/core/attribution/AttributionJudge.ts, src/monitoring/SessionWatchdog.ts, src/commands/server.ts, src/core/devGatedFeatures.ts, src/data/provenanceCoverage.ts, src/data/awareness/tone-gate-replay-input.md. Test file: tests/integration/stop-gate-replay-input-provenance.test.ts, tests/unit/DecisionQualityRecorderImpl.test.ts, tests/unit/PreCompactionFlush.test.ts, tests/unit/attribution/AttributionJudge.test.ts, tests/e2e/decision-quality-alive.test.ts.

- **Harm removed.** A model judges whether a command hangs, what a message changes in a conversation, and whether a sentence credits a person rightly. Of what it was shown the record keeps only sizes and fingerprints, and of its answer the first characters. A reading on 28 December 2026 found that such a verdict cannot be checked afterwards. For two checks the record also did not say which conversation it was about.
- **Smallest change.** On a development agent these three checks keep the changing parts of what the model was shown, without our own instructions, and its whole answer, masked, in the part of the local record that is never served. The first characters of the answer leave the served part. The stuck-command check and the note before a compaction also keep the number of the conversation.
- **Left out on purpose.** The questions to the models, the verdicts, the other checks, the size limit of a record and its removal after 14 days stay as they are. On any other agent nothing more is kept than before.
- **Over-block and under-block.** Over-block: a copy that cannot be masked or is too large is missing. Under-block: ordinary private words are not masked.
- **Failure.** If the masking fails, input and answer both stay out and the decision goes on unchanged. If the switch cannot be read, nothing is kept.
- **Does the server wait?** No.
- **Layer and authority.** It writes into a local record. It cannot change, delay or stop a decision. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The private part stays on the machine that judged. The view over all machines hands on named fields only, and this part is not among them.
- **External surfaces.** The local record of model decisions. The served view shows less than before for these three checks.
- **Rollback.** Turn the switch toneGate.replayInput.enabled off, without a restart, or revert the commit. Copies made until then go with the usual removal.
- LIVE: on with the installation, on development agents.

### Seen before

- **Searched:** the record of model decisions, the outgoing check and the stop check that keep their input already, and open pull requests on the same files.
- **Found:** both use the same private part of the record. The outgoing check has a switch for it that only a development agent can turn on.
- **Reused:** that private part, that switch, the masking of the outgoing check and its mark for an incomplete copy.
- **Not a repeat:** 14 cases fail without this change.
- **Honest limit:** masking removes what looks like a key or a password. Ordinary private words stay, on this machine, until the record is removed.

### Constitution check

One completed run on 28 December 2026 at 16:08 Pacific, 113 standards, six possible points, all answered. None of them asks for another change of the code.

- **Do the daily limit, the size limit and the removal after 14 days lose evidence (Observable Intelligence, twice Judgment Within Floors)?** Yes, some, and all three are older than this change and stay as they are. The 14 days are a setting of the agent. For private text they also have a purpose of their own: a masked copy still holds ordinary private words and should not lie there without an end. A copy that does not fit is left out as a whole and marked, so that nobody grades half of a text. Not every decision has a copy, and the record says so.
- **Can the fixed instructions be found again (Decision Provenance)?** Not from the copy alone. They are part of the published program and the same for every agent, so they stand in the version that was running on that day. Only the parts that change, and could not be found again later, are kept.
- **Why only on an agent that is used for development (Maturation Path)?** Because the copy holds private words. That this stays so is a decision and no practice period: on another agent nobody grades these verdicts, so the copy would have no use there.
- **Is the simplest route shown (Occam's Razor)?** Yes, under level of abstraction: the private part of the record that already keeps such copies for two other checks. No new store, no new switch and no new route.

### Framework generality

The checks run in the server, whatever engine a session uses. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A short message reaches a Codex session as it was written

- **Harm:** a message of one line was typed into Codex key by key. Codex offers names of skills and files while somebody types, and took one of them into the text. In a repeat with the same text only three of six typed messages arrived at all; pasted, six of six arrived unchanged.
- **Smallest change:** every message for Codex is pasted, as messages of several lines always were. Still typed are its own commands, which begin with a slash, the empty text, which only means Return, and what a person types at the terminal view.
- **Left out on purpose:** Messages of several lines, messages with tabs, and everything for Claude and the other programs stay as they are.

### Summary of the change

Codex completes words while a text is typed: a one-line message arrived with the name of a skill in it, others did not arrive. Every message for Codex is pasted now. Its own commands and what a person types at the terminal view, which can answer a question, are typed as before. Tier 1.

### Decision-point inventory

`is this text pasted` — invariant; basis: enumerable-domain; evidence: the text has a line break or a tab; or the program is Codex, the text is not empty, does not begin with a slash and does not come from a person at the terminal view.

### What happens in both cases

A message says "count: for i in $(seq 1 3)": it is pasted and arrives like that. The server sends the command "/goal clear": it is typed, and Codex carries it out.

### 1. Over-block

A text that begins with a slash and is no command of Codex is still typed. Every message of the server begins with its mark in square brackets, so this does not touch messages. A sentence that a person types at the terminal view is still typed, so Codex can still complete a word of it; it has to stay so, because the same way carries the answer to an open question.

### 2. Under-block

What Codex itself does with a pasted text is not in our hands; in six pasted repeats none was changed.

### 3. Level-of-abstraction fit

The one place that types into a terminal already decides between typing and pasting. The mark that a person is typing exists already and is passed on to it.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

A question of Codex can stand open, and a person answers it with a figure or a letter. Pasted, the question might ignore that answer, and the Return after it would confirm the marked choice; so it stays typed. A pasted text waits one and a half seconds before Return, as long messages do. If that Return fails, the caller no longer hears it at once; the watcher for unsent text finds it, as with long messages.

### 6. External surfaces

None. No other service, no new text to anyone.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; only the text that arrives differs

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The input line belongs to the terminal of the session on its machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole text without the numbers of the test runs: 2 findings. One corrected this text, none changed the code.

- Claims Carry Their Evidence, twelve pasted trials: right, there were six pasted and six typed ones. The text is corrected.
- Framework-Agnostic, a condition for Codex in the shared code: the one place that types into a terminal already knows which program runs there and already waits and presses Return differently for Codex. The condition stands beside those, so that no caller needs to know about it.

### Conclusion

What is written to a Codex session arrives as it was written.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/message-delivery-codex-submit.test.ts.

### Seen before

- **Searched:** every place that types into a terminal, every caller that sends a command, and the history of this condition.
- **Found:** texts with a line break or a tab were already pasted; three callers send commands that begin with a slash.
- **Differs:** no new way of typing; the existing condition covers Codex too, and the existing mark for a person decides the exception.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-28 by a session that did not write it, after one round. It found that the answer of a person to an open question, and the empty text that only means Return, would have been pasted; both stay as they were and have a case each.

Tier 1. Runtime files: src/core/SessionManager.ts. Test file: tests/unit/message-delivery-codex-submit.test.ts.

- **Harm removed.** A message of one line was typed into Codex key by key. Codex offers names of skills and files while somebody types, and took one of them into the text. In a repeat with the same text only three of six typed messages arrived at all; pasted, six of six arrived unchanged.
- **Smallest change.** Every message for Codex is pasted, as messages of several lines always were. Still typed are its own commands, which begin with a slash, the empty text, which only means Return, and what a person types at the terminal view.
- **Left out on purpose.** Messages of several lines, messages with tabs, and everything for Claude and the other programs stay as they are.
- **In both cases.** A message says "count: for i in $(seq 1 3)": it is pasted and arrives like that. The server sends the command "/goal clear": it is typed, and Codex carries it out.
- **Over-block.** A text that begins with a slash and is no command of Codex is still typed. Every message of the server begins with its mark in square brackets, so this does not touch messages. A sentence that a person types at the terminal view is still typed, so Codex can still complete a word of it; it has to stay so, because the same way carries the answer to an open question.
- **Under-block.** What Codex itself does with a pasted text is not in our hands; in six pasted repeats none was changed.
- **Layer and authority.** The one place that types into a terminal already decides between typing and pasting. The mark that a person is typing exists already and is passed on to it. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** A question of Codex can stand open, and a person answers it with a figure or a letter. Pasted, the question might ignore that answer, and the Return after it would confirm the marked choice; so it stays typed. A pasted text waits one and a half seconds before Return, as long messages do. If that Return fails, the caller no longer hears it at once; the watcher for unsent text finds it, as with long messages.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The input line belongs to the terminal of the session on its machine.
- **External surfaces.** None. No other service, no new text to anyone.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2026-12-28, on the whole text without the numbers of the test runs: 2 findings. One corrected this text, none changed the code.

- Claims Carry Their Evidence, twelve pasted trials: right, there were six pasted and six typed ones. The text is corrected.
- Framework-Agnostic, a condition for Codex in the shared code: the one place that types into a terminal already knows which program runs there and already waits and presses Return differently for Codex. The condition stands beside those, so that no caller needs to know about it.

### Seen before

- **Searched:** every place that types into a terminal, every caller that sends a command, and the history of this condition.
- **Found:** texts with a line break or a tab were already pasted; three callers send commands that begin with a slash.
- **Differs:** no new way of typing; the existing condition covers Codex too, and the existing mark for a person decides the exception.
