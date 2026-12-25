# Side-Effects Review — Group: context that returns, a list that does not stall, and advice that helps

**Version / slug:** `group-context-listing-and-honest-advice`

**Change class:** correction — corrects: observed: of 50 shortenings of the context of Codex sessions recorded on one machine by 24 December 2026 none was confirmed as restored; on 24 December 2026 the server stood still for 3.0 and 4.0 seconds while it made the list of all documents; and on the same day the newest Mac app on a Mac without Touch ID asked for an update that does not help — surface: the text a Codex session gets after it has shortened its context, the list of all documents, and the decision panel of a document inside the Mac app

1. **Harm, one per member:** (1) By 24 December 2026 one machine had recorded 50 shortenings of the context of Codex sessions and not one confirmed as restored, because the text was sent only with a message from a chat; after 30 shortenings the first message came from another agent 29 times. (2) On 24 December 2026 two listings of all documents held the server for 3.0 and 4.0 seconds. (3) On a Mac without Touch ID the newest Mac app, 153, tells the owner to update the app when a document asks for a decision, and no update helps; seen on 24 December 2026, one case, no count exists.
2. **Smallest change:** the hook that already runs asks for the text on every prompt of a Codex session; one listing asks once for each conversation and forgets the answers when it ends; and an app that cannot confirm its owner gets a sentence of its own.
3. **Left out:** the conversation's history and briefing on messages of other agents; the list of one conversation and the opening of one document; deciding from the Mac app itself. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only the live session of that conversation gets the text | group-context-listing-and-honest-advice.md | upgrades/side-effects/context-listing-and-honest-advice.eli16.md |
| Who sees which document does not change | group-context-listing-and-honest-advice.md | upgrades/side-effects/context-listing-and-honest-advice.eli16.md |
| Who may decide does not change | group-context-listing-and-honest-advice.md | upgrades/side-effects/context-listing-and-honest-advice.eli16.md |

The three members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three small repairs without a shared file; one test run serves them. Each can be undone alone.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. A hook of Codex sessions, the list of documents and one sentence of the document page are three separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** a Codex session that was not started for a conversation still gets no text; there is nothing to restore.
3. **Level of abstraction:** the hook, the listing and the sentence are changed where they already are; nothing is added beside them.
4. **Signal vs authority:** no new authority. The server gives the text only to the live session of that same conversation; the rules for reading a document and for deciding are called as before. See docs/signal-vs-authority.md.
5. **Interactions:** up to 10 older shortenings that are still open will be recorded as not restored after the update, because now any message settles them. An answer of "unknown" stays "unknown" for one listing.
6. **External surfaces:** one sentence in the decision panel inside the Mac app. No route or setting changes.
7. **Multi-machine posture:** machine-local by design: the hook asks the server of its own machine, each machine lists the documents it holds, and whether a device can confirm its owner is a matter of that device.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Framework generality

The first member concerns codex-cli only: the same hook also runs for claude-code sessions, which get their context back in another way and are not asked, as before. gemini-cli is not touched. The other two have no branch on a framework.

## Migration

The hook is a built-in one that every update writes anew, so agents that exist already get it with the update.

## Self-action

unbounded-self-action: no controller, timer or job is added. The text goes out once for each shortening, with one repeat at most.

## Tests

- Context: without the repair exactly three of 56 cases fail; with it three runs of 181, 283 and 247 cases pass, none skipped.
- List: without the repair the changed test fails, 15 questions where 2 are expected; with it 1270 unit, 162 integration and 26 end-to-end cases pass, none skipped.
- Decision panel: without the repair exactly one of 40 cases fails; with it all 501 cases of 17 files pass, none skipped.

## 6b. Operator-surface quality

The decision panel has no button in this state, because the device cannot confirm its owner; its one line names the next step. No raw values are shown. Nothing on it is destructive.

## 6c. Delight the user

Before, the owner read a question, was told to update an app that was already the newest, and had nowhere to go. Now the line under the question says what kind of device can take the answer.

1. Clear visual hierarchy: who asks, the question, then the one line that says what to do; unchanged in place and size.
2. One obvious next action: open the document on a device that is set up to approve.
3. Calm spacing and type: nothing is added to the panel, one sentence replaces another. In a narrower window it wraps like every other line.
4. No internal ids or raw formatting: plain words, no names of abilities or versions.
5. Polish matched across surfaces: the same sentence on a Mac and on a phone, true on both.

The pictures show the page as the Mac app shows it, 1000 by 640, twice the pixels, with an invented document and with exactly the abilities the Mac app 153 names without Touch ID.

- Before: docs/verification/document-decision-on-a-mac/decide-before.png
- After: docs/verification/document-decision-on-a-mac/decide-after.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added; one text for each shortening, with one repeat at most, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #4490 and #4494 made two smaller lists of documents ask less. The text after a shortening was built for messages from a chat only. The advice to update was meant for an older app.
- **Differs:** the list of all documents was not part of the earlier changes; the other two are the cases that had been overlooked.

## Constitution check

Checked once for each change on 24 December 2026. Every possible finding is answered in the member's record: for the list of documents, a conversation that is shared during a listing (the listing runs without a pause, and the next one asks again); for the decision panel, a line length the record had described like a rule.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. It looks at both pictures again in this commit, docs/verification/document-decision-on-a-mac/decide-before.png and docs/verification/document-decision-on-a-mac/decide-after.png. Its verdict on the combined commit is given with the hand-in.

## Member: A Codex session gets its context back with the first message

### Three questions

1. **Harm removed, and how often:** 50 shortenings recorded, 0 confirmed restored. The recovery text was sent only with a prompt that names a conversation. In one transcript 301 of 306 prompts were agent messages, which name none. A second count by the reviewer over the 900 newest Codex transcripts since 8 December 2026: after 30 shortenings the first message was an agent message 29 times.
2. **Smallest change:** the hook that already runs on every prompt asks for the recovery text on every prompt of a Codex session, for the conversation the session is bound to, and sends nothing else on prompts that name no conversation.
3. **Left out on purpose:** sending the conversation's history and briefing on agent messages as well. Not needed for the recovery, and it would cost tokens on every message.

### What is known and what is inferred

- Known: the hook ran on 301 of 301 agent messages in the transcript and left early on each one.
- Known: the server gives the text once for each shortening, with one repeat if it did not arrive.
- Expected after the installation: up to 10 older shortenings that are still open will be recorded as not restored, because now any prompt settles them.

### What changes

- `src/core/PostUpdateMigrator.ts`, the hook `telegram-topic-context.sh`: a Codex prompt that names no conversation uses the one the session was started for, asks for the recovery text and then ends.
- `src/monitoring/contextLayers/codexSeed.ts`: every prompt after a shortening counts as the first or second one, not only those that name a conversation.
- `src/monitoring/compactionCanary.ts`: the check waits for the next prompt of any kind.
- `src/monitoring/CodexRolloutParser.ts`: the field `topic` is gone; nothing reads it any more.
- Two unit test files follow; one new case sends an agent message.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A Codex session that was not started for a conversation still gets no recovery text; there is no conversation to restore.

### 3. Level-of-abstraction fit

In the hook that already carries the text. The server still decides whether it is due.

### 4. Signal vs authority compliance

No new authority. The server gives the text only to the live Codex session of that same conversation, as before.

### 4b. Judgment-point check

No judgment: the first or second prompt after a recorded shortening.

### 5. Interactions

The hook also runs for Claude Code sessions; they are not asked, as before. A shortening is counted once, so a message that names the conversation and arrives second does not bring the text twice.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

An agent that runs on Codex keeps the thread of the conversation after a long piece of work.

### Self-action
unbounded-self-action: no loop or timer; one text for each shortening, with one repeat at most.

### Simplest robust route
simplestRobustRoute: this is it: the hook, the route and the text exist; only the condition was too narrow.

### 7. Multi-machine posture
machine-local BY DESIGN: the hook asks the server on its own machine, where the session runs.

### Team posture
The text is that of the conversation the session was started for. The server checks that this session belongs to it before it answers.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the specification of the recovery after a shortening, the history of the four files, the transcripts since 8 December and the open work on Codex
- **Found:** the recovery was built for prompts that name a conversation; the specification gives no reason for the limit
- **Differs:** nobody had counted how often the first message after a shortening names one.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Read on 2026-12-24: the code passes; the package is asked for.

## Member: The list of documents asks once per conversation

### Three questions

1. **Harm removed, and how often:** two listings on 24 December 2026 (15:57Z and 20:06Z) held the server's only thread for 3.0 s and 4.0 s; the server's own record of standstills names them. While it stands still, nothing else is answered.
2. **Smallest change:** during one listing the answer to "who can read this conversation" is kept for each conversation, and forgotten when the listing ends.
3. **Left out on purpose:** opening one document, and the list of one conversation: they ask only a few times.

### What is known and what is inferred

- Known: the list asked about five times for each document, and each question reads files.
- Known: the two standstills carry the name of this request.
- Not measured: how long the list takes after the change. The number of questions is tested; the time is to be read once after the installation.

### What changes

- `src/documents/service.ts`: the list of all documents works with a view of the team that remembers each answer for the length of that one listing. The rules that decide who sees what are not touched.
- `tests/unit/documents-list-skips-other-conversations.test.ts`: the list asks once per conversation, and a conversation that was shared between two listings is seen as shared in the second.

### 1. Over-block

None. The same rules give the same answers.

### 2. Under-block

None. The listing runs without a pause, so an answer cannot become old within it.

### 3. Level-of-abstraction fit

In the one function that goes through all documents.

### 4. Signal vs authority compliance

No new authority. The access rules are called as before, with the same answers.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

An answer of "unknown" stays "unknown" for that listing, so such a document shows no title, as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The documents page opens faster, and nothing else has to wait for it.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: this is it: the repeated question is no longer asked.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine; each one lists what it holds.

### Team posture
Who sees which document is decided by the same rules on the same answers. Nothing is kept after the listing.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of the file, its tests and the records of standstills of today
- **Found:** #4490 and #4494, which made the list of one conversation and the list of waiting decisions ask less
- **Differs:** the list of all documents was not part of them.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Read on 2026-12-24: the code passes; the package is asked for.

## Member: A document names a device that can decide

Tier 1. Runtime files: dashboard/docs/doc-page-model.js (which state it is) and dashboard/docs/doc-page.js (the sentence). One sentence each in docs/specs/document-decisions.md and its overview. Test file: tests/unit/documents-page-model.test.ts.

- **Harm removed.** On a Mac without Touch ID the newest Mac app shows a document that asks for a decision with the sentence "Update the Instar app to decide here." No update helps, so the owner is sent the wrong way and the decision stays open. The Apple app session saw it on 24 December 2026 in version 153. One case is seen, no count exists; it is a fault that can be shown on every such Mac.
- **Smallest change.** An app that says what it can do, and does not name deciding, gets a sentence of its own: open this document on a device set up to approve decisions.
- **Left out on purpose.** Deciding from the Mac app through the phone, as a browser on a computer can. That needs a new app version and is planned by the Apple app session for 155.
- **Which app gets which sentence.** No word from the app: update, as before. A list with deciding: the buttons, as before. A list without deciding: another device. The Apple app session confirmed that 153 sends reply, resolve, reopen and edit without Touch ID, and leaves out only deciding.
- **The first moment.** Until the app has spoken, the page shows the update sentence for an instant, as it does today, and draws the panel again when the word comes.
- **An iPhone** names deciding since build 94 and shows its buttons, as before. In 148 two kinds leave it out: a team member, who sees no such line at all because only the owner is asked, and a phone paired without a device id. For that one the sentence must not say phone, and it does not. Whether builds older than 94 are still in use is not known; they get the new sentence too, which is true for them, though an update would help there as well.
- **Who may decide** is untouched. The page has never decided anything, and nothing is sent.
- **Not claimed.** The owner wants approving, selecting and full screen to work on the same document. On such a Mac this gives the right direction, not the button; the button comes with the app.
- **Multi-machine posture.** Nothing is stored and no machine is asked. machine-local-justification: hardware-bound-resource, whether a device can confirm its owner is a matter of that device.
- **External surfaces.** The decision panel of a document inside the Mac app.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the specification of document decisions, the page, its model and tests, and what the released app sends.
- **Found:** the specification has the update sentence only for an app that says nothing about itself, an older one. The page gave the same sentence to every app that cannot decide.
- **Differs:** the two cases are told apart now. The older app keeps its sentence.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors.** Answered by a correction of this record. No limit on the length of a line exists in the code, and none was meant; the record had described what the picture shows as if it were a rule. The sentence wraps like every other line of the page.

### Framework generality

The change is framework-agnostic: it is a web page, with no branch on claude-code, codex-cli or gemini-cli.

- **Harm:** on a Mac without Touch ID the newest Mac app shows a document that asks for a decision with the sentence "Update the Instar app to decide here." No update helps, so the owner is sent the wrong way and the decision stays open. The Apple app session saw it on 24 December 2026 in version 153. One case is seen, no count exists; it is a fault that can be shown on every such Mac.
- **Smallest change:** an app that says what it can do, and does not name deciding, gets a sentence of its own: open this document on a device set up to approve decisions.
- **Left out on purpose:** deciding from the Mac app through the phone, as a browser on a computer can. That needs a new app version and is planned by the Apple app session for 155.

### Summary of the change

The decision panel tells an app that is too old from an app that cannot confirm its owner, and gives the second one a sentence that helps. Tier 1, two page files.

### Decision-point inventory

None. The panel shows a sentence; who may decide is checked elsewhere and is unchanged.

### 1. Over-block

Not applicable. Nothing is blocked that was open before.

### 2. Under-block

Not applicable.

### 3. Level-of-abstraction fit

Simplest sound route: the app already tells the page what it can do, and one sentence is all that is missing.

### Framework generality

The change is framework-agnostic: it is a web page, with no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

Signal only, without authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The buttons in an iPhone, the buttons in a browser on a computer and the sentence for an old app are separate states and unchanged.

### 6. External surfaces

The decision panel of a document inside the Mac app: one sentence differs.

### 6b. Operator-surface quality

The panel has no button in this state, because the device cannot confirm its owner; its one line names the next step. No raw values are shown. Nothing on it is destructive.

### 6c. Delight the user

Before, the owner read a question, was told to update an app that was already the newest, and had nowhere to go. Now the line under the question says what kind of device can take the answer.

1. Clear visual hierarchy: who asks, the question, then the one line that says what to do; unchanged in place and size.
2. One obvious next action: open the document on a device that is set up to approve.
3. Calm spacing and type: nothing is added to the panel, one sentence replaces another. In a narrower window it wraps like every other line.
4. No internal ids or raw formatting: plain words, no names of abilities or versions.
5. Polish matched across surfaces: the same sentence on a Mac and on a phone, true on both.

The pictures show the page as the Mac app shows it, 1000 by 640, twice the pixels, with an invented document and with exactly the abilities the Mac app 153 names without Touch ID.

- Before: docs/verification/document-decision-on-a-mac/decide-before.png
- After: docs/verification/document-decision-on-a-mac/decide-after.png

### 7. Multi-machine posture

Nothing is stored and no machine is asked. machine-local-justification: hardware-bound-resource, whether a device can confirm its owner is a matter of that device.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The sentence under the question names a step that works.

### Class-Closure Declaration

`misleading-instruction`: closure n/a. One sentence for one state that had none of its own; no loop, timer or retry.

### Evidence pointers

tests/unit/documents-page-model.test.ts

### Seen before

- **Searched:** the specification of document decisions, the page, its model and tests, and what the released app sends.
- **Found:** the specification has the update sentence only for an app that says nothing about itself, an older one. The page gave the same sentence to every app that cannot decide.
- **Differs:** the two cases are told apart now. The older app keeps its sentence.

### Constitution check

One run, completed, one possible finding.

- **Judgment Within Floors.** Answered by a correction of this record. No limit on the length of a line exists in the code, and none was meant; the record had described what the picture shows as if it were a rule. The sentence wraps like every other line of the page.

### Second-pass review

**Reviewer:** Ladder Operations, not the author (messages cb3ef4ff and 3b63c0c5, code of head a18a6b31 and both pictures, 24 December 2026).

Verdict: PASS. One change. The unchanged cases for an app that says nothing and for an app that can decide stay as they were. The reviewer asked whether an iPhone can leave out deciding too; it can, so the sentence was changed to name no phone, and was read again.

Pictures, both looked at in 1000 by 640: decide-before.png shows "Update the Instar app to decide here."; decide-after.png shows "Open this document on a device set up to approve decisions."
