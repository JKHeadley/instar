# Side-Effects Review — Group: finished work reaches the conversation that waits, and the list shows what needs you

**Version / slug:** `group-finished-work-is-heard-and-seen`

**Change class:** capability — ladder: not applicable: the feature board shows dates from reviews that exist and changes no decision

1. **Harm, one per member:** (1) A conversation can hand work to another one and then wait. The leading machine looks at such a wait only when it was registered, and on 30 December 2026 the records showed that almost none is. A result was there and the conversation that needed it did not hear of it. It asked again, looked by itself with new calls to the model, or stood still. (2) A short Codex helper gets its start text from the settings in the folder of the agent. Codex reads those settings only when its login has recorded the folder as trusted. The program recorded that before a conversation, but not before a helper, so helpers on such a computer started without the start text, and nothing said so. (3) The conversation list showed only titles. To find out which project needed an answer, a person had to open one conversation after the other. (4) When the date of a feature was moved, the board showed the new date and counted how often it had moved, but not how far the result lay from the first plan. A review can also confirm a result days after the work was finished, and the two days could not be told apart.
2. **Smallest change:** (1) One class reads the waits out of the orders and commitments that already exist, and the round that looks at registered waits calls it. LIVE: with the installation. (2) The step that exists for conversations now also runs before a helper starts in the folder of the agent, and the login folder is worked out once for both. LIVE: with the installation. (3) Each row shows when the conversation was last active, and below the title the state and the name of its project where one is known. LIVE: with the installation. (4) The board keeps the first recorded date of each stage and compares it with the day the work was finished, when a review names that day. LIVE: with the installation.
3. **Left out:** (1) Registered waits and their messages, the round and its length, the limit of outside reads, the rule that only the leading machine looks, and who may close an order. A wait that stands only in a text is not covered. (2) Conversations, helpers that start in another folder, an entry that exists already, also one that says untrusted, and the choice of the account. (3) A row without project details keeps an empty second line, so the links stay in place when the details arrive. On a phone a long title is cut, and two titles that differ only at the end look alike until opened. (4) The reviews, the decisions about a feature, the present target and the count of moves stay the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| What a conversation waits for is looked at every few minutes by itself | group-finished-work-is-heard-and-seen.md | upgrades/side-effects/finished-work-is-heard-and-seen.eli16.md |
| Codex helpers get their start text on every computer | group-finished-work-is-heard-and-seen.md | upgrades/side-effects/finished-work-is-heard-and-seen.eli16.md |
| See project status in the conversation list | group-finished-work-is-heard-and-seen.md | upgrades/side-effects/finished-work-is-heard-and-seen.eli16.md |
| Compare the first plan for a feature with its completion date | group-finished-work-is-heard-and-seen.md | upgrades/side-effects/finished-work-is-heard-and-seen.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes something heard or seen that was there and stayed unnoticed, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the waits a revert does. For the helpers a revert does. For the list a revert does. For the feature board a revert does.

## Side-effects questions

1. **Over-block:** Nothing is refused by the look at waits. The entry also switches on the other Codex settings of the folder of the agent, as for a conversation today. None; the list stays usable without a project. None; without both dates the board shows no comparison.
2. **Under-block:** A wait that stands only in a text, a timer or the answer of a person is not seen. A login folder that cannot be written leaves the helper as before, and one line in the log says so. A project that only another computer knows leaves the second line empty. A wrong date in a review still leads to a wrong comparison.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The look at waits closes no order and no commitment. The entry concerns only the own folder of the agent, as before every conversation. Only the owner sees project names in the list, as on the projects page. The mark on the feature board decides nothing; the readers of the board stay the same. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The look at waits sends its letter only to a conversation that is running and idle; it starts no helper, so the start of the Codex helpers does not meet it. The start of a helper changes nothing that the look at waits or the page of conversations reads. The list reads the projects and the conversations; neither the waits nor the helpers change what it reads. The feature board and the conversation list are two pages with files of their own.
6. **External surfaces:** One more kind of letter between conversations of the agent; Two lines in the Codex settings of each login on the same computer; A second line and a date in the conversation list of the dashboard; One more field in the answer of the feature board.
7. **Multi-machine posture:** Only the leading machine looks at waits. It reads the orders of every machine, and what was told is shared, so a new leader tells nothing twice. Each computer writes the entry into its own login folders; nothing is sent to another one. The list shows the projects the opened computer knows; nothing new is stored or shared. The computer with the chosen review sends the dates along; an older one leaves them out, and they stay unknown.
8. **Rollback cost:** revert the commit, or one member's files. After a revert only registered waits are looked at again; the rows that were added are read by nobody else. After a revert the entries that were written stay and do no harm. After a revert the list shows only titles again. After a revert the feature board shows the present target only.

## Framework generality

The look at waits belongs to the server and is the same for every program a conversation runs in. Only Codex asks for such an entry; helpers of the other programs start as before. The list is a page and knows no agent program. The feature board reads review files, whichever model wrote them.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The 177 named test files pass joined with the main line, 2,730 cases. Without the change exactly sixteen of the new cases fail, each on its assertion.
- The 185 named test files pass joined with the main line, 20,013 cases. Without the change exactly eight of the new cases fail, each on its assertion.
- The 210 named test files pass joined with the main line, 21,443 cases, and four more are switched off in the main line itself. Without the change exactly six of the new cases fail, each on its assertion.
- On 30 December 2026 the Mac mini tested the repair joined with main. All 18,894 tests in 136 selected files passed. GitHub Linux run 52803004076 passed all 114 tests in four selected files. The full suite remains a separate check.

## 6b. Operator-surface quality

No page for the waits. No page for the helpers. The rows of the conversation list get a second line and a date. A short mark below the title of a feature and one line in its details.

## 6c. Delight the user

You see at a glance which conversation needs you, and finished work no longer lies unnoticed.

The pictures come from a real browser with invented content.

The page All conversations with seven invented conversations, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/conversation-project-status/before-390.png
- After: upgrades/side-effects/shots/conversation-project-status/after-390.png

- Before: upgrades/side-effects/shots/conversation-project-status/before-1280.png
- After: upgrades/side-effects/shots/conversation-project-status/after-1280.png

The feature board with two invented features, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/feature-stage-dates/before-390.png
- After: upgrades/side-effects/shots/feature-stage-dates/after-390.png

- Before: upgrades/side-effects/shots/feature-stage-dates/before-1280.png
- After: upgrades/side-effects/shots/feature-stage-dates/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added; the look at waits runs inside the round that exists. The look at waits runs inside a round that exists, with half of its time and half of its outside reads. The entry is read once before a start and written once; no loop. The list asks for the projects once for each opening of the page. The feature board collects the dates in the pass that reads the reviews already.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - What a conversation waits for is looked at every few minutes by itself: 2026-12-26 #5389 "A letter to a closed conversation waits for a free session place"; 2026-12-27 #5460 "A letter that waited gets its second try".
  - Codex helpers get their start text on every computer: Earlier landed changes: none near. Words searched: helpers, folder, computer, login, trust, table, symbolic, codex.
  - See project status in the conversation list: 2026-12-21 #4912 "for Project labels in Conversations and on work cards"; 2026-12-26 #5383 "Open the project or conversation that needs a reply"; 2026-12-27 #5449 "A conversation shows its own name, not the title of its project".
  - Compare the first plan for a feature with its completion date: Earlier landed changes: none near. Words searched: dates, board, completion, calendar, compare, plan, stage, feature.
- **Differs:** The round for registered waits was there; now nobody has to register an order that was handed out. Conversations had this step already; helpers now have it too. The page read the projects already for its heading; the rows now use the same answer. The board counted moved dates before; it now also says how far the result lies from the first plan.

## Constitution check

Checked for each change by 30 December 2026 (one check for the waits; one check for the helpers; one check for the conversation list; one check for the feature board), every run completed; every point is answered in the member's record: One completed check for the waits with six remarks, all answered in its record, One completed check for the helpers with three remarks, all answered in its record, One completed check for the conversation list with three remarks, all answered in its record, One completed check for the feature board with one question, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/conversation-project-status/before-390.png, upgrades/side-effects/shots/conversation-project-status/after-390.png, upgrades/side-effects/shots/conversation-project-status/before-1280.png, upgrades/side-effects/shots/conversation-project-status/after-1280.png, upgrades/side-effects/shots/feature-stage-dates/before-390.png, upgrades/side-effects/shots/feature-stage-dates/after-390.png, upgrades/side-effects/shots/feature-stage-dates/before-1280.png, upgrades/side-effects/shots/feature-stage-dates/after-1280.png. Before, each row holds only a title. Now a second line stands below it, for example "Waiting on you · Community garden", and the date of the last activity stands on the right. The last row has no project and keeps an empty line. On the phone one long title ends with three dots. All names are invented. Before, the open feature shows no date. Now "2 days late" stands in amber below its title, and one line says "First planned for Oct 23, 2026. Completed Oct 25, 2026 · 2 days late". The second feature has no dates and looks as before.

## Member: What a conversation waits for is looked at every few minutes by itself

- **Harm:** A conversation can hand work to another one, or promise something that hangs on a pull request, and then wait. Since the change this one follows, the leading machine looks at such a wait every few minutes, but only when the conversation has registered it. On 30 December 2026 the records showed that almost no wait is registered, so almost none was looked at. A result was there and the conversation that needed it did not hear of it. It asked again, looked by itself with new calls to the model, or stood still.
- **Smallest change:** one class that reads the waits out of the records that already exist, called from the round that looks at registered waits. No new route, no setting, no model, no new round.
- **Left out on purpose:** registered waits and their messages, the round and its length, the limit of outside reads, the rule that only the leading machine looks, the rule that no session is started, the orders and commitments themselves, and who may close them.

### Summary of the change

DerivedWaits.ts reads waits from orders and open commitments, collects the results and keeps the record of the looks. SessionWaits.ts calls it in its round and shares the reader for pull requests with it. routes.ts connects the two stores and accepts the id of a session as the one who closed an order; orderRoutes.ts and orderModel.ts print it in the instructions. Two pages of the guide for agents say what is covered and what is not.

### Decision-point inventory

Is the order delivered, did a letter come with it, was it told already, is the conversation paused, has the pull request ended: facts from records, no judgment and no model. The two and four hours are fixed numbers and decide only when a letter goes, never whether.

### 1. Over-block

A result without a named closer can wait up to four hours for its letter, and one with a name up to two, when another letter went out shortly before. Two ways are as fast as before: a letter from the one who did the work arrives at once, and a wait that a conversation registers is told in the next round.

### 2. Under-block

Waits that stand only in text, timers, programs somebody started and answers of persons are not covered. Commitments held on another machine than the leading one are not read; orders are read from every machine. A pull request that opens again after its letter is not told a second time; its commitment stays open and in the usual list of open commitments. The number in the file of looks is the letter’s own number, not that of the message.

### 3. Level-of-abstraction fit

Simplest sound route: the change reads the records at the one place that already looks at waits. Asking every conversation to register its waits was tried by the change before this one and hardly happens.

### Framework generality

The round belongs to the server. It is the same for every program a conversation runs in.

### 4. Signal and authority

No new authority. The change closes no order and no commitment, and the name of the one who closed an order gives no right. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. A letter does wake a conversation that is running, which is why letters are collected.

### 5. Interactions

A wait that is registered as well gives one line, whichever comes first. A paused conversation gets nothing and hears of it after the pause. A conversation in the middle of an answer is not interrupted, as before. The daily list of late orders is not touched.

### 6. External surfaces

Letters between conversations of the agent: one more kind. The person sees nothing new.

### 7. Multi-machine posture

Only the leading machine looks. It reads the orders of every machine in one read, and it reads the commitments it holds itself. Two things are shared between machines: the moment this began, and one row for each letter with the results in it. So a new leading machine tells nothing twice and nothing that ended before. The looks themselves stay on the machine that made them.

### 8. Rollback cost

Revert the commit. The rows it added are read by nobody else, and the two files of looks on the leading machine can stay.

### Conclusion

A delivered order and an ended pull request reach the conversation that waits for them without anybody registering it, once, collected and also after a restart or a change of the leading machine. To be looked at after the installation, first on 2 January 2027 by the session that watches the cost, which is a recorded task: whether the letters between conversations became fewer; if not, two hours become four. Also: how many waits were looked at in a day, the longest gap between two looks at the same wait, and for ten real results the time from the end to the letter. Every wait leaves a closing line with these times, without its text.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The letters have a hard limit: at most twelve a day for each conversation, however many results come in, and each result goes out once. A letter causes no new letter by itself. When nothing ends, nothing is sent. Each wait ends with a closing line, and a letter stays open until it is accepted.

### Evidence pointers

tests/unit/derived-waits.test.ts, tests/integration/orders-routes.test.ts, tests/e2e/orders-come-back-alive.test.ts. To be looked at after the installation, first on 2 January 2027 by the session that watches the cost, which is a recorded task: whether the letters between conversations became fewer; if not, two hours become four. Also: how many waits were looked at in a day, the longest gap between two looks at the same wait, and for ten real results the time from the end to the letter. Every wait leaves a closing line with these times, without its text.

### Seen before

- **Searched:** every place where a conversation leaves behind what it waits for: orders, commitments, registered waits, the text at the end of a turn.
- **Found:** orders and open commitments hold it in a form a program can read. The round for registered waits already reads the same two sources of truth.
- **Used again:** that round, its reader for pull requests with its limit, its way to a running conversation, and the shared record that keeps what was told.
- **Differs:** nobody has to register anything. Results of one conversation are collected into one letter, because there are many more of them.
- **Honest limit:** this covers a part of all waits, not all. A wait that stands only in a text, a timer, a program somebody started and the answer of a person are not covered, and the guide for agents says so.

### Constitution check

One completed run on the final record on 30 December 2026 at 09:39 Pacific, 113 standards, 6 possible points, all answered here:

- **Fixed hours between letters (Judgment Within Floors):** kept, for a harm that was seen. On 29 December 2026 one busy conversation used several times its share of model time, and most of what woke it were letters. Every letter wakes a conversation, and a judgment by a model for each result would cost what the limit saves. Nothing urgent is held: a letter from the one who did the work arrives at once, and a wait that a conversation registers is told in the next round. Only results that until now were told to nobody are collected.
- **Commitments on other machines (Always a Multi-Machine Entity):** open and named in the record. Orders, the far larger part, are read from every machine. Commitments are read where the leading machine holds them; a conversation on another machine can register such a wait as before.
- **A letter that waits for a machine (Accepted Intake Must Drain):** the wait ends when the machine answers or is taken off the list of machines. Sending the letter with another text would make it a second letter with the same results. The orders stay readable all the time, and the line of each round counts what waits.
- **A pull request that opens again (Close the Loop):** the commitment stays open and in the list of open commitments. Ending a wait for good is the task of the one who made the commitment, never of this change.
- **The beginning of the request (Never Silently Cut the Data):** a cut text ends with a sign that shows the cut, and the line carries the number of the order, under which the whole text can be read with one call. The line helps to recognise the order; it is not what a decision rests on.
- **What the first count decides (Observability):** right that the number of letters alone would be a poor measure. The count is read together with the closing lines, which show for each result when it ended and when it was told. The longer limit would be a change of its own, with its own reading.

### Second-pass review

**Reviewer:** Token Pacing, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS

1. The code was read in three versions. The reading looked at what is told, how often, and what it costs.
2. The first version sent a letter for every result as it came. The reader asked for collecting. Now each conversation gets at most one letter in two hours when a closer is named, and one in four when nobody is.
3. The reader asked that a letter says what each order was. The beginning of the request is read when the letter goes out. It is not stored, and it is cut to one line after it was made harmless.
4. A letter that is repeated after a crash reads the same as the first one. The case with a machine that does not answer would fail without the line that makes it wait.
5. Known and accepted: when a crash leaves a letter open and the machine that holds its order stays away, the later results for that conversation wait too. This is rare and loses nothing.
6. The last difference was read alone, together with the sending code around it. After that only the base moved; every changed line is the same.
7. The type check was green when the code was passed, and it ran again on the final head.
8. Project Momentum read the meaning before the code was written: an ended pull request is evidence and fulfils no commitment, and orders that were withdrawn, dismissed or never confirmed stay silent.
9. The reader ran no tests. The test runs are listed apart.

Tier 1. Runtime file: src/core/DerivedWaits.ts, src/core/SessionWaits.ts, src/server/routes.ts, src/server/orderRoutes.ts, src/orders/orderModel.ts, src/data/state-coherence-registry.json, src/data/awareness/orders-come-back.md, src/data/awareness/project-momentum.md. Test file: tests/unit/derived-waits.test.ts, tests/integration/orders-routes.test.ts, tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** A conversation can hand work to another one, or promise something that hangs on a pull request, and then wait. Since the change this one follows, the leading machine looks at such a wait every few minutes, but only when the conversation has registered it. On 30 December 2026 the records showed that almost no wait is registered, so almost none was looked at. A result was there and the conversation that needed it did not hear of it. It asked again, looked by itself with new calls to the model, or stood still.
- **Smallest change.** One class that reads the waits out of the records that already exist, called from the round that looks at registered waits. No new route, no setting, no model, no new round.
- **Left out on purpose.** Registered waits and their messages, the round and its length, the limit of outside reads, the rule that only the leading machine looks, the rule that no session is started, the orders and commitments themselves, and who may close them.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** If the orders cannot be read, the registered waits are checked all the same and the next round reads again. If a pull request cannot be read, it counts as open. If the pause of a conversation cannot be read, nothing is told. If the file of looks cannot be written, the round goes on without it. If a letter is not accepted, it stays open and is tried again unchanged. If the machine that holds one of its orders does not answer, that letter and the later results for the same conversation wait until it does; the orders themselves stay readable.
- **Does the server wait?** No conversation waits for this round. It has half of the existing time of a round and half of its outside reads, so registered waits keep their turn.
- **Layer and authority.** No new authority. The change closes no order and no commitment, and the name of the one who closed an order gives no right. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the leading machine looks. It reads the orders of every machine in one read, and it reads the commitments it holds itself. Two things are shared between machines: the moment this began, and one row for each letter with the results in it. So a new leading machine tells nothing twice and nothing that ended before. The looks themselves stay on the machine that made them.
- **External surfaces.** Letters between conversations of the agent: one more kind. The person sees nothing new.
- **Rollback.** Revert the commit. The rows it added are read by nobody else, and the two files of looks on the leading machine can stay.
- LIVE: on with the installation

### Seen before

- **Searched:** every place where a conversation leaves behind what it waits for: orders, commitments, registered waits, the text at the end of a turn.
- **Found:** orders and open commitments hold it in a form a program can read. The round for registered waits already reads the same two sources of truth.
- **Used again:** that round, its reader for pull requests with its limit, its way to a running conversation, and the shared record that keeps what was told.
- **Differs:** nobody has to register anything. Results of one conversation are collected into one letter, because there are many more of them.
- **Honest limit:** this covers a part of all waits, not all. A wait that stands only in a text, a timer, a program somebody started and the answer of a person are not covered, and the guide for agents says so.

### Constitution check

One completed run on the final record on 30 December 2026 at 09:39 Pacific, 113 standards, 6 possible points, all answered here:

- **Fixed hours between letters (Judgment Within Floors):** kept, for a harm that was seen. On 29 December 2026 one busy conversation used several times its share of model time, and most of what woke it were letters. Every letter wakes a conversation, and a judgment by a model for each result would cost what the limit saves. Nothing urgent is held: a letter from the one who did the work arrives at once, and a wait that a conversation registers is told in the next round. Only results that until now were told to nobody are collected.
- **Commitments on other machines (Always a Multi-Machine Entity):** open and named in the record. Orders, the far larger part, are read from every machine. Commitments are read where the leading machine holds them; a conversation on another machine can register such a wait as before.
- **A letter that waits for a machine (Accepted Intake Must Drain):** the wait ends when the machine answers or is taken off the list of machines. Sending the letter with another text would make it a second letter with the same results. The orders stay readable all the time, and the line of each round counts what waits.
- **A pull request that opens again (Close the Loop):** the commitment stays open and in the list of open commitments. Ending a wait for good is the task of the one who made the commitment, never of this change.
- **The beginning of the request (Never Silently Cut the Data):** a cut text ends with a sign that shows the cut, and the line carries the number of the order, under which the whole text can be read with one call. The line helps to recognise the order; it is not what a decision rests on.
- **What the first count decides (Observability):** right that the number of letters alone would be a poor measure. The count is read together with the closing lines, which show for each result when it ended and when it was told. The longer limit would be a change of its own, with its own reading.

### Framework generality

The round belongs to the server. It is the same for every program a conversation runs in.

## Member: Codex helpers get their start text on every computer

- **Harm:** a short Codex helper gets its start text from the settings in the folder of the agent. Codex reads those settings only when its login has recorded the folder as trusted. The program recorded that before a conversation, but not before a helper. Where only helpers had ever run, they started without the start text, and nothing said so.
- **Smallest change:** the step that exists for conversations now also runs before a helper starts in the folder of the agent. The login folder is worked out once and handed to the helper, so both use the same one.
- **Left out on purpose:** conversations, helpers that start in another folder, an entry that exists already, also one that says "untrusted", and the choice of the account.

### Summary of the change

recordFolderTrust holds the step that stood in the interactive launch. recordOwnFolderTrust calls it only when the start folder is the folder of the agent, and writes the login folder it used into the launch environment of the helper. It is called for one-shot sessions, project rounds and message replies. The check program for Codex now names its throwaway folder in a form Codex 0.180.0 reads: as a table and with the real path.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Two limits stay. If the folder of the agent is reached through a symbolic link, the entry holds the path as it was given, and Codex may not match it. A helper that starts in another folder than the one of the agent gets no entry, as today.

### 3. Level-of-abstraction fit

Simplest sound route: the table that holds what each engine needs before a start.

### Framework generality

Only codex-cli has an entry in the table of engines that ask for trust. claude-code and gemini-cli start as before.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The log line about the trust now begins with [folder-trust] for conversations too, and a failure is written once and not at every start.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each computer records the trust in its own Codex login folders. Nothing is sent to another computer.

### 8. Rollback cost

Revert the commit. Entries that were written stay in the Codex settings and do no harm; each is two lines that can be removed.

### Conclusion

A helper in the folder of the agent starts with the login folder that holds the trust entry. The entry alone proves nothing: that the text arrives was seen on a real helper, and is looked at again after the installation. A folder reached through a symbolic link is the known exception. Seen with Codex 0.180.0 on 30 December 2026: helpers in a folder without the trust entry got no start text. After the entry was there, a helper started by the server got the whole text. The check program for Codex, run for real after its repair, finds the hooks and says that a refused command does not run. Only harmless commands were used; the command guard of the agent itself was not triggered.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is repeated. An entry that exists is not written again.

### Evidence pointers

tests/unit/job-launch-spawn.test.ts, tests/unit/pipeSessionSpawnerFrameworkPortability.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/codex-seed.test.ts. Seen with Codex 0.180.0 on 30 December 2026: helpers in a folder without the trust entry got no start text. After the entry was there, a helper started by the server got the whole text. The check program for Codex, run for real after its repair, finds the hooks and says that a refused command does not run. Only harmless commands were used; the command guard of the agent itself was not triggered.

### Seen before

- **Searched:** the places that start a Codex helper, the step that records the trust, its tests, and earlier changes to them.
- **Found:** the step exists for conversations, where Codex would otherwise stop at a question.
- **Differs:** a helper is asked nothing. It starts without the settings of the folder.

### Constitution check

One completed run, 113 standards, three possible points, answered here. The source stays; two texts were made clearer.

- **Does this widen access without the owner?** No new kind of trust is given. The program has long recorded the same folder, the own folder of the agent, in the same way before every conversation. A helper now gets what a conversation on the same login has. Another folder is never recorded, and an entry that says "untrusted" is left as it is. Two lines in a settings file undo it.
- **Is the entry taken as proof that the text arrives?** No. That it arrives was seen on a real helper after the entry was there, and it is looked at again after the installation. A folder reached through a symbolic link is named as an exception. The conclusion now says so.
- **Is a test left failing?** No. The sentence was unclear. The changed line decides how the test fails on the code without the repair; with the repair the test must pass, and the runs named in this record are of that final version. The sentence now says so.

### Second-pass review

**Reviewer:** Identity and Security Levels, another session than the builder. The code was built by Context Budget.

**Verdict:** PASS on the code, on 30 December 2026, by reading. The first version did not pass.

1. First version refused: the trust could be recorded in one login folder while the helper started with another one, because a terminal server keeps the environment it was started with.
2. Repaired: the login folder is worked out once, used for the entry and written into the launch environment of the helper. A chosen account keeps its own login folder.
3. A start in another folder returns before either step. An existing entry, also "untrusted", is left alone.
4. Loading the other settings of the own folder follows the rule of the interactive start; no objection.
5. The conversation start stays as it is, by agreement with the reviewer.
6. Limit that stays: a folder reached through a symbolic link is recorded as it was given.
7. The reviewer did not run the tests. The runs are named in this record. After the reading one line of one test changed: on the code without the repair it now reports a missing entry in plain words instead of a file error. With the repair it passes as before. No source line changed.

Tier 1. Runtime file: src/providers/adapters/engineSessionHooks.ts, src/core/SessionManager.ts, src/threadline/PipeSessionSpawner.ts, src/monitoring/codexAdapterSuite.ts. Test file: tests/unit/job-launch-spawn.test.ts, tests/unit/pipeSessionSpawnerFrameworkPortability.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/codex-seed.test.ts.

- **Harm removed.** A short Codex helper gets its start text from the settings in the folder of the agent. Codex reads those settings only when its login has recorded the folder as trusted. The program recorded that before a conversation, but not before a helper. Where only helpers had ever run, they started without the start text, and nothing said so.
- **Smallest change.** The step that exists for conversations now also runs before a helper starts in the folder of the agent. The login folder is worked out once and handed to the helper, so both use the same one.
- **Left out on purpose.** Conversations, helpers that start in another folder, an entry that exists already, also one that says "untrusted", and the choice of the account.
- **Over-block and under-block.** The trust also switches on the other Codex settings of the folder of the agent, its tool servers included. That is the same as for a conversation today.
- **Failure.** If the login folder cannot be written, the helper starts as before and one line in the log says so, once for each login folder and reason.
- **Does the server wait?** None. One small file is read before a start, and written once.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer records the trust in its own Codex login folders. Nothing is sent to another computer.
- **External surfaces.** None.
- **Rollback.** Revert the commit. Entries that were written stay in the Codex settings and do no harm; each is two lines that can be removed.
- LIVE: after the installation: a helper on a login without the entry, started by the server

### Seen before

- **Searched:** the places that start a Codex helper, the step that records the trust, its tests, and earlier changes to them.
- **Found:** the step exists for conversations, where Codex would otherwise stop at a question.
- **Differs:** a helper is asked nothing. It starts without the settings of the folder.

### Constitution check

One completed run, 113 standards, three possible points, answered here. The source stays; two texts were made clearer.

- **Does this widen access without the owner?** No new kind of trust is given. The program has long recorded the same folder, the own folder of the agent, in the same way before every conversation. A helper now gets what a conversation on the same login has. Another folder is never recorded, and an entry that says "untrusted" is left as it is. Two lines in a settings file undo it.
- **Is the entry taken as proof that the text arrives?** No. That it arrives was seen on a real helper after the entry was there, and it is looked at again after the installation. A folder reached through a symbolic link is named as an exception. The conclusion now says so.
- **Is a test left failing?** No. The sentence was unclear. The changed line decides how the test fails on the code without the repair; with the repair the test must pass, and the runs named in this record are of that final version. The sentence now says so.

### Framework generality

Only codex-cli has an entry in the table of engines that ask for trust. claude-code and gemini-cli start as before.

## Member: See project status in the conversation list

- **Harm:** The conversation list gave no indication of which projects needed attention.
- **Smallest change:** Show the last activity and add available project details to each matching conversation.
- **Left out on purpose:** On a phone, titles that differ only at the end can look alike until opened. A row without project details keeps a blank second line so links stay in place when details arrive.

### Summary of the change

Show the last activity and add available project details to each matching conversation.

### Decision-point inventory

The page shares one existing project list request across the rows and uses the conversation activity timestamp.

### 1. Over-block

The list remains usable without a project match.

### 2. Under-block

A blank line makes no claim about whether work is waiting.

### 3. Level-of-abstraction fit

Simplest sound route: Project details require the owner view and a matching conversation key. A change of reader invalidates the result.

### Framework generality

See project status in the conversation list.

### 4. Signal and authority

Project details require the owner view and a matching conversation key. A change of reader invalidates the result. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The dashboard tests exercise slow and denied responses, later pages, ambiguous titles, changed readers and navigation.

### 6. External surfaces

People browsing Conversations in the dashboard.

### 6b. Operator-surface quality

The Conversations list shows activity at the end of a row and keeps project details on the second line. An unavailable status leaves the link usable.

### 6c. Delight the user

The earlier list showed titles alone. A reader can now see which conversation needs a reply and when it was last active. A known request shows “Waiting on you” even if the project status is unknown. “Moving” describes the project and can appear beside that request.

The pictures use seven invented conversations on version 1.3.2982 with and without the change. The three changed files were identical across the two bases before applying the change. At 390 pixels the longest title ends in “annual wi…” and the project name appears below it. At 1280 pixels the full title fits. On a phone, titles that differ only at the end can look alike until opened. A row without project details keeps a blank second line so links stay in place when details arrive.

The list rendered while the single project request was held. No row moved when the answer arrived. There was no third line or horizontal overflow. Each case had nine samples. The following figures are milliseconds, before and after the change.

| Width | Median layout | First layout sample | Median first frame | First frame sample |
| --- | --- | --- | --- | --- |
| 390 pixels | 1.3 to 1.7 | 8.8 to 17.8 | 16.7 to 17.9 | 12.8 to 17.9 |
| 1280 pixels | 1.3 to 1.8 | 6.0 to 11.9 | 16.7 to 14.9 | 13.4 to 12.0 |

All four pictures were **opened by the reviewer** on December 30, 2026.

Before: upgrades/side-effects/shots/conversation-project-status/before-390.png

After: upgrades/side-effects/shots/conversation-project-status/after-390.png

Before: upgrades/side-effects/shots/conversation-project-status/before-1280.png

After: upgrades/side-effects/shots/conversation-project-status/after-1280.png

### 7. Multi-machine posture

Each computer uses the activity date in its conversation graph and the project records returned by its server. A project on a different computer may be absent. A blank line makes no claim about that project. No new state is stored or synchronized.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Show the last activity and add available project details to each matching conversation. In nine samples per version and width, median layout took 0.4 ms longer at 390 pixels and 0.5 ms longer at 1280 pixels. One project request served all seven rows.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The list uses a single project request per view and adds no polling or retries.

### Evidence pointers

tests/unit/console-conversations-dom.test.ts. In nine samples per version and width, median layout took 0.4 ms longer at 390 pixels and 0.5 ms longer at 1280 pixels. One project request served all seven rows.

### Seen before

- **Searched:** dashboard/console/conversations.js, dashboard/console/needs-model.js
- **Who calls it:** People browsing Conversations in the dashboard.
- **Reused:** The page shares one existing project list request across the rows and uses the conversation activity timestamp.
- **Not used:** A missing or unknown status can leave an empty line. Long text may be shortened.

### Constitution check

On December 30, 2026 at 08:59 Pacific, one review run checked 113 standards and raised three questions. The responses below explain the access rule, the limits of local data and the accepted phone layout.

**Multiple computers.** Each dashboard uses the conversation graph and project registry returned by its server. The date comes from the conversation source. Projects on another computer can be absent from the local registry. A missing match leaves the project line blank and the conversation accessible. The change adds no storage or synchronization.

**Team access.** The existing project list returns no project names for a non-owner, even if a conversation was shared. The conversation list preserves that rule and the existing access to the conversation. It also discards results if the reader changes. The owner check is in workProjectsRoutes.ts and the dashboard tests exercise a member and a denied request.

**Choosing a conversation on a phone.** At 390 pixels one long title is shortened. Its project name appears on the second line. Two titles differing only at the end can still look alike until opened. Keeping each title on one line leaves room for the status without a third line. The project team and the code reviewer accepted that limit after inspecting the pictures.

### Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code and pictures on December 30, 2026.

The reviewer compared the three files with the previous revision. The same changes apply on the new base. The test-only revision changes only the test file.

All four pictures were **opened by the reviewer**. The longest title is shortened at 390 pixels and fits at 1280 pixels. Leaving a second line available keeps each link in place while details arrive. The measured layout took about half a millisecond longer.

Before: upgrades/side-effects/shots/conversation-project-status/before-390.png

After: upgrades/side-effects/shots/conversation-project-status/after-390.png

Before: upgrades/side-effects/shots/conversation-project-status/before-1280.png

After: upgrades/side-effects/shots/conversation-project-status/after-1280.png

Tier 1. Runtime file: dashboard/console/conversations.js, dashboard/console/needs-model.js. Test file: tests/unit/console-conversations-dom.test.ts.

- **Harm removed.** The conversation list gave no indication of which projects needed attention.
- **Smallest change.** Show the last activity and add available project details to each matching conversation.
- **Left out on purpose.** On a phone, titles that differ only at the end can look alike until opened. A row without project details keeps a blank second line so links stay in place when details arrive.
- **Over-block and under-block.** The list remains usable without a project match. A blank line makes no claim about whether work is waiting.
- **Failure.** When the projects request fails the conversation links remain available.
- **Does the server wait?** Conversation links render without waiting for project information.
- **Layer and authority.** Project details require the owner view and a matching conversation key. A change of reader invalidates the result. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer uses the activity date in its conversation graph and the project records returned by its server. A project on a different computer may be absent. A blank line makes no claim about that project. No new state is stored or synchronized.
- **External surfaces.** People browsing Conversations in the dashboard.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** dashboard/console/conversations.js, dashboard/console/needs-model.js
- **Who calls it:** People browsing Conversations in the dashboard.
- **Reused:** The page shares one existing project list request across the rows and uses the conversation activity timestamp.
- **Not used:** A missing or unknown status can leave an empty line. Long text may be shortened.

### Constitution check

On December 30, 2026 at 08:59 Pacific, one review run checked 113 standards and raised three questions. The responses below explain the access rule, the limits of local data and the accepted phone layout.

**Multiple computers.** Each dashboard uses the conversation graph and project registry returned by its server. The date comes from the conversation source. Projects on another computer can be absent from the local registry. A missing match leaves the project line blank and the conversation accessible. The change adds no storage or synchronization.

**Team access.** The existing project list returns no project names for a non-owner, even if a conversation was shared. The conversation list preserves that rule and the existing access to the conversation. It also discards results if the reader changes. The owner check is in workProjectsRoutes.ts and the dashboard tests exercise a member and a denied request.

**Choosing a conversation on a phone.** At 390 pixels one long title is shortened. Its project name appears on the second line. Two titles differing only at the end can still look alike until opened. Keeping each title on one line leaves room for the status without a third line. The project team and the code reviewer accepted that limit after inspecting the pictures.

### Framework generality

See project status in the conversation list.

## Member: Compare the first plan for a feature with its completion date

- **Harm:** A revised target can hide how long a stage took compared with the first plan. A review may confirm completion days after the work finished.
- **Smallest change:** Keep the first recorded target for each stage and show a comparison only when a review gives a verified completion date.
- **Left out on purpose:** The review process, rollout decisions, current target and count of postponements stay the same.

### Summary of the change

The board groups retained reviews by stage, starts a separate entry for reopened work and keeps the first recorded target. The page computes differences in calendar days.

### Decision-point inventory

A fresh review with evidence can supply a completion date. The board rejects impossible dates and dates after the first confirmation. It never infers completion from a release or from a carried review.

### 1. Over-block

No operation is blocked. The board can omit a comparison when earlier reviews have expired.

### 2. Under-block

A valid but incorrect date supplied by a reviewer can still produce a misleading label.

### 3. Level-of-abstraction fit

Simplest sound route: Use the existing history pass to retain the dates and the shared display model to compare them.

### Framework generality

The board reads the same review files regardless of which model or session wrote them.

### 4. Signal and authority

The label is informational. The reviewer retains responsibility for deciding whether the stage was reached. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The board compares recorded calendar dates. Reviewers still judge the evidence. This change adds no model request.

### 5. Interactions

The timeline still shows when a feature shipped. The new label describes the latest stage. Opening the row reveals recorded dates for earlier stages.

### 6. External surfaces

The console and standalone feature board share the comparison. The existing authenticated board response includes stageDates. No external message or write is added.

**Team posture.** Stage dates belong to the agent’s feature history. They inherit the audience of the existing board. The owner and any reader already authorized to read that board see the same feature dates. Team membership alone grants no new access. The change adds no sharing action or role, exposes no review author, and gives no reader permission to change dates. AgentServer mounts the board behind the existing authentication middleware. A peer read still uses the existing machine allowlist.

### 6b. Operator-surface quality

The row gives the timing difference in words. A tap opens the stage dates. The page requests no decision.

### 6c. Delight the user

The same sample feature appears at phone and desktop widths. Its first plan was October 23 and it finished October 25. The second feature has no recorded first plan. Its row has no timing label.

Before: upgrades/side-effects/shots/feature-stage-dates/before-390.png

After: upgrades/side-effects/shots/feature-stage-dates/after-390.png

Before: upgrades/side-effects/shots/feature-stage-dates/before-1280.png

After: upgrades/side-effects/shots/feature-stage-dates/after-1280.png

All four pictures were **opened by the reviewer** from Dashboard Makeover on December 30, 2026. The phone view wraps the completion date onto the next line. Both dates fit on one line at desktop width. The coverage panel is unavailable in both versions because the sample supplies only the feature rows.

### 7. Multi-machine posture

The computer with the selected review supplies stage and date evidence through the existing board response. Older computers may omit it. Missing dates stay unknown.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The comparison remains traceable to the retained reviews. A test moves an October 5 target to October 12. The work finished October 7 and the review confirmed it October 9. The board keeps those three distinct dates. Against the earlier code, nine tests failed on their assertions. One more stopped before its assertion because the stageDates field did not exist yet. Only the nine assertion failures provide direct evidence.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. This read-only display initiates no work and schedules no retries.

### Evidence pointers

tests/unit/maturation-board.test.ts, tests/unit/console-maturation-board.test.ts, tests/integration/maturation-board-route.test.ts and tests/e2e/maturation-board-alive.test.ts. A test moves an October 5 target to October 12. The work finished October 7 and the review confirmed it October 9. The board keeps those three distinct dates. Against the earlier code, nine tests failed on their assertions. One more stopped before its assertion because the stageDates field did not exist yet. Only the nine assertion failures provide direct evidence.

### Seen before

- **Searched:** The feature board, its review history, the shared page model and the response from another computer.
- **Found:** The board could count postponements but the latest target alone could not show how far the result moved.
- **Difference:** Each stage now keeps its first recorded plan and separates completion from confirmation.

### Constitution check

The December 30 review checked 113 standards. It raised one question under An Instar Agent Always Serves a Team. The team posture in section 6 now names the audience and sharing rules. AgentServer installs authentication before the board reader. The new dates travel with existing feature information. No role, invitation or sharing permission changes.

### Second-pass review

**Reviewer:** Dashboard Makeover, December 30, 2026, Pacific time

**Verdict:** PASS for code and screenshots on 8622d9ea against 9f49f82e. No objections.

I compared the current patch (4fcd99ca) with the patch I reviewed on December 29 (9da50ef2). Only the Git index line for console.css differs. All additions and deletions match. The current patch matches the two named revisions.

All four pictures below were **opened by the reviewer**. The sample rows have no timing marks in either earlier picture. At both widths the updated first row says “2 days late”. Its expanded details distinguish the first plan of October 23, 2026 from completion on October 25, 2026 and the October 28 review. At 390 pixels the completion date wraps intact onto the next line. At 1280 pixels both dates fit on one line. Nothing is clipped or overlapping. The second row, “Show the latest review”, correctly has no timing mark. Its “No fix planned” status remains visible.

Before: upgrades/side-effects/shots/feature-stage-dates/before-390.png

After: upgrades/side-effects/shots/feature-stage-dates/after-390.png

Before: upgrades/side-effects/shots/feature-stage-dates/before-1280.png

After: upgrades/side-effects/shots/feature-stage-dates/after-1280.png

I inspected the supplied captures and patch. I did not rerun Chromium or the test suite.

Tier 1. Runtime file: src/monitoring/MaturationBoard.ts, src/server/maturationBoardRoutes.ts, dashboard/console/maturation-board-model.js, dashboard/console/maturation-board.js and dashboard/console/console.css. Test file: tests/unit/maturation-board.test.ts, tests/unit/console-maturation-board.test.ts, tests/integration/maturation-board-route.test.ts and tests/e2e/maturation-board-alive.test.ts.

- **Harm removed.** A revised target can hide how long a stage took compared with the first plan. A review may confirm completion days after the work finished.
- **Smallest change.** Keep the first recorded target for each stage and show a comparison only when a review gives a verified completion date.
- **Left out on purpose.** The review process, rollout decisions, current target and count of postponements stay the same.
- **Over-block and under-block.** The row omits the timing label if either date is missing. A mistaken date in a review can still affect the comparison.
- **Failure.** A missing first date appears as “First plan unknown” in the stage details. If only the confirmation day is known, the board labels it separately. An empty stage with no dates adds no detail row.
- **Does the server wait?** No additional requests. The existing history pass collects the dates.
- **Layer and authority.** The label is informational. The reviewer retains responsibility for deciding whether the stage was reached. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer with the selected review supplies stage and date evidence through the existing board response. Older computers may omit it. Missing dates stay unknown.
- **External surfaces.** The console and standalone feature board share the comparison. The existing authenticated board response includes stageDates. No external message or write is added.

**Team posture.** Stage dates belong to the agent’s feature history. They inherit the audience of the existing board. The owner and any reader already authorized to read that board see the same feature dates. Team membership alone grants no new access. The change adds no sharing action or role, exposes no review author, and gives no reader permission to change dates. AgentServer mounts the board behind the existing authentication middleware. A peer read still uses the existing machine allowlist.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: open a feature with a dated result, check both dates against the review and check a feature with no first target.

### Seen before

- **Searched:** The feature board, its review history, the shared page model and the response from another computer.
- **Found:** The board could count postponements but the latest target alone could not show how far the result moved.
- **Difference:** Each stage now keeps its first recorded plan and separates completion from confirmation.

### Constitution check

The December 30 review checked 113 standards. It raised one question under An Instar Agent Always Serves a Team. The team posture in section 6 now names the audience and sharing rules. AgentServer installs authentication before the board reader. The new dates travel with existing feature information. No role, invitation or sharing permission changes.

### Framework generality

The board reads the same review files regardless of which model or session wrote them.
