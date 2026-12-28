# Side-Effects Review — Group: Codex notes follow the work, and practice folds read the transcript

**Version / slug:** `group-codex-notes-and-practice-folds`

**Change class:** correction — corrects: observed: in December 2026 the running notes of a conversation on Codex followed only its messages, not its work; in December 2026 a practice fold did not begin while the token ledger of a busy agent was behind — surface: the running notes that come back after a shortening and the practice folds of the context budget, and their log

1. **Harm, one per member:** (1) Every conversation keeps short running notes that come back after it was shortened. On Codex they followed only the messages, so during a long piece of work they fell behind and the agent got old notes. (2) A practice fold tries out, beside a conversation, whether a shorter context would lose anything. While the token ledger was behind it did not begin, and when an answer was lost the log did not say why.
2. **Smallest change:** (1) The reader that already looks at the tool results of a Claude Code session also takes a running Codex session. It understands the two forms in which Codex writes a tool result. LIVE: on with the installation. (2) Size and pace come from the transcript, which the practice reads anyway. The log keeps the kind of each objection from a fixed list, and for each question whether the packet held the item. LIVE: on with the installation, where practice folds are switched on.
3. **Left out:** (1) The daily allowance for notes is not raised. The older, larger pieces of a Codex conversation are not summarised by this change. (2) The rule when a fold is worth it, the ten practices a day and the grades stay as they are. The server still passes the old ledger functions, which nobody reads now.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Codex conversations keep running notes | group-codex-notes-and-practice-folds.md | upgrades/side-effects/codex-notes-and-practice-folds.eli16.md |
| Practice folds read the transcript | group-codex-notes-and-practice-folds.md | upgrades/side-effects/codex-notes-and-practice-folds.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the running notes of a Codex conversation follow its work and one lets a practice fold read the size of a conversation from its transcript, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the running notes a revert does. For the practice folds a revert does.

## Side-effects questions

1. **Over-block:** A Codex session whose transcript is not found gets no refresh from its work; its notes still follow the messages, as today. A short tail of the transcript counts too few answers, so a practice can be left out that would have been worth it.
2. **Under-block:** A tool result in a form that Codex may use later is not read; the notes then follow the messages only. The audit is a model and can miss an objection, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The notes only inform the agent; they decide nothing in a live conversation. A practice only measures; it changes no live conversation. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The delivery of the notes after a shortening is not touched. The clean stop, the brakes and the limit of ten practices a day still decide after the estimate.
6. **External surfaces:** None for the running notes; None for the practice folds.
7. **Multi-machine posture:** Each machine reads the transcripts of the sessions that run on it. Each machine reads the transcripts of its own sessions; nothing is shared.
8. **Rollback cost:** revert the commit, or one member's files. The notes of a Codex conversation follow only its messages again. The practice folds ask the token ledger again.

## Framework generality

The running notes worked for Claude Code before; Codex is new here. For other engines they follow the messages, as today. Practice folds run for Claude Code only, as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The running notes, joined with main, on 27 December 2026: without the repair but with the new tests 15 of 21 cases of the test file pass and exactly six fail. With it all 1057 cases of the 70 named files pass, none skipped.
- The practice fold, joined with main, on 27 December 2026: without the repair but with the new tests 36 of 48 cases of the four test files pass and exactly twelve fail. With it all 527 cases of the 53 named files pass, none skipped.

## 6b. Operator-surface quality

No page and no message changes for the running notes. No page and no message changes for the practice folds.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The running notes get no new loop, schedule or kind of model call; the daily allowance limits them as before. The practice folds get no new loop, schedule or model call; ten a day on one machine stays the limit.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The way back after a shortening was already built for Codex; only the notes themselves were missing. A wait of 75 seconds let the ledger catch up; now the ledger is not asked any more.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the running notes; one run for the practice folds), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three possible points, all answered in the review record, One completed run on 27 December 2026, four possible points, all answered in the review record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A conversation on Codex keeps running notes from its real work

- **Harm:** every conversation keeps short running notes: the goal, what is being done, the latest progress. They come back after the conversation is shortened. For a session on Codex they followed only the messages, so during a long piece of work they fell behind, and after a shortening the agent got old notes.
- **Smallest change:** the reader that already looks at the tool results of a Claude Code session now also takes a running Codex session, and understands the two forms in which Codex writes a tool call and its result. The helper process that Codex keeps beside every conversation no longer counts as work here.
- **Left out on purpose:** the daily allowance for notes is not raised, although more conversations share it now. That is measured after the installation. The older, larger pieces of a Codex conversation are not summarised by this change.

### Summary of the change

Tier 1. One condition that let only Claude Code sessions through now has a second branch for Codex, and the digest reads the two Codex forms of a tool call. Size, pause, allowance and the removal of secrets are the same steps as before.

### Decision-point inventory

One: does this running session get a refresh of its notes? The rule is the same for both engines.

### 1. Over-block

A Codex session whose transcript is not found gets no refresh from its work; its notes still follow the messages, as today.

### 2. Under-block

A tool result in a form that Codex may use later is not read. Then the notes follow the messages only, as today.

### 3. Level-of-abstraction fit

Simplest sound route: the change sits where the sessions for a refresh are listed. A second reader for Codex would repeat the checks on size, pause, allowance and secrets.

### Framework generality

claude-code as before; codex-cli is new here. Other engines are left out as before.

### 4. Signal and authority

No decision about a live conversation changes; the notes only inform the agent. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The holds of a fold work on entries of Claude Code; a Codex line passes them unchanged. The delivery after a shortening is not touched.

### 6. External surfaces

None. No route and no page changes.

### 7. Multi-machine posture

Each machine reads the transcripts of the sessions that run on it. The notes are kept as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The notes of a Codex conversation follow its work, with the same checks and within the same allowance. Read after the installation: whether the newest notes of a long Codex conversation come from its work, and how much of the daily allowance the added conversations use.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no new kind of model call. The daily allowance for notes limits it as before.

### Evidence pointers

tests/unit/context-layer-cadence.test.ts. Read after the installation: whether the newest notes of a long Codex conversation come from its work, and how much of the daily allowance the added conversations use.

### Seen before

- **Searched:** the files of the running notes, the reader of Codex transcripts, and what has landed on both.
- **Found:** the way back after a shortening is already built for Codex, and so is the search for the transcript of a running session.
- **Differs:** both are used as they are; only the notes themselves were missing.

### Constitution check

One completed run, 113 standards, three possible points, all answered here.

- **Claude Code and Codex are named, other engines are left out.** An engine can only be read when the form of its record is known. This change adds the second one. For the others the notes follow the messages, as today; that is not made worse.
- **The daily allowance is a fixed number and more conversations share it.** The number is not new and not changed. It keeps the cost of notes bounded. Whether it now holds back a refresh that mattered is read after the installation, before anyone changes it: guessing a new number today would have no measurement behind it.
- **A missing transcript or an unknown form of a result gives fewer notes.** The notes then follow the messages, which is what every Codex conversation has today, and a session that is left out is counted. After the installation one long conversation is looked at: its newest note must come from its work.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code, on 8b9b8fb2, source and tests read whole. The first version went back with two points: the helper process of Codex counted as work, so no Codex conversation would have got a note, and a tool result that is JSON inside a string was not cleaned completely. Both are repaired, each with its case. The engine is then named by the constant that exists, not by a word of its own; the reviewer compared the versions and carried the pass over to affbb349.

Tier 1. Runtime file: src/monitoring/contextLayers/layerCaptureWiring.ts, src/monitoring/contextLayers/layerCadence.ts. Test file: tests/unit/context-layer-cadence.test.ts.

- **Harm removed.** Every conversation keeps short running notes: the goal, what is being done, the latest progress. They come back after the conversation is shortened. For a session on Codex they followed only the messages, so during a long piece of work they fell behind, and after a shortening the agent got old notes.
- **Smallest change.** The reader that already looks at the tool results of a Claude Code session now also takes a running Codex session, and understands the two forms in which Codex writes a tool call and its result. The helper process that Codex keeps beside every conversation no longer counts as work here.
- **Left out on purpose.** The daily allowance for notes is not raised, although more conversations share it now. That is measured after the installation. The older, larger pieces of a Codex conversation are not summarised by this change.
- **Over-block and under-block.** All conversations on a machine share one daily allowance for notes. It is not raised, so with more conversations in it a refresh can come later than before, for Claude Code sessions as well.
- **Failure.** No transcript, one of another session, or a link: the session is left out of this round and counted, and its notes stay as they were. A line that cannot be read is skipped. A session in the middle of an answer waits for the next round, as before.
- **Does the server wait?** The transcript is looked up once for each running session and account, then remembered. A session whose transcript is not found is looked up again in the next round; the search is the bounded one that is used elsewhere.
- **Layer and authority.** No decision about a live conversation changes; the notes only inform the agent. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads the transcripts of the sessions that run on it. The notes are kept as before.
- **External surfaces.** None. No route and no page changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation, where the running notes of conversations are switched on

### Seen before

- **Searched:** the files of the running notes, the reader of Codex transcripts, and what has landed on both.
- **Found:** the way back after a shortening is already built for Codex, and so is the search for the transcript of a running session.
- **Differs:** both are used as they are; only the notes themselves were missing.

### Constitution check

One completed run, 113 standards, three possible points, all answered here.

- **Claude Code and Codex are named, other engines are left out.** An engine can only be read when the form of its record is known. This change adds the second one. For the others the notes follow the messages, as today; that is not made worse.
- **The daily allowance is a fixed number and more conversations share it.** The number is not new and not changed. It keeps the cost of notes bounded. Whether it now holds back a refresh that mattered is read after the installation, before anyone changes it: guessing a new number today would have no measurement behind it.
- **A missing transcript or an unknown form of a result gives fewer notes.** The notes then follow the messages, which is what every Codex conversation has today, and a session that is left out is counted. After the installation one long conversation is looked at: its newest note must come from its work.

### Framework generality

claude-code as before; codex-cli is new here. Other engines are left out as before.

## Member: A practice fold reads the size of a conversation from its transcript

- **Harm:** a practice fold tries out, beside a conversation, whether a shorter context would lose anything. While the token ledger was behind, it did not begin, because the size of the conversation was not known. When one was refused, or an answer was lost, the log did not say why.
- **Smallest change:** the size and the pace come from the transcript, which the practice fold reads anyway. The log keeps the kind of each objection from a fixed list, and for each question whether the packet held the item.
- **Left out on purpose:** the server still passes the old ledger functions, which nobody reads now; they go with the next change there. No change to when a fold is worth it, to the number of practice folds a day, and to the grades.

### Summary of the change

Tier 1. One new function reads size and pace from the transcript. The audit answers with kinds from a fixed list of four; the session gets one fixed sentence for each, never the words of the audit. The log has two new fields, held to codes at the one place that writes it.

### Decision-point inventory

One: is this conversation large and lively enough for a practice? The rule is the same; only the numbers come from another place.

### 1. Over-block

A tail of the transcript that covers less than an hour counts too few answers, so a practice can be left out that would have been worth it.

### 2. Under-block

The audit is a model and can miss an objection, as before. The fixed list only names what it found.

### 3. Level-of-abstraction fit

Simplest sound route: the size is read where the transcript is read anyway. A faster ledger would touch every session for the sake of a practice.

### Framework generality

claude-code only, as before: practice folds do not run for codex-cli.

### 4. Signal and authority

No decision about a live conversation changes; the practice only measures. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The clean stop, the brakes and the limit of ten a day stand as before and still decide after the estimate.

### 6. External surfaces

None. No route and no page changes.

### 7. Multi-machine posture

Each machine reads the transcripts of the sessions that run on it. Nothing is shared between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A practice fold no longer depends on the token ledger, and its log says why something was lost. Tried on real transcripts of large conversations: each gave a size, in at most eight milliseconds.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no model call. The number of practice folds stays limited to ten a day on one machine.

### Evidence pointers

tests/unit/fold-shadow-runner-boot.test.ts, tests/unit/fold-shadow-runner.test.ts, tests/unit/fold-audit.test.ts, tests/e2e/context-budget-fold-shadow-alive.test.ts. Tried on real transcripts of large conversations: each gave a size, in at most eight milliseconds.

### Seen before

- **Searched:** the files of the practice fold, the token ledger, and what has landed on both.
- **Found:** the wait of 75 seconds after a turn was added earlier so that the ledger could catch up.
- **Differs:** the ledger is not asked any more.

### Constitution check

One completed run, 113 standards, four possible points, all answered here.

- **Practice folds run for Claude Code only.** That is so before this change and stays so: the notes a practice needs are not yet written for Codex. A reader for Codex conversations is planned; this change neither adds nor removes an engine.
- **Ten practices a day is a fixed number.** It is not new and not changed here. Each practice takes one or two answers of a working session, so the limit protects the person who works in that conversation. It limits only practices, never a real answer.
- **A short tail counts too few answers.** The error has one direction: a practice may be left out, and the next turn end looks again. Nothing in a conversation depends on it. Reading more of the file would cost every look for the sake of a few.
- **Left for a later change.** The old ledger functions in the server and the two notes of the reader stand in one tracked action, one tracked action, with a day.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code, on d005b092, source and tests read whole. After that one line changed: the type of a field nobody reads (821af643). One wording of this record went back: a practice does ask the working session for an answer, and a new message waits that long. It says so now. Two notes for a later change: keep the kinds of objection also in the log lines of practices that end for another reason, and an old wording in foldBenefit.ts.

Tier 1. Runtime file: src/monitoring/foldShadowRunnerBoot.ts, src/monitoring/foldShadowRunner.ts, src/monitoring/foldAudit.ts, src/monitoring/foldShadowLog.ts, src/monitoring/foldGrade.ts. Test file: tests/unit/fold-shadow-runner-boot.test.ts, tests/unit/fold-shadow-runner.test.ts, tests/unit/fold-audit.test.ts, tests/e2e/context-budget-fold-shadow-alive.test.ts.

- **Harm removed.** A practice fold tries out, beside a conversation, whether a shorter context would lose anything. While the token ledger was behind, it did not begin, because the size of the conversation was not known. When one was refused, or an answer was lost, the log did not say why.
- **Smallest change.** The size and the pace come from the transcript, which the practice fold reads anyway. The log keeps the kind of each objection from a fixed list, and for each question whether the packet held the item.
- **Left out on purpose.** The server still passes the old ledger functions, which nobody reads now; they go with the next change there. No change to when a fold is worth it, to the number of practice folds a day, and to the grades.
- **Over-block and under-block.** When the end of the transcript covers less than an hour, too few answers are counted, never too many: the practice then asks less often. A practice asks the working session for one more answer, two when the first is sent back; a message that arrives meanwhile waits until that answer is given, at most five minutes each time. That was so before; it can now happen more often, up to the limit of ten practices a day on one machine.
- **Failure.** A transcript that cannot be read, or that holds no answer with a size after the last compaction, means "size unknown", and the practice does not begin, as before.
- **Does the server wait?** The end of the transcript, at most four megabytes, was read before as well; it is now read before the estimate. One pass over it took at most eight milliseconds.
- **Layer and authority.** No decision about a live conversation changes; the practice only measures. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads the transcripts of the sessions that run on it. Nothing is shared between machines.
- **External surfaces.** None. No route and no page changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation, where practice folds are switched on

### Seen before

- **Searched:** the files of the practice fold, the token ledger, and what has landed on both.
- **Found:** the wait of 75 seconds after a turn was added earlier so that the ledger could catch up.
- **Differs:** the ledger is not asked any more.

### Constitution check

One completed run, 113 standards, four possible points, all answered here.

- **Practice folds run for Claude Code only.** That is so before this change and stays so: the notes a practice needs are not yet written for Codex. A reader for Codex conversations is planned; this change neither adds nor removes an engine.
- **Ten practices a day is a fixed number.** It is not new and not changed here. Each practice takes one or two answers of a working session, so the limit protects the person who works in that conversation. It limits only practices, never a real answer.
- **A short tail counts too few answers.** The error has one direction: a practice may be left out, and the next turn end looks again. Nothing in a conversation depends on it. Reading more of the file would cost every look for the sake of a few.
- **Left for a later change.** The old ledger functions in the server and the two notes of the reader stand in one tracked action, one tracked action, with a day.

### Framework generality

claude-code only, as before: practice folds do not run for codex-cli.
