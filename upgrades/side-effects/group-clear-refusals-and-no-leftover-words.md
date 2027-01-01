# Side-Effects Review — Group: a refused draft hears what to do, and a marked call keeps no word of its answer

**Version / slug:** `group-clear-refusals-and-no-leftover-words`

**Change class:** correction — corrects: observed: on 31 December 2026 a command that was meant to save a draft was refused for naming a human check, and the refusal only spoke of answering such a check.; a call marked to leave no record still stored the beginning of its answer in the local record of decisions, shown on 31 December 2026 by five cases with invented words on the main branch. — surface: the refusal text of the sign-in profile guard and the local record of decisions of the models

1. **Harm, one per member:** (1) The guard reads the text of a command. So it can also refuse a command that only saves a draft in which a human check is mentioned. The refusal then said only that the owner has to answer the check, although there was none to answer. (2) The answer about a feedback report begins with a summary of it. The local record keeps the beginning of an answer that nobody has named for 14 days, also when the report was taken back in the meantime. No such record of a report exists; it was found by reading the code before reports with a yes are sorted.
2. **Smallest change:** (1) Two sentences at the end of the refusal say that this can happen to a draft, and what to do then: leave it stopped and report it for review. LIVE: with the installation. (2) One condition at the one place where an answer is handed to that record: a call with the mark hands over nothing of its answer. LIVE: to be looked at in the installed version before the sorting begins.
3. **Left out:** (1) The guard still refuses such a draft. No rule, no pattern and no exception is touched, and the refusal for spending is unchanged. (2) Calls without the mark are recorded as before. Of a marked call the record still holds that it ran, with which model, how long it took and what it cost.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A refused draft hears that it was perhaps only the wording, and what to do | group-clear-refusals-and-no-leftover-words.md | upgrades/side-effects/clear-refusals-and-no-leftover-words.eli16.md |
| A call that must leave no record keeps nothing of its answer either | group-clear-refusals-and-no-leftover-words.md | upgrades/side-effects/clear-refusals-and-no-leftover-words.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes one existing protection say or keep exactly what it should, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the refusal text no setting is added. For the record no setting is added.

## Side-effects questions

1. **Over-block:** As before: a harmless draft that names such a check is refused. The text now says so openly. One other review sets the mark too, and its answers hold only numbers and fixed words. They are no longer kept either, which is stricter than needed.
2. **Under-block:** As before: the guard reads the text of a command and is a second line of protection. The caller has to set the mark; today all three calls that read reports do. What a caller itself writes beside its question still passes.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The text gives no permission. A refused draft stays stopped until somebody has looked at it. Nobody may read more than before; less is stored. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The guards for pure reads and for spending keep their own texts, and the name of the refusal is unchanged. The switch that lets some checks keep their whole input and answer is unchanged; the mark wins over it.
6. **External surfaces:** No page; the agent reads two more sentences in the refusal; The local record of decisions, which nobody sees on a page.
7. **Multi-machine posture:** Each computer runs its own copy of the guard and gets the text with the installation. The record lies only on the computer that asked and is never copied to another one.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the two sentences are gone with the next installation. Nothing is stored. After a revert the beginning of such an answer is kept again. Nothing is stored in a new form.

## Framework generality

Claude and Codex sessions use the same guard and read the same refusal. The answer is dropped from the record after it has come back, whichever agent program gave it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one planned case of 123 fails. With it all 1012 cases of the 88 named files pass; two more cases are switched off on the main version itself, because they open a real browser window and run only when that is asked for.
- Without the change exactly the five planned cases of 18 fail. With it all 1525 cases of the 80 named files pass, none skipped. The cases use invented words; no real report was read.

## 6b. Operator-surface quality

No page for the refusal text changes. No page for the record changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. For the refusal text nothing repeats; each refusal prints it once. For the record no repeat, start or timer is added.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A refused draft hears that it was perhaps only the wording, and what to do: Earlier landed changes: none near. Words searched: perhaps, draft, hears, spending, exception, saves, wording, sentences.
  - A call that must leave no record keeps nothing of its answer either: Earlier landed changes: none near. Words searched: checksum, mark, leave, either, hands, begins, besides, answer.
- **Differs:** The refusal spoke only of answering a check, not of a draft that mentions one. The mark spoke to the program that answers and not to our own record.

## Constitution check

Checked for each change by 31 December 2026 (one check for the refusal text; one check for the record), every run completed; every point is answered in the member's record: One completed check for the refusal text with three points; one changed the text, two are answered in the record, One completed check for the record with three points, each answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A refused draft hears that it was perhaps only the wording, and what to do

- **Harm:** The guard looks at the text of a command. So it can also refuse a command that only saves a draft in which such a check is mentioned, even a draft that is meant to stop there. A case with an invented draft shows it. On 31 December 2026 a command that was meant to save a draft was refused; the record keeps no text of the command, so what it held in full is not known. The refusal says only that the owner has to answer the check. For a draft that is only saved there is no check to answer, and the text does not say what to do with it.
- **Smallest change:** Two sentences at the end of the existing refusal text. No rule, no pattern and no exception is touched.
- **Left out on purpose:** The guard still refuses such a draft. An exception for saved drafts was looked at and not made: from the command that saves a text the guard cannot tell what the text will be used for. The refusal for spending is unchanged.

### Summary of the change

signinProfileGuardHook appends two sentences to the reason of the refusal site-human-presence-check-refused. The pattern, the exception for a pure read, the order of the checks, the exit code and the record refused:presence-check are unchanged.

### Decision-point inventory

Does the text show a way around the refusal? No: it says to leave the draft stopped and to report it, and it names no other tool. Does anything pass now that was refused before? No: only the reason text differs. Is a real check still sent to the owner? Yes, that sentence stands first and is unchanged.

### 1. Over-block

As before: a harmless draft that names such a check is refused. The text now says so openly.

### 2. Under-block

As before. The guard reads the text of a command and is a backstop, as its own comment says.

### 3. Level-of-abstraction fit

Simplest sound route: In the refusal itself, where the agent reads it at the moment it is stopped.

### Framework generality

The guard is the same for Claude and Codex sessions, and both get the longer text.

### 4. Signal and authority

The text gives no permission. A draft that was refused stays stopped until somebody has looked at it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment. The guard decides as before; whoever reviews the report decides about the draft.

### 5. Interactions

The guard for pure reads and the one for spending keep their own texts. No other program reads the words of this refusal; the name before them is unchanged.

### 6. External surfaces

No page changes. The agent reads two more sentences in the refusal site-human-presence-check-refused.

### 7. Multi-machine posture

Each machine runs its own copy of the guard. The updater writes the guard anew with every version, so every machine gets the text with the installation.

### 8. Rollback cost

Reverting the change removes the two sentences with the next installation. Nothing is stored, so nothing has to be cleaned up.

### Conclusion

An agent that is stopped with a harmless draft is told that this can happen and what to do then. The cases prove what the refusal says, not what an agent does with it. Nothing is measured by a number. The case runs the guard with an invented draft: it is refused exactly as before, the record is the same, and the two sentences stand in the refusal.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each refusal prints its text once. Nothing repeats and nothing is kept waiting.

### Evidence pointers

tests/unit/signin-profile-guard.test.ts. Nothing is measured by a number. The case runs the guard with an invented draft: it is refused exactly as before, the record is the same, and the two sentences stand in the refusal.

### Seen before

- **Searched:** the guard, its cases, the three earlier narrow repairs of its text scan, and every place that repeats the refusal text.
- **Reused:** the existing refusal with its name, its reason and its record.
- **Not built:** an exception for saved text, a list of trusted file names, a wider reading of programs, or a new setting.

### Constitution check

The check was run on this record on 31 December 2026, against 113 standards. The run named three points; all are answered here.

- **The guard decides from words.** Right, and it did so before this change. The change adds no stop and removes none: the same commands are refused and the same ones pass. It adds the sentence that was missing for somebody who is stopped by mistake. An exception for saved drafts was looked at and not made, because the command that saves a text does not show what the text will be used for.
- **The false alarm itself stays.** Right. The three earlier repairs made the scan narrower where it could be seen from the command that nothing is done. Here that cannot be seen. The report for review is what shows how often it happens; until now such a stop looked like a step that the owner had to do.
- **The conclusion said more than the test shows.** Right, and changed. The record now says that the agent is told what to do, and that the cases prove what the refusal says, not what an agent does with it.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the changed source and test files on 31 December 2026.
**Verdict:** CODE PASS on 31 December 2026 on head 97f23db76abce4021f72865ee25ae53aa2970380.

1. The only production change appends the two agreed sentences to the existing refusal.
2. The draft stays stopped for review.
3. The test is the same on the head without the repair and on the head with it. It checks the exit code 2, the name of the refusal, the old and the new guidance, and exactly one record of the refusal.
4. The reviewer ran no tests. The wider run of 88 files was a condition before sealing; it is green, see the evidence.

Tier 1. Runtime file: src/core/SigninProfileGuard.ts. Test file: tests/unit/signin-profile-guard.test.ts.

- **Harm removed.** The guard looks at the text of a command. So it can also refuse a command that only saves a draft in which such a check is mentioned, even a draft that is meant to stop there. A case with an invented draft shows it. On 31 December 2026 a command that was meant to save a draft was refused; the record keeps no text of the command, so what it held in full is not known. The refusal says only that the owner has to answer the check. For a draft that is only saved there is no check to answer, and the text does not say what to do with it.
- **Smallest change.** Two sentences at the end of the existing refusal text. No rule, no pattern and no exception is touched.
- **Left out on purpose.** The guard still refuses such a draft. An exception for saved drafts was looked at and not made: from the command that saves a text the guard cannot tell what the text will be used for. The refusal for spending is unchanged.
- **Over-block and under-block.** Nothing new is stopped.
- **Failure.** The refusal and its text come from the same place, so there is no new way to fail. A fault of the guard itself still lets the call pass with one line, as before.
- **Does the server wait?** None. The text is printed at the moment of the refusal.
- **Layer and authority.** The text gives no permission. A draft that was refused stays stopped until somebody has looked at it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine runs its own copy of the guard. The updater writes the guard anew with every version, so every machine gets the text with the installation.
- **External surfaces.** No page changes. The agent reads two more sentences in the refusal site-human-presence-check-refused.
- **Rollback.** Reverting the change removes the two sentences with the next installation. Nothing is stored, so nothing has to be cleaned up.
- LIVE: on with the installation

### Seen before

- **Searched:** the guard, its cases, the three earlier narrow repairs of its text scan, and every place that repeats the refusal text.
- **Reused:** the existing refusal with its name, its reason and its record.
- **Not built:** an exception for saved text, a list of trusted file names, a wider reading of programs, or a new setting.

### Constitution check

The check was run on this record on 31 December 2026, against 113 standards. The run named three points; all are answered here.

- **The guard decides from words.** Right, and it did so before this change. The change adds no stop and removes none: the same commands are refused and the same ones pass. It adds the sentence that was missing for somebody who is stopped by mistake. An exception for saved drafts was looked at and not made, because the command that saves a text does not show what the text will be used for.
- **The false alarm itself stays.** Right. The three earlier repairs made the scan narrower where it could be seen from the command that nothing is done. Here that cannot be seen. The report for review is what shows how often it happens; until now such a stop looked like a step that the owner had to do.
- **The conclusion said more than the test shows.** Right, and changed. The record now says that the agent is told what to do, and that the cases prove what the refusal says, not what an agent does with it.

### Framework generality

The guard is the same for Claude and Codex sessions, and both get the longer text.

## Member: A call that must leave no record keeps nothing of its answer either

- **Harm:** an answer about a feedback report begins with a summary of it. The local record of decisions keeps the first 300 characters of an answer that nobody has named, for 14 days, also when the owner has taken the report back in the meantime. No such record of a report exists; this was found by reading the code before the sorting of reports with a yes begins.
- **Smallest change:** one condition in the one place where an answer is handed to that record. A call with the mark "leave no record" hands over nothing of its answer.
- **Left out on purpose:** all calls without the mark: they keep the beginning, and where it is switched on the whole answer, as before. What the record holds of a marked call besides the answer also stays.

### Summary of the change

IntelligenceRouter.settleDecision calls recordSettlement without callerRef, rawResponseHead and fullResponse when the call carries leaveNoRecord. The check stands after the classification, so the class of a decision is still noted, and before both places that take text out of the answer. The caller gets its answer unchanged.

### Decision-point inventory

None is added. No model decides anything new.

### 1. Over-block

The readiness review sets the mark too, and its answers hold only numbers and fixed words. They are no longer kept either, which is stricter than needed.

### 2. Under-block

The mark must be set by the caller. A call that reads a report without setting it would be recorded as before; today all three calls that read reports set it. What a caller itself hands over as context still passes; the calls that read reports hand over only numbers and a checksum. The record keeps a checksum of the packet, from which no word can be read.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that hands an answer to the record. In the callers the same rule would have to be repeated each time.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The answer is dropped from the record after it has come back, whichever program gave it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The switch that lets some checks keep their whole input and answer is unchanged; the mark wins over it. The cost and the number of calls are counted as before.

### 6. External surfaces

The local record of decisions, which no person sees on a screen.

### 7. Multi-machine posture

The record lies only on the machine that asked and is never copied to another one. For a team nothing changes: nobody may read more than before.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

The local record of decisions holds no word of an answer that must leave no record, and every other call is recorded as before. Without the change exactly the five new cases of the 18 in the test file fail: each finds an invented word of the answer in the stored file. With the change all 18 pass.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No repeat, start or timer is added.

### Evidence pointers

tests/unit/leave-no-record.test.ts. Without the change exactly the five new cases of the 18 in the test file fail: each finds an invented word of the answer in the stored file. With the change all 18 pass.

### Seen before

- **Searched:** every writer of the record of decisions, every caller that sets the mark, and everything that is made from an answer after it arrives.
- **Found:** the earlier change that brought the mark covers the files of the programs that answer. The names of groups, the stored summaries and the notes about errors hold no word of such a report. The record of decisions was the one place left. It is kept out of backups, of Git and of the served view.
- **Differs:** the mark spoke to the program that answers and not to our own record.

### Constitution check

One run on 31 December 2026, completed on this record against 113 standards, three possible points. Each is answered here.

- **The protection depends on a caller that sets the mark.** True, and named under what the change does not catch. All three calls that read reports set it today, and each has its case. The change removes one way in which a caller that did set the mark was not protected.
- **The readiness review loses its answers too, which hold only numbers and fixed words.** Its decisions are kept where they are used, with the group they belong to and the reasons as fixed words. Only the second copy in the general record goes. The class, the model, the time and the checksum of the packet stay.
- **The evidence rests on cases with invented words.** One of them goes through the real sorting, the real router and the real recorder, and reads the real file. A real report was not used, on purpose: none has been read yet, and none should be for a test. The installed version is looked at before the sorting begins.

**Simplest route.** One condition at the single place that hands an answer to the record. A list of decision points whose answers are not kept exists for three others; a fourth and fifth name there would protect these two and forget the next.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code, no change asked

- The mark survives until the place where the decision is recorded. The marked way records the class once and hands over neither the beginning, nor the whole answer, nor a reference read out of it, also when the naming of the answer fails. The caller still receives the result.
- The limit is the reviewer's: what a caller itself puts into the record as context still passes through. The change stops the capture of the answer, not everything a caller may write.
- The reviewer read the five cases and their controls and ran nothing. The runs stand below as evidence of their own. The sorting of reports stays off until the installed version has been looked at.

Tier 1. Runtime file: src/core/IntelligenceRouter.ts. Test file: tests/unit/leave-no-record.test.ts.

- **Harm removed.** An answer about a feedback report begins with a summary of it. The local record of decisions keeps the first 300 characters of an answer that nobody has named, for 14 days, also when the owner has taken the report back in the meantime. No such record of a report exists; this was found by reading the code before the sorting of reports with a yes begins.
- **Smallest change.** One condition in the one place where an answer is handed to that record. A call with the mark "leave no record" hands over nothing of its answer.
- **Left out on purpose.** All calls without the mark: they keep the beginning, and where it is switched on the whole answer, as before. What the record holds of a marked call besides the answer also stays.
- **Over-block and under-block.** A later look at the quality of such an answer cannot use its words. For reports that can be taken back this is intended.
- **Failure.** A failed call notes the kind of error, as before, and never held an answer.
- **Does the server wait?** No. One comparison after an answer.
- **Layer and authority.** No authority changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record lies only on the machine that asked and is never copied to another one. For a team nothing changes: nobody may read more than before.
- **External surfaces.** The local record of decisions, which no person sees on a screen.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation

### Seen before

- **Searched:** every writer of the record of decisions, every caller that sets the mark, and everything that is made from an answer after it arrives.
- **Found:** the earlier change that brought the mark covers the files of the programs that answer. The names of groups, the stored summaries and the notes about errors hold no word of such a report. The record of decisions was the one place left. It is kept out of backups, of Git and of the served view.
- **Differs:** the mark spoke to the program that answers and not to our own record.

### Constitution check

One run on 31 December 2026, completed on this record against 113 standards, three possible points. Each is answered here.

- **The protection depends on a caller that sets the mark.** True, and named under what the change does not catch. All three calls that read reports set it today, and each has its case. The change removes one way in which a caller that did set the mark was not protected.
- **The readiness review loses its answers too, which hold only numbers and fixed words.** Its decisions are kept where they are used, with the group they belong to and the reasons as fixed words. Only the second copy in the general record goes. The class, the model, the time and the checksum of the packet stay.
- **The evidence rests on cases with invented words.** One of them goes through the real sorting, the real router and the real recorder, and reads the real file. A real report was not used, on purpose: none has been read yet, and none should be for a test. The installed version is looked at before the sorting begins.

**Simplest route.** One condition at the single place that hands an answer to the record. A list of decision points whose answers are not kept exists for three others; a fourth and fifth name there would protect these two and forget the next.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The answer is dropped from the record after it has come back, whichever program gave it.
