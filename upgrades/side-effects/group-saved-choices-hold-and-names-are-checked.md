# Side-Effects Review — Group: saved defaults hold for topics made in Telegram, a yes survives a restart, unknown names are refused

**Version / slug:** `group-saved-choices-hold-and-names-are-checked`

**Change class:** capability — ladder: not applicable: it carries out a default the person saved, only for new topics that person makes, and does nothing without a saved default

1. **Harm, one per member:** (1) A person saves a default for new topics, makes a topic in Telegram, and it starts on other settings. The engine had to be changed by hand in each new topic. (2) The open questions stood only in the memory of the server. After a restart a yes changed nothing, and the person had to answer twice. (3) A typing mistake in the name of an agent became a question to a person. No approval could help, because nobody had that name, and the agent waited instead of correcting it.
2. **Smallest change:** (1) The function that sets the default for topics made in the dashboard is called at one more place, before the first message of the new topic starts a session. LIVE: on with the installation, and only where a default was saved. (2) One small file on the machine keeps the open questions. Every check of the yes runs again as before. LIVE: on with the installation. (3) Before a request for approval the server reads the contacts of its machine. If nobody has the name, it says so, sends nothing and asks nobody. LIVE: on with the installation.
3. **Left out:** (1) Topics that exist, topics with a choice of their own, topics a stranger makes, and the default of another machine. (2) A conversation that moves to another machine still gets a fresh question, and a list of several questions answered with one yes is not kept. (3) Sends to paired agents, nicknames, full addresses, two agents with one name, replies, messages on a thread, every block and the approvals themselves.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A topic made in Telegram starts on the engine and model that were saved as default | group-saved-choices-hold-and-names-are-checked.md | upgrades/side-effects/saved-choices-hold-and-names-are-checked.eli16.md |
| A yes to a settings question counts once, also after a restart of the server | group-saved-choices-hold-and-names-are-checked.md | upgrades/side-effects/saved-choices-hold-and-names-are-checked.eli16.md |
| A message to an agent name that is in no contact list is refused in plain words | group-saved-choices-hold-and-names-are-checked.md | upgrades/side-effects/saved-choices-hold-and-names-are-checked.eli16.md |

The default for new topics and the unknown name touch different places of one file, the routes of the server. The kept question shares no file with them. The joined run tests all three together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a topic made in Telegram start on the saved default, one keeps an open settings question over a restart, and one refuses a new message to an agent name nobody has instead of asking a person, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the default a revert does, or clearing the saved default. For the kept question a revert does. For the unknown name a revert does.

## Side-effects questions

1. **Over-block:** The first message of a new topic waits until the default is set, at the longest for the 2.5 seconds of the question to Codex. A yes that cannot be written down changes nothing, and the person is told so. An agent that is known only on the network can no longer be asked for by its name. Its full address works as before.
2. **Under-block:** If the server is down when the topic is made, the notice is lost and the topic starts on the settings of the agent, as before. A question whose sending was not confirmed is not kept, because nobody can answer it. A damaged list leads to the request for approval, as today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody gets a new right; the maker of the topic is checked against the list of people who may write. A kept question changes nothing by itself; the yes of the verified owner is checked as before. A refusal is added for a send that had no recipient. Nobody gets a new right. See docs/signal-vs-authority.md.
5. **Interactions:** The default for new topics and the unknown name touch different places of one file, the routes of the server. The default for topics made in the dashboard works as before. The 30 minutes in which a question can be answered stay, counted from the first question. The refusal of a send to a session of the same agent stands beside it and is unchanged.
6. **External surfaces:** The first session of a new topic, two pages where the default is saved, one line of the reference and one of the guide for agents; One owner-only file on the machine, two sentences in the chat and two lines in the guide for agents; The answer of the check before a send, and one row of the reference page.
7. **Multi-machine posture:** The default belongs to the machine that receives the notice from Telegram; the page names it. The file belongs to one machine, and a move of the conversation voids the question, as before. The step reads the contacts of the machine where the session runs. A call that another machine passes on is not judged by them.
8. **Rollback cost:** revert the commit, or one member's files. New topics from Telegram start on the settings of the agent again. Topics that took the default keep it. Open questions live in memory only again. The file stays unread and harms nothing. Unknown names lead to a request for approval again. Nothing stored changes.

## Framework generality

The saved default can name any engine the machine has. The question is asked by the server and is the same for every engine. The answer comes from the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The default for new topics, on 28 December 2026: the planned run fails without the change. The cases hand notices in the form of Telegram to both programs that read it.
- The kept question, on 28 December 2026: the real store on a real file, with a new start on the same disk, the same yes twice, a write that fails, an expired question and a damaged file.
- The unknown name, on 28 December 2026: three cases fail without the change, and two more hold what stays.

## 6b. Operator-surface quality

Two pages say in words that the default also holds for topics made in Telegram. No page changes for the kept question. No page of the dashboard changes.

## 6c. Delight the user

What a person has once chosen or answered holds.

The pictures come from a real browser with invented content.

The window for the default in the dashboard. Phone:

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-legacy-390.png
- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-legacy-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-legacy-1280.png
- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-legacy-1280.png

The session settings in the new console. Phone:

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-settings-390.png
- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-settings-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-settings-1280.png
- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-settings-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop and no timer. No loop; the file is read once at the start and written when a question arrives or is used. No loop, no wait and no repeat.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The default existed, but only for topics made in the dashboard or the app. Open questions were lost at each restart. A name nobody has led to a request for approval.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the default of new topics; one run for the kept question; one run for the unknown name), every run completed; every point is answered in the member's record: One completed run for the default of new topics, eight points, all answered in the record of the change, One completed run for the kept question, five points, all answered in the record of the change, One completed run for the unknown name, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-legacy-390.png, upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-legacy-1280.png, upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-legacy-390.png, upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-legacy-1280.png, upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-settings-390.png, upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-settings-1280.png, upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-settings-390.png, upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-settings-1280.png. Before, the window says that topics started in Telegram are not changed. After, its title is "Default for topics you create" and it says that topics made in Telegram count too. The note in the session settings says the same. Fields and buttons are as before.

## Member: A topic you make in Telegram starts on the engine and model you saved as default

- **Harm:** a person saves a default for new topics, makes a topic in Telegram, and it starts on other settings. The person has to change the engine by hand in each new topic. Read in the code and shown by the planned run without the repair on 28 December 2026; the page itself named the gap.
- **Smallest change:** the function that already sets the default for topics made in the dashboard is called at one more place. No new address, setting, timer or stored file.
- **Left out on purpose:** the default belongs to one machine: another machine uses its own. If the server is down in the moment the topic is made, the notice is lost and the topic starts on the settings of the agent, as before. If the server stands still for more than about 2.5 seconds on top of the longest question to Codex, the first session can start on the settings of the agent; the topic then takes the default at its next start.

### Summary of the change

The Telegram adapter and the lifeline recognise the notice of a new topic and who made it. The lifeline hands the maker on with the name of the topic; the server checks again that this person may write to the agent, and then sets the saved default through the function that topics made in the dashboard use.

### Decision-point inventory

Whether a topic gets the default: a real notice of a new topic, an authorized maker, a saved default and no settings of its own.

### 1. Over-block

A topic made while the server is down gets no default. It starts on the settings of the agent, and the owner can change it as today.

### 2. Under-block

Every topic of an authorized person gets the default, also one that somebody else than the person who saved it makes. That is how the default for topics made in the dashboard already works.

### 3. Level-of-abstraction fit

Simplest sound route: at the server, which holds the saved default and the settings of topics; the readers of Telegram only pass the notice on.

### Framework generality

A person can save, in the dashboard, with which engine and model new topics start. Until now that held only for topics made in the dashboard or the app, and the page said so.

### 4. Signal and authority

It gives no new authority. The person saved the default; a topic with its own choice is never changed, and the maker is checked against the list of people who may write. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The name of the topic is still taken from the same notice, before the default is set. The count of topics that started on the default now includes topics made in Telegram, and its sentence says new topics. The older design page of these controls describes the first version; this paper names what is different.

### 6. External surfaces

The first session of a new topic, two pages where the default is saved, one line of the guide for agents.

### 6b. Operator-surface quality

The page has one task: choose with what new topics start. The two pickers stand first and show what is in force. One sentence says where the choice holds, now including topics made in Telegram, and names the machine. No number of a record and no name of a setting is on the page. Agent proposes, operator approves: the default is saved only by the person's own tap, and nothing on this page changes a topic that exists.

### 6c. Delight the user

One choice, and it now also reaches topics made in Telegram. The sentence that explained the gap is gone, because the gap is closed. The pictures come from a real browser on a throwaway agent with invented names.

1. Clear visual hierarchy: the pickers lead, the sentence about their reach stands with them.
2. One obvious next action: choose and save.
3. Calm spacing and type: nothing moves but by the height of a line.
4. No internal ids or raw formatting: plain sentences only.
5. In a narrow window everything fits without a sideways scroll.

Session settings in the dashboard

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-settings-1280.png

![Before: Session settings in the dashboard](shots/topics-from-telegram-use-the-default/before-settings-1280.png)

- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-settings-1280.png

![After: Session settings in the dashboard](shots/topics-from-telegram-use-the-default/after-settings-1280.png)

Session settings in a narrow window

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-settings-390.png

![Before: Session settings in a narrow window](shots/topics-from-telegram-use-the-default/before-settings-390.png)

- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-settings-390.png

![After: Session settings in a narrow window](shots/topics-from-telegram-use-the-default/after-settings-390.png)

The same setting in the older dashboard

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-legacy-1280.png

![Before: The same setting in the older dashboard](shots/topics-from-telegram-use-the-default/before-legacy-1280.png)

- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-legacy-1280.png

![After: The same setting in the older dashboard](shots/topics-from-telegram-use-the-default/after-legacy-1280.png)

The same setting in the older dashboard, narrow window

- Before: upgrades/side-effects/shots/topics-from-telegram-use-the-default/before-legacy-390.png

![Before: The same setting in the older dashboard, narrow window](shots/topics-from-telegram-use-the-default/before-legacy-390.png)

- After: upgrades/side-effects/shots/topics-from-telegram-use-the-default/after-legacy-390.png

![After: The same setting in the older dashboard, narrow window](shots/topics-from-telegram-use-the-default/after-legacy-390.png)

### 7. Multi-machine posture

The default is stored on each machine and is not carried to others. It holds on the machine that receives the notice from Telegram. The page names the machine.

### 8. Rollback cost

Reverting the commit brings back the old behaviour for new topics. Topics that already took the default keep it, as if the person had chosen it, and can be changed at any time.

### Conclusion

A saved choice now also reaches topics made in Telegram, on the machine where it was saved. The named cases in which a first session can still start on other settings are rare and stay visible in this paper. To be looked at after the installation: on a throwaway agent with a saved default, one notice of a new topic comes in the way Telegram delivers it, through the program that reads Telegram and on to the server, and the first session of that topic must run on the saved engine and model. The look stands on the author’s list of looks after an installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A choice in the dashboard now also reaches topics that are made in Telegram.

### Evidence pointers

tests/integration/dashboard-door-model-routes.test.ts, tests/unit/topic-names-through-lifeline.test.ts, tests/unit/dashboard-door-model-controls.test.ts, tests/unit/console-sessions.test.ts, tests/e2e/dashboard-door-model-lifecycle.test.ts. To be looked at after the installation: on a throwaway agent with a saved default, one notice of a new topic comes in the way Telegram delivers it, through the program that reads Telegram and on to the server, and the first session of that topic must run on the saved engine and model. The look stands on the author’s list of looks after an installation.

### Seen before

- **A topic that a person makes in Telegram** has the saved engine and model before its first message starts a session.
- **Only for people who may write to the agent.** A stranger's topic sets nothing.
- **A renamed topic, or a message that quotes the making of a topic,** sets nothing.
- **A topic that already has its own choice keeps it.** Topics that exist already are not changed.
- **Without a saved default** nothing is written.
- **No extra line in the topic.** The person chose the default; the settings record of the topic says where it came from.
- **The two pages where the default is saved** now say that it also holds for topics made in Telegram, and on which machine.
- **The guide that agents read** says the same, also on agents that are updated.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. It named eight points; each is answered here.

- **Always a Multi-Machine Entity.** The saved default was made per machine by the change that introduced it, because the engines and sign-ins that are there can differ between machines. This change keeps that and says it on the page, with the name of the machine. Carrying the default to other machines is a separate piece of work.
- **Nothing that mattered is silently lost.** The topic, its name and its messages are not lost. What can be missed while the server is down is only the start setting. The topic then starts exactly as every such topic does today, and the owner can choose for it. A store for missed notices would be a second kind of record for a rare case, and is left out on purpose.
- **Judgment Within Floors.** The 2.5 seconds and the five seconds exist already: the first ends the question to Codex and goes on with the models that are known, the second is how long the reader of Telegram waits for the server. This change sets neither.
- **An Instar Agent Always Serves a Team.** The default is a setting of the agent on that machine, not a private preference. It already holds for every topic made in the dashboard, whoever makes it, and saving it is unchanged. Each topic can still be given its own choice.
- **Maturation Path.** It is not a new behaviour that must prove itself: the same function with the same rules already serves topics made in the dashboard. It acts only where a person saved a default, and is on with the installation.
- **Live-User-Channel Proof Before Done.** Accepted: the look after the installation goes through the program that reads Telegram and not straight to the server. Both readers are also run by the cases of this change, with notices in the form that Telegram sends.
- **No Deferrals.** The look stands on the author’s list of looks after an installation and is reported to the project that ordered the change. The repair itself is whole.
- **Verify the State, Not Its Symbol.** Accepted: the conclusion said every new topic. It now says that the choice also reaches topics made in Telegram, and the cases in which it does not are named.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 28 December 2026, read on 4361cdf20b7d6dee007d90b45c68d7189e59098f

- The code was read on the first head on 27 December 2026. After the move to a newer base the reviewer compared the changed lines and the paths: both are the same.
- Asked and answered: what happens while Codex is asked for its models. The question ends after 2.5 seconds and goes on with the models that are known, inside the five seconds that the reader of Telegram waits.
- The six planned failures of the run without the repair were accepted by name.
- **Pictures reviewed (echo-instar-dashboard-makeover):** before-settings-1280.png, after-settings-1280.png, before-settings-390.png, after-settings-390.png, before-legacy-1280.png, after-legacy-1280.png, before-legacy-390.png, after-legacy-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author. A look at the pages only: both name new Telegram topics and the machine, and nothing is cut off.

Tier 1. Runtime file: src/messaging/TelegramAdapter.ts, src/lifeline/TelegramLifeline.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts, src/core/WriteDomainRegistry.ts, src/core/FileClassifier.ts, dashboard/console/sessions.js, dashboard/index.html, site/src/content/docs/reference/topic-profile-api.md. Test file: tests/integration/dashboard-door-model-routes.test.ts, tests/unit/topic-names-through-lifeline.test.ts, tests/unit/dashboard-door-model-controls.test.ts, tests/unit/console-sessions.test.ts, tests/e2e/dashboard-door-model-lifecycle.test.ts.

- **Harm removed.** A person saves a default for new topics, makes a topic in Telegram, and it starts on other settings. The person has to change the engine by hand in each new topic. Read in the code and shown by the planned run without the repair on 28 December 2026; the page itself named the gap.
- **Smallest change.** The function that already sets the default for topics made in the dashboard is called at one more place. No new address, setting, timer or stored file.
- **Left out on purpose.** The default belongs to one machine: another machine uses its own. If the server is down in the moment the topic is made, the notice is lost and the topic starts on the settings of the agent, as before. If the server stands still for more than about 2.5 seconds on top of the longest question to Codex, the first session can start on the settings of the agent; the topic then takes the default at its next start.
- **Over-block and under-block.** Over-block and under-block: which topic gets the default.
- **Failure.** If the default cannot be set, one line in the log says why, the topic is made as usual and starts on the settings of the agent. The topic and its messages are never held up by a failure.
- **Does the server wait?** The first message of a new topic waits until the default is set. The longest step is asking Codex for its list of models, which ends after 2.5 seconds; without a saved default nothing is asked at all.
- **Layer and authority.** It gives no new authority. The person saved the default; a topic with its own choice is never changed, and the maker is checked against the list of people who may write. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The default is stored on each machine and is not carried to others. It holds on the machine that receives the notice from Telegram. The page names the machine.
- **External surfaces.** The first session of a new topic, two pages where the default is saved, one line of the guide for agents.
- **Rollback.** Reverting the commit brings back the old behaviour for new topics. Topics that already took the default keep it, as if the person had chosen it, and can be changed at any time.
- LIVE: on with the installation

### Seen before

- **A topic that a person makes in Telegram** has the saved engine and model before its first message starts a session.
- **Only for people who may write to the agent.** A stranger's topic sets nothing.
- **A renamed topic, or a message that quotes the making of a topic,** sets nothing.
- **A topic that already has its own choice keeps it.** Topics that exist already are not changed.
- **Without a saved default** nothing is written.
- **No extra line in the topic.** The person chose the default; the settings record of the topic says where it came from.
- **The two pages where the default is saved** now say that it also holds for topics made in Telegram, and on which machine.
- **The guide that agents read** says the same, also on agents that are updated.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. It named eight points; each is answered here.

- **Always a Multi-Machine Entity.** The saved default was made per machine by the change that introduced it, because the engines and sign-ins that are there can differ between machines. This change keeps that and says it on the page, with the name of the machine. Carrying the default to other machines is a separate piece of work.
- **Nothing that mattered is silently lost.** The topic, its name and its messages are not lost. What can be missed while the server is down is only the start setting. The topic then starts exactly as every such topic does today, and the owner can choose for it. A store for missed notices would be a second kind of record for a rare case, and is left out on purpose.
- **Judgment Within Floors.** The 2.5 seconds and the five seconds exist already: the first ends the question to Codex and goes on with the models that are known, the second is how long the reader of Telegram waits for the server. This change sets neither.
- **An Instar Agent Always Serves a Team.** The default is a setting of the agent on that machine, not a private preference. It already holds for every topic made in the dashboard, whoever makes it, and saving it is unchanged. Each topic can still be given its own choice.
- **Maturation Path.** It is not a new behaviour that must prove itself: the same function with the same rules already serves topics made in the dashboard. It acts only where a person saved a default, and is on with the installation.
- **Live-User-Channel Proof Before Done.** Accepted: the look after the installation goes through the program that reads Telegram and not straight to the server. Both readers are also run by the cases of this change, with notices in the form that Telegram sends.
- **No Deferrals.** The look stands on the author’s list of looks after an installation and is reported to the project that ordered the change. The repair itself is whole.
- **Verify the State, Not Its Symbol.** Accepted: the conclusion said every new topic. It now says that the choice also reaches topics made in Telegram, and the cases in which it does not are named.

### Framework generality

A person can save, in the dashboard, with which engine and model new topics start. Until now that held only for topics made in the dashboard or the app, and the page said so.

## Member: A yes to a settings question counts, also when the server restarted in between

- **Harm:** a person answers yes to a settings question, and nothing changes, because the server restarted in between and had the open questions only in its memory. Since 28 December 2026 the agent at least says so and asks again; the person still has to answer twice.
- **Smallest change:** every check of the yes stays as it is and runs again. New is one small file with the open questions, written by the writer that exists. No new address, setting, timer or button.
- **Left out on purpose:** a conversation that moves to another machine still gets a fresh question. A list of several questions, answered with “yes to all”, is not kept over a restart; each question in it still is, and a yes to that question itself counts.

### Summary of the change

ProfileProposalRequests keeps the delivered questions in one file, reads it once at the start and writes the used mark before it applies anything. topicProfileIngress and server.ts pass the path on. The registry of stored data names the file.

### Decision-point inventory

Whether a stored question is still trusted: exact shape, not expired, not dated in the future. Whether a yes may be applied: only after it is on disk as used.

### 1. Over-block

A yes is refused when it cannot be written down, for example on a full disk. The person hears it and can answer again.

### 2. Under-block

Nothing is accepted that was refused before, apart from the one case this is for: the same question, the same owner, the same place, within the same 30 minutes, after a restart.

### 3. Level-of-abstraction fit

Simplest sound route: the store that holds the open questions is the only place that knows when one is delivered or used, so it writes them itself.

### Framework generality

Before an agent changes the settings of a conversation, for example its engine, it asks in the chat, and the person answers that message with yes. The question waits for 30 minutes.

### 4. Signal and authority

It gives no new authority. A stored question changes nothing by itself; the yes of the verified owner is checked as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The note that tells the agent about a lost question stays for expired questions, moved conversations and an unreadable file. The older design page said that a restart voids a question; that sentence no longer holds, its rule about a change of ownership does. Whoever may write the files of the agent could change the stored question, and could already change the settings file itself.

### 6. External surfaces

One owner-only file on the machine, two sentences a person can read in the chat, and two lines in the guide that agents read.

### 7. Multi-machine posture

The file belongs to one machine. It lies in the folder that backups, the sync between machines, commits and the file pages leave out. A question names the machine and the turn of ownership, so a move to another machine voids it on purpose, as before. An ordinary restart does not change that turn: tried with three starts each on two throwaway agents.

### 8. Rollback cost

Reverting the commit brings back questions in memory only. The file then stays unread, holds a handful of rows and harms nothing.

### Conclusion

The person answers once, and one yes still changes a setting at most once. To be looked at after the installation: on a throwaway agent, a question, a restart, a yes, and the same yes once more. One change, and one answer that the question was already answered.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A question leaves the file 30 minutes after it was first asked, with the next question or answer that is written.

### Evidence pointers

tests/unit/profile-proposal-requests.test.ts, tests/e2e/owner-framework-confirm-lifecycle.test.ts. To be looked at after the installation: on a throwaway agent, a question, a restart, a yes, and the same yes once more. One change, and one answer that the question was already answered.

### Seen before

- **Kept over a restart:** the change that was proposed, the text of the question, the numbers of its messages, the place where the conversation runs, when it was first asked, and whether it is used up.
- **Not kept:** a question whose sending was not confirmed, because nobody can answer it; the answers; and the limit on how often questions are sent.
- **Used up first, applied second:** the yes is on disk before anything is changed. If the server stops in between, nothing is applied twice.
- **If the disk does not take the yes,** nothing is changed, the person is told so, and the question stays open.
- **30 minutes stay 30 minutes,** counted from the first question. The restart does not extend them.
- **Every check runs again at the yes:** the verified owner, a reply to exactly that message, one plain yes, the same place of the conversation.
- **A file that cannot be read** means no open questions. The agent then says what it says today and asks again.
- **A second yes to a used question** now hears that the question was already answered. Until now it heard that nothing was applied, which was wrong when the first yes had worked.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. It named five points; each is answered here.

- **Judgment Within Floors.** The 30 minutes are the rule that exists and that each question prints. This change neither shortens nor extends them; it only stops a restart from ending them early.
- **The agent never administers its own safeguards.** Right before the setting is written, the question is made anew from the stored change and must be word for word the stored question, otherwise nothing is written. Changing only the stored change is therefore refused. Whoever rewrites both can write files of the agent, and with that could already write the settings file itself, before this change too. The file is owner-only and no route reads or writes it.
- **Accepted Intake Must Drain.** The gap is the moment between the used mark and the setting. If the server stops exactly there, nothing is changed, and the next yes hears that the question was already answered and that the current settings should be checked. The other order could apply one yes twice, which is worse for an approval. Before this change every open question was lost at a stop, not only one in that moment.
- **Every Authorization Is a Candidate Standing Grant.** The list for “yes to all” was lost at a restart before and still is. Its questions now stay, and a yes to each of them counts. Keeping the list as well would be a second kind of row, and is left out of this small repair.
- **A document may not assert what it cannot keep current.** The older design page describes the state when it was approved. This paper names the sentence that no longer holds, and the two guides that agents really read are corrected here.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 28 December 2026, read on 3ca86472232d03c5a7860879afb62d2f59062dfa

- The reviewer read the whole change, its callers, the start order in server.ts, the writer of the file and both test files.
- Found right: the yes is on disk before anything is applied; a failed write changes nothing and says so; owner, message number, place and expiry are checked again at the yes.
- Said for the record: the older design page may keep its sentence about a restart, as long as this paper names it.
- Read again after the first long run: the entry for the new file in the list of stores is the only difference, and its 30 minutes are the limit the code keeps.

Tier 1. Runtime file: src/core/ProfileProposalRequests.ts, src/core/topicProfileIngress.ts, src/commands/server.ts, src/data/state-coherence-registry.json, src/data/awareness/profile-change-questions.md, src/data/awareness/profile-question-reminder-conversation.md. Test file: tests/unit/profile-proposal-requests.test.ts, tests/e2e/owner-framework-confirm-lifecycle.test.ts.

- **Harm removed.** A person answers yes to a settings question, and nothing changes, because the server restarted in between and had the open questions only in its memory. Since 28 December 2026 the agent at least says so and asks again; the person still has to answer twice.
- **Smallest change.** Every check of the yes stays as it is and runs again. New is one small file with the open questions, written by the writer that exists. No new address, setting, timer or button.
- **Left out on purpose.** A conversation that moves to another machine still gets a fresh question. A list of several questions, answered with “yes to all”, is not kept over a restart; each question in it still is, and a yes to that question itself counts.
- **Over-block and under-block.** Over-block and under-block: which yes counts.
- **Failure.** If the file cannot be read or a row does not have exactly the expected shape, it is left out, one line says so in the log, and the agent asks again. If a new question cannot be written, it works until the next restart. If a yes cannot be written, nothing is applied.
- **Does the server wait?** Nobody waits. One small file is written when a question arrives and when it is used, and read once at the start. No model is asked.
- **Layer and authority.** It gives no new authority. A stored question changes nothing by itself; the yes of the verified owner is checked as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The file belongs to one machine. It lies in the folder that backups, the sync between machines, commits and the file pages leave out. A question names the machine and the turn of ownership, so a move to another machine voids it on purpose, as before. An ordinary restart does not change that turn: tried with three starts each on two throwaway agents.
- **External surfaces.** One owner-only file on the machine, two sentences a person can read in the chat, and two lines in the guide that agents read.
- **Rollback.** Reverting the commit brings back questions in memory only. The file then stays unread, holds a handful of rows and harms nothing.
- LIVE: on with the installation

### Seen before

- **Kept over a restart:** the change that was proposed, the text of the question, the numbers of its messages, the place where the conversation runs, when it was first asked, and whether it is used up.
- **Not kept:** a question whose sending was not confirmed, because nobody can answer it; the answers; and the limit on how often questions are sent.
- **Used up first, applied second:** the yes is on disk before anything is changed. If the server stops in between, nothing is applied twice.
- **If the disk does not take the yes,** nothing is changed, the person is told so, and the question stays open.
- **30 minutes stay 30 minutes,** counted from the first question. The restart does not extend them.
- **Every check runs again at the yes:** the verified owner, a reply to exactly that message, one plain yes, the same place of the conversation.
- **A file that cannot be read** means no open questions. The agent then says what it says today and asks again.
- **A second yes to a used question** now hears that the question was already answered. Until now it heard that nothing was applied, which was wrong when the first yes had worked.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. It named five points; each is answered here.

- **Judgment Within Floors.** The 30 minutes are the rule that exists and that each question prints. This change neither shortens nor extends them; it only stops a restart from ending them early.
- **The agent never administers its own safeguards.** Right before the setting is written, the question is made anew from the stored change and must be word for word the stored question, otherwise nothing is written. Changing only the stored change is therefore refused. Whoever rewrites both can write files of the agent, and with that could already write the settings file itself, before this change too. The file is owner-only and no route reads or writes it.
- **Accepted Intake Must Drain.** The gap is the moment between the used mark and the setting. If the server stops exactly there, nothing is changed, and the next yes hears that the question was already answered and that the current settings should be checked. The other order could apply one yes twice, which is worse for an approval. Before this change every open question was lost at a stop, not only one in that moment.
- **Every Authorization Is a Candidate Standing Grant.** The list for “yes to all” was lost at a restart before and still is. Its questions now stay, and a yes to each of them counts. Keeping the list as well would be a second kind of row, and is left out of this small repair.
- **A document may not assert what it cannot keep current.** The older design page describes the state when it was approved. This paper names the sentence that no longer holds, and the two guides that agents really read are corrected here.

### Framework generality

Before an agent changes the settings of a conversation, for example its engine, it asks in the chat, and the person answers that message with yes. The question waits for 30 minutes.

## Member: A message to an agent name nobody has is refused in plain words

- **Harm:** on 28 December 2026 (UTC), in release 1.3.2881, a new message to an agent name that is in no contact list of the machine asked the owner for an approval. The approval cannot help: it does not find an agent for the name. So a typing mistake became a question to a person, and the agent waited for an answer instead of correcting the name.
- **Smallest change:** the lists that are read exist already, and so does the place where a send is judged. The step comes before the request for approval, reads two files and looks at the pairings. No setting, no stored field and no route is new.
- **Left out on purpose:** sends to paired agents, nicknames, full addresses, a name with the start of an address behind it, two agents with one name, replies, messages on an existing thread, every block, and the approvals themselves.

### Summary of the change

newSendName gives the name of a plain new message. nameNotInContacts looks for it in the nicknames, the known agents and the pairings, only when both files are complete. The check before a send refuses with one fixed sentence and writes one line without the name into the log of refusals.

### Decision-point inventory

One, by fixed rules: does a nickname, a known agent or a pairing have the name, with both files complete. No text is interpreted.

### 1. Over-block

A first contact that only the network knows is refused by name. The answer names the way: the verified full address.

### 2. Under-block

When a contact list is damaged, or a message names a thread, an unknown name still leads to a request for approval.

### 3. Level-of-abstraction fit

Simplest sound route: the check before a send, after the rule for paired agents and before the request for approval, because only there the request can be avoided.

### Framework generality

The answer comes from the server and is the same for agents on claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

A refusal is added for a send that had no recipient. Nothing is allowed that was not allowed before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The refusal of a send to a session of the same agent comes first. The rule for paired agents comes next, so a verified pairing is never called missing. The later check at the send itself is unchanged.

### 6. External surfaces

The answer of the check before a send. No route, setting or page is new.

### 7. Multi-machine posture

The step runs on the machine where the session runs and reads the contacts of that machine. A call that another machine passes on is not judged by its contacts.

### 8. Rollback cost

Revert the commit. Unknown names lead to a request for approval again; nothing stored has to be undone.

### Conclusion

A name nobody here has is answered at once and without a question to a person, and no real contact is called missing because a list is damaged. One question to a person less for every name that is not found. The step reads two small files and asks no model.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One answer per call. Nothing is stored that has to be ended, and the sentence says what to change before another try.

### Evidence pointers

tests/integration/trust-governed-effects-routes.test.ts. One question to a person less for every name that is not found. The step reads two small files and asks no model.

### Seen before

- **Searched:** who decides about a new message to another agent, which lists turn a name into an address, and who else reads those lists.
- **Found:** the lookup gives the same empty answer when nobody has the name, when two agents have it and when a list cannot be read, and all three ended in a request for approval.
- **Not a repeat:** the refusal of a send to a session of the same agent stands beside it and is unchanged.
- **Honest limit:** the network is not asked. Its search gives an empty list for a real no and for a timeout alike, so it cannot show that a name is missing.

### Constitution check

One completed run on 28 December 2026 at 02:57 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **A name that is only known on the network is refused by a fixed rule (Structure Decides Alone Only on an Exact Match)?** Yes, by name only, and the answer names the way that works: the verified full address. The rule compares exact names in lists that were read whole. The network search could not decide this better: it gives the same empty list for a real no and for a timeout, so a network-only name can be neither confirmed nor excluded there. No right is taken away, because an approval given for such a name found no agent for it either.
- **Only the contacts of the machine where the session runs are read (Always a Multi-Machine Entity)?** True, and the answer says so: "in the contacts available here". It does not claim that nobody has the name. A contact that only another machine of the agent holds is reached by its full address. A call that another machine passes on is not judged by the contacts of the receiving machine.
- **With a damaged list the request for approval stays (Self-Unblock Before Escalating)?** Yes, on purpose. A damaged list cannot show that a name is missing, and saying so could hide a real contact. That path is as it was before; this change only removes the question where the lists are whole.

### Second-pass review

**Reviewer:** Identity and Security, a session that did not write the change, named the limits before the code and read it in full on 28 December 2026.

**Verdict:** PASS on the code

1. The first reading found one gap: a damaged list can still be read by the program and then looks like a short one, so a real contact could be called missing. Now the refusal needs a complete list, with a case for each kind of damage.
2. Checked and found good: an agent known only to the trust records gets the same answer as a name nobody has, both compared side by side. Every other caller of the two lists gets what it got before.
3. After that reading an older case turned red in the test run: the name of a paired agent that a second agent also uses was called missing. Pairings now count as contacts. The same session read this difference, and its verdict stands on the repaired version.

Tier 1. Runtime file: src/server/routes.ts, src/threadline/StandingPeerSend.ts, src/threadline/ThreadlineNicknames.ts, src/threadline/peerFingerprint.ts, site/src/content/docs/reference/api.md. Test file: tests/integration/trust-governed-effects-routes.test.ts.

- **Harm removed.** On 28 December 2026 (UTC), in release 1.3.2881, a new message to an agent name that is in no contact list of the machine asked the owner for an approval. The approval cannot help: it does not find an agent for the name. So a typing mistake became a question to a person, and the agent waited for an answer instead of correcting the name.
- **Smallest change.** The lists that are read exist already, and so does the place where a send is judged. The step comes before the request for approval, reads two files and looks at the pairings. No setting, no stored field and no route is new.
- **Left out on purpose.** Sends to paired agents, nicknames, full addresses, a name with the start of an address behind it, two agents with one name, replies, messages on an existing thread, every block, and the approvals themselves.
- **Over-block and under-block.** Over-block: an agent that was never a contact here and is known only on the network can no longer be asked for by its name. Its full address works as before. Under-block: a damaged list leads to the request for approval, as today.
- **Failure.** A list that is missing, cannot be read or has a row without a name proves nothing, and the send takes the path it had before. A nickname file that does not exist counts as empty.
- **Does the server wait?** No wait, no repeat and no timer is added.
- **Layer and authority.** A refusal is added for a send that had no recipient. Nothing is allowed that was not allowed before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The step runs on the machine where the session runs and reads the contacts of that machine. A call that another machine passes on is not judged by its contacts.
- **External surfaces.** The answer of the check before a send. No route, setting or page is new.
- **Rollback.** Revert the commit. Unknown names lead to a request for approval again; nothing stored has to be undone.
- LIVE: on with the installation.

### Seen before

- **Searched:** who decides about a new message to another agent, which lists turn a name into an address, and who else reads those lists.
- **Found:** the lookup gives the same empty answer when nobody has the name, when two agents have it and when a list cannot be read, and all three ended in a request for approval.
- **Not a repeat:** the refusal of a send to a session of the same agent stands beside it and is unchanged.
- **Honest limit:** the network is not asked. Its search gives an empty list for a real no and for a timeout alike, so it cannot show that a name is missing.

### Constitution check

One completed run on 28 December 2026 at 02:57 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **A name that is only known on the network is refused by a fixed rule (Structure Decides Alone Only on an Exact Match)?** Yes, by name only, and the answer names the way that works: the verified full address. The rule compares exact names in lists that were read whole. The network search could not decide this better: it gives the same empty list for a real no and for a timeout, so a network-only name can be neither confirmed nor excluded there. No right is taken away, because an approval given for such a name found no agent for it either.
- **Only the contacts of the machine where the session runs are read (Always a Multi-Machine Entity)?** True, and the answer says so: "in the contacts available here". It does not claim that nobody has the name. A contact that only another machine of the agent holds is reached by its full address. A call that another machine passes on is not judged by the contacts of the receiving machine.
- **With a damaged list the request for approval stays (Self-Unblock Before Escalating)?** Yes, on purpose. A damaged list cannot show that a name is missing, and saying so could hide a real contact. That path is as it was before; this change only removes the question where the lists are whole.

### Framework generality

The answer comes from the server and is the same for agents on claude-code, codex-cli, gemini-cli and any other framework.
