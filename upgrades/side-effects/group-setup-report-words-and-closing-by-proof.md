# Side-Effects Review — Group: backups named at setup, the words of one report on a tap, and requests closed only by proof

**Version / slug:** `group-setup-report-words-and-closing-by-proof`

**Change class:** capability — ladder: not applicable: an owner who asks for it in Telegram or Slack sees the whole text of one report in the private chat with the agent and sends it with one tap or takes it back on a word, no rollout switch, it acts only on the own request and tap, and the two other members are corrections of the summary at setup and of the nightly review

1. **Harm, one per member:** (1) An agent and its backups lie on one disk unless somebody arranges something else, and nobody was told. A person could rely on a backup that would be lost together with the agent. (2) An owner says “send this report with its words”, and the agent has no way to do it. Only a few fixed facts may leave. (3) An owner who uses only Slack says “send this report”, and the agent has to answer that it cannot be sent from here. (4) The nightly review compares each request of the owner with what exists. It read the title of a delivered page and closed the request when the title fitted, although some were only partly done. A closed request leaves the list of open work, so its open part gets lost.
2. **Smallest change:** (1) One sentence in the summary that the installer shows before it asks for the agreement. LIVE: on with the installation. (2) One question in the private chat: the whole text first, then the receiver, the use, the kind and the version, and two buttons. LIVE: on with the installation; it acts only on the own request and tap of the owner. (3) The same question with the same words and the same way out. Only two things are new: the private Slack chat as the place, and what counts there as the press of the owner. LIVE: on with the installation; it acts only on the own request and press. (4) The title of a page and the number of entries on a screen can no longer close a request. One small function says which evidence can, and both places that decide use it. LIVE: on with the installation.
3. **Left out:** (1) The questions, their number and their order, and where backups are kept. (2) A standing yes, a list, a page, a question that the agent starts by its own wish, and the app. Slack comes with the next member. (3) The app, a new way to name the owner, a standing yes, and a question that the agent starts by its own wish. (4) No new check by a model and no new list. A request whose proof is a page closes through the file of checked proofs, which exists.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Setting up a new agent now says that the agent and its backups share a disk | group-setup-report-words-and-closing-by-proof.md | upgrades/side-effects/setup-report-words-and-closing-by-proof.eli16.md |
| An owner can send the words of one report after seeing them, and take them back | group-setup-report-words-and-closing-by-proof.md | upgrades/side-effects/setup-report-words-and-closing-by-proof.eli16.md |
| An owner can send the words of one report from Slack too, after seeing them | group-setup-report-words-and-closing-by-proof.md | upgrades/side-effects/setup-report-words-and-closing-by-proof.eli16.md |
| A request of the owner is no longer closed only because a page with a fitting title exists | group-setup-report-words-and-closing-by-proof.md | upgrades/side-effects/setup-report-words-and-closing-by-proof.eli16.md |

The third member stands on the second, and they change four files one after the other; the first and the fourth share no file. The joined run tests all together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one says at setup where the backups lie, two let an owner send the words of one report after seeing them, from Telegram and from Slack, and one keeps a request open until its proof was opened, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the summary a revert does. For the words of a report a revert does. For Slack a revert does. For the nightly review a revert does.

## Side-effects questions

1. **Over-block:** None for the summary; nothing is refused. Nothing is asked when the owner is not known, when more people than the owner can write to the agent, when sending is off, or when the report holds a recognised credential; each has its own plain sentence. Nothing is asked in Slack until the agent knows which Slack account belongs to the owner; it asks before it notes that down. More requests stay open for a while, until somebody who did not do the work has opened the proof.
2. **Under-block:** A person who starts the installer with ready answers may not read the summary, although it is printed there too. Private things that are no credential are not recognised by the program; that is why the whole text is shown before the buttons. Private things that are no credential are not recognised by the program, as in Telegram; that is why the whole text is shown first. A checked proof can still be wrong; then the request is closed as today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The summary decides nothing. The tap of the owner is the only authority; the session can start the question and cannot answer it, and chooses neither receiver nor use nor wording. Only the press of the owner counts, in the own private chat. The review can close less than before and gains nothing. See docs/signal-vs-authority.md.
5. **Interactions:** The third member stands on the second: the same question and the same way out, with the private Slack chat as a second place. The sentence says “by default”, so it stays true for a person who keeps an online copy or has a second computer. It uses the sending half and changes no stored report; the fixed facts are sent as before. It stands on the member before it and uses its question and its sending half unchanged. The other ways to close a request stay: the word of the owner, an answered question, and a published change that covers everything.
6. **External surfaces:** One more line in the summary of the installer; New messages in the private Telegram chat of the owner, only after the own wish: the text, the question with two buttons, and one line at the end; New messages in the private Slack chat of the owner, only after the own wish: the text, the question with two buttons, and one line at the end; The list of the requests of the owner.
7. **Multi-machine posture:** Only the computer on which an agent is being set up shows it. Only the machine that talks to Telegram and is connected to the relay asks; the record of an approval stays there. The machine that holds the Slack connection asks, as with every message. The machine that runs the nightly review decides, as before.
8. **Rollback cost:** revert the commit, or one member's files. The sentence goes. Nothing is stored. The question goes; approved reports that have not arrived are no longer offered, and what a receiver kept ends there after 90 days. The question in Slack goes away; the one in Telegram stays. The old rule returns. Nothing is stored differently.

## Framework generality

The summary is the same whatever engine is chosen. The question comes from the server and is the same whatever engine runs the session. The question runs in the server and is the same for every engine. The review runs in the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The summary, on 28 December 2026: exactly the two planned cases fail without the sentence, and all pass with it.
- The words of a report, on 27 and 28 December 2026: exactly the 24 planned cases fail without the change, and all pass with it.
- The report from Slack, on 27 and 28 December 2026: exactly the nine planned cases fail without the change, and all pass with it.
- The nightly review, on 28 December 2026: exactly the planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

The summary of the installer has one more sentence. The private chat of an owner who asked shows a text and a question with two buttons. No page changes. The list of requests looks the same; some stay on it longer.

## 6c. Delight the user

What was wrong or incomplete is right.

An owner who asks for it gets a text and a question with two buttons in the private chat, in Telegram or in Slack. The installer shows one more sentence. No page of the dashboard changes.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The sentence is printed once. Each message of the owner starts one question only. No timer is added; the question goes out only on the wish of the owner. The nightly review runs as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The summary did not say that a broken disk takes the backups too. Two halves for sending and receiving existed, and nothing called them. Slack had no question for a report. The title of a page counted as a proof that everything was done.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the summary; one run for the words of a report; one run for the report from Slack; one run for the nightly review), every run completed; every point is answered in the member's record: One completed run for the summary on 28 December 2026, two possible points, both answered in the record of the change, One completed run for the words of a report on 26 December 2026, thirteen points, one changed the code and all are answered in its record, One completed run for the report from Slack on 26 December 2026, 113 standards and seven points, all are answered in its record, One completed run for the nightly review, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Setting up a new agent says that its backups lie on the same disk

- **Harm:** An agent and its backups lie on one disk unless somebody arranges something else. Nobody was told. A person could rely on a backup that would be lost together with the agent.
- **Smallest change:** one sentence in the summary that the installer shows before it asks for the agreement.
- **Left out on purpose:** the questions, their number and their order; where backups are kept; the older set-up for an existing project, which has no such summary; any offer to keep a second copy.

### Summary of the change

state-machine.ts: the text before the agreement has one more paragraph, after the list of proposed changes.

### Decision-point inventory

None. The text is fixed.

### 1. Over-block

Nothing is refused by this change.

### 2. Under-block

A person who starts the installer with ready answers may not read the summary. It is printed there too.

### 3. Level-of-abstraction fit

Simplest sound route: the text before the agreement, because it is made once for every way that shows it.

### Framework generality

The same text for claude-code, codex-cli, gemini-cli and every other framework: the summary does not depend on the AI that is chosen.

### 4. Signal and authority

None is added. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The sentence says "by default", so it stays true for a person who keeps an online copy or has a second computer paired.

### 6. External surfaces

One more line in the summary of the installer. No address, no command, no setting.

### 7. Multi-machine posture

Only the computer on which an agent is being set up shows it. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The summary says before the agreement that the backup does not protect against a broken disk. Whether a person reads it stays theirs. No number is collected. What can be checked is checked by the tests: the sentence is printed once, before the agreement. What a person takes from it is not recorded, because the installer sends nothing home for that.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is started, so nothing has to end.

### Evidence pointers

tests/unit/install-flow.test.ts. No number is collected. What can be checked is checked by the tests: the sentence is printed once, before the agreement. What a person takes from it is not recorded, because the installer sends nothing home for that.

### Seen before

- **Searched:** every place that shows the summary, every test that reads it or counts its questions, and what a new agent really does with its backups.
- **Found:** the summary is made in one place. The questions on the screen and the way with ready answers both print it, so both get the sentence. The older set-up for an existing project offers a private online copy and has no summary of this kind.
- **Not a repeat:** no earlier change says this at set-up.
- **Honest limit:** the sentence only informs. A person with one computer still has no second copy because of it.

### Constitution check

One completed run on the final record on 28 December 2026 at 09:48 Pacific, 113 standards, two possible points. An earlier run found one sentence that claimed too much; it is corrected.

- **No number for its effect (Observability):** right, and on purpose. The installer would have to send home what a person read or understood, and it does not do that. The change promises only that the sentence is said, once and before the agreement, and that is checked.
- **Only a unit test (Live-User-Channel Proof):** the two cases do not look at the text alone. They run the installer's own flow, once with questions and once with ready answers, and read what it prints. The summary was also printed by the real program with an invented agent. To be looked at after the installation: the summary in the next set-up of a new agent.

### Second-pass review

**Reviewer:** Codex Builder One, a session that did not write the change, read the full difference on 28 December 2026.

**Verdict:** PASS

1. The sentence stands in the one text that both ways of the installer print, once, after the list of what will be done and before the agreement.
2. Both tests demand it exactly once; the one with questions also checks its place.
3. The version without the repair and the one with it differ in one source file only.
4. To be looked at after the installation: the summary in the next set-up of a new agent.

Tier 1. Runtime file: src/commands/setup-wizard/state-machine.ts. Test file: tests/unit/install-flow.test.ts.

- **Harm removed.** An agent and its backups lie on one disk unless somebody arranges something else. Nobody was told. A person could rely on a backup that would be lost together with the agent.
- **Smallest change.** One sentence in the summary that the installer shows before it asks for the agreement.
- **Left out on purpose.** The questions, their number and their order; where backups are kept; the older set-up for an existing project, which has no such summary; any offer to keep a second copy.
- **Over-block and under-block.** None: nothing is refused and nothing is asked. Under-block: the sentence helps only a person who reads the summary.
- **Failure.** The sentence is fixed text. It cannot fail by itself.
- **Does the server wait?** Nobody waits longer.
- **Layer and authority.** None is added. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer on which an agent is being set up shows it. Nothing is sent to another machine.
- **External surfaces.** One more line in the summary of the installer. No address, no command, no setting.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that shows the summary, every test that reads it or counts its questions, and what a new agent really does with its backups.
- **Found:** the summary is made in one place. The questions on the screen and the way with ready answers both print it, so both get the sentence. The older set-up for an existing project offers a private online copy and has no summary of this kind.
- **Not a repeat:** no earlier change says this at set-up.
- **Honest limit:** the sentence only informs. A person with one computer still has no second copy because of it.

### Constitution check

One completed run on the final record on 28 December 2026 at 09:48 Pacific, 113 standards, two possible points. An earlier run found one sentence that claimed too much; it is corrected.

- **No number for its effect (Observability):** right, and on purpose. The installer would have to send home what a person read or understood, and it does not do that. The change promises only that the sentence is said, once and before the agreement, and that is checked.
- **Only a unit test (Live-User-Channel Proof):** the two cases do not look at the text alone. They run the installer's own flow, once with questions and once with ready answers, and read what it prints. The summary was also printed by the real program with an invented agent. To be looked at after the installation: the summary in the next set-up of a new agent.

### Framework generality

The same text for claude-code, codex-cli, gemini-cli and every other framework: the summary does not depend on the AI that is chosen.

## Member: An owner can send the words of one report

- **Harm:** an owner says "send this report with its words" and the agent has no way to do it: only a few fixed facts may leave. The two halves for sending and receiving exist and nothing calls them. Read in the code on 26 December 2026.
- **Smallest change:** one question. The whole text first, as it is, then receiver, use, kind and version, and two buttons. The button carries a mark over all of that, so nothing about a question is stored and a report that changed refuses by itself.
- **Left out on purpose:** a standing yes, a list, a page, a question the agent starts by its own wish, and the app and Slack. There the agent says that it cannot be sent from here yet.

### Summary of the change

ReportTextQuestion.ts holds the words of the question, the buttons and the sentences about the state. reportTextRoutes.ts has the two routes. TelegramAdapter.ts sends into the private chat and checks the tap. ReportTextOutbox.ts keeps kind and version as they were seen and tells each end until it has arrived. canonicalFeedback.ts names the one receiver by its public key.

### Decision-point inventory

Whether a question may start: a fresh message of the owner. Whether a tap counts: proven by the lifeline or the bot’s own reading, from the owner, in the private chat. Whether the words leave: what is stored now has the mark of what was shown, and this machine can still send.

### 1. Over-block

Nothing is asked when the owner is not known, more people than the owner can write to the agent, sending reports is off, this machine is not the connected one, the report is unknown, too long, already approved, or holds a recognised credential. Each has its own plain sentence.

### 2. Under-block

Private things that are no credential are not recognised by the program. That is why the whole text is shown before the buttons. A session can start a question on a message that meant something else; the owner then taps "Don’t send it".

### 3. Level-of-abstraction fit

Simplest sound route: the same place where the owner approves a phone, with the same proof.

### Framework generality

It is the fourth small part of handing over the words of a report on purpose: the question to the owner and the tap. The receiving and the sending half exist.

### 4. Signal and authority

The owner’s tap is the only authority. The session can start the question and cannot answer it, and it chooses neither receiver nor use nor wording. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It uses the sending half and changes no stored report. The fixed facts are sent as before. It says nothing about earlier reports; that is told elsewhere, once.

### 6. External surfaces

New messages in the owner’s private Telegram chat, only after the owner’s own wish: the text, the question with two buttons, and one line at the end.

### 7. Multi-machine posture

Only the machine that talks to Telegram and is connected to the relay asks. The record of an approval stays there. Another machine answers that it cannot be sent from there.

### 8. Rollback cost

Reverting the commit removes the question and the key; approved reports that have not arrived are then no longer offered, and what a receiver kept ends there after 90 days.

### Conclusion

The words of one report leave only after the owner saw all of them and tapped in the private chat. Done on 27 December 2026, before the release, with the built program and an invented report: two complete test agents, one sending and one receiving, connected by a relay on the same computer. All 23 checks passed. The question comes only after the owner's own message; a stranger's message and a stranger's press do nothing; after the owner's press exactly these words arrive and are confirmed. At the receiver they lie in the closed folder only, not in history, inbox, log or a backup made afterwards; no session starts or is tried; taken back, they are gone there.
What was put in and is therefore not shown: Telegram itself. The owner's message and the press were handed to the agent's own reader as Telegram would deliver them, and its answers were put in. The receiver was a test agent, not Echo; for that one constant, the receiver's address, was changed in the built copy of the trial.
To be looked at after the installation: the first real press of an owner, once, by its state only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every approval ends as arrived, not taken, not confirmed, stopped or taken back, and the owner reads that. The record ends after 98 days.

### Evidence pointers

tests/unit/report-text-question.test.ts, tests/e2e/report-text-ask-alive.test.ts, tests/unit/report-text-outbox.test.ts, tests/e2e/threadline/report-texts-sent-alive.test.ts, tests/unit/reports-guides.test.ts. Done on 27 December 2026, before the release, with the built program and an invented report: two complete test agents, one sending and one receiving, connected by a relay on the same computer. All 23 checks passed. The question comes only after the owner's own message; a stranger's message and a stranger's press do nothing; after the owner's press exactly these words arrive and are confirmed. At the receiver they lie in the closed folder only, not in history, inbox, log or a backup made afterwards; no session starts or is tried; taken back, they are gone there.
What was put in and is therefore not shown: Telegram itself. The owner's message and the press were handed to the agent's own reader as Telegram would deliver them, and its answers were put in. The receiver was a test agent, not Echo; for that one constant, the receiver's address, was changed in the built copy of the trial.
To be looked at after the installation: the first real press of an owner, once, by its state only.

### Seen before

- **Tried by hand before the tests:** with invented reports: asked, sent, answered, taken back; a changed kind; an unproven tap; a private chat that was never opened.
- **Limit:** the tap proves the owner’s Telegram account and nothing more. Whoever holds that account can approve, as with pairing a phone.
- **Limit:** the server checks that the owner wrote a message in the last 15 minutes, not what it says. A session that misread it causes a question, never a sending.
- **Limit:** it needs an agent that knows the Telegram number of its owner from its settings, and that nobody else can write to. Without that nothing is asked.
- **Limit:** the owner has to have opened the private chat with the agent once. Otherwise the agent says how, and nothing is sent.
- **Limit:** if the key of the receiver ever changes, texts wait and may end as not confirmed until the next version is installed.
- **Limit:** the update corrects the instructions of an agent and its installed feedback skill where a line still stands as shipped. A separate copy of the public skill text that somebody installed by hand is not rewritten.
- **Limit:** there is one collecting machine. If it moves, its records with the withdrawals have to move first.
- **Limit:** an earlier question stays usable as long as the report, its kind and its version are the same.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named thirteen points; all are answered here.

- **Only Telegram.** For this part, yes. The same question in the app and in Slack are the two changes right behind it, each with its own number and day. Until then the agent says so where it was asked.
- **Only the connected machine asks.** It has the relay and the chat. A copy of an approval on a second machine could go on sending after a withdrawal on the first.
- **The Telegram account as proof.** It is the proof the owner already uses to approve a phone. The bot reads the tap itself or gets it from its own proven process. The agent cannot press the button: a tap it reports by itself is refused.
- **An old question stays usable.** It can only send what stands directly above it: the same words, use, receiver, kind and version. When one of them differs, also after an update of the program, it refuses. An age limit would refuse a yes that is still right.
- **No standing yes.** Meant so. The words of a report can be private, and nobody can read them before they exist.
- **The 15 minutes.** They only show that the owner is there and has just written. What the owner meant is judged by the session, and decided by the tap.
- **Too long.** The limit is the one of the receiver and lies above what a report may hold when it is filed. A long text is shown in several messages.
- **One report in one question.** The wish named here is one report. A question for several of them is the next part and shows every text too.
- **Seven, 90 and 98 days.** They belong to the two halves that exist: the receiver takes nothing later than eight days after the approval and keeps a withdrawal longer than any late copy can live.
- **Tries at a fixed distance.** Every six hours, at most 28, and earlier when a try did not leave the machine.
- **Receipts at a separate listener.** Such a machine is refused before the question now.
- **The last line was told once.** Right, and changed: how it ended is told again at every look until it has reached the chat.
- **Answers inside the record.** The house form of this record asks for them here.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, head 74c550a1608d48ef941755af1dc3a82a180af97b; echo-identity-and-security-levels CODE PASS on the same head

- Nothing leaves without the owner's proven tap in the private chat, and everything the button stands for is looked at again at the tap.
- CODE PASS also on 5d09f00075e3c39299ca180a7997f5a7268cdc45. Head b6e2162d85e25dc9693eeb0072034f3fbea6e27b adds three guide lines for existing agents and moves one option; CODE PASS there too.
- Join check beside another change of routes.ts or TelegramAdapter.ts.
- On 27 December 2026 one line changed, the sentence that says what the report is used for (head e45fa9cdc45e51b2bc3d044ad52a487e78b6d26b). Identity and Security Levels read the sentence in the code and agreed.
- Ladder Operations: the code pass holds on head e45fa9cdc45e51b2bc3d044ad52a487e78b6d26b; exactly one of the change's own lines differs, the sentence.

Tier 1. Runtime file: src/threadline/ReportTextQuestion.ts, src/threadline/ReportTextOutbox.ts, src/server/reportTextRoutes.ts, src/server/routes.ts, src/server/AgentServer.ts, src/messaging/TelegramAdapter.ts, src/core/canonicalFeedback.ts, src/commands/server.ts, src/data/awareness/feedback-send-report-words.md, src/data/reportsGuideLines.ts, src/scaffold/templates.ts, src/commands/init.ts, skills/instar-feedback/SKILL.md. Test file: tests/unit/report-text-question.test.ts, tests/e2e/report-text-ask-alive.test.ts, tests/unit/report-text-outbox.test.ts, tests/e2e/threadline/report-texts-sent-alive.test.ts, tests/unit/reports-guides.test.ts.

- **Harm removed.** An owner says "send this report with its words" and the agent has no way to do it: only a few fixed facts may leave. The two halves for sending and receiving exist and nothing calls them. Read in the code on 26 December 2026.
- **Smallest change.** One question. The whole text first, as it is, then receiver, use, kind and version, and two buttons. The button carries a mark over all of that, so nothing about a question is stored and a report that changed refuses by itself.
- **Left out on purpose.** A standing yes, a list, a page, a question the agent starts by its own wish, and the app and Slack. There the agent says that it cannot be sent from here yet.
- **Over-block and under-block.** Over-block and under-block: who is asked and what counts as a yes.
- **Failure.** If one page of the text does not reach the chat, there is no question. If the approval cannot be saved, nothing is sent and the owner reads it at the button. If the line about the end does not reach the chat, it is repeated every half hour until it does. In the few seconds in which an agent reads its changed settings again, it cannot write to the private chat; it says that nothing was sent, and the same wish works again a moment later.
- **Does the server wait?** No wait is added. The question goes out when the owner has asked for it.
- **Layer and authority.** The owner’s tap is the only authority. The session can start the question and cannot answer it, and it chooses neither receiver nor use nor wording. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that talks to Telegram and is connected to the relay asks. The record of an approval stays there. Another machine answers that it cannot be sent from there.
- **External surfaces.** New messages in the owner’s private Telegram chat, only after the owner’s own wish: the text, the question with two buttons, and one line at the end.
- **Rollback.** Reverting the commit removes the question and the key; approved reports that have not arrived are then no longer offered, and what a receiver kept ends there after 90 days.
- LIVE: on with the installation

### Seen before

- **Tried by hand before the tests:** with invented reports: asked, sent, answered, taken back; a changed kind; an unproven tap; a private chat that was never opened.
- **Limit:** the tap proves the owner’s Telegram account and nothing more. Whoever holds that account can approve, as with pairing a phone.
- **Limit:** the server checks that the owner wrote a message in the last 15 minutes, not what it says. A session that misread it causes a question, never a sending.
- **Limit:** it needs an agent that knows the Telegram number of its owner from its settings, and that nobody else can write to. Without that nothing is asked.
- **Limit:** the owner has to have opened the private chat with the agent once. Otherwise the agent says how, and nothing is sent.
- **Limit:** if the key of the receiver ever changes, texts wait and may end as not confirmed until the next version is installed.
- **Limit:** the update corrects the instructions of an agent and its installed feedback skill where a line still stands as shipped. A separate copy of the public skill text that somebody installed by hand is not rewritten.
- **Limit:** there is one collecting machine. If it moves, its records with the withdrawals have to move first.
- **Limit:** an earlier question stays usable as long as the report, its kind and its version are the same.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named thirteen points; all are answered here.

- **Only Telegram.** For this part, yes. The same question in the app and in Slack are the two changes right behind it, each with its own number and day. Until then the agent says so where it was asked.
- **Only the connected machine asks.** It has the relay and the chat. A copy of an approval on a second machine could go on sending after a withdrawal on the first.
- **The Telegram account as proof.** It is the proof the owner already uses to approve a phone. The bot reads the tap itself or gets it from its own proven process. The agent cannot press the button: a tap it reports by itself is refused.
- **An old question stays usable.** It can only send what stands directly above it: the same words, use, receiver, kind and version. When one of them differs, also after an update of the program, it refuses. An age limit would refuse a yes that is still right.
- **No standing yes.** Meant so. The words of a report can be private, and nobody can read them before they exist.
- **The 15 minutes.** They only show that the owner is there and has just written. What the owner meant is judged by the session, and decided by the tap.
- **Too long.** The limit is the one of the receiver and lies above what a report may hold when it is filed. A long text is shown in several messages.
- **One report in one question.** The wish named here is one report. A question for several of them is the next part and shows every text too.
- **Seven, 90 and 98 days.** They belong to the two halves that exist: the receiver takes nothing later than eight days after the approval and keeps a withdrawal longer than any late copy can live.
- **Tries at a fixed distance.** Every six hours, at most 28, and earlier when a try did not leave the machine.
- **Receipts at a separate listener.** Such a machine is refused before the question now.
- **The last line was told once.** Right, and changed: how it ended is told again at every look until it has reached the chat.
- **Answers inside the record.** The house form of this record asks for them here.

### Framework generality

It is the fourth small part of handing over the words of a report on purpose: the question to the owner and the tap. The receiving and the sending half exist.

## Member: An owner can send the words of one report from Slack too

- **Harm:** an owner who uses only Slack says "send this report" and the agent has to answer that it cannot be sent from here. Read in the code on 26 December 2026.
- **Smallest change:** the same question, the same words and the same way out. Only two things are new: the private Slack chat as the place, and what counts as the owner’s press there.
- **Left out on purpose:** the app, a new way to name the owner, a standing yes, and a question the agent starts by its own wish.

### Summary of the change

SlackAdapter.ts opens the private chat, sends plain text with buttons and hands on a press with person, workspace, chat and message. reportTextRoutes.ts keeps the open questions and decides whether a press counts. ReportTextOutbox.ts remembers that the yes came from Slack, so the end is told there.

### Decision-point inventory

Whether a question may start: a fresh message of the owner in that conversation. Whether a press counts: owner, workspace, chat, message and mark, all looked at again. Whether the words leave: as for Telegram.

### 1. Over-block

Nothing is asked when the owner’s Slack account is not named or may not write to the agent, more people than the owner can write to it, sending reports is off, or this machine is not connected. A restart between question and press ends the question.

### 2. Under-block

Private things that are no credential are not recognised by the program. That is why the whole text is shown before the buttons.

### 3. Level-of-abstraction fit

Simplest sound route: the place that already owns the question for Telegram; the Slack adapter only carries.

### Framework generality

The question to the owner exists for Telegram. This gives an owner who uses Slack the same question.

### 4. Signal and authority

The owner’s press is the only authority. It arrives over Slack’s own signed connection; no route lets a session hand one in. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The question for Telegram is unchanged. An owner who said yes in Slack hears the end in Slack. Buttons of other questions in Slack work as before.

### 6. External surfaces

New messages in the owner’s private Slack chat with the agent, only after the owner’s own wish: the text, the question with two buttons, and one line at the end.

### 7. Multi-machine posture

Only the machine that is connected to Slack and to the relay asks. The record of an approval stays there.

### 8. Rollback cost

Reverting the commit removes the question in Slack; the one in Telegram stays.

### Conclusion

The same question in a second place, with the owner’s own named account and one press. On a test agent with an invented report: one press in the private chat, and the words arrive in the closed folder of the receiver. Then the first real wish of an owner in Slack is read once by its state only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every approval ends as arrived, not taken, not confirmed, stopped or taken back, and the owner reads that in Slack.

### Evidence pointers

tests/e2e/report-text-ask-in-slack-alive.test.ts. On a test agent with an invented report: one press in the private chat, and the words arrive in the closed folder of the receiver. Then the first real wish of an owner in Slack is read once by its state only.

### Seen before

- **Limit:** if the owner’s Slack account changes after the yes, nobody is told how it ended. The report’s own receipt still shows it.
- **Tried by hand before the tests:** the real adapter with a recorded Slack: the owner, another person, three pages, one press, a double press, the same press in another chat, a changed owner before the end was told.
- **Limit:** the owner’s Slack account is read from the running server’s settings. Changed in the file only, it counts from the next start, which also ends every open question.
- **Limit:** with the same Slack app connected on two machines, Slack may hand the press to the other one. It answers that the button is no longer active, and nothing is sent.
- **Limit:** if the owner’s account or the workspace changes while the pages are being shown, pages already shown stay in the former owner’s private chat; no further page and no question follow.
- **Kept with the record:** the owner’s Slack account, the workspace and the chat of the yes stay in the record of the approval on this machine until it ends, so the end is told there and nowhere else.
- **Limit:** the press proves the Slack account the owner named, and nothing more. Whoever holds that account can approve.
- **Limit:** the owner’s Slack account has to stand in the settings. The agent proposes it and sets it only after the owner’s yes. Without it nothing is asked.
- **Limit:** open questions are kept in memory. After a restart a button says that it is no longer active, and the owner asks again.
- **Limit:** the server checks that the owner wrote in that conversation in the last 15 minutes, not what it says. A session that misread it causes a question, never a sending.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Fifteen minutes for the owner's message.** The window only limits what may START a question. The yes itself has no such limit: it is the press on the exact text. After the window the owner says it once more.
- **Any recent message of the owner starts a question.** True. The server cannot judge what a sentence means, so it does not claim to. The session judges that, and the worst case of a mistake is a question nobody asked for in the owner's own private chat. Nothing leaves without the press.
- **Agents that serve a team cannot send.** A report can hold what another person said, and one owner's yes does not cover that. This is the same limit as in the Telegram half; lifting it needs a way to ask everyone concerned, and that is another piece of work.
- **Holding the Slack account is taken as the owner.** Yes, and the paper says so. The account must be named in the settings with the owner's yes, and it must be allowed to write to the agent. A session has no route to press: a press comes only from Slack over the open connection.
- **An open question ends with a restart.** Chosen on purpose: a button that is days old should not send. The owner asks again and sees the text as it is then.
- **The approval stays on one machine.** Only the machine that is connected can send and hear the answer, and a second copy of the record could send twice or miss a withdrawal.
- **The reader may see private facts.** The program refuses keys and passwords. For everything else the owner reads the whole text first and is told who reads it and with which help.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 26 December 2026, head 82c0ad33b877e503cf76cdbb8f25ec61188a0701; echo-identity-and-security-levels CODE PASS on the same head

- Both read the whole difference; neither ran a test.
- Repaired before the runs because of the reading: the owner and the workspace are looked at again before every message; the end is told only in the chat where the owner said yes; the guide reaches agents without Telegram; an answer that could not be carried out says how to go on.
- Join check beside S1587. After S1563 has landed in its final form the lines are compared once more.
- On 27 December 2026 one line changed, the sentence that says what the report is used for (head 9759e435149aa95c167edad0e1a14e42f662a1f2). Identity and Security Levels read the sentence in the code and agreed.
- No Security Stalls: the code pass holds on head 9759e435149aa95c167edad0e1a14e42f662a1f2; only the sentence differs.
- On 28 December 2026 the change was put on the final form of the change below it. One line of a stand-in in the tests changed with it; no program line of this change did (head a1e059065ff22bc714557f771e68b18a38f34ce4). Ladder Operations compared the lines and gave its code pass for this head.

Tier 1. Runtime file: src/messaging/slack/SlackAdapter.ts, src/messaging/slack/types.ts, src/server/reportTextRoutes.ts, src/threadline/ReportTextQuestion.ts, src/threadline/ReportTextOutbox.ts, src/data/awareness/feedback-send-report-words.md. Test file: tests/e2e/report-text-ask-in-slack-alive.test.ts.

- **Harm removed.** An owner who uses only Slack says "send this report" and the agent has to answer that it cannot be sent from here. Read in the code on 26 December 2026.
- **Smallest change.** The same question, the same words and the same way out. Only two things are new: the private Slack chat as the place, and what counts as the owner’s press there.
- **Left out on purpose.** The app, a new way to name the owner, a standing yes, and a question the agent starts by its own wish.
- **Over-block and under-block.** Over-block and under-block: who counts as the owner in Slack.
- **Failure.** If one page of the text does not reach the chat, there is no question. If the approval cannot be saved, nothing is sent and the owner reads that in place of the question. If the line about the end does not reach the chat, it is repeated every half hour until it does.
- **Does the server wait?** No wait is added. The question goes out when the owner has asked for it.
- **Layer and authority.** The owner’s press is the only authority. It arrives over Slack’s own signed connection; no route lets a session hand one in. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that is connected to Slack and to the relay asks. The record of an approval stays there.
- **External surfaces.** New messages in the owner’s private Slack chat with the agent, only after the owner’s own wish: the text, the question with two buttons, and one line at the end.
- **Rollback.** Reverting the commit removes the question in Slack; the one in Telegram stays.
- LIVE: on with the installation

### Seen before

- **Limit:** if the owner’s Slack account changes after the yes, nobody is told how it ended. The report’s own receipt still shows it.
- **Tried by hand before the tests:** the real adapter with a recorded Slack: the owner, another person, three pages, one press, a double press, the same press in another chat, a changed owner before the end was told.
- **Limit:** the owner’s Slack account is read from the running server’s settings. Changed in the file only, it counts from the next start, which also ends every open question.
- **Limit:** with the same Slack app connected on two machines, Slack may hand the press to the other one. It answers that the button is no longer active, and nothing is sent.
- **Limit:** if the owner’s account or the workspace changes while the pages are being shown, pages already shown stay in the former owner’s private chat; no further page and no question follow.
- **Kept with the record:** the owner’s Slack account, the workspace and the chat of the yes stay in the record of the approval on this machine until it ends, so the end is told there and nowhere else.
- **Limit:** the press proves the Slack account the owner named, and nothing more. Whoever holds that account can approve.
- **Limit:** the owner’s Slack account has to stand in the settings. The agent proposes it and sets it only after the owner’s yes. Without it nothing is asked.
- **Limit:** open questions are kept in memory. After a restart a button says that it is no longer active, and the owner asks again.
- **Limit:** the server checks that the owner wrote in that conversation in the last 15 minutes, not what it says. A session that misread it causes a question, never a sending.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Fifteen minutes for the owner's message.** The window only limits what may START a question. The yes itself has no such limit: it is the press on the exact text. After the window the owner says it once more.
- **Any recent message of the owner starts a question.** True. The server cannot judge what a sentence means, so it does not claim to. The session judges that, and the worst case of a mistake is a question nobody asked for in the owner's own private chat. Nothing leaves without the press.
- **Agents that serve a team cannot send.** A report can hold what another person said, and one owner's yes does not cover that. This is the same limit as in the Telegram half; lifting it needs a way to ask everyone concerned, and that is another piece of work.
- **Holding the Slack account is taken as the owner.** Yes, and the paper says so. The account must be named in the settings with the owner's yes, and it must be allowed to write to the agent. A session has no route to press: a press comes only from Slack over the open connection.
- **An open question ends with a restart.** Chosen on purpose: a button that is days old should not send. The owner asks again and sees the text as it is then.
- **The approval stays on one machine.** Only the machine that is connected can send and hear the answer, and a second copy of the record could send twice or miss a withdrawal.
- **The reader may see private facts.** The program refuses keys and passwords. For everything else the owner reads the whole text first and is told who reads it and with which help.

### Framework generality

The question to the owner exists for Telegram. This gives an owner who uses Slack the same question.

## Member: A page with a fitting title no longer closes a request

- **Harm:** The nightly review compares each request of the owner with what exists. It read the title of a delivered page and closed the request when the title fitted. Several of those requests were only partly done. A closed request leaves the list of open work, so its open part gets lost.
- **Smallest change:** The title of a page and the number of entries on a screen can no longer close a request. One small function says which evidence can, and both places that decide use it.
- **Left out on purpose:** No new check by a model and no new list. A request whose proof is a page closes through the file of checked proofs, which exists.

### Summary of the change

`canClose` names the evidence that can close a request: a measured outcome that is not a document's title and not a count on a screen. The review offers the state done only when such evidence exists, and `checkState` refuses a done that cites none. The instructions of the judge say the same.

### Decision-point inventory

The state judge keeps its place and gets fewer answers to choose from.

### 1. Over-block

A request that is really finished with a page stays open until a reader has opened that page. That is more work for the readers, and the list is longer until then.

### 2. Under-block

A question can still be closed by an answer that a model judges complete, and a published change by a model's reading of its title. Both have narrower rules and showed no wrong closing in the review that was read.

### 3. Level-of-abstraction fit

Simplest sound route: one function that both deciding places use, and one sentence less for the judge to weigh.

### Framework generality

The review of the owner's requests is the same for every framework.

### 4. Signal and authority

Code narrows which evidence may close a request; a model still judges inside that limit. It gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If the judge still answers that such a request is done, the answer is refused and the request stays open. A request that was closed by a title opens again when the review judges it anew, and its session may get one line about it, as for any open request. Requests in the file of checked proofs stay closed.

### 6. External surfaces

None. The routes and their fields are the same.

### 6b. Operator-surface quality

Nothing new to press. A finished page is entered in the file of checked proofs by a reader.

### 7. Multi-machine posture

The review runs on the machine that leads. Its results reach the others as before.

### 8. Rollback cost

Revert the commit. The next review judges by the old rule. No data changes. LIVE: on with the installation.

### Conclusion

A title shows that something was written, not that all of it is done. Two cases in the existing unit files. One runs the whole review with a delivered page whose title fits and a judge that insists on closing: the request stays open, and closing is not even offered. The other checks that a title or a count is refused as proof alone and does no harm beside a real one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. Two cases in the existing unit files. One runs the whole review with a delivered page whose title fits and a judge that insists on closing: the request stays open, and closing is not even offered. The other checks that a title or a count is refused as proof alone and does no harm beside a real one.

### Seen before

- **Searched:** our records, the pull requests, the spec of the review and every place that reads this evidence.
- **Found:** the file of checked proofs already closes a request after a reader opened the proof. The rule for published changes already asks that everything is covered.
- **Changed:** the two places that let a title or a count close a request.

### Constitution check

One run, three points. The code stays as it is, for these reasons.

- **A published change can still close a request by a model's reading of its title.** That is the older rule, and it is narrower: the title must plainly cover everything that was asked for, and any doubt keeps the request open. The review that was read closed nothing this way. It stays named as a limit.
- **A count on a screen could be a real proof when the request names the number.** True, and rare. The one such closing that was read was wrong: the list was empty that day, and the cause was still open. A reader confirms such a request in a minute through the file of checked proofs, so nothing true is lost.
- **Only tests as evidence, not the real nightly review.** Before the installation the new rule can't run on the real list. The first nightly review after it is read by hand, request by request, against what the person wrote.

### Second-pass review

**Reviewer:** Constitutional Alignment

**Concur: PASS.** Read by a non-author on 28 December 2026, with the code around it.

- The change is right and small. The answer "done" is taken away twice: it is not offered, and it is refused.
- The person's own word, an answered question, a release, a switch and a checked proof still close a request.
- An empty screen may be empty for another reason, so it proves nothing alone.
- An unchanged request is not judged anew, so nothing opens again at once.

Tier 1. Runtime files: src/intentAlignment/IntentJudges.ts, src/intentAlignment/IntentReview.ts. Test files: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** The nightly review compares each request of the owner with what exists. It read the title of a delivered page and closed the request when the title fitted. Several of those requests were only partly done. A closed request leaves the list of open work, so its open part gets lost.
- **Smallest change.** The title of a page and the number of entries on a screen can no longer close a request. One small function says which evidence can, and both places that decide use it.
- **Left out on purpose.** No new check by a model and no new list. A request whose proof is a page closes through the file of checked proofs, which exists.
- **Over-block.** A request that is really finished with a page stays open until a reader has opened that page. That is more work for the readers, and the list is longer until then.
- **Under-block.** A question can still be closed by an answer that a model judges complete, and a published change by a model's reading of its title. Both have narrower rules and showed no wrong closing in the review that was read.
- **Failure.** If the judge still answers that such a request is done, the answer is refused and the request stays open.
- **Does the server wait?** No. No new read and no new call.
- **Layer and authority.** Code narrows which evidence may close a request; a model still judges inside that limit. It gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review runs on the machine that leads. Its results reach the others as before.
- **External surfaces.** None. The routes and their fields are the same.
- **Rollback.** Revert the commit. The next review judges by the old rule. No data changes.

### Seen before

- **Searched:** our records, the pull requests, the spec of the review and every place that reads this evidence.
- **Found:** the file of checked proofs already closes a request after a reader opened the proof. The rule for published changes already asks that everything is covered.
- **Changed:** the two places that let a title or a count close a request.

### Constitution check

One run, three points. The code stays as it is, for these reasons.

- **A published change can still close a request by a model's reading of its title.** That is the older rule, and it is narrower: the title must plainly cover everything that was asked for, and any doubt keeps the request open. The review that was read closed nothing this way. It stays named as a limit.
- **A count on a screen could be a real proof when the request names the number.** True, and rare. The one such closing that was read was wrong: the list was empty that day, and the cause was still open. A reader confirms such a request in a minute through the file of checked proofs, so nothing true is lost.
- **Only tests as evidence, not the real nightly review.** Before the installation the new rule can't run on the real list. The first nightly review after it is read by hand, request by request, against what the person wrote.

### Framework generality

The review of the owner's requests is the same for every framework.
