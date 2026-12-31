# Side-Effects Review — Group: a lasting yes holds, a search shows near matches, pauses ask nothing, cards reach a chat

**Version / slug:** `group-fewer-things-to-do-again-by-hand`

**Change class:** correction — corrects: observed: An owner had already allowed an agent to keep working alone, and the autonomous skill refused because the order arrived as a forwarded one, so the owner had to say it again.; A trial server left a private phone address pointing to a closed port after it stopped on 31 December 2026.; A priority card proposed lowering the priority of stalled projects based on delay alone. It was withdrawn.; On 30 December 2026 cards on the work board that have no conversation of their own offered no way to ask about them.; The search for who said something answered that nothing was found although the right message stood first among the word matches, and the same question found it a minute later. — surface: the start of an autonomous run and mobile pairing over Tailscale Serve and the project priority card and the opened card on the work board in the web dashboard and GET /attribution/find, the search a person or an agent starts

1. **Harm, one per member:** (1) The autonomous skill said no to every forwarded order without reading the case. Runs that the owner had already allowed did not start, and the owner had to repeat it. (2) A trial lasted thirteen minutes. Its private phone address still pointed to a closed port after it ended. The regular server left that entry alone, and it had to be removed by hand. (3) A card proposed to lower the priority of projects only because they had stopped moving. It was withdrawn. (4) A card without a conversation of its own showed nothing in that place. Whoever wanted to know how it stands had to find its project, look for the chat of that project and describe the card there. (5) A question about who said something was answered with Nothing found although a message with the words of the question was there. The person then believed it was never said, or asked again.
2. **Smallest change:** (1) One section of text in the skill, and two entries in the existing table that brings such sentences to installed copies. LIVE: with the installation; a second session reads the first entry of an agent before a run starts on it. (2) An agent marked temporary reads the configuration of the address and leaves it unchanged; one that was set up to be kept can still claim it. LIVE: to be looked at after the installation, with one trial server started and stopped. (3) A card needs a goal that is confirmed as reached, or two projects that wait for the same subscription. The source and the priority are read again before a card opens, also when a saved card is tried again. LIVE: to be looked at after the installation, with the morning assessment. (4) Such a card gets one button that opens the chat of its project with a question about this card ready in the field. LIVE: on with the installation. (5) When the ranking model finds no support, the search shows the three best word matches and calls them that. A model that is late no longer uses up the whole answer. LIVE: with the installation, wherever the search itself is on.
3. **Left out:** (1) The question before every other run, the stop hook, the registration of a run, and every right the agent has or does not have. (2) Entries that already exist stay as they are. Nothing is removed when a server stops. (3) No setting for quiet times, no new control, no other rule for who may do what. A change of need has no reliable source here and gives no card. (4) The button is on the web dashboard; the apps do not have it yet, and a project whose chat is in Slack gets no button. The request stays open until both are settled. Nothing is sent until the person sends it. (5) The ranking question itself, the automatic check of quotes, and messages that share no word with the question or its rewordings.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A lasting yes of the owner lets an agent start unattended runs again | group-fewer-things-to-do-again-by-hand.md | upgrades/side-effects/fewer-things-to-do-again-by-hand.eli16.md |
| Temporary servers leave the private phone address free | group-fewer-things-to-do-again-by-hand.md | upgrades/side-effects/fewer-things-to-do-again-by-hand.eli16.md |
| Ask about changing project priority only when the reason still holds | group-fewer-things-to-do-again-by-hand.md | upgrades/side-effects/fewer-things-to-do-again-by-hand.eli16.md |
| A card without a chat of its own leads to the chat of its project | group-fewer-things-to-do-again-by-hand.md | upgrades/side-effects/fewer-things-to-do-again-by-hand.eli16.md |
| The search for who said something shows word matches instead of nothing | group-fewer-things-to-do-again-by-hand.md | upgrades/side-effects/fewer-things-to-do-again-by-hand.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing a person had to do again by hand, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the lasting yes no setting is added. For the phone address no setting is added. For the priority card no setting is added. For the opened card no setting is added. For the search no setting is added.

## Side-effects questions

1. **Over-block:** An owner whose message cannot be found, or whose sender cannot be proved, is asked again, as today. A temporary agent leaves the address free for its whole run, however long the trial lasts. Evidence that is incomplete or has run out can keep a useful card away; the owner can always change a priority directly. Nothing is refused that was allowed before. None; the search stops nothing.
2. **Under-block:** An agent could misread a message as lasting. The text names the usual mistakes, but the registration of a run does not check it. The 48 hours and the stop of the owner limit what a mistake can do. A server started without a trial record follows the rule of a regular server. A new conflict that arises after the morning look waits until the next day. If one read fails, or two projects claim the same card, there is no button and no hint; the card is as it was. A message that shares no word with the question or its rewordings is still not found, and the answer says that nothing found proves nothing.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The authority stays with the owner. The agent only finds what the owner already decided, and without proof it asks. No one gets a new right over the phone address; a temporary agent loses one. The owner decides about every priority as before. The program proposes less. For the opened card the reads of the signed-in reader are used, and only the own tap on Send sends anything. Who may see a message is decided before the search by the same check as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The server allows one open run in each conversation, so a renewal closes the old run first; a stop of the owner wins at every step. If the address already leads to another program, it stays as it is, as before. Reminders about dates and about work that has stopped stay as they are; only the card for priorities changes. A card with its own chat opens that one, as before. Text that somebody has already typed in the chat stays. The way with word matches existed for the case that no ranking comes; the empty ranking now takes it too.
6. **External surfaces:** None in the program; an agent may keep one small list of its own; The health answer explains why a temporary agent left the address free; The existing card names the verified reason, without the name of the account; One button at the end of an opened card on the web dashboard; Two new sentences in the answer of the search: one warning, and one notice at each word match.
7. **Multi-machine posture:** The list of an agent belongs to one computer. The message is looked for on all computers of the agent, so another computer can write the entry itself. Each computer checks its own trial record and its own phone address. The computer in charge reads the existing project records. The shared subscription is compared in memory and is named in no card. For the opened card the reads that cover all computers of an agent are used. An empty answer while a computer is away does not count as a chat. Other computers still return candidates without a ranking, and a computer that did not answer is still named.
8. **Rollback cost:** revert the commit, or one member's files. After a revert new installations have the old text; installed copies keep the section until a later update takes it out. After a revert a temporary server claims a free address again. Nothing stored has to be repaired. After a revert a pause alone can bring a card again. Nothing stored has to be repaired. After a revert the button is gone. Questions that were already sent stay in their chats. After a revert an empty ranking hides the word matches again. Nothing is stored.

## Framework generality

The table of sentences updates all three places a skill can stand in, for Claude Code and the other frameworks. The server decides about the phone address before a chat uses any model. The same rules on the server count for every agent program. The page asks the server the same questions whichever program runs the sessions. The search asks the light model of whichever engine the agent has.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the one planned case of 28 fails. With it all 271 cases of the 21 named files pass. How a model reads the text was tried on 14 invented situations, ten times each, all 140 as meant; not yet on real messages.
- Without the change exactly the three planned cases of 36 fail. With it all 21037 cases of the 236 named files pass, none skipped. The tests look at the commands and the health answer; that a real phone connects was not tried.
- Without the change exactly nine cases of 74 fail: six show the old behaviour, and three call a function that is new, so those three show only a missing test. With it all 18934 cases of the 123 named files pass, none skipped.
- Without the change exactly the six planned cases of 41 fail. With it all 19201 cases of the 124 named files pass, none skipped.
- Without the change exactly the three planned cases of 49 fail. With it all 575 cases of the 22 named files pass, none skipped.

## 6b. Operator-surface quality

No page for the lasting yes changes. No page for the phone address changes. No layout changes. The priority card shows its reason in the place it already has. The opened card of the work board gets one button at its end. No page for the search changes.

## 6c. Delight the user

What an owner has said once holds, and a question finds its place.

The pictures come from a real browser with invented content.

The end of an opened card without a chat of its own, and the chat after the tap, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-390.png
- After: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-390.png

The chat after the tap: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-390.png

- Before: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-1280.png
- After: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-1280.png

The chat after the tap: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. A renewed run follows the last one only while the yes holds and work is left, one at a time, at most 48 hours each. For the phone address no timer is added; the existing looks go on. The look for priorities stays once a day and now starts at 9 local time; a failed look is tried again at the next pass. The opened card adds no job; it reads once when it is opened. For the search no further model question is made, and each question ends after its time.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A lasting yes of the owner lets an agent start unattended runs again: 2026-12-27 #5448 "Lasting wishes are there at the start of a session even when the server answers late"; 2026-12-29 #5668 "Group: a one-time request no longer becomes a lasting wish"; 2026-12-29 #5661 "A run on its own reports in plain sentences".
  - Temporary servers leave the private phone address free: Earlier landed changes: none near. Words searched: address, temporary, servers, trial, free, thirteen, private, leave.
  - Ask about changing project priority only when the reason still holds: Earlier landed changes: none near. Words searched: priority, goal, recheck, changing, competing, subscription, suggestion, card.
  - A card without a chat of its own leads to the chat of its project: 2026-12-28 #5593 "A notice leads to its conversation"; 2026-12-29 #5639 "A chat in the list names the project it stands under"; 2026-12-26 #5401 "The answer Yes on a project card closes the project".
  - The search for who said something shows word matches instead of nothing: 2026-12-29 #5697 "A search that reached only one computer says so"; 2026-12-28 #5552 "A search for a source also looks into imported history"; 2026-12-29 #5677 "Search all conversations on the web page".
- **Differs:** The two sentences that refuse a forwarded order stay and get one exception. The trial record existed; the setup of the phone address did not read it. The old card took the word stalled as its evidence; the pauses of a project were already known. The card could lead to its own chat only; the prepared question existed on the page of promises. The word matches were shown when no ranking came, but not when the ranking was empty.

## Constitution check

Checked for each change by 31 December 2026 (one check for the lasting yes; one check for the phone address; one check for the priority card; one check for the opened card; one check for the search), every run completed; every point is answered in the member's record: One completed check for the lasting yes with eight points, all answered in the record, One completed check for the phone address with three points, all answered in the record, One completed check for the priority card with three points, all answered in the record, One completed check for the opened card with five points; two changed the text, three were answered, One completed check for the search with three points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-390.png, upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-390.png, upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-390.png, upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-1280.png, upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-1280.png, upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-1280.png. Before, the opened card ends with the row Details. After, the button Ask in project chat stands below it, and nothing else on the card has moved. The third picture shows the chat of the project after the tap, with the question about the card in the field and the button Send untouched. At 390 points nothing is cut off.

## Member: A lasting yes of the owner lets an agent start unattended runs again

- **Harm:** The autonomous skill said no to every forwarded order without reading the case. Runs that the owner had already allowed did not start, and the owner had to repeat it.
- **Smallest change:** one section of text in the skill, and two entries in the existing table that brings such sentences to installed copies. No route, no setting and no new program step.
- **Left out on purpose:** the question before every other run, the stop hook, the registration of a run, and every right the agent has or does not have. Registering a run still does not ask for the message; the text tells the agent to look, and no code enforces it.

### Summary of the change

Two sentences of the autonomous skill get one exception, and a new section says when an owner's lasting yes counts, how a run is renewed and what a stop means. Two entries in the sentence table bring it to installed copies.

### Decision-point inventory

One moves: the agent may answer the start question itself from the owner's own earlier message.

### 1. Over-block

An owner whose message cannot be found or whose sender cannot be proved is asked again, as today. That includes every channel for which no verified owner is set.

### 2. Under-block

An agent could misread a message as lasting. The text names the usual mistakes: one long job, a short yes without its question, an operator who is not the owner, a session that chose itself. It is guidance; the registration of a run does not check it. The 48 hours and the stop limit what a mistake can do.

### 3. Level-of-abstraction fit

Simplest sound route: the skill text, where the refusal stands today. A new route or a check at registration would be more, and the owner can stop a run at any time.

### Framework generality

No framework difference. The table updates all three places a skill can stand in, for Claude Code and for the other frameworks.

### 4. Signal and authority

The authority stays with the owner. The agent only finds what the owner already decided. No check in code gains or loses the power to stop anything. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The agent itself judges whether a message is a lasting yes, as it judges today whether an order is direct and clear. No model call is added to the program.

### 5. Interactions

It counts as a run the agent started by itself, so at most three updates a day go to the person. The server allows one open run in each conversation, so a renewal closes the old run first. The state file stays in place between the two calls, so the stop hook keeps the session at work.

### 6. External surfaces

No new answer, field or setting. An agent may keep one small list of its own, .instar/autonomous-lasting-yes.md. It does not exist at the start.

### 6b. Operator-surface quality

The check matches the changed file src/core/approvalWhereRequiredSkillText.ts by its name. The file is a table of sentences for the updater; it is no page, card or form. What reaches a person through this change is judged all the same: one question less.

1. **Leads with its primary action:** yes. Where the owner has already said yes for good, the work begins. Where the message cannot be found or proved, the question comes as today.
2. **Raw internals as primary content:** none. The list and the ids are for the agent; it speaks to the owner in ordinary sentences.
3. **Destructive actions de-emphasized:** there is none. Nothing is deleted for a person, and no button is drawn.
4. **Plain language at phone width:** yes. No new text is shown on a screen.

**Agent proposes, operator approves:** the approval is the owner's own earlier message. The agent only finds it, checks who wrote it and that it still holds. It cannot give the yes itself, and a stop of the owner ends it.

### 6c. Delight the user

The changed file src/core/approvalWhereRequiredSkillText.ts is matched by its name. It holds a table of sentences for the updater and draws no page, card or button. The good part for the owner is that a yes given once does not have to be given again.

- Screenshots: no visible change — the table replaces sentences in the instructions an agent reads; no page, card or button is drawn from it

### 7. Multi-machine posture

The list of entries belongs to one agent on one computer. The message itself is looked for on all computers of the agent, so on another computer the agent can write the entry itself once it has found the message. If it does not find it, it asks, as today.

### 8. Rollback cost

Revert the commit. New installations then have the old text; installed copies keep the section until a later update takes it out. An agent without an entry behaves as before in both cases.

### Conclusion

An owner says it once, and the agent finds it. The update of installed copies and the renewal are shown in tests. How a model reads the text was tried on invented situations. Whether it reads real messages as well is looked at with the first entry. Before the installation: 14 invented situations, ten tries each, with one model; all 140 answers as meant. After it: the first entry of an agent is read by a second session before a run starts on it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A run lasts at most 48 hours. It is renewed only while the yes holds and work is left, and only after all points were looked at again. The stop of the owner ends it.

### Evidence pointers

tests/unit/approval-where-required-skill-text.test.ts, tests/integration/autonomous-register-start-status.test.ts. Before the installation: 14 invented situations, ten tries each, with one model; all 140 answers as meant. After it: the first entry of an agent is read by a second session before a run starts on it.

### Seen before

- **Searched:** who refuses a forwarded order, how installed skills get new sentences, and whether an original message can already be looked up together with its sender.
- **Found:** the refusal stands in two sentences of the skill. A table of exact sentences already updates installed copies and leaves changed ones alone. The attribution route already returns the message, says whether a person wrote it, and names the sender.
- **Differs:** nothing is built next to these. The two sentences get one exception, and the table gets two entries.

### Constitution check

One completed run on 31 December 2026 on this record, 113 standards, eight possible points, answered here:

1. **Structure beats Willpower** (the registration does not check the owner's yes). True, and said openly in this record. The server has never checked who allowed a run; this change does not alter that. The text names where the proof is found, and without proof the agent asks.
2. **Always a Multi-Machine Entity** (the list belongs to one computer). A session works on one computer. After a move the agent finds the same message again, because the message is looked for on all computers, and writes the entry itself. The owner is not asked for that.
3. **Every Authorization Is a Candidate Standing Grant** (every other run still asks). This change takes the question away where a lasting yes exists. Other grants that already start a run, such as a direct order with a scope, stay as they are.
4. **Judgment Within Floors** (three updates a day). This is the rule that stands today for a run an agent starts itself. The change only says that such a run counts as one. An answer to the owner does not count, and the owner can ask for more.
5. **Judgment Within Floors** (48 hours). It is the longest run the server takes by default today. The renewal is there so that longer work goes on without a new question.
6. **Judgment Within Floors** (one open run in a conversation). Also as today; the server refuses a second one. That is why the old run is closed first.
7. **Capacity Safety, No Unbounded Self-Action** (renewals may repeat). They follow each other by many hours, one at a time in a conversation, and only while the yes holds and work inside it is left. All points are looked at again each time, and the owner's stop ends it at once. What a run does when it is stuck is ruled by the skill as before. A further stop without a harm that was seen would only bring the question back.
8. **Live-User-Channel Proof Before Done** (real messages are looked at after the installation). Right. The proof so far is invented situations, each tried ten times, and the real server in tests. After the installation a second session reads the first entry before a run starts on it.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS

1. The first reading sent the text back with three points: the sender must be the verified owner and not only the operator of the conversation; the words must allow repeated runs; a renewal must be closed, looked at again and registered in this order, with a stop winning at every step. All three are in the text.
2. The reviewer compared both draft versions, the text of the skill and the table that carries it.
3. "Confirmed" in the renewal means: the answer names the same run and says that it has ended. The route also answers yes for a run that has not ended.
4. Without proof of the owner the agent asks.
5. The text is guidance. The registration of a run does not enforce these checks, and the tests show the update and the renewal, not the judgment of the agent.
6. The pass was carried to the final version, which differs by one line of a test.
7. A second session, Project Alignment, read the wording and said yes.
8. This is a reading. The test runs are listed apart.

Tier 1. Runtime file: .claude/skills/autonomous/SKILL.md (one section), src/core/approvalWhereRequiredSkillText.ts (two entries, and the report of sentences not found is now made at the end). Test file: tests/unit/approval-where-required-skill-text.test.ts, tests/integration/autonomous-register-start-status.test.ts.

- **Harm removed.** The autonomous skill said no to every forwarded order without reading the case. Runs that the owner had already allowed did not start, and the owner had to repeat it.
- **Smallest change.** One section of text in the skill, and two entries in the existing table that brings such sentences to installed copies. No route, no setting and no new program step.
- **Left out on purpose.** The question before every other run, the stop hook, the registration of a run, and every right the agent has or does not have. Registering a run still does not ask for the message; the text tells the agent to look, and no code enforces it.
- **Over-block and under-block.** None is new. One question is taken away where the owner has already answered it.
- **Failure.** Every doubt leads to the question of today. If the server does not answer during a renewal, the run is not renewed. A crash between closing a run and registering the next one leaves the work without a registered run until the session goes on.
- **Does the server wait?** None. No call is added to the program.
- **Layer and authority.** The authority stays with the owner. The agent only finds what the owner already decided. No check in code gains or loses the power to stop anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The list of entries belongs to one agent on one computer. The message itself is looked for on all computers of the agent, so on another computer the agent can write the entry itself once it has found the message. If it does not find it, it asks, as today.
- **External surfaces.** No new answer, field or setting. An agent may keep one small list of its own, .instar/autonomous-lasting-yes.md. It does not exist at the start.
- **Rollback.** Revert the commit. New installations then have the old text; installed copies keep the section until a later update takes it out. An agent without an entry behaves as before in both cases.
- LIVE: with the installation; no setting has to be changed. Nothing starts by it until an agent has found such a message of its own owner and written the entry

### Seen before

- **Searched:** who refuses a forwarded order, how installed skills get new sentences, and whether an original message can already be looked up together with its sender.
- **Found:** the refusal stands in two sentences of the skill. A table of exact sentences already updates installed copies and leaves changed ones alone. The attribution route already returns the message, says whether a person wrote it, and names the sender.
- **Differs:** nothing is built next to these. The two sentences get one exception, and the table gets two entries.

### Constitution check

One completed run on 31 December 2026 on this record, 113 standards, eight possible points, answered here:

1. **Structure beats Willpower** (the registration does not check the owner's yes). True, and said openly in this record. The server has never checked who allowed a run; this change does not alter that. The text names where the proof is found, and without proof the agent asks.
2. **Always a Multi-Machine Entity** (the list belongs to one computer). A session works on one computer. After a move the agent finds the same message again, because the message is looked for on all computers, and writes the entry itself. The owner is not asked for that.
3. **Every Authorization Is a Candidate Standing Grant** (every other run still asks). This change takes the question away where a lasting yes exists. Other grants that already start a run, such as a direct order with a scope, stay as they are.
4. **Judgment Within Floors** (three updates a day). This is the rule that stands today for a run an agent starts itself. The change only says that such a run counts as one. An answer to the owner does not count, and the owner can ask for more.
5. **Judgment Within Floors** (48 hours). It is the longest run the server takes by default today. The renewal is there so that longer work goes on without a new question.
6. **Judgment Within Floors** (one open run in a conversation). Also as today; the server refuses a second one. That is why the old run is closed first.
7. **Capacity Safety, No Unbounded Self-Action** (renewals may repeat). They follow each other by many hours, one at a time in a conversation, and only while the yes holds and work inside it is left. All points are looked at again each time, and the owner's stop ends it at once. What a run does when it is stuck is ruled by the skill as before. A further stop without a harm that was seen would only bring the question back.
8. **Live-User-Channel Proof Before Done** (real messages are looked at after the installation). Right. The proof so far is invented situations, each tried ten times, and the real server in tests. After the installation a second session reads the first entry before a run starts on it.

### Framework generality

No framework difference. The table updates all three places a skill can stand in, for Claude Code and for the other frameworks.

## Member: Temporary servers leave the private phone address free

- **Harm:** A trial lasted thirteen minutes. Its private phone address still pointed to a closed port after it ended. The regular server left that entry alone, and the stale entry had to be removed by hand.
- **Smallest change:** Check the existing trial record before setting up Tailscale Serve. An agent marked temporary without --keep reads the configuration and leaves it unchanged.
- **Left out on purpose:** Existing entries remain in place. This does not clear a stale address or remove an entry when a server stops.

### Summary of the change

The pairing service reads the trial flag from configuration or the existing record on disk. The address check reports what it finds before deciding whether to write.

### Decision-point inventory

A temporary agent can still check other addresses. A kept agent may still set up a free private address.

### 1. Over-block

A temporary agent cannot claim this address even on an otherwise unused computer. Use --keep when creating a lasting agent.

### 2. Under-block

A trial created directly without the trial record can still claim a free address. No second way of guessing the lifetime was added.

### 3. Level-of-abstraction fit

Simplest sound route: The decision is made where the server would set up the address.

### Framework generality

The server makes this decision before a chat uses any model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing ownership check still protects an address used by a different service. Other pairing routes keep their existing checks.

### 6. External surfaces

The health response explains why a temporary agent left HTTPS port 443 free.

### 7. Multi-machine posture

Each computer checks its own trial record and its own address. No setting travels between computers.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

After installation, compare the private address before and after a marked temporary server starts and stops. A free address should stay free. Confirm a regular agent can still set it up. On 31 December 2026 a trial ended after thirteen minutes. Its address still led to the stopped server. The tests observe the commands requested without changing a real network.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing startup check can make fewer writes. It gains no retry or timer.

### Evidence pointers

tests/unit/mobile-own-names.test.ts and tests/e2e/mobile-multi-route-alive.test.ts. On 31 December 2026 a trial ended after thirteen minutes. Its address still led to the stopped server. The tests observe the commands requested without changing a real network.

### Seen before

- **Searched:** The trial record, mobile pairing startup and the private address checks. A server built directly without the trial record still follows the ordinary path.

### Constitution check

One completed run on 31 December 2026 at 10:52 Pacific, 113 standards, three possible points, all answered. The live phone check remains due after installation.

1. Judgment Within Floors. Kept. On 31 December 2026 a trial stopped after thirteen minutes and its entry still sent phones to a closed port. Even an entry made on a free port can outlive the process. Checking ownership at shutdown would miss an abrupt stop. A lasting agent created with --keep can claim the address. A temporary agent can still use other pairing routes.
2. Boundaries Come From Governance, Not Self-Declaration. The checker could not resolve this citation. The decision follows the existing record of a temporary installation. The observed failure on 31 December was a persistent change to a shared address that the regular server could not reclaim. The repair confines that one write to lasting installations. It preserves the explicit choice to keep an agent.
3. Live-User-Channel Proof Before Done. The tests check the commands and the health response. They do not prove that a phone can connect. After installation, check the address before and after a temporary server starts and stops, then confirm that the regular server can register it and a paired phone can reach it.

### Second-pass review

**Reviewer:** Machine Stewardship reviewed the code, including the correction for kept agents.
**Verdict:** PASS on the code. The kept agent case is a control. The three planned failures are the temporary agent checks.
Machine Stewardship also read the final type annotation. The local variable uses the existing trial record type so the compiler can see the keep flag. The two test files are unchanged.

The wider check includes tests that refer to the shared pairing service without exercising the temporary address decision. These checks run again with the group. The folder scans and the remaining tests identified through imports are also due in the joined run. The package retains the unit, pairing, route and startup checks that exercise the address decision directly.

Tier 1. Runtime file: src/core/MobileOwnNames.ts and src/server/mobilePairingRoutes.ts. Test file: tests/unit/mobile-own-names.test.ts and tests/e2e/mobile-multi-route-alive.test.ts.

- **Harm removed.** A trial lasted thirteen minutes. Its private phone address still pointed to a closed port after it ended. The regular server left that entry alone, and the stale entry had to be removed by hand.
- **Smallest change.** Check the existing trial record before setting up Tailscale Serve. An agent marked temporary without --keep reads the configuration and leaves it unchanged.
- **Left out on purpose.** Existing entries remain in place. This does not clear a stale address or remove an entry when a server stops.
- **Over-block and under-block.** An agent marked temporary leaves the address free for its entire run, even if the trial lasts a long time.
- **Failure.** Without a trial record the ordinary startup rule applies. An existing target belonging to another server stays unchanged.
- **Does the server wait?** There is no new timer. The existing checks of the address continue.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer checks its own trial record and its own address. No setting travels between computers.
- **External surfaces.** The health response explains why a temporary agent left HTTPS port 443 free.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: check that a free private address stays free when a temporary server starts and stops, and that the regular server can still register it.

### Seen before

- **Searched:** The trial record, mobile pairing startup and the private address checks. A server built directly without the trial record still follows the ordinary path.

### Constitution check

One completed run on 31 December 2026 at 10:52 Pacific, 113 standards, three possible points, all answered. The live phone check remains due after installation.

1. Judgment Within Floors. Kept. On 31 December 2026 a trial stopped after thirteen minutes and its entry still sent phones to a closed port. Even an entry made on a free port can outlive the process. Checking ownership at shutdown would miss an abrupt stop. A lasting agent created with --keep can claim the address. A temporary agent can still use other pairing routes.
2. Boundaries Come From Governance, Not Self-Declaration. The checker could not resolve this citation. The decision follows the existing record of a temporary installation. The observed failure on 31 December was a persistent change to a shared address that the regular server could not reclaim. The repair confines that one write to lasting installations. It preserves the explicit choice to keep an agent.
3. Live-User-Channel Proof Before Done. The tests check the commands and the health response. They do not prove that a phone can connect. After installation, check the address before and after a temporary server starts and stops, then confirm that the regular server can register it and a paired phone can reach it.

### Framework generality

The server makes this decision before a chat uses any model.

## Member: Ask about changing project priority only when the reason still holds

- **Harm:** A priority card proposed lowering the priority of stalled projects based on delay alone. It was withdrawn.
- **Smallest change:** Use confirmed goal completion or competing waits for the same subscription. Recheck the source and current priority before opening a card, including a saved retry.
- **Left out on purpose:** No new quiet period setting or escalation. A changed need has no verified source here and cannot qualify. The dashboard layout and permission rules stay the same. Six baseline tests fail on assertions. Three cannot run because priorityReasons is new. These three check completed roots, competing waits and a stalled journal. They are not proof of the original fault.

### Summary of the change

Use confirmed goal completion or competing waits for the same subscription. Recheck the source and current priority before opening a card, including a saved retry.

### Decision-point inventory

The shared reason is stable for a project even if wait numbers or competing projects change. A completed goal uses the top-level milestone identifiers and acceptance hashes. The server drops stale choices together.

### 1. Over-block

Incomplete or expired evidence can leave a useful suggestion out. Work continues and priority remains under your control.

### 2. Under-block

An unsupported proposal cannot open a card. A priority change still requires an explicit decision.

### 3. Level-of-abstraction fit

Simplest sound route: Use confirmed goal completion or competing waits for the same subscription. Recheck the source and current priority before opening a card, including a saved retry.

### Framework generality

The same server rules apply across agent frameworks. The model proposes a priority and the server supplies the reason.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing stall reminder can still prompt work. The daily assessment reads outstanding answers independently of the morning time limit.

### 6. External surfaces

The existing priority card explains the verified reason. No new control or route is added.

### 7. Multi-machine posture

The lease holder reads the existing project records. The shared subscription reference is compared in memory and is omitted from the suggestion, prompt and card. No new replicated store or team permission is added.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Your agent can suggest a change to project priority again. You decide whether to accept it. A delay by itself no longer brings you a question. The baseline produced six planned assertion failures. Three additional planned cases called priorityReasons, which the baseline lacks. Those three errors establish missing coverage only. The repaired tests cover the morning boundary, saved retries, completed goals, shared waits and refusals after wait replacement.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A completed goal is evidence for a suggestion only. It does not close the project or authorize a priority change.

### Evidence pointers

tests/e2e/project-momentum-alive.test.ts, tests/unit/MomentumPrioritySuggestionService.test.ts, tests/unit/MomentumPrioritySuggestions.test.ts, tests/unit/project-momentum-wiring.test.ts. The baseline produced six planned assertion failures. Three additional planned cases called priorityReasons, which the baseline lacks. Those three errors establish missing coverage only. The repaired tests cover the morning boundary, saved retries, completed goals, shared waits and refusals after wait replacement.

### Seen before

- **Searched:** Priority suggestions, the runtime, project pauses and the earlier suspension of automatic cards.
- **Found:** A stalled assessment could prompt a lower priority. A planned rest is not evidence for a priority change.
- **Difference:** Use confirmed goal completion or competing waits for the same subscription. Recheck the source and current priority before opening a card, including a saved retry.

### Constitution check

The constitution check run on December 31, 2026 covered 113 standards and raised three possible concerns.

- **Which evidence qualifies (Rule 57).** A card suggested lowering priority for stalled work solely because progress had stopped. The proposals were withdrawn. A date identifies when work is due but cannot establish that its relative importance changed. Existing due dates and stall reminders remain visible. The model judges whether to suggest a change using current verified evidence. A later change of need would require a reliable link to the project, which this service lacks.
- **What a refusal covers (Rule 10).** The reviewer reproduced a repeated proposal for the same conflict after a wait was filed again. The question is about this project's priority when a subscription is shared. It names no other project. The same question therefore stays declined across replacement waits and roster changes. A different competitor may matter to the owner, who can still change priority directly. A newly confirmed goal has a separate identity.
- **Time of day (Rule 57).** The withdrawn suggestions appeared in the late evening. The existing daily assessment now starts from 09:00 local time. A new conflict arising after that assessment can wait until the next one, as with the previous daily schedule. This limits only a discretionary proposal. Answers, manual priority changes, work, deadline monitoring and stall handling remain available throughout the day.

### Second-pass review

**Reviewer:** Claude Builder Four, December 31, 2026.
**Verdict:** PASS on the code on fcb443d0 against 501c618b.

The reviewer reproduced a repeated proposal after refusal when the identity depended on individual waits. The corrected test replaces both waits and changes the project order. A refusal still holds. The reviewer also checked that a missing register retries quietly, that the service waits until the morning for a new assessment and that the technical and plain descriptions agree. Test receipts and package review are separate.

Tier 1. Runtime file: src/core/MomentumPrioritySuggestionService.ts, src/core/MomentumPrioritySuggestions.ts and src/server/projectMomentumRuntime.ts. Test file: tests/e2e/project-momentum-alive.test.ts, tests/unit/MomentumPrioritySuggestionService.test.ts, tests/unit/MomentumPrioritySuggestions.test.ts, tests/unit/project-momentum-wiring.test.ts.

- **Harm removed.** A priority card proposed lowering the priority of stalled projects based on delay alone. It was withdrawn.
- **Smallest change.** Use confirmed goal completion or competing waits for the same subscription. Recheck the source and current priority before opening a card, including a saved retry.
- **Left out on purpose.** No new quiet period setting or escalation. A changed need has no verified source here and cannot qualify. The dashboard layout and permission rules stay the same. Six baseline tests fail on assertions. Three cannot run because priorityReasons is new. These three check completed roots, competing waits and a stalled journal. They are not proof of the original fault.
- **Over-block and under-block.** Incomplete or expired evidence can leave a useful suggestion out. Work continues and priority remains under your control.
- **Failure.** Incomplete or expired evidence can leave a useful suggestion out. Work continues and priority remains under your control.
- **Does the server wait?** Before 09:00 local time the service can read answers but does not start an assessment. If the register is unavailable, the next tick can retry.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The lease holder reads the existing project records. The shared subscription reference is compared in memory and is omitted from the suggestion, prompt and card. No new replicated store or team permission is added.
- **External surfaces.** The existing priority card explains the verified reason. No new control or route is added.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: check the morning assessment and any card against the source records. Verify a delay alone produces no proposal and an expired conflict stays off the card.

### Seen before

- **Searched:** Priority suggestions, the runtime, project pauses and the earlier suspension of automatic cards.
- **Found:** A stalled assessment could prompt a lower priority. A planned rest is not evidence for a priority change.
- **Difference:** Use confirmed goal completion or competing waits for the same subscription. Recheck the source and current priority before opening a card, including a saved retry.

### Constitution check

The constitution check run on December 31, 2026 covered 113 standards and raised three possible concerns.

- **Which evidence qualifies (Rule 57).** A card suggested lowering priority for stalled work solely because progress had stopped. The proposals were withdrawn. A date identifies when work is due but cannot establish that its relative importance changed. Existing due dates and stall reminders remain visible. The model judges whether to suggest a change using current verified evidence. A later change of need would require a reliable link to the project, which this service lacks.
- **What a refusal covers (Rule 10).** The reviewer reproduced a repeated proposal for the same conflict after a wait was filed again. The question is about this project's priority when a subscription is shared. It names no other project. The same question therefore stays declined across replacement waits and roster changes. A different competitor may matter to the owner, who can still change priority directly. A newly confirmed goal has a separate identity.
- **Time of day (Rule 57).** The withdrawn suggestions appeared in the late evening. The existing daily assessment now starts from 09:00 local time. A new conflict arising after that assessment can wait until the next one, as with the previous daily schedule. This limits only a discretionary proposal. Answers, manual priority changes, work, deadline monitoring and stall handling remain available throughout the day.

### Framework generality

The same server rules apply across agent frameworks. The model proposes a priority and the server supplies the reason.

## Member: A card without a chat of its own leads to the chat of its project

- **Harm:** A card on the work board shows its own conversation when it has one. A card without one showed nothing in its place. Whoever wanted to know how it stands had to find out which project it belongs to, look for that project’s chat and describe the card there.
- **Smallest change:** such a card gets one button that opens its project’s chat with a question about this card ready in the field.
- **Left out on purpose:** This is a first piece. The button is on the web dashboard; the apps do not have it yet. A project whose chat is in Slack is outside this version and gets no button. The request behind this change stays open until both have been settled, with 22 January 2027 as its day. No new chat is opened for a card, and nothing is sent until the person sends it. A card with its own chat opens that one, as before.

### Summary of the change

work.js looks up the card’s project in the full list, checks that its chat can be read and written, and adds the button. promises.js lends its ready-made question. The test file holds the six cases.

### Decision-point inventory

May this card lead to this chat? Only if exactly one project fits, the reader sees it, and the chat has answered under its own name. A guess gives no button.

### 1. Over-block

A project’s chat that cannot be confirmed at this moment gives no button, although it may exist. The project itself stays linked under Details if the reader may see it.

### 2. Under-block

The page checks the chat when the card is opened. If the right to write there ends a moment later, the chat page says so itself, as it does today.

### 3. Level-of-abstraction fit

Simplest sound route: The missing way was on the opened card, and the change is there. The reads it uses exist already.

### Framework generality

The page asks the server the same questions whichever program runs the agent’s sessions.

### 4. Signal and authority

No new authority. The reads are those of the signed-in reader, and only the person’s own tap on Send sends anything. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call.

### 5. Interactions

Other changes to the opened card touch the same file; the joined head is read again around the end of the card. The ready-made question names the chat it was written for; only that chat takes it, once, and any other page that opens drops it.

### 6. External surfaces

The opened card on the web dashboard: one button at its end, for cards without a chat of their own.

### 6b. Operator-surface quality

One quiet button is added at the end of a card, after every decision. No internal value is shown. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Whoever wonders about a card can ask about it without looking for the right chat.

1. Clear visual hierarchy: the decisions stay on top in their colours, the new button is outlined and stands last.
2. One obvious next action: Ask in project chat opens the chat with the question already in the field.
3. Calm spacing and type: the usual button at its usual height. Its place is kept free from the start, so an answer that comes late moves nothing.
4. No internal ids or raw formatting: the question names the card by its title.
5. Polish matched across surfaces: phone and computer width show the same.

The pictures show both versions with made-up data in Chrome on 31 December 2026. They do not show a live dashboard or a physical phone.

The end of a card without a chat of its own. Phone width

- Before: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-390.png

![Before: The end of a card without a chat of its own. Phone width](shots/ask-about-a-card-in-its-project-chat/before-390.png)

- After: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-390.png

![After: The end of a card without a chat of its own. Phone width](shots/ask-about-a-card-in-its-project-chat/after-390.png)

The chat after the tap, the question ready and not sent. Phone width: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-390.png

![The chat after the tap. Phone width](shots/ask-about-a-card-in-its-project-chat/chat-390.png)

The end of a card without a chat of its own. Computer width

- Before: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-1280.png

![Before: The end of a card without a chat of its own. Computer width](shots/ask-about-a-card-in-its-project-chat/before-1280.png)

- After: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-1280.png

![After: The end of a card without a chat of its own. Computer width](shots/ask-about-a-card-in-its-project-chat/after-1280.png)

The chat after the tap, the question ready and not sent. Computer width: upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-1280.png

![The chat after the tap. Computer width](shots/ask-about-a-card-in-its-project-chat/chat-1280.png)

### 7. Multi-machine posture

The projects and conversations come from the reads that already cover all machines of an agent. An empty answer while a machine is away does not count as a chat.

### 8. Rollback cost

Revert the commit. The button is gone; no stored data changes, and questions already sent stay in their chats.

### Conclusion

Whoever looks at a card can ask about it from there. The six listed cases show this before the merge. After the installation the session that ordered it opens one card without a chat on a running dashboard, looks for the question in the field and sends nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The way from a card to an answer ends in the project’s chat, where the question and the reply stay together.

### Evidence pointers

tests/unit/console-work-brief.test.ts. The six listed cases show this before the merge. After the installation the session that ordered it opens one card without a chat on a running dashboard, looks for the question in the field and sends nothing.

### Seen before

- **Searched:** the opened card, the link from a card to its own conversation, the project list, and the ready-made question on the promises page.
- **Found:** the link to a card’s own conversation is there and stays first. The promises page can already put a question into the field of a chat without sending it and without touching typed text.
- **Used again:** that ready-made question, the reader of chat addresses and the full list of projects.

### Constitution check

One completed run on 31 December 2026 at 12:04 Pacific, 113 standards, 5 possible points. Two changed the text, three are kept:

- **Slack and the apps (Channel Parity):** kept. This is a first piece and says so in the release note and in the limits. A Slack project shows no button instead of one that might lead to the wrong history; its project stays linked under Details.
- **A tracked place for the rest (No Deferrals):** changed. The paper now says that the request behind this change stays open until the apps and Slack are settled, and names the day.
- **Exactly one project (Judgment Within Floors):** kept. If two projects claim the same card, the page cannot know whose chat is meant. Such a card is as it was before the change, and nothing that worked is taken away.
- **The question and the chat it goes to (Least revelation):** the text was wrong, the code was not. The question carries its destination, and a chat with another address does not take it. The paper now says that. Nothing is sent until the person sends it.
- **A lasting count of offered buttons (Observability):** kept. It would record which cards a person opens, for a button that changes nothing by itself. The six cases run at every later change of this page.

### Second-pass review

**Reviewer:** echo-instar-dashboard-makeover, a session that did not write the code, on 31 December 2026. A second session, echo-identity-and-security-levels, read who may see what.

**Verdict:** PASS on the code

1. A first version was returned. It could offer a question where the browser cannot write, or for a chat that nobody had confirmed. Both are closed in this one, each with a case of its own.
2. The card’s own chat comes first, a chat the reader may not see leaves no hint, and typed text is kept.
3. A project whose chat is in Slack gets no button in this version.
4. All six pictures were **opened by the reviewer** on 31 December 2026: `upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-390.png`, `upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-390.png`, `upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-390.png`, `upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/before-1280.png`, `upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/after-1280.png`, `upgrades/side-effects/shots/ask-about-a-card-in-its-project-chat/chat-1280.png`. At both widths the button stands under Details, apart from the decisions, and the question is whole in the field with Send beside it. The reviewer saw still pictures only.
5. The session that wrote these papers took the pictures. In the same browser it opened the button with the Enter key, held an answer back for 1.8 seconds and saw no other button move.
6. This reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: dashboard/console/work.js, dashboard/console/promises.js. Test file: tests/unit/console-work-brief.test.ts.

- **Harm removed.** A card on the work board shows its own conversation when it has one. A card without one showed nothing in its place. Whoever wanted to know how it stands had to find out which project it belongs to, look for that project’s chat and describe the card there.
- **Smallest change.** Such a card gets one button that opens its project’s chat with a question about this card ready in the field.
- **Left out on purpose.** This is a first piece. The button is on the web dashboard; the apps do not have it yet. A project whose chat is in Slack is outside this version and gets no button. The request behind this change stays open until both have been settled, with 22 January 2027 as its day. No new chat is opened for a card, and nothing is sent until the person sends it. A card with its own chat opens that one, as before.
- **Over-block and under-block.** Nothing is refused that was allowed before.
- **Failure.** If one of the reads fails or answers for another chat, there is no button and no hint. The card and its decisions are the same as before.
- **Does the server wait?** The card opens at once. The button appears when the reads have answered; its place is free from the start, so nothing moves under a finger.
- **Layer and authority.** No new authority. The reads are those of the signed-in reader, and only the person’s own tap on Send sends anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The projects and conversations come from the reads that already cover all machines of an agent. An empty answer while a machine is away does not count as a chat.
- **External surfaces.** The opened card on the web dashboard: one button at its end, for cards without a chat of their own.
- **Rollback.** Revert the commit. The button is gone; no stored data changes, and questions already sent stay in their chats.
- LIVE: on with the installation

### Seen before

- **Searched:** the opened card, the link from a card to its own conversation, the project list, and the ready-made question on the promises page.
- **Found:** the link to a card’s own conversation is there and stays first. The promises page can already put a question into the field of a chat without sending it and without touching typed text.
- **Used again:** that ready-made question, the reader of chat addresses and the full list of projects.

### Constitution check

One completed run on 31 December 2026 at 12:04 Pacific, 113 standards, 5 possible points. Two changed the text, three are kept:

- **Slack and the apps (Channel Parity):** kept. This is a first piece and says so in the release note and in the limits. A Slack project shows no button instead of one that might lead to the wrong history; its project stays linked under Details.
- **A tracked place for the rest (No Deferrals):** changed. The paper now says that the request behind this change stays open until the apps and Slack are settled, and names the day.
- **Exactly one project (Judgment Within Floors):** kept. If two projects claim the same card, the page cannot know whose chat is meant. Such a card is as it was before the change, and nothing that worked is taken away.
- **The question and the chat it goes to (Least revelation):** the text was wrong, the code was not. The question carries its destination, and a chat with another address does not take it. The paper now says that. Nothing is sent until the person sends it.
- **A lasting count of offered buttons (Observability):** kept. It would record which cards a person opens, for a button that changes nothing by itself. The six cases run at every later change of this page.

### Framework generality

The page asks the server the same questions whichever program runs the agent’s sessions.

## Member: The search for who said something shows word matches instead of nothing

- **Harm:** A question about who said something was answered with "Nothing found" although a message with the words of the question was there. The same question found it a minute later. The person then believed it was never said, or asked again.
- **Smallest change:** one file. An empty ranking no longer hides the word matches, and each model question has a limit of time. No prompt, no rule about who counts as sender and no setting changes, and no further model call is made.
- **Left out on purpose:** the ranking question itself, which can still take a message on the same subject for the same statement; the automatic check of quotes, which keeps its own way; and messages that share no word with the question or with the model’s rewordings of it.

### Summary of the change

The search shows word matches when the ranking is empty, and each of its two model questions gets a limit of time.

### Decision-point inventory

None that allows or stops anything. The choice of what is shown changes for one case: an empty ranking with word matches.

### 1. Over-block

Nothing is held. A model answer that comes after the limit is thrown away, although it may have been good; the word matches are shown then, with a warning.

### 2. Under-block

A shown word match can be the wrong message. Its own line says that it is no proof, and the list has three entries at most. A ranked answer can still name a message on the same subject that says something else, as today.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that puts candidates and ranking together for a question of a person.

### Framework generality

No framework difference. The search asks the light model of whichever engine the agent has, and the new limit holds for each.

### 4. Signal and authority

The model keeps its say about the order. It loses the power to hide every match. Who may see a message is decided before, by the same check as today. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The same model with the same questions ranks. Its empty answer no longer empties the list.

### 5. Interactions

The automatic check of quotes and the daily audit use another function and are not changed. The call to the model can go on after the limit; its cost is counted as before.

### 6. External surfaces

Two sentences are new in the answer of GET /attribution/find: one warning and one notice at each word match. No new route, field or setting.

### 7. Multi-machine posture

Other computers still return candidates without any ranking, as before. The ranking and the new words come only on the computer that was asked. A computer that did not answer is still named.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

An empty ranking no longer hides the messages that share words with the question. This is shown through the real server in tests. Ten real searches for each of two questions follow the installation. None before the installation. After it, two questions are asked ten times each, one of them the question that was answered both ways. Counted are: the right message shown, the time to the answer, and how often a ranking was not available.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer that repeats, no start and no repeat is added. Each limit ends with its question.

### Evidence pointers

tests/unit/attribution/findSources.test.ts, tests/integration/attribution-routes.test.ts. None before the installation. After it, two questions are asked ten times each, one of them the question that was answered both ways. Counted are: the right message shown, the time to the answer, and how often a ranking was not available.

### Seen before

- **Searched:** every caller of the search, the way it answers when the ranking model is not available, and the open changes that touch the same file.
- **Found:** the search already shows the first three word matches with a warning when no ranking comes. Only an empty ranking was shown as "Nothing found".
- **Differs:** the empty ranking now takes the same way, with words of its own, and a model that is late counts as not available.

### Constitution check

One completed run on 31 December 2026 on this record, 113 standards, three possible points, answered here:

1. **Judgment Within Floors** (three messages at most). The search shows three at most today, with and without a ranking. This change shows three where it showed none. The person can ask again with other words, a day or a conversation.
2. **Judgment Within Floors** (the limits of time). The route itself ends after thirty seconds, and then the person gets no answer at all. The two questions together get fourteen of them, so that the wait for other computers fits in as well. What the first question leaves over goes to the second. A late answer costs only the order of the list, and the list says so.
3. **Recall Is by Meaning, Not by Word-Match** (a message without a shared word). The model rewords the question first, and the search looks for those words too; that stays. A message that shares no word with the question or its rewordings is still not found. This change does not make that worse, and the answer says that nothing found proves nothing.

### Second-pass review

**Reviewer:** Small Failures Big Delays, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS on the code

1. No caller takes a word match for proof. The function has one user, the question of a person; the automatic check and the daily audit use another one, unchanged. Another computer returns its candidates before any ranking, so the new words do not travel.
2. The first reading asked for more room for a slow ranking. The ranking now also gets the time the first question left over, within the same total. The reviewer read those two lines and passed them.
3. A new test could have failed by chance after a pause of the test computer. The clock that measures the rest stands still in it now, in the words the reviewer gave. The pass holds for this head because nothing else in the source differs.
4. The shown messages come from the same list as before and passed the same check of person and conversation. A late error of the model is caught.
5. This is a reading. The test runs are listed apart.

Tier 1. Runtime file: src/core/attribution/sourceLookup.ts (the empty ranking, and the limit for the two model questions). Test file: tests/unit/attribution/findSources.test.ts, tests/integration/attribution-routes.test.ts.

- **Harm removed.** A question about who said something was answered with "Nothing found" although a message with the words of the question was there. The same question found it a minute later. The person then believed it was never said, or asked again.
- **Smallest change.** One file. An empty ranking no longer hides the word matches, and each model question has a limit of time. No prompt, no rule about who counts as sender and no setting changes, and no further model call is made.
- **Left out on purpose.** The ranking question itself, which can still take a message on the same subject for the same statement; the automatic check of quotes, which keeps its own way; and messages that share no word with the question or with the model’s rewordings of it.
- **Over-block and under-block.** None. The search stops nothing.
- **Failure.** A model that is late or gives no answer leads to the word matches, a way that existed before. A late error is caught and cannot end the server.
- **Does the server wait?** Less than before. Two model questions together may take fourteen seconds, so that with the wait for other computers the answer stays within the thirty seconds of the route.
- **Layer and authority.** The model keeps its say about the order. It loses the power to hide every match. Who may see a message is decided before, by the same check as today. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Other computers still return candidates without any ranking, as before. The ranking and the new words come only on the computer that was asked. A computer that did not answer is still named.
- **External surfaces.** Two sentences are new in the answer of GET /attribution/find: one warning and one notice at each word match. No new route, field or setting.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: with the installation; no setting has to be changed. It works wherever the search itself is on

### Seen before

- **Searched:** every caller of the search, the way it answers when the ranking model is not available, and the open changes that touch the same file.
- **Found:** the search already shows the first three word matches with a warning when no ranking comes. Only an empty ranking was shown as "Nothing found".
- **Differs:** the empty ranking now takes the same way, with words of its own, and a model that is late counts as not available.

### Constitution check

One completed run on 31 December 2026 on this record, 113 standards, three possible points, answered here:

1. **Judgment Within Floors** (three messages at most). The search shows three at most today, with and without a ranking. This change shows three where it showed none. The person can ask again with other words, a day or a conversation.
2. **Judgment Within Floors** (the limits of time). The route itself ends after thirty seconds, and then the person gets no answer at all. The two questions together get fourteen of them, so that the wait for other computers fits in as well. What the first question leaves over goes to the second. A late answer costs only the order of the list, and the list says so.
3. **Recall Is by Meaning, Not by Word-Match** (a message without a shared word). The model rewords the question first, and the search looks for those words too; that stays. A message that shares no word with the question or its rewordings is still not found. This change does not make that worse, and the answer says that nothing found proves nothing.

### Framework generality

No framework difference. The search asks the light model of whichever engine the agent has, and the new limit holds for each.
