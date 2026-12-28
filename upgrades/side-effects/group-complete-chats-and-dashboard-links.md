# Side-Effects Review — Group: chats are complete without Telegram on every machine, and dashboard links arrive

**Version / slug:** `group-complete-chats-and-dashboard-links`

**Change class:** correction — corrects: observed: on 27 December 2026 every read of a Telegram chat over all machines named a machine without Telegram as failed, although it had answered at once and held nothing; The agent filed the link for a requested project dashboard as an ordinary notice. Telegram received nothing to pin. — surface: the pages of a Telegram chat over all machines and One silent link in the corresponding Telegram topic.

1. **Harm, one per member:** (1) An agent can run on several machines, and one of them may have no Telegram. That machine was named as missing on every page of every chat. The apps then take the page as incomplete: a removed message stays on the screen and an empty chat never counts as empty. (2) The owner asked for a project dashboard, and the agent filed its link as an ordinary notice. Telegram received nothing to pin, so the dashboard stood nowhere in the topic.
2. **Smallest change:** (1) The machine that is asked says in one more field that it holds no message file. The machine that asks takes only this answer as an empty page. LIVE: on when both machines have the new version. (2) The project app sends its built-in link silently to the project topic. The delivery check compares the topic and the exact link again after storage or transfer to another machine. LIVE: on with the installation.
3. **Left out:** (1) Every other refusal, the older way with a token, the answer of a machine with Telegram, the topic list and the hand-over of a moved conversation. (2) Other notices keep their settings. No custom app link is sent, and no dashboard is turned on by itself.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A machine without Telegram does not make a chat incomplete | group-complete-chats-and-dashboard-links.md | upgrades/side-effects/complete-chats-and-dashboard-links.eli16.md |
| The link of a requested dashboard reaches its topic | group-complete-chats-and-dashboard-links.md | upgrades/side-effects/complete-chats-and-dashboard-links.eli16.md |

S1890 and S1866 both change src/commands/server.ts, one the answer about old messages, the other the sending of a dashboard link. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a machine without Telegram say that it holds nothing and one sends the link of a requested dashboard to its topic, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the chat pages a revert does. For the dashboard link a revert does.

## Side-effects questions

1. **Over-block:** A machine that still holds a message file from an earlier time stays named, also when no message of this chat is in it. A link that was held is tried again only a day later.
2. **Under-block:** Messages restored from another machine lie in another place and are not looked for; the machine they came from still holds them. An older second machine keeps the link quiet until it has the new version.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The answer goes the signed way between the machines of one agent, as before. Only the two built-in links for exactly this topic pass; every other text is filed as before. See docs/signal-vs-authority.md.
5. **Interactions:** S1890 and S1866 both change src/commands/server.ts, one the answer about old messages, the other the sending of a dashboard link, in two places far apart; neither uses what the other one adds. The answer goes the same signed way between the machines as before, with one more field. The link goes through the same delivery check as every notice, with a kind of its own.
6. **External surfaces:** The signed answer between machines has one more field, files; One new kind of notice, Pinned project dashboards.
7. **Multi-machine posture:** Both machines need the new version before the name goes away. The machine that acts sends the link; topic and link are compared again when another machine delivers it.
8. **Rollback cost:** revert the commit, or one member's files. The machine is named as missing again; no record is written. The link is filed quietly again; a pinned message stays.

## Framework generality

The chat pages are the same for every framework. The project apps are the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The machine without Telegram, joined with main, on 27 December 2026: without the repair but with the new tests 35 of 39 cases of the three test files pass and exactly four fail. With it all 1145 cases of the 97 named files pass, none skipped.
- The dashboard link, joined with main, on 27 December 2026: without the repair but with the new tests 128 of 134 cases of the four test files pass and exactly six fail. With it all 1253 cases of the 57 named files pass, none skipped.

## 6b. Operator-surface quality

No new words on any screen; the note about the missing machine goes away. The topic of the project gets one silent message.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The file is looked at when a page is read; no timer is added. The link is tried at most once a day until it is delivered; no timer is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A machine without Telegram counted as failed; now its answer that it holds nothing counts. The link was an ordinary notice; now it has a kind of its own.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the machine without Telegram; one run for the dashboard link), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, one possible point, answered in the record, Four review points, all addressed in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A machine without Telegram no longer makes a chat incomplete

- **Harm:** An agent can run on several machines, and one of them may have no Telegram. That machine was named as missing on every page of every chat. The apps then take the page as incomplete: a removed message stays on the screen and an empty chat never counts as empty.
- **Smallest change:** the machine that is asked says in one more field that it holds no message file. The machine that asks takes only this answer as an empty page.
- **Left out on purpose:** every other refusal, the older way with a token, the answer of a machine with Telegram, the topic list, and the hand-over of a moved conversation.

### Summary of the change

topicHistoryPull.ts: without Telegram the handler looks at the message file of the machine. It says no-telegram with files: 0 when there is none, and telegram-off when there may be messages. server.ts hands over the path. routes.ts turns exactly the first answer into an empty page before the general rule for refusals, so the memory of S1863 replaces the last page by the empty one.

### Decision-point inventory

One, by a fixed rule: does the message file exist with content? No model is asked.

### 1. Over-block

A machine without Telegram that still has a message file stays named on every page, as today.

### 2. Under-block

Messages that were restored from another machine lie in another place and are not looked for here. The machine they came from still holds them and shows them itself.

### 3. Level-of-abstraction fit

Simplest sound route: the server on both sides, because the apps take the list of missing machines from it.

### Framework generality

No framework difference. The server reads Telegram messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

### 4. Signal and authority

None is added. The right to a chat is checked before any machine is asked, and only a signed answer from a registered machine can carry the new field. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The apps need no update and no exception for this word. With waiting=1 a machine that stays named has the state failed, so pool.readAgainMs is absent when it is the only one, and no app asks again because of it.

### 6. External surfaces

GET /telegram/topics/N/messages with scope=pool: such a machine is in neither pool.failed nor pool.waiting. In the signed answer between machines there is one new field, files, and one new word, telegram-off.

### 7. Multi-machine posture

Each machine speaks only for its own message file. Both machines need this version: the answer of an older one has no such field and is treated as before.

### 8. Rollback cost

Revert the commit. There is no file, no setting and no stored state to clean up. A machine with the older code ignores the new field.

### Conclusion

A machine that has nothing to add no longer makes every chat page incomplete. A machine that may hold old messages stays named. One look at one file name, and only on a machine without Telegram.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The answer is made anew at every read. When a machine gets Telegram, it answers with its own messages from then on.

### Evidence pointers

tests/unit/topicHistoryPull.test.ts, tests/integration/pool-reads-signed.test.ts, tests/e2e/session-transcript-pull-alive.test.ts. One look at one file name, and only on a machine without Telegram.

### Seen before

- **Searched:** who answers "no-telegram", who reads that word, where a machine keeps the messages of its chats, and all tests that name it.
- **Found:** two answers carry the word. Only the one for chat pages leads to a machine being named as missing; the other one belongs to a moved conversation and stays.
- **Not a repeat:** the topic list already counts a machine with no topics as answered. Nothing did the same for the messages of a chat.
- **Honest limit:** tested between two small servers over the signed link, not between real machines. To be looked at after the installation: one chat page read over all machines.

### Constitution check

One completed run on the final record on 27 December 2026 at 17:01 Pacific, 113 standards, one possible point, the first below. A run on the draft a few seconds earlier had raised the other three; the record has answered them since:

- **Not proven between real machines (Live-User-Channel Proof Before Done):** correct, and the record says so. The real routes run between two servers over the signed link. On real machines it can only be seen once both have this version; the look is entered in the list of looks owed after an installation.
- **One file stands for everything (Verify the State, Not Its Symbol):** the file is the state here. It is the place where the Telegram part writes every message of a chat, and a machine with Telegram shows a chat page from exactly there. Messages restored from another machine lie elsewhere; a machine without Telegram has never shown them, and the machine they came from still does.
- **A refusal becomes an empty page (A Refusal Stays a Refusal):** the answer was no refusal of access. The machine says that it has no Telegram and, new, that it holds nothing. A refusal of rights, a malformed question, an old message file and an answer without the new field stay what they are and keep the machine named. The remembered page goes because the machine itself now says that it holds none.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation with an owner: one chat page read over all machines, once both sides have this version.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code on 27 December 2026. Ladder Operations read it as well.

**Verdict:** PASS

1. Only the answer "no-telegram" together with files 0 becomes an empty page. The bare word of an older version, a message file with content and a file that cannot be looked at stay named.
2. The file that is looked at is the very path that the Telegram part writes.
3. The empty page replaces the remembered one, and scrolling back goes the same way.
4. Messages restored from another machine lie in another place. The machine they came from still holds them; the record names this under its limits.
5. To be looked at after the installation: one chat page read over all machines. The name goes away only when both machines have the new version.

Tier 1. Runtime file: src/core/topicHistoryPull.ts, src/server/routes.ts, src/commands/server.ts. Test file: tests/unit/topicHistoryPull.test.ts, tests/integration/pool-reads-signed.test.ts, tests/e2e/session-transcript-pull-alive.test.ts.

- **Harm removed.** An agent can run on several machines, and one of them may have no Telegram. That machine was named as missing on every page of every chat. The apps then take the page as incomplete: a removed message stays on the screen and an empty chat never counts as empty.
- **Smallest change.** The machine that is asked says in one more field that it holds no message file. The machine that asks takes only this answer as an empty page.
- **Left out on purpose.** Every other refusal, the older way with a token, the answer of a machine with Telegram, the topic list, and the hand-over of a moved conversation.
- **Over-block and under-block.** Over-block: a machine with an old message file stays named as missing, also when nothing in it belongs to this chat. Under-block: a machine whose message file was deleted by hand counts as holding nothing, which is then true.
- **Failure.** If the file cannot be looked at, the machine is named as missing, as before.
- **Does the server wait?** No. One look at a file name, no reading.
- **Layer and authority.** None is added. The right to a chat is checked before any machine is asked, and only a signed answer from a registered machine can carry the new field. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine speaks only for its own message file. Both machines need this version: the answer of an older one has no such field and is treated as before.
- **External surfaces.** GET /telegram/topics/N/messages with scope=pool: such a machine is in neither pool.failed nor pool.waiting. In the signed answer between machines there is one new field, files, and one new word, telegram-off.
- **Rollback.** Revert the commit. There is no file, no setting and no stored state to clean up. A machine with the older code ignores the new field.
- LIVE: on with the installation

### Seen before

- **Searched:** who answers "no-telegram", who reads that word, where a machine keeps the messages of its chats, and all tests that name it.
- **Found:** two answers carry the word. Only the one for chat pages leads to a machine being named as missing; the other one belongs to a moved conversation and stays.
- **Not a repeat:** the topic list already counts a machine with no topics as answered. Nothing did the same for the messages of a chat.
- **Honest limit:** tested between two small servers over the signed link, not between real machines. To be looked at after the installation: one chat page read over all machines.

### Constitution check

One completed run on the final record on 27 December 2026 at 17:01 Pacific, 113 standards, one possible point, the first below. A run on the draft a few seconds earlier had raised the other three; the record has answered them since:

- **Not proven between real machines (Live-User-Channel Proof Before Done):** correct, and the record says so. The real routes run between two servers over the signed link. On real machines it can only be seen once both have this version; the look is entered in the list of looks owed after an installation.
- **One file stands for everything (Verify the State, Not Its Symbol):** the file is the state here. It is the place where the Telegram part writes every message of a chat, and a machine with Telegram shows a chat page from exactly there. Messages restored from another machine lie elsewhere; a machine without Telegram has never shown them, and the machine they came from still does.
- **A refusal becomes an empty page (A Refusal Stays a Refusal):** the answer was no refusal of access. The machine says that it has no Telegram and, new, that it holds nothing. A refusal of rights, a malformed question, an old message file and an answer without the new field stay what they are and keep the machine named. The remembered page goes because the machine itself now says that it holds none.
- **The look afterwards (No Deferrals):** it is entered in the list of looks owed after an installation with an owner: one chat page read over all machines, once both sides have this version.

### Framework generality

No framework difference. The server reads Telegram messages for the apps; whether a session runs on claude-code, codex-cli, gemini-cli or another framework plays no part.

## Member: The link of a requested project dashboard reaches its topic

- **Harm:** The agent filed the link for a requested project dashboard as an ordinary notice. Telegram received nothing to pin.
- **Smallest change:** The project app sends its built-in link silently to the project topic. The delivery check matches the destination and the exact link again after storage or transfer to another machine.
- **Left out on purpose:** Other notices keep their settings. This change does not send custom app links or turn on a dashboard by itself.

### Summary of the change

The agent filed the link for a requested project dashboard as an ordinary notice. Telegram received nothing to pin. The project app sends its built-in link silently to the project topic. The delivery check matches the destination and the exact link again after storage or transfer to another machine. Other notices keep their settings. This change does not send custom app links or turn on a dashboard by itself.

### Decision-point inventory

The machine holding the lease records an action only for an attached project with a measured summary. The acting machine must record the pending step before sending. A project link cannot count as the answer to a person.

### 1. Over-block

A missed request or a known hold can be retried after a day. If delivery is uncertain the agent sends no second copy. A changed public address uses the existing message.

### 2. Under-block

Other notices keep their settings. This change does not send custom app links or turn on a dashboard by itself.

### 3. Level-of-abstraction fit

Simplest sound route: The project app sends its built-in link silently to the project topic. The delivery check matches the destination and the exact link again after storage or transfer to another machine.

### Framework generality

The same project app model serves every agent framework.

### 4. Signal and authority

The machine holding the lease records an action only for an attached project with a measured summary. The acting machine must record the pending step before sending. A project link cannot count as the answer to a person. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The machine holding the lease records an action only for an attached project with a measured summary. The acting machine must record the pending step before sending. A project link cannot count as the answer to a person.

### 6. External surfaces

One silent link in the corresponding Telegram topic.

### 7. Multi-machine posture

The machine holding the lease records an action only for an attached project with a measured summary. The acting machine must record the pending step before sending. A project link cannot count as the answer to a person. An older peer may keep an unfamiliar link quiet. The next automatic attempt is eligible after a day.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The project app sends its built-in link silently to the project topic. The delivery check matches the destination and the exact link again after storage or transfer to another machine. An isolated check of the installed notification policy recorded an invented dashboard link quietly and returned no message number. The delivery cases use invented topics and a simulated Telegram connection.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A missed request or a known hold can be retried after a day. If delivery is uncertain the agent sends no second copy. A changed public address uses the existing message.

### Evidence pointers

tests/unit/ProjectAppsRuntime.test.ts, tests/unit/notification-selectivity.test.ts, tests/unit/telegram-origin/origin-service.test.ts, tests/e2e/project-apps-alive.test.ts. An isolated check of the installed notification policy recorded an invented dashboard link quietly and returned no message number. The delivery cases use invented topics and a simulated Telegram connection.

### Seen before

- **Searched:** src/server/ProjectAppsRuntime.ts, src/commands/server.ts, src/messaging/NotificationSelectivityGate.ts, src/messaging/notificationCategories.ts.
- **Found:** The agent filed the link for a requested project dashboard as an ordinary notice. Telegram received nothing to pin.
- **Differs:** The project app sends its built-in link silently to the project topic. The delivery check matches the destination and the exact link again after storage or transfer to another machine.

### Constitution check

The conformance review checked 113 standards and raised four points.

1. Judgment Within Floors. The day limits unattended retries after a known hold. A person can retry immediately from the project. The periodic reader may call after every sample, so retrying on every sample could repeatedly post. An uncertain outcome remains ineligible.
2. Boundaries. The metrics project requested the first measured reading as the event that announces the dashboard. The browser link remains available during setup. A new link in a chat should lead to something the person can use.
3. Team access. The destination is the existing project topic. Members of that conversation can see the title and address. The message contains no measurements or access token. Opening it still requires dashboard access and the project reader must enforce the owner's sharing choices. A pin grants no membership.
4. Live proof. The isolated delivery check identifies the failure, and simulated delivery tests cover the correction. Silent arrival and pinning in a dedicated test chat remain unverified until the installed check.

### Second-pass review

**Reviewer:** No Security Stalls.

**Verdict:** PASS by code review on 02f10963 with tests from 1250b113 on sealed 0762dabf, 27 December 2026. This review supersedes the review of 968a5472.

The reviewer checked the full day between attempts, the protection against another send when delivery is uncertain and the exact match for the project link. Tests cover an immediate check, eleven minutes later and the next day. A copied or relayed link still belongs to its own topic and never counts as a reply to a person.

An older second machine keeps the link quiet. The next try comes a day later. The installed pin still needs a visual check.

The reviewer verified that the receiving service checks the signature of a distinct peer in the relay test. Production code is unchanged since the previous review. Operations accepts the five missing-function failures only for the approved names and messages.

Tier 1. Runtime file: src/server/ProjectAppsRuntime.ts, src/commands/server.ts, src/messaging/NotificationSelectivityGate.ts, src/messaging/notificationCategories.ts, docs/notification-default-posture-baseline.json. Test file: tests/unit/ProjectAppsRuntime.test.ts, tests/unit/notification-selectivity.test.ts, tests/unit/telegram-origin/origin-service.test.ts, tests/e2e/project-apps-alive.test.ts.

- **Harm removed.** The agent filed the link for a requested project dashboard as an ordinary notice. Telegram received nothing to pin.
- **Smallest change.** The project app sends its built-in link silently to the project topic. The delivery check matches the destination and the exact link again after storage or transfer to another machine.
- **Left out on purpose.** Other notices keep their settings. This change does not send custom app links or turn on a dashboard by itself.
- **Over-block and under-block.** A missed request or a known hold can be retried after a day. If delivery is uncertain the agent sends no second copy. A changed public address uses the existing message.
- **Failure.** A missed request or a known hold can be retried after a day. If delivery is uncertain the agent sends no second copy. A changed public address uses the existing message.
- **Does the server wait?** No new polling loop or delay is added.
- **Layer and authority.** The machine holding the lease records an action only for an attached project with a measured summary. The acting machine must record the pending step before sending. A project link cannot count as the answer to a person. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine holding the lease records an action only for an attached project with a measured summary. The acting machine must record the pending step before sending. A project link cannot count as the answer to a person. An older peer may keep an unfamiliar link quiet. The next automatic attempt is eligible after a day.
- **External surfaces.** One silent link in the corresponding Telegram topic.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: On a test project with a test topic, check one silent message and one pin after the first measured result, then change the address and check the same message number.

### Seen before

- **Searched:** src/server/ProjectAppsRuntime.ts, src/commands/server.ts, src/messaging/NotificationSelectivityGate.ts, src/messaging/notificationCategories.ts.
- **Found:** The agent filed the link for a requested project dashboard as an ordinary notice. Telegram received nothing to pin.
- **Differs:** The project app sends its built-in link silently to the project topic. The delivery check matches the destination and the exact link again after storage or transfer to another machine.

### Constitution check

The conformance review checked 113 standards and raised four points.

1. Judgment Within Floors. The day limits unattended retries after a known hold. A person can retry immediately from the project. The periodic reader may call after every sample, so retrying on every sample could repeatedly post. An uncertain outcome remains ineligible.
2. Boundaries. The metrics project requested the first measured reading as the event that announces the dashboard. The browser link remains available during setup. A new link in a chat should lead to something the person can use.
3. Team access. The destination is the existing project topic. Members of that conversation can see the title and address. The message contains no measurements or access token. Opening it still requires dashboard access and the project reader must enforce the owner's sharing choices. A pin grants no membership.
4. Live proof. The isolated delivery check identifies the failure, and simulated delivery tests cover the correction. Silent arrival and pinning in a dedicated test chat remain unverified until the installed check.

### Framework generality

The same project app model serves every agent framework.
