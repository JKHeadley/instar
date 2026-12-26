# Side-Effects Review — Group: one failed read no longer pauses the feedback fixer for good, and a written answer decides a question

**Version / slug:** `group-feedback-fixer-and-written-answers`

**Change class:** correction — corrects: observed: on 26 December 2026 the code still kept one failed read of the GitHub sign-in or account list as a lasting reason to pause, so later good reads never freed the feedback fixer; found by a check of older owner requests, 26 December 2026: an owner answered a card in the conversation, and nothing started, because the instructions told the agent that only a tap counts — surface: the feedback fixer and its status line on the dashboard and the instructions every agent gets about cards and about documents that ask for a decision

1. **Harm, one per member:** (1) The feedback fixer pauses when the agent could approve its own fixes. One failed read of the GitHub sign-in or the account list was stored like a finding, so the fixer stayed paused also after later good reads. (2) An owner answered a question of the agent in the conversation. The instructions said that only a tap counts, so the work did not start, or the owner was asked the same thing twice.
2. **Smallest change:** (1) When a check has read the sign-in and the account list, the two stored reasons "could not be read" no longer count. A failed or incomplete read always pauses. (2) The sentences about cards and documents change, for new agents and by the update. No check on the server changes.
3. **Left out:** (1) Who may approve, how an acceptance is given and withdrawn, the daily limit, and every other pause. (2) Every check on the server. Spending, credentials, pairing and more trust keep their approval control. A new version of a project page still needs its tap.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A complete GitHub check clears the pause that an earlier failed read had caused | group-feedback-fixer-and-written-answers.md | upgrades/side-effects/feedback-fixer-and-written-answers.eli16.md |
| The instructions of every agent say that the written answer of the owner decides the question that was asked | group-feedback-fixer-and-written-answers.md | upgrades/side-effects/feedback-fixer-and-written-answers.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing: a pause that never ended, and an instruction that asked for a second yes. They are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An account list that is empty or lacks the account in use now pauses the fixer; before, it passed.
2. **Under-block:** An account that was in use only while the read failed is seen by no check. The names in the vault and the accounts in browser profiles still count for good after a failed read. An agent can take a sentence for an answer that was not meant as one. It names the message it relies on, so the owner sees it at once.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The pages and the list for the owner read the same status of the fixer as before. A tap on the phone works as before, and the agent still checks the record of a document before it relies on a tap.
6. **External surfaces:** one sentence about the feedback fixer on two dashboard pages; the instructions about cards and about documents with a question.
7. **Multi-machine posture:** as in the members' records: each machine checks its own GitHub sign-in, and corrects its own instruction files with its own update.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The feedback fixer and the instructions about cards are the same for claude-code, codex-cli and gemini-cli. The update corrects CLAUDE.md, AGENTS.md and GEMINI.md where they exist.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Feedback fixer: without the change exactly the twelve planned cases fail (275 of 287 cases of the changed test files pass). With it, joined with main of 26 December, 1413 unit, 22 integration and 32 end-to-end cases pass, none skipped.
- Written answers: without the change exactly the four planned cases fail (19 of 23 cases of the two test files pass). With it, joined with main of 26 December, 1777 unit, 40 integration and 9 end-to-end cases pass, none skipped. No case proves how a model follows the new sentences.

## 6b. Operator-surface quality

No button is added or moved. The line of the feedback fixer says why it rests. No account and no internal word is shown, and at 390 pixels nothing runs off the side.

## 6c. Delight the user

The owner is asked less often for something that is already decided, and the page says why the fixer rests.

The pictures show made-up answers in Chrome on 26 December 2026, no live dashboard and no physical phone.

The line of the feedback fixer when a check could not read, phone:

Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-390.png
After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-390.png

The line of the feedback fixer when a check could not read, computer:

Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-1280.png
After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-1280.png

The line of the feedback fixer when it is ready with a limit of zero, phone:

Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-390.png
After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-390.png

The line of the feedback fixer when it is ready with a limit of zero, computer:

Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-1280.png
After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. A question that has its answer is closed, so fewer stay open.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the feedback fixer, four possible points, all answered in the record, one run for the written answers, four possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the pages), each one opened:** upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-390.png, upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-390.png, upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-1280.png, upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-1280.png, upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-390.png, upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-390.png, upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-1280.png, upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-1280.png. The words are as the record says, and nothing is cut at the side; the pictures of the feedback line show a section of the page.

## Agent proposes, operator approves

The agent still cannot approve a card or write the record of a document. The written answer of the owner decides only the question that was asked, and only as their own message. Spending, credentials, pairing and more trust keep their approval control, and every check on the server stays.

## Member: One failed read no longer pauses the feedback fixer for good

- **Harm:** the feedback fixer pauses when the agent could approve its own fixes. To know that, it reads which GitHub account the agent uses. When such a read failed once, the failure was stored like a finding and counted for good. An acceptance the owner had given never fitted again, and no later good read helped. Seen in the code and tried on 26 December 2026.
- **Smallest change:** when a check has read the sign-in and the account list, the two stored reasons "could not be read" for them no longer count. The stored record stays whole. All other reasons count as before, also after their evidence is gone, and an acceptance must still name exactly the reasons that count.
- **Left out on purpose:** who may approve, how an acceptance is given and withdrawn, the daily limit, and every other pause. No question to the owner is added. Two other sources that can be unreadable, the names in the vault and the list of accounts in browser profiles, still count for good.

### Summary of the change

refreshAvailability in FeedbackExecutorService.ts leaves the two reasons out of the comparison after a complete read. approverIndependence in reviewGate.ts decides what a complete list is. executorStateSentence in feedback-triage.js gives both pages the same sentence.

### Decision-point inventory

Two: is this list a complete read, and does a stored reason still count? Both follow from the facts of the current check.

### 1. Over-block

An account list that is empty or lacks the account in use now pauses the fixer. Before, it passed.

### 2. Under-block

If the approver’s account was in use only while the read failed, no check ever saw it. The next good read looks at the accounts held then.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that every start and every page asks.

### Framework generality

The same for every engine: the check asks GitHub and the agent’s own lists, never a model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The pages and the list for the owner read the same status as before. An owner is still asked only for a real finding.

### 6. External surfaces

One sentence in the settings part of the feedback section, on both dashboard pages. No route, button or stored form changes.

### 6b. Operator-surface quality

No control is added or moved, and nothing new is asked. The line stands where it stood. It names no account and no internal word. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The line says why the worker rests, and when that ends.

1. Clear visual hierarchy: unchanged, one line under "Fix worker".
2. One obvious next action: none is needed, and the line does not ask for one.
3. Calm spacing and type: the style of the line as it was.
4. No internal ids or raw formatting: plain words.
5. Polish matched across surfaces: the older feedback page and this one take the sentence from the same place.

The pictures show both versions with a made-up answer, at 390 and 1280 pixels wide in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone.

A check that could not read. Phone

- Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-390.png

![Before: A check that could not read. Phone](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-390.png)

- After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-390.png

![After: A check that could not read. Phone](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-390.png)

A check that could not read. Computer

- Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-1280.png

![Before: A check that could not read. Computer](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-unread-1280.png)

- After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-1280.png

![After: A check that could not read. Computer](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-unread-1280.png)

Ready, with a limit of zero. Phone

- Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-390.png

![Before: Ready, with a limit of zero. Phone](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-390.png)

- After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-390.png

![After: Ready, with a limit of zero. Phone](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-390.png)

Ready, with a limit of zero. Computer

- Before: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-1280.png

![Before: Ready, with a limit of zero. Computer](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/before-zero-1280.png)

- After: upgrades/side-effects/shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-1280.png

![After: Ready, with a limit of zero. Computer](shots/one-failed-read-no-longer-pauses-the-feedback-fixer-for-good/after-zero-1280.png)

### 7. Multi-machine posture

The machine that runs the fixer checks its own GitHub sign-in. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. The stored record was never shortened, so the older code finds everything.

### Conclusion

A failed read of the GitHub sign-in or account list pauses the fixer while it fails, and is no longer a reason after a complete read. Every other reason to pause stays as it was. After the installation the status of the fixer is read once after its next check: a pause that rested only on an old failed read is gone. Nothing is switched for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added.

### Evidence pointers

tests/unit/feedback-factory/execute-service.test.ts, tests/unit/feedback-factory/execute-units.test.ts, tests/unit/feedback-triage-ui.test.ts, tests/unit/console-development.test.ts. After the installation the status of the fixer is read once after its next check: a pause that rested only on an old failed read is gone. Nothing is switched for it.

### Seen before

- **Searched:** every place that writes or compares the reasons, every reader of the status on the pages and in the list for the owner, the earlier change that keeps a stale pause out of that list, open pull requests and waiting changes.
- **Found:** a list of accounts that was empty, or that did not hold the account in use, passed as a good read. It now counts as unreadable, also at the first check.
- **Found:** an acceptance that named a failed read could have let the fixer run while the read fails. A failed read now always refuses.
- **Limit:** an acceptance given for a set with a failed read in it no longer fits after a good read, and has to be given again.
- **Differs:** nothing found.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Claims Carry Their Evidence and Its Limits.** Right. The conclusion promised more than the change does. It now names the two reads it is about and says that every other reason to pause stays.
- **Verify the State, Not Its Symbol.** Right as a limit, and named in the record. A failed read of the names in the vault or of the accounts in browser profiles still counts for good. Nobody has seen those two hold the fixer back, so this change leaves them alone.
- **Every Authorization Is a Candidate Standing Grant.** An acceptance that fits the remaining reasons works again without a new question; that is the aim here. Only one that itself names a failed read has to be given again. It was given for a state in which nobody could know what the agent held, so it does not say yes to what a good read shows.
- **The agent never administers its own safeguards.** Which machine is asked does not change here. The check stays on the machine that runs the fixer, and what it once found there still counts. This change makes that check stricter: an incomplete list no longer passes.

### Second-pass review

**Reviewer:** echo-no-security-stalls for the code, echo-identity-and-security-levels for the rule and the words; none of them the author
**Verdict:** PASS on the code and on the rule

- Read on 26 December 2026, on head 2e9a9f1c, the whole difference. The record is still stored in full. Only the two failed reads stop counting, and only while both reads succeed now. Every other reason counts for good. When the owner is asked, and what is shown in the list for the owner, is unchanged.
- An acceptance that names a failed read no longer lets the fixer run. The reviewer called that right.
- Asked for before the code: an empty or incomplete list counts as unreadable at the first check, and a failed read refuses whatever was accepted. Both are in, each with its case.
- Rule: a failed read is refused also where an acceptance names it. The sentence on when the fixer resumes is the wording of the second reader, who read the same head.
- Confirmed on the final head 26c7ff9d on the same day: one test case was corrected after its first run, because the made-up value did not reach the code. The source is unchanged.
- **Pictures reviewed (Ladder Operations):** before-unread-390.png, after-unread-390.png, before-unread-1280.png, after-unread-1280.png, before-zero-390.png, after-zero-390.png, before-zero-1280.png and after-zero-1280.png. All eight were opened by the reviewer. Nothing overlaps or is cut at the side; the card grows by one line and the card under it moves down. The pictures are a section of the page, so text at the upper edge is cut by the frame.

Tier 1. Runtime file: src/feedback-factory/execute/FeedbackExecutorService.ts, src/feedback-factory/execute/reviewGate.ts, dashboard/feedback-triage.js and dashboard/console/development-model.js. Test file: tests/unit/feedback-factory/execute-service.test.ts, tests/unit/feedback-factory/execute-units.test.ts, tests/unit/feedback-triage-ui.test.ts, tests/unit/console-development.test.ts.

- **Harm removed.** The feedback fixer pauses when the agent could approve its own fixes. To know that, it reads which GitHub account the agent uses. When such a read failed once, the failure was stored like a finding and counted for good. An acceptance the owner had given never fitted again, and no later good read helped. Seen in the code and tried on 26 December 2026.
- **Smallest change.** When a check has read the sign-in and the account list, the two stored reasons "could not be read" for them no longer count. The stored record stays whole. All other reasons count as before, also after their evidence is gone, and an acceptance must still name exactly the reasons that count.
- **Left out on purpose.** Who may approve, how an acceptance is given and withdrawn, the daily limit, and every other pause. No question to the owner is added. Two other sources that can be unreadable, the names in the vault and the list of accounts in browser profiles, still count for good.
- **Over-block and under-block.** Over-block and under-block: one pause ends that should have ended, and one kind of false calm ends.
- **Failure.** If the sign-in or the list cannot be read, the fixer stays paused and the page says so.
- **Does the server wait?** No wait is added. The check runs as often as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the fixer checks its own GitHub sign-in. Nothing is sent between machines.
- **External surfaces.** One sentence in the settings part of the feedback section, on both dashboard pages. No route, button or stored form changes.
- **Rollback.** Revert the commit. The stored record was never shortened, so the older code finds everything.

### Seen before

- **Searched:** every place that writes or compares the reasons, every reader of the status on the pages and in the list for the owner, the earlier change that keeps a stale pause out of that list, open pull requests and waiting changes.
- **Found:** a list of accounts that was empty, or that did not hold the account in use, passed as a good read. It now counts as unreadable, also at the first check.
- **Found:** an acceptance that named a failed read could have let the fixer run while the read fails. A failed read now always refuses.
- **Limit:** an acceptance given for a set with a failed read in it no longer fits after a good read, and has to be given again.
- **Differs:** nothing found.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named four points; all are answered here.

- **Claims Carry Their Evidence and Its Limits.** Right. The conclusion promised more than the change does. It now names the two reads it is about and says that every other reason to pause stays.
- **Verify the State, Not Its Symbol.** Right as a limit, and named in the record. A failed read of the names in the vault or of the accounts in browser profiles still counts for good. Nobody has seen those two hold the fixer back, so this change leaves them alone.
- **Every Authorization Is a Candidate Standing Grant.** An acceptance that fits the remaining reasons works again without a new question; that is the aim here. Only one that itself names a failed read has to be given again. It was given for a state in which nobody could know what the agent held, so it does not say yes to what a good read shows.
- **The agent never administers its own safeguards.** Which machine is asked does not change here. The check stays on the machine that runs the fixer, and what it once found there still counts. This change makes that check stricter: an incomplete list no longer passes.

### Framework generality

The same for every engine: the check asks GitHub and the agent’s own lists, never a model.

## Member: An answer the owner writes decides a question without a second tap

- **Harm:** an agent asks its owner something with a card or a document. The owner answers in the conversation, in their own words. The instructions of every agent said that this does not count and that only a tap does. So the work the owner had agreed to did not start, or the owner was asked the same thing a second time.
- **Smallest change:** four sentences of the instructions change, and an update replaces the old ones where they still stand word for word. No check on the server changes.
- **Left out on purpose:** every check on the server: an agent still cannot approve a card, only the phone writes the record of a document, and spending, credentials, pairing and more trust keep their approval control. Starting a new version of a project page still needs its tap; that is work of its own.

### Summary of the change

The line about cards and the short line in the list of moments say that the owner's own words decide. CARD_ANSWER_REWRITES holds both pairs, and the existing pass that replaces exact old text applies them. The guide on documents, the specification and its plain page say the same. Tier 1.

### Decision-point inventory

One: when an answer of the owner counts. Before, only a tap; now also their own message to exactly the question asked. The server's checks decide as before what needs a tap.

### 1. Over-block

None: nothing is refused that was allowed before.

### 2. Under-block

An agent can take a sentence for an answer that was not meant as one. It must name the message it relies on, so the owner sees it at once, and everything that spends, signs in, pairs or raises trust is still held by the server until the tap.

### 3. Level-of-abstraction fit

Simplest sound route: the instructions, because the old rule stood only there; the server never refused an agent to act after a written answer.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the update corrects CLAUDE.md, AGENTS.md and GEMINI.md where they exist.

### 4. Signal and authority

Only the owner's own message counts, never words of others or a report that the owner agreed. The agent still cannot write an approval into a card or a document. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The agent judges whether the owner's message answers exactly the question asked. It did that before too, and then asked for a tap. No model call is added.

### 5. Interactions

A tap on the phone works as before, and the guide on that path is unchanged. When a message posted by the phone says that something was approved, the agent still checks the record.

### 6. External surfaces

Two sentences in the instructions of every agent and three places in the guide on documents. No route, setting or page changes.

### 7. Multi-machine posture

Each machine corrects its own instruction files when it is updated, as before. Until then an older machine asks for the tap. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. New agents then get the old sentences; an agent that was already updated keeps the new ones until an update writes others.

### Conclusion

The instructions no longer tell an agent to ask for a tap after a clear answer. Whether agents follow them shows in use. Nothing was measured. How often an owner was asked twice was not counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. A card or question is withdrawn once the answer is there, so fewer stay open.

### Evidence pointers

tests/unit/card-answer-sentences.test.ts, tests/unit/work-board-wiring.test.ts. Nothing was measured. How often an owner was asked twice was not counted.

### Seen before

- **Searched:** every place in the instructions, the guides and the specifications that says what counts as an approval, the routes with which an agent withdraws a card or closes a document's question, the update steps, the tests, and open changes.
- **Found:** the old rule stood in two places of the main instructions and in three of the guide on documents. Changing only the first would have left an agent with both rules.
- **Differs:** the update step already replaces outdated sentences word for word; it gets two more pairs instead of a step of its own.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Why does a new version of a project page still need a tap?** That check is on the server and not in the words changed here. It is an order of its own, already given.
- **Is the effect measured?** Not by this change, and the record says so. The instructions ask the agent to name the message it relies on, so each case can be read in the conversation. The cases prove that the new words reach every agent, new and existing.
- **Does the conclusion promise too much?** It did, and it was changed. It now says what the instructions no longer tell an agent, and that use will show whether agents follow them.
- **Can two machines say different things?** For a short time, while one machine has the update and the other does not. The older one asks for a tap as today. This ends with its own update.

### Second-pass review

**Reviewer:** No Security Stalls, which did not build the change and read the code. Identity and Security Levels read the sentences on money, credentials, pairing and trust. One Decision Card, which ordered the change, closed the words.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The sentences are word for word the same in the instructions for a new agent, in the update step and in the test.
2. Spending, credentials, pairing and more trust keep their approval control, and the sentence names all four.
3. A first wording said that any other action with a tap keeps it. An agent would have read the card's own approval as such an action, and the second tap would have been back. Now the tap is asked for only where the server refuses the action itself, and the card's own approval is named as no such case.
4. A card can refuse to be withdrawn because work on it has begun. A first wording then said to act on the answer, which could have repeated work. Now the agent looks at the state and does only what is still open.
5. Words of anyone else, or a report that the owner agreed, are not an answer.
6. The guide on documents still says that only the phone writes the record, and an answer counts only for the version that was asked about.
7. The update replaces exact old text only; a sentence the agent has edited stays.

Tier 1. Runtime file: src/scaffold/templates.ts, src/core/cardAnswerSentenceText.ts, src/core/PostUpdateMigrator.ts, src/data/awareness/document-decisions.md. Test file: tests/unit/card-answer-sentences.test.ts, tests/unit/work-board-wiring.test.ts.

- **Harm removed.** An agent asks its owner something with a card or a document. The owner answers in the conversation, in their own words. The instructions of every agent said that this does not count and that only a tap does. So the work the owner had agreed to did not start, or the owner was asked the same thing a second time.
- **Smallest change.** Four sentences of the instructions change, and an update replaces the old ones where they still stand word for word. No check on the server changes.
- **Left out on purpose.** Every check on the server: an agent still cannot approve a card, only the phone writes the record of a document, and spending, credentials, pairing and more trust keep their approval control. Starting a new version of a project page still needs its tap; that is work of its own.
- **Over-block and under-block.** None is known. If an agent takes an unclear sentence for no answer, it asks again, as it did before.
- **Failure.** If the server does not let the agent withdraw the card, because work on it has already begun, the agent names the message in the card's chat, looks at the state, and does only what is still open. So nothing is done twice.
- **Does the server wait?** No. No check and no call is added.
- **Layer and authority.** Only the owner's own message counts, never words of others or a report that the owner agreed. The agent still cannot write an approval into a card or a document. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine corrects its own instruction files when it is updated, as before. Until then an older machine asks for the tap. Nothing is sent between machines.
- **External surfaces.** Two sentences in the instructions of every agent and three places in the guide on documents. No route, setting or page changes.
- **Rollback.** Revert the commit. New agents then get the old sentences; an agent that was already updated keeps the new ones until an update writes others.

### Seen before

- **Searched:** every place in the instructions, the guides and the specifications that says what counts as an approval, the routes with which an agent withdraws a card or closes a document's question, the update steps, the tests, and open changes.
- **Found:** the old rule stood in two places of the main instructions and in three of the guide on documents. Changing only the first would have left an agent with both rules.
- **Differs:** the update step already replaces outdated sentences word for word; it gets two more pairs instead of a step of its own.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Why does a new version of a project page still need a tap?** That check is on the server and not in the words changed here. It is an order of its own, already given.
- **Is the effect measured?** Not by this change, and the record says so. The instructions ask the agent to name the message it relies on, so each case can be read in the conversation. The cases prove that the new words reach every agent, new and existing.
- **Does the conclusion promise too much?** It did, and it was changed. It now says what the instructions no longer tell an agent, and that use will show whether agents follow them.
- **Can two machines say different things?** For a short time, while one machine has the update and the other does not. The older one asks for a tap as today. This ends with its own update.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the update corrects CLAUDE.md, AGENTS.md and GEMINI.md where they exist.
