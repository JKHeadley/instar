# Side-Effects Review — Group: a request finds its project, and a topic gets another name when asked

**Version / slug:** `group-requests-in-projects-and-new-topic-names`

**Change class:** correction — corrects: observed: on 27 December 2026 a request that named no project stood in the request record without one, because the model that judges it was never shown the projects; on 27 December 2026 a new name the owner had asked for could not be given to a topic, because no route reached the function that renames — surface: the project of such a request in the record and in the lists and the name of a topic in Telegram

1. **Harm, one per member:** (1) A request that names no project stood in the record without one, so nobody could say what one project still owes the owner. The model that judges requests was asked for a project but never saw the list. (2) The owner asked for another name for a conversation, and the agent could not give it, although the server renames topics of its own.
2. **Smallest change:** (1) The nightly question about an open request now also carries the real projects with one line each on what they are for. The answer counts only when it is one key of that list. LIVE: on with the installation. (2) One route beside the one that creates a topic calls the function that exists. The answer says "renamed" only after Telegram took the name. LIVE: on with the installation.
3. **Left out:** (1) The scanner that first notices a request is unchanged, and the request stays with the session that owns it. (2) Nothing is renamed by itself, and no request is passed on to another machine: a machine that does not lead names the one that does.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A request that names no project stands in the one it plainly belongs to | group-requests-in-projects-and-new-topic-names.md | upgrades/side-effects/requests-in-projects-and-new-topic-names.eli16.md |
| The server can give a conversation in Telegram another name | group-requests-in-projects-and-new-topic-names.md | upgrades/side-effects/requests-in-projects-and-new-topic-names.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one sorts a request into the project it belongs to, and one lets the agent give a conversation the name the owner asked for, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the project of a request a revert does. For the name of a topic a revert does.

## Side-effects questions

1. **Over-block:** A request can land in a wrong project; that is why "none" is a good answer and a shared word is not enough. The owner can still name the project, and that comes first. A name that another topic has is refused, because the agent finds topics by their name. A topic the server does not know is refused too.
2. **Under-block:** A request that does not say what it is about stays without a project, and so does one that belongs to a private conversation. The server cannot know whether the owner asked for the new name; the answer holds the previous one, so one more call undoes it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The project of a request only sorts it; it closes, starts and holds nothing. The route for a name asks for the same key as the route that creates a topic. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the model gives no usable answer, the request keeps its state and has no project, as before. If Telegram refuses or does not answer, the lists keep the name they had.
6. **External surfaces:** The request list, asked for one project, now answers with these requests too; The topic has its new name in Telegram, and Telegram itself shows a short notice about it.
7. **Multi-machine posture:** The project of a request is a field of the record that already travels between the machines, and one machine makes the review, as before. Only the machine that leads on Telegram renames; another one names the machine to ask and changes nothing.
8. **Rollback cost:** revert the commit, or one member's files. Projects already chosen stay as labels in the record; nothing is started by them. A name already given stays in Telegram; it can be changed there by hand.

## Framework generality

The project of a request is chosen by the review that exists, on the engine it uses today. The name of a topic is changed on the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The project of a request, joined with main, on 27 December 2026: with the new tests on the old code exactly the five planned cases fail. With the change all 2962 cases of the 169 named files pass; 13 more are skipped on main too.
- The name of a topic, joined with main, on 27 December 2026: with the new tests on the old code exactly the five planned cases fail. With the change all 3571 cases of the 234 named files pass; five more are skipped on main too.

## 6b. Operator-surface quality

No page is added for the project of a request. No page is added for the name of a topic.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The project of a request is asked in the nightly question that runs anyway; no call and no timer is added. The new name of a topic starts nothing by itself.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The review existed and asked for a project; it never showed the list. The function that renames existed for topics of the server itself; no route reached it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the project of a request; one run for the name of a topic), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, five points, all answered in the record of the change; two sentences of its paper were corrected, One completed run on 27 December 2026, four points: one repaired, three answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A request finds its project

- **Harm:** A request that names no project stands in the request record without one. It was seen on 27 December 2026. The model that judges a request was asked for a project, but the list of projects was never shown to it. So nobody can say what one project still owes the owner.
- **Smallest change:** The nightly question about a request already goes to a model. When the request has no project yet, the same question now also carries the real projects with one line each on what they are for. The answer counts only when it is one key of that list.
- **Left out on purpose:** The request stays with the session that owns it, and nobody is started or asked. The scanner that first notices a request is unchanged. No new call, timer, route or store.

### Summary of the change

`choicesFor` in the review lists the active projects, each with the first line of what it is for (at most 160 characters; its title if it has no text), only for a request of the owner that is not confined to one place and has no project yet. `statePrompt` adds them and one sentence; `checkState` takes only a key that was offered. `projectViews` cuts the line from the text the project already has, and gives none to a project of a confined conversation.

### Decision-point inventory

One, and it is a label: which project a request belongs to. Named by the owner, then by the conversation, then by the project it already has, then by the model.

### 1. Over-block

A request can land in a wrong project. That is worse than none, so the question says so, a shared word is named as not enough, and an answer that is not a key of the list is dropped. A wrong choice moves nobody: the owning session does not follow it. The owner can still name the project, and that comes first.

### 2. Under-block

A request that does not say what it is about stays without a project, and so does one that belongs to a project of a private conversation. A project given once is not chosen again, also when a better one is founded later. A request that has not changed since its last judgment gets one only when it is judged again, at the latest when its expected time has passed. Finished ones are not looked at again.

### 3. Level-of-abstraction fit

Simplest sound route: the model already reads this request each night, and the code already keeps the projects beside it. Matching words in code would confuse projects that share a word.

### Framework generality

The question goes through the same model door as before. It does not depend on the engine a session runs.

### 4. Signal and authority

A label that sorts. The model chooses among offered keys; it closes, starts and holds nothing. In the ranking of open requests the priority of the chosen project is a late tie-breaker, as it is for a named one. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

What a request is about is a judgment, so a model makes it and code only checks that the answer was offered. The added sentence was tried on real requests before it was fixed.

### 5. Interactions

If the model gives no usable answer, the request keeps its state by the labelled fallback and has no project, as before; the next night asks again. If the project lists cannot be read, the last ones are used. The state of a request does not depend on the choice: an unusable project leaves the judged state as it is. The session that owns a request is worked out as before.

### 6. External surfaces

The request list can be asked for one project, and now it answers with these requests too. Nothing is sent to anybody.

### 6b. Operator-surface quality

Nothing new to press or to read. A request shows its project in the place that was empty.

### 7. Multi-machine posture

The project is a field of the state record that already travels between the machines. The review runs on one machine, as before.

### 8. Rollback cost

Revert the commit. Projects already chosen stay as labels in the record; nothing is started by them. LIVE: on with the installation.

### Conclusion

A question that is asked anyway now has what it needs to be answered. Six new cases in three existing unit files and one in the existing end to end file. The model sees exactly the offered projects; a key that was not offered, a title, a number and "none" all leave the request without a project and keep its state; a named project and the project of the conversation come first; a closed project and one of a private conversation are not in the question; a request from a private conversation gets no list. End to end, the real server lists the request under the project the model chose from its own registry. On the old code five of these cases fail; the two others guard what already held.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/intent-alignment-judges.test.ts, tests/unit/intent-alignment-review.test.ts, tests/unit/intent-alignment-wiring.test.ts, tests/e2e/intent-alignment-alive.test.ts. Six new cases in three existing unit files and one in the existing end to end file. The model sees exactly the offered projects; a key that was not offered, a title, a number and "none" all leave the request without a project and keep its state; a named project and the project of the conversation come first; a closed project and one of a private conversation are not in the question; a request from a private conversation gets no list. End to end, the real server lists the request under the project the model chose from its own registry. On the old code five of these cases fail; the two others guard what already held.

### Seen before

- **Searched:** our records, the pull requests and the code of the request record.
- **Found:** a request already gets its project when the owner names one or when it comes from the conversation of a project. The scanner that notices a request also asks for a project, but it has no list, and what it invents is dropped.
- **Changed:** the one question that is asked anyway now carries the list. Nothing stands beside it.

### Constitution check

One run, five points. The code stays; two sentences of this paper were wrong and are corrected.

- **Judgment Within Floors (a project without a goal line):** the paper said it wrongly. A project without a text is offered with its title. Only a project of a private conversation is left out, and that is meant.
- **Judgment Within Floors (a choice is not looked at again):** true, and a choice. Asked anew each night, a request that fits two projects would wander between them. The owner can name the project at any time and that comes first. How many choices are wrong is read by a non-author two days after the installation; the answer decides whether this needs more.
- **Never Silently Cut the Data (one line for each project):** the first line is the aim, by the form every project text has here; what follows are dates and measures. It is cut at 160 characters, and this is said here.
- **Verify the State (an old list when a new one cannot be read):** the list is read anew every few minutes and an old one is used only between two readings. The label moves nothing, so a project that closed in between does no harm.
- **Side-Effects Review Gate (rollback):** right. After a revert the projects already chosen stay as labels in the record. They hold nothing up. The paper now says so.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** One reading by a non-author on 27 December 2026.

- An answer counts only when it is one key of the list that was offered; anything else is no project.
- A project of a private conversation is never on the list, and a request of a private conversation gets no list.
- After the installation a sample is read by a non-author, with wrong choices counted apart.

Tier 1. Runtime files: src/intentAlignment/IntentJudges.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts. Test files: tests/unit/intent-alignment-judges.test.ts, tests/unit/intent-alignment-review.test.ts, tests/unit/intent-alignment-wiring.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** A request that names no project stands in the request record without one. It was seen on 27 December 2026. The model that judges a request was asked for a project, but the list of projects was never shown to it. So nobody can say what one project still owes the owner.
- **Smallest change.** The nightly question about a request already goes to a model. When the request has no project yet, the same question now also carries the real projects with one line each on what they are for. The answer counts only when it is one key of that list.
- **Left out on purpose.** The request stays with the session that owns it, and nobody is started or asked. The scanner that first notices a request is unchanged. No new call, timer, route or store.
- **Over-block.** A request can land in a wrong project. That is worse than none, so the question says so, a shared word is named as not enough, and an answer that is not a key of the list is dropped. A wrong choice moves nobody: the owning session does not follow it. The owner can still name the project, and that comes first.
- **Under-block.** A request that does not say what it is about stays without a project, and so does one that belongs to a project of a private conversation. A project given once is not chosen again, also when a better one is founded later. A request that has not changed since its last judgment gets one only when it is judged again, at the latest when its expected time has passed. Finished ones are not looked at again.
- **Failure.** If the model gives no usable answer, the request keeps its state by the labelled fallback and has no project, as before; the next night asks again. If the project lists cannot be read, the last ones are used.
- **Does the server wait?** No. No question is added. One that is asked anyway, in the background, grows by one line per project.
- **Layer and authority.** A label that sorts. The model chooses among offered keys; it closes, starts and holds nothing. In the ranking of open requests the priority of the chosen project is a late tie-breaker, as it is for a named one. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The project is a field of the state record that already travels between the machines. The review runs on one machine, as before.
- **External surfaces.** The request list can be asked for one project, and now it answers with these requests too. Nothing is sent to anybody.
- **Rollback.** Revert the commit. Projects already chosen stay as labels in the record and hold nothing up.

### Seen before

- **Searched:** our records, the pull requests and the code of the request record.
- **Found:** a request already gets its project when the owner names one or when it comes from the conversation of a project. The scanner that notices a request also asks for a project, but it has no list, and what it invents is dropped.
- **Changed:** the one question that is asked anyway now carries the list. Nothing stands beside it.

### Constitution check

One run, five points. The code stays; two sentences of this paper were wrong and are corrected.

- **Judgment Within Floors (a project without a goal line):** the paper said it wrongly. A project without a text is offered with its title. Only a project of a private conversation is left out, and that is meant.
- **Judgment Within Floors (a choice is not looked at again):** true, and a choice. Asked anew each night, a request that fits two projects would wander between them. The owner can name the project at any time and that comes first. How many choices are wrong is read by a non-author two days after the installation; the answer decides whether this needs more.
- **Never Silently Cut the Data (one line for each project):** the first line is the aim, by the form every project text has here; what follows are dates and measures. It is cut at 160 characters, and this is said here.
- **Verify the State (an old list when a new one cannot be read):** the list is read anew every few minutes and an old one is used only between two readings. The label moves nothing, so a project that closed in between does no harm.
- **Side-Effects Review Gate (rollback):** right. After a revert the projects already chosen stay as labels in the record. They hold nothing up. The paper now says so.

### Framework generality

The question goes through the same model door as before. It does not depend on the engine a session runs.

## Member: A topic gets another name

- **Harm:** An owner asks for another name for a conversation and the agent cannot give it. It was seen on 27 December 2026: a wish of that kind had been open for weeks, although the server knows how to rename and does so for its own topics. The way left was to ask the owner to do it by hand.
- **Smallest change:** One route next to the one that creates a topic. It calls the function that exists. No setting, timer, message or new file of code is added.
- **Left out on purpose:** No renaming by itself, no colour, no link to a project, and no passing on to another machine: a machine that does not lead names the one that does.

### Summary of the change

The route checks the name and the topic, asks whether another topic has the name, and calls the function of the Telegram adapter that renames. That function already treats the same name as done, tells the other machines, and gives back false when Telegram refuses.

### Decision-point inventory

None by a model. The code checks the form; whether to rename was decided by the owner.

### 1. Over-block

A name that another topic has is refused, also when both really should share it. The agent finds topics by name, so a shared name would send messages into the wrong one. A topic whose real name the server never learned is refused too.

### 2. Under-block

The server cannot know whether the owner asked for the new name. The instructions of the agent say to rename only what was asked for, and the answer holds the previous name, so one more call undoes it.

### 3. Level-of-abstraction fit

Simplest sound route: the function exists and the route next to it creates topics with the same rights.

### Framework generality

A route of the server. It does not ask which program the session runs on.

### 4. Signal and authority

The route checks only the form: a visible name of allowed length, a known topic, a free name. Whether to rename is decided by the owner. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. A name is either allowed or not.

### 5. Interactions

If Telegram refuses or does not answer, the route says that the new name was not confirmed, and the lists keep the name they had. A topic of the server itself, such as the alerts topic, gets its own name back at the next start, as before.

### 6. External surfaces

The topic has its new name in Telegram, and Telegram itself shows a short notice about it in the conversation. The agent sends no message.

### 6b. Operator-surface quality

Nothing to press and no new page. The owner asks in words and sees the new name in Telegram.

### 7. Multi-machine posture

Only the machine that leads on Telegram renames. Another one answers with the machine to ask and changes nothing. The new name travels to the others on the way that exists.

### 8. Rollback cost

Revert the commit. No stored data. LIVE: on with the installation.

### Conclusion

A wish the server could always fulfil now has a way to it. Four new cases in the existing test file of the topic route, and the existing end to end case also renames. They cover the rename in Telegram and in the lists, the second group, a machine that does not lead, a name that is taken, empty, invisible or too long, an unknown topic, the same name again, and a no from Telegram.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/integration/telegram-issue-topics-route.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts. Four new cases in the existing test file of the topic route, and the existing end to end case also renames. They cover the rename in Telegram and in the lists, the second group, a machine that does not lead, a name that is taken, empty, invisible or too long, an unknown topic, the same name again, and a no from Telegram.

### Seen before

- **Searched:** our records, the pull requests and the code of the topic routes.
- **Found:** the function that renames, used for topics of the server itself, and the change that carries names to the other machines.
- **Changed:** both are used as they are; only the way to them is new.

### Constitution check

One run, four points. One changed the text and the answer, three stay as they are, for these reasons.

- **No answer from Telegram was treated like a no.** Right, and changed: the answer now says that the new name was not confirmed, and the instructions of the agent say to look at the topic before asking again.
- **The server cannot check that the owner asked.** True, as for the route that creates a topic. A rename loses nothing, is seen by everybody in the conversation at once, and one more call with the previous name undoes it.
- **Two topics may not have the same name.** On purpose. The server opens a topic by its name and takes the first one that has it. With two of the same name a message goes to the wrong one.
- **Another machine does not pass the request on.** The answer names the machine that leads, and the session asks there. Passing on would need its own rights between the machines for a call that happens a few times a month.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** Read by a non-author on 27 December 2026.

- The first reading found that the new route was missing in the register of write routes. The entry is in, and the route's own answer about the leading machine still comes first.
- The first full test run found that the route accepted fields it does not know. It refuses them now.

Tier 1. Runtime files: src/server/routes.ts, src/data/awareness/project-topic-creation.md. Test files: tests/integration/telegram-issue-topics-route.test.ts, tests/e2e/verified-topic-names-lifecycle.test.ts.

- **Harm removed.** An owner asks for another name for a conversation and the agent cannot give it. It was seen on 27 December 2026: a wish of that kind had been open for weeks, although the server knows how to rename and does so for its own topics. The way left was to ask the owner to do it by hand.
- **Smallest change.** One route next to the one that creates a topic. It calls the function that exists. No setting, timer, message or new file of code is added.
- **Left out on purpose.** No renaming by itself, no colour, no link to a project, and no passing on to another machine: a machine that does not lead names the one that does.
- **Over-block.** A name that another topic has is refused, also when both really should share it. The agent finds topics by name, so a shared name would send messages into the wrong one. A topic whose real name the server never learned is refused too.
- **Under-block.** The server cannot know whether the owner asked for the new name. The instructions of the agent say to rename only what was asked for, and the answer holds the previous name, so one more call undoes it.
- **Failure.** If Telegram refuses or does not answer, the route says that the new name was not confirmed, and the lists keep the name they had.
- **Does the server wait?** It waits for one answer of Telegram, for at most as long as every other call to Telegram.
- **Layer and authority.** The route checks only the form: a visible name of allowed length, a known topic, a free name. Whether to rename is decided by the owner. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads on Telegram renames. Another one answers with the machine to ask and changes nothing. The new name travels to the others on the way that exists.
- **External surfaces.** The topic has its new name in Telegram, and Telegram itself shows a short notice about it in the conversation. The agent sends no message.
- **Rollback.** Revert the commit. A renamed topic keeps its name; one more call with the previous name undoes it before that.

### Seen before

- **Searched:** our records, the pull requests and the code of the topic routes.
- **Found:** the function that renames, used for topics of the server itself, and the change that carries names to the other machines.
- **Changed:** both are used as they are; only the way to them is new.

### Constitution check

One run, four points. One changed the text and the answer, three stay as they are, for these reasons.

- **No answer from Telegram was treated like a no.** Right, and changed: the answer now says that the new name was not confirmed, and the instructions of the agent say to look at the topic before asking again.
- **The server cannot check that the owner asked.** True, as for the route that creates a topic. A rename loses nothing, is seen by everybody in the conversation at once, and one more call with the previous name undoes it.
- **Two topics may not have the same name.** On purpose. The server opens a topic by its name and takes the first one that has it. With two of the same name a message goes to the wrong one.
- **Another machine does not pass the request on.** The answer names the machine that leads, and the session asks there. Passing on would need its own rights between the machines for a call that happens a few times a month.

### Framework generality

A route of the server. It does not ask which program the session runs on.
