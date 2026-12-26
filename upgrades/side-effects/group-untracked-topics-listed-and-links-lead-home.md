# Side-Effects Review — Group: the project list names untracked topics, a finished project links to its conversation, and a removed browser is told so

**Version / slug:** `group-untracked-topics-listed-and-links-lead-home`

**Change class:** correction — corrects: observed: a read of the project list on 25 December 2026 showed that topics with an active project were missing; the daily note of 23 December 2026 listed five finished projects, each with a link to the dashboard, although each project has a conversation in Telegram; on 25 December 2026 the page of a removed browser stayed on "Conversations could not be loaded" and never said that the browser was removed — surface: the project list on the Work page and in the phone app and the daily note of the Chief of Staff and dashboard/console/browser-device.js

1. **Harm, one per member:** (1) The project list knew only the projects the Chief of Staff tracks and still called itself complete. Topics with an active project in the registry were missing, seen in a read of the list on 25 December 2026. (2) The daily note asks the owner to confirm finished projects, and the link under each one left Telegram and opened the dashboard, although the conversation is in Telegram, where the note is read. Seen on 23 December 2026, five times in one note. (3) A person whose browser was removed could stay on "Conversations could not be loaded. Try again." and was never told why. Seen once, on 25 December 2026, in a hosted test run on main; the same page was then produced on purpose in a real test browser.
2. **Smallest change:** (1) Each topic with an active project that nobody tracks is one more row under the name of the topic, with the words "Recorded as active, no progress check" and nothing to press. The conversation tree and the list use one rule for what counts. (2) A project with a topic in Telegram is linked to that topic, and the link is called "Conversation". App and Slack conversations keep the console page and the word "Details". (3) A browser key that is gone at the moment of sending is answered like a refused call, so the page asks why and shows the card it already has. Two lines and a comment.
3. **Left out:** (1) Paused and finished records, records without a topic, any new tracking, and changes to the console page or the phone app. (2) The Done button, the points to judge, the evidence, the counts and when the note is sent. The line about a project that waits for the owner uses the same link; its words stay. (3) New texts, the saved messages, the server, and a longer waiting time in the older test.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Every topic with an active project in the registry is one row in the project list, without actions | group-untracked-topics-listed-and-links-lead-home.md | upgrades/side-effects/untracked-topics-listed-and-links-lead-home.eli16.md |
| In the daily note a project with a Telegram topic is linked to that topic, called Conversation | group-untracked-topics-listed-and-links-lead-home.md | upgrades/side-effects/untracked-topics-listed-and-links-lead-home.eli16.md |
| The Conversations page of a removed browser shows the card for a new set-up, not an error with a retry that cannot succeed | group-untracked-topics-listed-and-links-lead-home.md | upgrades/side-effects/untracked-topics-listed-and-links-lead-home.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or in a test run, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A record in the registry that is out of date still gives a row. No message is held back or shortened by the new link. A refusal that turns out not to be a removal leads to the same retry and the same words as before.
2. **Under-block:** A project without a topic, or a paused one, is still not in the list. Records that exist only on another machine are named as not checked only when the registry here is empty. The General topic has no address of its own of this kind and keeps the console page. A picture or an attachment is fetched another way and fails there as before; the next read of the page shows the card.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Cards of such a project now stand under its row. The alignment review reads the registry itself and skips the new rows, so no project is counted twice by them. The word follows the finished address, so word and target do not come apart. In a team the link opens only for members of the Telegram group; it gives nobody access. The part for saved messages treats a refusal and an unreachable agent alike, so nothing changes there. An urgent stop that finds the key gone now says that it was refused and that the text is still there.
6. **External surfaces:** the answer of GET /work/projects and its phone version, for the owner only; the daily note of the Chief of Staff in Telegram; the Conversations page in the browser, with texts that exist already.
7. **Multi-machine posture:** the registry of projects belongs to one computer; if it is empty while the agent runs on others too, the answer names the records it did not check. The link in the note is the same on every computer that serves the same group. The key of a browser lives in that browser.
8. **Rollback cost:** revert the commit, or one member's files. No migration; nothing is stored differently.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server builds the list and writes the note, and the page runs in the browser of the person.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The project list: 77 test files pass on a second machine, joined with main (1,189 unit, 379 integration and 72 end-to-end cases; 6 more are switched off in main itself). The old program with the new cases fails exactly fifteen.
- The link: 48 test files pass on a second machine, joined with main (1,252 unit, 51 integration and 20 end-to-end cases; 6 more are switched off in main itself). The old program with the new cases fails exactly eight.
- The removed browser: 153 test files on a second machine, joined with main; 17,387 unit, 203 integration and 44 end-to-end cases pass, and the three known voice cases are left out there. The old program fails exactly the one new case.

## 6b. Operator-surface quality

No new button and no new page. New are the words on the rows of untracked topics and the word Conversation in the daily note.

## 6c. Delight the user

A project is not missing from the list only because nobody checks it, a link stays where the owner is reading, and a removed browser shows the way back instead of an error.

Before: upgrades/side-effects/shots/a-removed-browser-is-told-so/before-390.png
After: upgrades/side-effects/shots/a-removed-browser-is-told-so/after-390.png
Before: upgrades/side-effects/shots/a-removed-browser-is-told-so/before-1280.png
After: upgrades/side-effects/shots/a-removed-browser-is-told-so/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The page asks the agent once for each refused call and retries as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25 and 2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 and 26 December 2026, all three runs completed; every point is answered in the member's record: one run for the project list, six points, answered in the record, one run for the link, three points, answered in the record, one run for the removed browser, three points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/a-removed-browser-is-told-so/before-390.png, upgrades/side-effects/shots/a-removed-browser-is-told-so/before-1280.png show the page with the error, the button for trying again and nothing about the removal; upgrades/side-effects/shots/a-removed-browser-is-told-so/after-390.png, upgrades/side-effects/shots/a-removed-browser-is-told-so/after-1280.png show the words This browser was removed and the card for setting it up again.

## Member: The project list shows topics whose active project nobody tracks

- **Harm:** the owner opens the project list and misses projects that have a topic and are recorded as active. The list knew only what the Chief of Staff tracks. It still called itself complete, so nothing told the owner that something was missing.
- **Smallest change:** each topic with an active project in the registry that nobody tracks is one more row, under the name of the topic. The row says "Recorded as active, no progress check" and offers nothing to press. A tracked project stays exactly as it was. The conversation tree already had the rule which records count; both now use the same one.
- **Left out on purpose:** paused and finished records (they stay off the page, so the list is not every record there is), records without a topic, any new tracking, the buttons, the console page and the phone app. A tracked project that also has a registry record was counted twice in the alignment review before, and still is.

### Summary of the change

src/core/workFrontDoorsGraph.ts gives the rule which registry records count as active topics a function of its own, used by the tree and the list. src/server/workProjectsRoutes.ts adds the rows and names what could not be read. src/server/routes.ts hands over the registry, the topic names and the topic of the Chief of Staff. src/intentAlignment/runtime.ts skips rows without actions, because it reads the registry itself. The spec and the note for agents say the same. Tier 1.

### Decision-point inventory

One: whether a topic gets a row. It is decided by three stored facts: the record is active, it names a topic, and the Chief of Staff does not track that topic. No text is judged.

### 1. Over-block

Nothing is blocked. A record that is out of date still gives a row.

### 2. Under-block

A project without a topic, or one that is paused, is still not in the list.

### 3. Level-of-abstraction fit

Simplest sound route: the server, which already builds the list for every surface. Changing each page would have meant three changes with three rules. Starting tracking for every topic would have made the list right by creating checks nobody asked for.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list is built by the server.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Cards of such a project now stand under its row and no longer among the loose cards. The offer to add an app, which the route puts on every project, is left out on the new rows, because it would be refused there. The conversations page may now call its group a project. The alignment review would have counted these projects twice, so it skips the new rows. Accepting their topic numbers there instead was considered and dropped: a finished record would have pushed a tracked project of the same topic out of the review.

### 6. External surfaces

The answer of GET /work/projects and its phone version, for the owner. The new rows leave out the fields that an older server did not send either, which is how the page and the app know that there is nothing to press. The released phone and Mac apps were read by their own session and accept both. A member or guest still gets an empty answer.

### 7. Multi-machine posture

The registry belongs to one machine. If it is empty and the agent runs on more machines, the answer says that the project records of the other machines were not checked. Records that exist only on another machine beside a filled registry here are not noticed; one list for all machines is the work of docs/specs/project-roster-shadow-inventory.md.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The change only adds rows that say what is recorded, and says when something could not be read. Shown on 25 December 2026 with made-up projects through the real server: before the change a topic with two active records was not in the list, with the change it is there once, and the tracked project beside it is unchanged.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/unit/intent-alignment-wiring.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. Shown on 25 December 2026 with made-up projects through the real server: before the change a topic with two active records was not in the list, with the change it is there once, and the tracked project beside it is unchanged.

### Seen before

- **Searched:** every reader of the project list (Work page, conversations, chats, alignment review, phone), the specs of the Work page, the roster comparison, and open changes in the same files.
- **Found:** the conversation tree has shown such topics since November by a rule of its own (work-front-doors.md, "Projects registry placement"). The Work list did not follow it.
- **Differs:** the tree leaves out a topic with two active records, because it must not guess a title. The list shows it once, because its title is the name of the topic.

### Constitution check

One completed run, 112 standards, six possible points. Two led to better words in the record; four are answered here. No code changed.

- **The registry belongs to one machine; why is it not shared?** It is stored per machine today, and this change does not alter that. One list for all machines is the work of the project roster (docs/specs/project-roster-shadow-inventory.md, which stages it and reads first). Until then the list shows what this machine knows.
- **A filled registry here proves nothing about another machine.** Right, and the record says so openly. A lasting line "could not check" on every agent with two machines would say nothing new after the first day and would hide a real failure to read. So the line appears where the gap is certain to matter: the registry here is empty and other machines exist.
- **Does it serve a team?** The rule that only the owner gets project names is older than this change (work-front-doors.md 4.4) and is not altered. A record in the registry carries no sharing grant, so there is nothing by which a member could be shown one of these rows.
- **Shown only with made-up projects.** Right for the time before landing. After the installation the owner of the project list compares the real page with the real topics; that look is entered as owed.
- **The source of the complaint.** The record no longer names a complaint. It names what the list did wrong and the day on which a read of the list showed it; who asked for the change stands on the internal order.
- **Why is this the simplest route?** The record names the smaller and the larger way: changing each page would need three rules, and starting tracking for every topic would create work nobody asked for.

### Second-pass review

**Reviewer:** Jobs and Projects, a session that did not write the change. It owns the project list and read the whole difference twice on 25 December 2026. Ladder Operations reads the package before it is accepted, because src/server/routes.ts changes.

**Verdict:** PASS on the content, by reading. One fault was found and repaired.

1. The route offers "Add app" on every row after the list is built. The new rows had it too, and the tap would have been refused. The route now leaves them out, and a case goes through the route.
2. The first advice for the alignment review was to accept the topic number as text. A finished record would then have pushed a tracked project of the same topic out of the review. The reviewer agreed with skipping the new rows instead.
3. Paused records stay off the page; the change says so.

Tier 1. Runtime file: src/server/workProjectsRoutes.ts, src/server/routes.ts, src/core/workFrontDoorsGraph.ts, src/intentAlignment/runtime.ts. Test file: tests/unit/work-projects-read.test.ts, tests/unit/intent-alignment-wiring.test.ts, tests/e2e/project-roster-inventory-alive.test.ts.

- **Harm removed.** The owner opens the project list and misses projects that have a topic and are recorded as active. The list knew only what the Chief of Staff tracks. It still called itself complete, so nothing told the owner that something was missing.
- **Smallest change.** Each topic with an active project in the registry that nobody tracks is one more row, under the name of the topic. The row says "Recorded as active, no progress check" and offers nothing to press. A tracked project stays exactly as it was. The conversation tree already had the rule which records count; both now use the same one.
- **Left out on purpose.** Paused and finished records (they stay off the page, so the list is not every record there is), records without a topic, any new tracking, the buttons, the console page and the phone app. A tracked project that also has a registry record was counted twice in the alignment review before, and still is.
- **Over-block and under-block.** The list becomes longer, and some rows say little. An old project that nobody closed in the registry shows up until it is closed there.
- **Failure.** If the registry or the names cannot be read, the tracked projects stay and the answer names what was not checked. If the tracked projects cannot be read, no row is added, because nobody could then say which topic is untracked.
- **Does the server wait?** No. The registry is already in memory, and the answer is kept for ten seconds as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The registry belongs to one machine. If it is empty and the agent runs on more machines, the answer says that the project records of the other machines were not checked. Records that exist only on another machine beside a filled registry here are not noticed; one list for all machines is the work of docs/specs/project-roster-shadow-inventory.md.
- **External surfaces.** The answer of GET /work/projects and its phone version, for the owner. The new rows leave out the fields that an older server did not send either, which is how the page and the app know that there is nothing to press. The released phone and Mac apps were read by their own session and accept both. A member or guest still gets an empty answer.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every reader of the project list (Work page, conversations, chats, alignment review, phone), the specs of the Work page, the roster comparison, and open changes in the same files.
- **Found:** the conversation tree has shown such topics since November by a rule of its own (work-front-doors.md, "Projects registry placement"). The Work list did not follow it.
- **Differs:** the tree leaves out a topic with two active records, because it must not guess a title. The list shows it once, because its title is the name of the topic.

### Constitution check

One completed run, 112 standards, six possible points. Two led to better words in the record; four are answered here. No code changed.

- **The registry belongs to one machine; why is it not shared?** It is stored per machine today, and this change does not alter that. One list for all machines is the work of the project roster (docs/specs/project-roster-shadow-inventory.md, which stages it and reads first). Until then the list shows what this machine knows.
- **A filled registry here proves nothing about another machine.** Right, and the record says so openly. A lasting line "could not check" on every agent with two machines would say nothing new after the first day and would hide a real failure to read. So the line appears where the gap is certain to matter: the registry here is empty and other machines exist.
- **Does it serve a team?** The rule that only the owner gets project names is older than this change (work-front-doors.md 4.4) and is not altered. A record in the registry carries no sharing grant, so there is nothing by which a member could be shown one of these rows.
- **Shown only with made-up projects.** Right for the time before landing. After the installation the owner of the project list compares the real page with the real topics; that look is entered as owed.
- **The source of the complaint.** The record no longer names a complaint. It names what the list did wrong and the day on which a read of the list showed it; who asked for the change stands on the internal order.
- **Why is this the simplest route?** The record names the smaller and the larger way: changing each page would need three rules, and starting tracking for every topic would create work nobody asked for.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The list is built by the server.

## Member: The link under a finished project opens its conversation

- **Harm:** the daily note asks the owner to confirm finished projects, and the link under each one leaves Telegram and opens the dashboard. The conversation about the project is in Telegram, where the owner is reading the note. Seen on 23 December 2026, five times in one note.
- **Smallest change:** if the project has a topic in Telegram, the link opens that topic and is called "Conversation". Everything else, such as a conversation in the app or in Slack, keeps the console page and the word "Details". A project with a topic in Telegram now also has a link when the console has no public address; before it had none.
- **Left out on purpose:** the Done button, the judgment items, the evidence, the counts, the line for more projects, when the note is sent. The line about a project that waits for the owner uses the same link; its words stay.

### Summary of the change

projectConversationLink chooses the topic in Telegram or the console page. telegramTopicLink builds the address by the rules of telegramMessageLink. The note names the link by what it opens. Tier 1, the lightest of the review levels: another address under the same block, undone by a revert.

### Decision-point inventory

One, a fixed rule: a conversation key of a Telegram topic, together with a group Telegram has links for, gives a link into Telegram. It grants nothing and refuses nothing.

### 1. Over-block

None. No message is held back or shortened.

### 2. Under-block

The General topic has no address of its own of this kind and keeps the console page.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where the server hands project links to the note. The note itself only chooses the word.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server writes the note itself.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check of outgoing messages looks up links to single messages in the log of the conversation. This link names a topic and no message. Notes with buttons do not pass that check, so nothing is held back by it.

### 6. External surfaces

The daily note of the Chief of Staff in Telegram. The rest of the note, its buttons and GET /chief-of-staff are unchanged. In a team the link opens only for members of the Telegram group; it gives nobody access.

### 7. Multi-machine posture

The link is made from the group number in the settings of the machine that writes the note. Only the machine that leads writes it. The link is the same on every machine that serves the same group, and an older machine that writes the note uses the old link.

### 8. Rollback cost

Revert the commit. Nothing is stored differently.

### Conclusion

The owner stays in Telegram when a finished project is to be confirmed. Projects without a conversation there keep their page. One note of 23 December 2026 with five blocks and five links to the dashboard. In the changed cases a project with a topic in Telegram has none.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no retry and no new message.

### Evidence pointers

tests/unit/message-links.test.ts, tests/unit/chief-of-staff-note-layout.test.ts. One note of 23 December 2026 with five blocks and five links to the dashboard. In the changed cases a project with a topic in Telegram has none.

### Seen before

- **Searched:** every line of the note and every use of the project link, the earlier changes to this file, the existing builders of message links, the tests, open pull requests and waiting changes.
- **Found:** the builder of links to one message knows already which Telegram groups have links and how the topics of the Issues group are numbered. The link to a topic uses the same rules, in the same file.
- **Set aside:** leaving the link out when the block says everything. The rule for messages to the owner asks for a working link with every request, so the link stays and leads to the right place.
- **Differs:** a link of its own for each judgment item would be better still. None exists today, because nothing stores one.

### Constitution check

One completed run on 25 December 2026, 112 standards. It named three possible points, answered here; the code stays.

- **Why are only two judgment items shown?** That limit is older and is not touched. The rest is counted in the line after them, which now says where to read it.
- **Where does the owner's wish come from?** The record names no wish any more. The harm is what the code did: five links to the dashboard in one note on 23 December 2026. The owner's own words stay in the private record of the agent.
- **Was the changed link tried in a real note?** The address has the shape that Telegram itself gives for a topic. The first real note after the installation is looked at on a phone; this is an entry in the list of things owed after the installation, with Claude Builder One as its owner.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read on 25 December 2026, 22:57 Pacific, head 3df340f6. The word follows the finished address and not the key, so word and target cannot come apart.
- A chat or topic that Telegram has no address for gets none; there the console page stays, or no link where the console has no public address.
- A project with a topic in Telegram has a link now even without a public console address. That is a gain.

Tier 1. Runtime file: src/core/messageLinks.ts, src/core/ChiefOfStaffLoop.ts, src/commands/server.ts. Test file: tests/unit/message-links.test.ts, tests/unit/chief-of-staff-note-layout.test.ts.

- **Harm removed.** The daily note asks the owner to confirm finished projects, and the link under each one leaves Telegram and opens the dashboard. The conversation about the project is in Telegram, where the owner is reading the note. Seen on 23 December 2026, five times in one note.
- **Smallest change.** If the project has a topic in Telegram, the link opens that topic and is called "Conversation". Everything else, such as a conversation in the app or in Slack, keeps the console page and the word "Details". A project with a topic in Telegram now also has a link when the console has no public address; before it had none.
- **Left out on purpose.** The Done button, the judgment items, the evidence, the counts, the line for more projects, when the note is sent. The line about a project that waits for the owner uses the same link; its words stay.
- **Over-block and under-block.** Over-block: none. Under-block: the link opens the conversation of the project. An own link for each judgment item does not exist today, because nothing stores one. So the rule that a request links to its content is met in part.
- **Failure.** If the group has no number that Telegram has links for, the console page is used. If there is no public address of the console either, the note has no link, as today.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The link is made from the group number in the settings of the machine that writes the note. Only the machine that leads writes it. The link is the same on every machine that serves the same group, and an older machine that writes the note uses the old link.
- **External surfaces.** The daily note of the Chief of Staff in Telegram. The rest of the note, its buttons and GET /chief-of-staff are unchanged. In a team the link opens only for members of the Telegram group; it gives nobody access.
- **Rollback.** Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** every line of the note and every use of the project link, the earlier changes to this file, the existing builders of message links, the tests, open pull requests and waiting changes.
- **Found:** the builder of links to one message knows already which Telegram groups have links and how the topics of the Issues group are numbered. The link to a topic uses the same rules, in the same file.
- **Set aside:** leaving the link out when the block says everything. The rule for messages to the owner asks for a working link with every request, so the link stays and leads to the right place.
- **Differs:** a link of its own for each judgment item would be better still. None exists today, because nothing stores one.

### Constitution check

One completed run on 25 December 2026, 112 standards. It named three possible points, answered here; the code stays.

- **Why are only two judgment items shown?** That limit is older and is not touched. The rest is counted in the line after them, which now says where to read it.
- **Where does the owner's wish come from?** The record names no wish any more. The harm is what the code did: five links to the dashboard in one note on 23 December 2026. The owner's own words stay in the private record of the agent.
- **Was the changed link tried in a real note?** The address has the shape that Telegram itself gives for a topic. The first real note after the installation is looked at on a phone; this is an entry in the list of things owed after the installation, with Claude Builder One as its owner.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server writes the note itself.

## Member: A removed browser is told that it was removed

### Three questions

1. **Harm removed, and how often:** a person whose browser was removed can stay on "Conversations could not be loaded. Try again." and is never told why. Seen once, on 25 December 2026, in a hosted test run on main; the same page was then produced on purpose in a real test browser.
2. **Smallest change:** a key that is gone at the moment of sending is answered like a refused call, so the page asks why and shows the card it already has. Two lines and a comment.
3. **Left out on purpose:** no new text, no change to the saved messages, no change to the server, no longer waiting time in the older test.

### What is known and what is inferred

- Known: the content of a picture or an attachment is fetched another way; when the key is gone it fails there as before. The next read of the page shows the removed card.
- Known: the line about saved messages can still stand on the page for a moment before the card replaces it.
- Known: if the agent cannot be reached at that moment, the page says that it could not check this browser and offers a retry.

### What changes

- `dashboard/console/browser-device.js`: when the stored key is gone while the page still holds it, the signed call returns 401 instead of "no network". The page's existing way for a 401 asks the agent why and shows the matching card.
- `tests/unit/console-chats-page.test.ts`: one new case holds the page's first read back until the saved-message part has deleted the key.

### 1. Over-block

None found: a 401 that turns out not to be a removal leads to the same retry and the same words as before.

### 2. Under-block

None: a call without a key is still never sent.

### 3. Level-of-abstraction fit

In the one function through which the page reads its list and its conversations and sends its messages, so they all behave the same.

### 4. Signal vs authority compliance

No permission is touched. The agent alone says whether a browser was removed; the page only asks.

### 4b. Judgment-point check

None. The state of the key comes from the agent.

### 5. Interactions

The saved-message part treats a 401 and an unreachable agent alike, so nothing changes there. An urgent stop that finds the key gone now says that it was refused and that the text is still there, which is true: it never left. Two parts may delete the same key; the second one finds nothing left and is content.

### 6. External surfaces

None.

### 6b. Operator-surface quality

The Conversations page in the browser. In the case repaired here a person sees "This browser was removed." and the set-up card instead of an error with a retry. Both exist already; no control, no text and no input is new.

### 6c. Delight the user

The person learns at once that this browser was removed and finds the way back in the same place. Before, the page offered a retry that could never work. The pictures show the shipped page code with made-up data in a headless test browser on 26 December 2026, not a live dashboard or a physical phone. The order of the two parts was forced for both.

- Before: upgrades/side-effects/shots/a-removed-browser-is-told-so/before-390.png
- After: upgrades/side-effects/shots/a-removed-browser-is-told-so/after-390.png

- Before: upgrades/side-effects/shots/a-removed-browser-is-told-so/before-1280.png
- After: upgrades/side-effects/shots/a-removed-browser-is-told-so/after-1280.png

### Self-action
none. The page asks the agent once for each refused call and retries at most five times, as before.

### Simplest robust route
simplestRobustRoute: Required outcome: whichever part of the page notices the removal first, the person sees the same card. The wider way, one shared removal signal between the parts, is out: the page already has a way that asks the agent, and it also covers a removal in another tab. Failure prevented: an error page with a retry that cannot succeed. Guard: one test case that fails without the change.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the key lives in one browser and is asked about at the machine that answers the page.

### Team posture
Who may see: a removed browser still sees no conversation. Who may act: unchanged, a new set-up needs the PIN or the approval as before.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, the browser key, the saved-message part, their tests, the open changes to these files
- **Found:** the way for a refused call, which already asks the agent and shows the right card
- **Differs:** a key deleted by another part of the page was reported as a network failure and never took that way.

### Constitution check

run once on 26 December at 00:14, completed, 112 standards, three points, all answered. The code did not change after it.
- **Verify the State, Not Its Symbol** (the diff shows only the test, so the correction cannot be seen): the input of the check left the dashboard file out, a fault of the tool that prepared it. The correction is in this commit, and the reviewer read it there.
- **Judgment Within Floors** (at most five retries): answered. This number is older than the change and not touched by it. When it is used up the page says so and offers a retry button.
- **Live-User-Channel Proof Before Done** (only made-up data): right as a limit, and the paper says it. After the installation the same forced order is run once against the installed page files.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading. 2026-12-26.

**Pictures reviewed:** before-390.png and before-1280.png: the page offers "New conversation" and "Try again" and says "Conversations could not be loaded. Try again.", nothing about the removal. after-390.png and after-1280.png: "This browser was removed." and below it the card "Set up this browser"; nothing runs off the side.
