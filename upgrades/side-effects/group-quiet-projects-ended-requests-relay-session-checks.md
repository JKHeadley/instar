# Side-Effects Review — Group: quiet projects, ended requests and a lost relay say what is true; checks no longer block

**Version / slug:** `group-quiet-projects-ended-requests-relay-session-checks`

**Change class:** correction — corrects: observed: a quiet project could look abandoned even when its work continued in another project or a scheduled review; on 28 December 2026, requests that a later message of the owner had replaced still stood open, or were counted as finished; that a machine could not reach the agent relay stood only in a log file, where nobody looked; and checking whether sessions were still working could delay every request to the server while the operating system listed running processes — surface: the Projects page, the list of the requests of the owner, the notice about the own agent relay, and the server during checks of running sessions

1. **Harm, one per member:** (1) A quiet project could look abandoned even when its work continued in another project or in a scheduled review. (2) Some requests are no longer owed although nobody finished them: the person asked for something else instead, or the evening it was for is over. They stayed open for ever, or somebody called them finished, which is wrong. (3) A machine that could not reach the agent relay wrote that only into a log file. Six times between 20 November and 28 December 2026 a new try did not hold. No message waited then, so none was late; with a message waiting it would have stood still until somebody read the log. (4) Checking whether sessions were still working could delay every request to the server while the operating system listed the running processes.
2. **Smallest change:** (1) The Projects page keeps the quiet date. Beside it stands the name of the linked project, or the time of the last successful review, when the link and its evidence are current. LIVE: on with the installation. (2) The file of checked proofs knows two more verdicts, and such a request gets a state of its own with its own number. LIVE: on with the installation. (3) One letter to a named session at the place where the event is already written down, one line when it is over, and one optional setting that names the reader. LIVE: on with the installation, but silent until a session is named. (4) Routine checks wait for one shared list of processes in the background, and the server answers other requests meanwhile. LIVE: on with the installation.
3. **Left out:** (1) Both projects stay visible. No work is moved, no job is added, and who may read a project stays the same. (2) No program decides it, no request ends by its age, the owner gets no new message, and there is no new page, job or setting. (3) No notice to the owner, no start of a session, and no repair by this change itself. (4) The final check before a session is ended still reads directly. Recovery, stand-down, direct work checks and the separate lookup of a process name can still block.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A quiet project says where its work goes on | group-quiet-projects-ended-requests-relay-session-checks.md | upgrades/side-effects/quiet-projects-ended-requests-relay-session-checks.eli16.md |
| A request can also end as replaced, or because its moment has passed | group-quiet-projects-ended-requests-relay-session-checks.md | upgrades/side-effects/quiet-projects-ended-requests-relay-session-checks.eli16.md |
| A session hears when the agent relay is out of reach | group-quiet-projects-ended-requests-relay-session-checks.md | upgrades/side-effects/quiet-projects-ended-requests-relay-session-checks.eli16.md |
| The server answers while it checks its sessions | group-quiet-projects-ended-requests-relay-session-checks.md | upgrades/side-effects/quiet-projects-ended-requests-relay-session-checks.eli16.md |

In `src/commands/server.ts` S2243 gives the pass over the agent relay the letter to the named session, and S2286 gives the checks of the sessions the shared reading of the processes; the lines lie far apart. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three close a place where something looked different from what it was, and the fourth lets the server answer while it looks after its sessions, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Neither calls the other. If both act in the same minute, the letter asks only whether the named session runs, and that question does not need the list of processes.
- **Which setting removes it?** For the quiet projects a revert does. For the two endings a revert does. The letter about the relay is off until threadline.peerDarkNotice.relayLetterSession names a session; it is read live. For the check of the sessions a revert does.

## Side-effects questions

1. **Over-block:** Only an explicit link counts, so a project whose work moved without a link keeps its quiet date alone. A reader can name a message that covers only one part of a request. The summary of that day shows it, and one word of the owner opens it again. A connection that goes and comes again and again can bring at most two letters or lines in half an hour. If the computer cannot give the list, a session is not called idle, so a decision about a stuck session can come later.
2. **Under-block:** A missed or failed review removes the hint, even if the work itself went on. A request stays open when its replacing message is not in the record, when two messages have that number, or when another person wrote it. When nothing waits to go out, nothing is told, also not that messages from outside do not arrive meanwhile. The checks that still read directly can still make a request wait.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No reader sees more than before: the name of another project is given only to somebody who may see it. A reader who did not do the work decides; the code checks the form and who wrote the message. None is added. The letter is a signal, and the session decides itself. A missing reading never permits the end of a session. The direct check before the end stays. See docs/signal-vs-authority.md.
5. **Interactions:** Neither calls the other. If both act in the same minute, the letter asks only whether the named session runs, and that question does not need the list of processes. If the link, the other project or the review cannot be confirmed, the row keeps its quiet date alone, as before. If the file of checked proofs cannot be read, nothing is ended by it, and nothing it ended is opened. If the letter cannot be sent, the next pass tries again. If the note of it cannot be written, the running server remembers it. A missing list leaves the session alone and keeps the last reliable reading; the waiting period does not start again.
6. **External surfaces:** The Projects page shows a few more words beside a quiet date; no route is new; `GET /intent/requests` can give the state `over`, and the counts have a number `over`; One letter to a session of the own agent, one optional setting, one page of the guide for the agent; No new message, setting or action; requests get their answer while sessions are checked.
7. **Multi-machine posture:** The list uses the snapshot it already has, and the reviews come from the scheduler of the machine that answers. Two machines can differ until their records agree. The review runs on the machine that leads. An older version refuses the state it does not know and keeps the last one it knew, normally an open one. Each machine looks after its own connection, and only a session on that same machine can be told. Each machine reads only its own processes, and no list crosses machines.
8. **Rollback cost:** revert the commit, or one member's files. A revert takes the extra words away; nothing is migrated. Older code keeps the last state it knew, normally an open one; nothing is migrated. The letters end; one small file can stay behind and nothing reads it. The checks read directly again, as before; nothing is migrated.

## Framework generality

The page and the list are the same for every engine. The review of the requests is the same for every engine. The letter is written by the server, the same for every engine. The check of the sessions is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The quiet projects, joined with main, on 28 December 2026: without the repair but with the new tests exactly the six planned cases of 67 fail. With it all 1566 cases of the 57 named files pass; 10 more are switched off in main itself.
- The two endings, joined with main, on 29 December 2026: without the change exactly the two planned cases fail. With it 1451 unit cases, 12 integration cases and 22 end to end cases pass; three more are skipped on main too.
- The letter about the relay, joined with main, on 28 December 2026: without the repair but with the new tests exactly the three planned cases of 55 fail. With it all 682 cases of the 29 named files pass, none skipped.
- The check of the sessions, joined with main, on 28 December 2026: without the repair but with the new tests exactly the thirteen planned cases of 213 fail. With it all 1836 cases of the 108 named files pass; three placeholders of main itself are not counted.

## 6b. Operator-surface quality

The Projects page shows a few more words beside a quiet date. The summary of the requests has one more heading on such a day; no page changes. No page changes for this part. No page changes for this part.

## 6c. Delight the user

A quiet project no longer looks forgotten when somebody is looking after it.

The pictures come from a real browser with invented content.

The Projects page of the owner, 390 points wide:

- Before: upgrades/side-effects/shots/quiet-project-links/before-390-owner.png
- After: upgrades/side-effects/shots/quiet-project-links/after-390-owner.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/quiet-project-links/before-1280-owner.png
- After: upgrades/side-effects/shots/quiet-project-links/after-1280-owner.png

A reader who may not see the linked project gets the same page as before, picture for picture:

- Unchanged, 390 points wide: upgrades/side-effects/shots/quiet-project-links/after-390-restricted.png
- Unchanged, 1280 points wide: upgrades/side-effects/shots/quiet-project-links/after-1280-restricted.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats by itself; the list is made when the page asks for it. For a linked review it reads the last two runs of that one job, and it waits for no model and no other machine. No new loop: the entries are read in the daily review, from the file it already reads. No new loop: it stands in a pass that runs about every 15 minutes. One letter for one incident, and one line when it is over. No new loop: the rounds that exist share one reading; a second observer joins one that is under way, and it ends after five seconds at the latest.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The links between projects and the history of the reviews were there; the page did not read them. The file of checked proofs knew finished work and lasting rules; it had no word for a request that nobody owes any more. The event was written into a log already; nobody was told. The background reading was there; the routine checks did not use it.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the quiet projects; one run for the two endings; one run for the letter about the relay; one run for the check of the sessions), every run completed; every point is answered in the member's record: One completed run for the quiet projects raised two questions; both are answered in its record, One completed run for the two endings with four points; all are answered in its record, One completed run for the letter about the relay on 28 December 2026 with seven points; one corrected the text, all are answered in its record, One completed run for the check of the sessions with three points; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/quiet-project-links/before-390-owner.png, upgrades/side-effects/shots/quiet-project-links/after-390-owner.png, upgrades/side-effects/shots/quiet-project-links/before-1280-owner.png, upgrades/side-effects/shots/quiet-project-links/after-1280-owner.png, upgrades/side-effects/shots/quiet-project-links/before-390-restricted.png, upgrades/side-effects/shots/quiet-project-links/after-390-restricted.png, upgrades/side-effects/shots/quiet-project-links/before-1280-restricted.png, upgrades/side-effects/shots/quiet-project-links/after-1280-restricted.png. Before, a quiet project shows only its date. Now one row names the project where its work goes on, one gives the time of the last review, and a project without either keeps its date alone. The view of a restricted reader is the same before and after.

## Member: A quiet project says where its work goes on

- **Harm:** A quiet project could look abandoned even when its work continued in another project or a scheduled review.
- **Smallest change:** The Projects page keeps the quiet date and shows the linked project name or the time of the last successful review when the link and its evidence are current.
- **Left out on purpose:** Both projects stay visible. This change does not move work, add a job or change who can read a project.

### Summary of the change

The Projects page keeps the quiet date and shows the linked project name or the time of the last successful review when the link and its evidence are current.

### Decision-point inventory

- The Projects page keeps the quiet date and shows the linked project name or the time of the last successful review when the link and its evidence are current.
- Only explicit links qualify. The server checks the reader before sharing a name. A recorded pause still takes precedence over recent activity.

### 1. Over-block

Without a current, visible destination or a confirmed review, the row keeps its quiet date alone. A missed review or a failure removes the hint.

### 2. Under-block

Only explicit links qualify. The server checks the reader before sharing a name. A recorded pause still takes precedence over recent activity.

### 3. Level-of-abstraction fit

Simplest sound route: The Projects page keeps the quiet date and shows the linked project name or the time of the last successful review when the link and its evidence are current.

### Framework generality

The Projects page

### 4. Signal and authority

Only explicit links qualify. The server checks the reader before sharing a name. A recorded pause still takes precedence over recent activity. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Only explicit links qualify. The server checks the reader before sharing a name. A recorded pause still takes precedence over recent activity.

### 6. External surfaces

Open Projects and look beside the quiet date. “Work goes on in” names the linked project. “Last review” gives the local date and time. You do not need to change any settings.

### 6b. Operator-surface quality

People opening Projects see the quiet date first. Who sees it: the owner with access to the linked work. First contact is the project list. The words “Work goes on in” wrap below the date on a narrow phone.

### 6c. Delight the user

The date stays in place. At 390 pixels the longer name wraps clear of the arrow. The restricted view keeps the destination private. The pictures use sample projects.

Before: upgrades/side-effects/shots/quiet-project-links/before-390-owner.png

After: upgrades/side-effects/shots/quiet-project-links/after-390-owner.png

Before: upgrades/side-effects/shots/quiet-project-links/before-1280-owner.png

After: upgrades/side-effects/shots/quiet-project-links/after-1280-owner.png

Privacy check. The restricted screenshots were byte for byte identical at each width before and after. Only the two owner comparisons show a visible change. The restricted examples are included separately in the same folder.

### 7. Multi-machine posture

The project list uses its existing snapshot. Scheduled reviews come from the scheduler on the serving machine. Machines can differ until their records agree. The page makes no claim about a missing peer. Without a current, visible destination or a confirmed review, the row keeps its quiet date alone. A missed review or a failure removes the hint.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Open Projects and look beside the quiet date. “Work goes on in” names the linked project. “Last review” gives the local date and time. You do not need to change any settings. Check the same quiet row as the owner and as a restricted reader. Remove its link and confirm the extra text disappears. Check again after a missed review.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Check the same quiet row as the owner and as a restricted reader. Remove its link and confirm the extra text disappears. Check again after a missed review.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/integration/work-door-project-actions.test.ts and tests/e2e/work-projects-alive.test.ts. Check the same quiet row as the owner and as a restricted reader. Remove its link and confirm the extra text disappears. Check again after a missed review.

### Seen before

A quiet project could look abandoned even when its work continued in another project or a scheduled review.

### Constitution check

The review checked 113 standards and raised two questions.

113. The project list keeps its existing snapshot. A review time uses the serving scheduler and its run history. Another machine can lack that history and omit the time. An unreachable peer supplies no new evidence.

116. The simplestRobustRoute uses existing links, the project read and the last two scheduled runs. It adds no separate service. A single agreed link, access to the destination and fresh evidence are required. Missing evidence leaves the quiet row alone.

### Second-pass review

**Reviewer:** Jobs and Projects and Claude Builder Two

**Verdict:** PASS on the code.

The two reviewers checked the joins on the new base in 48521f91 and fad1bd56. Both imports and the read scope remain in place. Dashboard Makeover checked eight pictures in a21be03c. The display code carried unchanged. The joined run is still required.

Dashboard Makeover compared before-390-owner.png with after-390-owner.png and before-1280-owner.png with after-1280-owner.png. At both widths the quiet date remained visible and the project name cleared the controls. The same review covered before-390-restricted.png, after-390-restricted.png, before-1280-restricted.png and after-1280-restricted.png. The restricted reader saw no destination.

Tier 1. Runtime file: src/server/routes.ts, src/server/workProjectsRoutes.ts, dashboard/console/projects-model.js and project guidance. Test file: tests/unit/work-projects-read.test.ts, tests/integration/work-door-project-actions.test.ts and tests/e2e/work-projects-alive.test.ts.

- **Harm removed.** A quiet project could look abandoned even when its work continued in another project or a scheduled review.
- **Smallest change.** The Projects page keeps the quiet date and shows the linked project name or the time of the last successful review when the link and its evidence are current.
- **Left out on purpose.** Both projects stay visible. This change does not move work, add a job or change who can read a project.
- **Over-block and under-block.** Without a current, visible destination or a confirmed review, the row keeps its quiet date alone. A missed review or a failure removes the hint.
- **Failure.** Without a current, visible destination or a confirmed review, the row keeps its quiet date alone. A missed review or a failure removes the hint.
- **Does the server wait?** Both projects stay visible. This change does not move work, add a job or change who can read a project.
- **Layer and authority.** Only explicit links qualify. The server checks the reader before sharing a name. A recorded pause still takes precedence over recent activity. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The project list uses its existing snapshot. Scheduled reviews come from the scheduler on the serving machine. Machines can differ until their records agree. The page makes no claim about a missing peer. Without a current, visible destination or a confirmed review, the row keeps its quiet date alone. A missed review or a failure removes the hint.
- **External surfaces.** Open Projects and look beside the quiet date. “Work goes on in” names the linked project. “Last review” gives the local date and time. You do not need to change any settings.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The Projects page shows the extra text after installation.

### Seen before

A quiet project could look abandoned even when its work continued in another project or a scheduled review.

### Constitution check

The review checked 113 standards and raised two questions.

113. The project list keeps its existing snapshot. A review time uses the serving scheduler and its run history. Another machine can lack that history and omit the time. An unreachable peer supplies no new evidence.

116. The simplestRobustRoute uses existing links, the project read and the last two scheduled runs. It adds no separate service. A single agreed link, access to the destination and fresh evidence are required. Missing evidence leaves the quiet row alone.

### Framework generality

The Projects page

## Member: A request can also end as replaced, or because its moment has passed

- **Harm:** Some requests are no longer owed although nobody finished them: the person asked for something else instead, or the evening it was for is over. They stay open for ever, or somebody calls them finished, which is wrong.
- **Smallest change:** The file of checked proofs knows two more verdicts, and such a request gets a state of its own with its own number.
- **Left out on purpose:** No program decides it, no request ends by its age, the owner gets no message, and there is no new page, job or setting.

### Summary of the change

The file of checked proofs knows two more verdicts. `replaced` names the number of a later message of the same person. It holds when exactly one message of that person in the records has this number, was written after the request, and is not older than their last word on it. `moment-passed` gives a reason and the time somebody looked, after that last word. In both cases the reader is not the worker.

Such a request gets the state `over`. It has its own number in the counts and is never part of the finished ones. The summary shows it on the day it ends, under its own heading. A later word of the person, or taking the entry out, opens it again.

### Decision-point inventory

None is added. A reader decides, and the code checks the form of the entry and the message it names.

### 1. Over-block

A reader can name a message that covers only one part of the request. Then the request leaves the list although a part is still owed. The summary of that day shows it, and a word of the owner opens it.

### 2. Under-block

A request stays open when its replacing message is not in the record, when two messages have that number, or when another person wrote it. A request that nobody checks stays open.

### 3. Level-of-abstraction fit

Simplest sound route: two verdicts in a file that exists and one state in a review that exists.

### Framework generality

The review of the owner's requests is the same for every framework.

### 4. Signal and authority

A reader who did not do the work decides; the code checks the form and who wrote the message. It gives no permission and starts nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None in the code. The judgment is the reader's, written down with a message number or a reason.

### 5. Interactions

If the file cannot be read, nothing is ended by it and nothing it ended is opened, as today. An open request that is replaced leaves the list of requests nobody has, because it is no longer open.

### 6. External surfaces

`GET /intent/requests` gives the state `over`; the counts have a number `over`. The summary of the requests names them on the day they end.

### 6b. Operator-surface quality

Nothing new to press. One heading in a summary the owner already reads, on the day it applies.

### 7. Multi-machine posture

The review runs on the machine that leads. An older version refuses the state it does not know and keeps the last one it knew, normally an open one.

### 8. Rollback cost

Revert the commit. Older code refuses the state it does not know and keeps the last one it knew, normally an open one. LIVE: on with the installation.

### Conclusion

Requests that nobody owes any more leave the list without being called finished. Two cases run the whole review. For a replaced request nine wrong entries leave it open: a message before it, the request itself, another person, an unknown number, a malformed one, no number, another conversation, none at all, and a reader who did the work. The right one ends it, it has its own number, and it stands in the summary on that day only; a later word opens it. For a request whose moment has passed six wrong entries leave it open, the right one ends it, and it is open again without the entry.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer, start or message is added; the daily review that exists reads two more kinds of entry.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. Two cases run the whole review. For a replaced request nine wrong entries leave it open: a message before it, the request itself, another person, an unknown number, a malformed one, no number, another conversation, none at all, and a reader who did the work. The right one ends it, it has its own number, and it stands in the summary on that day only; a later word opens it. For a request whose moment has passed six wrong entries leave it open, the right one ends it, and it is open again without the entry.

### Seen before

- **Searched:** our records, the pull requests, the spec of the review and the code that reads the checked proofs.
- **Found:** the file of checked proofs knows finished work and lasting rules; a request the person withdraws in words is known too.
- **Changed:** two endings that are neither, each with a proof of its own kind.

### Constitution check

One run, four points. The code stays as it is, for these reasons.

- **"Its moment has passed" could end a wish that is still wanted.** A passed due time is not enough. The entry needs a written reason why the thing itself can no longer be done or used, from a reader who did not do the work. The request is not called finished, the owner sees it that day, and their next word opens it.
- **A clarification after the replacing message blocks the ending.** That is on purpose. After any later word a reader has to look again, and can then name that later message. A request that stays open too long is the smaller harm.
- **A message that replaces only one part takes the whole request off the list.** The code can't judge parts, so the reader has to. The reader checks each part before writing the entry, and a second reader checks a sample of ten after a week. One wrong entry in that sample stops this ending, and all its entries are read again.
- **The proof is only in unit tests.** The two cases run the whole review and read the summary the owner gets, on the day and after it. After the installation the first real entries are read on that summary.

### Second-pass review

**Reviewer:** Constitutional Alignment

**Concur: PASS.** Read by a non-author on 28 December 2026, in two readings.

- The first reading asked for one change: a request that ends this way stood nowhere on the summary of that day, so nobody could object. It now has its own heading there, and the case checks that day and the days after.
- A request counts as replaced only by exactly one message of the same person, written after the request and not before their last word on it.
- The reader is never the worker; the number is its own and is never part of the finished ones; an older version keeps the last state it knew, normally an open one.
- The page of the review and its plain version were read too, against the code; one half sentence was corrected.
- No test and no type check was run by the reader; the rows decide that.
- Read again on 28 December 2026, after another change had landed in the same lines: the rule that somebody has to use a landed change first holds for finished work only, not for a request that was replaced or whose moment has passed. PASS.

Tier 1. Runtime files: src/intentAlignment/IntentIntake.ts, src/intentAlignment/IntentLedger.ts, src/intentAlignment/IntentReads.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/types.ts. Test files: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** Some requests are no longer owed although nobody finished them: the person asked for something else instead, or the evening it was for is over. They stay open for ever, or somebody calls them finished, which is wrong.
- **Smallest change.** The file of checked proofs knows two more verdicts, and such a request gets a state of its own with its own number.
- **Left out on purpose.** No program decides it, no request ends by its age, the owner gets no message, and there is no new page, job or setting.
- **Over-block.** A reader can name a message that covers only one part of the request. Then the request leaves the list although a part is still owed. The summary of that day shows it, and a word of the owner opens it.
- **Under-block.** A request stays open when its replacing message is not in the record, when two messages have that number, or when another person wrote it. A request that nobody checks stays open.
- **Failure.** If the file cannot be read, nothing is ended by it and nothing it ended is opened, as today.
- **Does the server wait?** No. The entries are read in the daily review, from the file it already reads.
- **Layer and authority.** A reader who did not do the work decides; the code checks the form and who wrote the message. It gives no permission and starts nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The review runs on the machine that leads. An older version refuses the state it does not know and keeps the last one it knew, normally an open one.
- **External surfaces.** `GET /intent/requests` gives the state `over`; the counts have a number `over`. The summary of the requests names them on the day they end.
- **Rollback.** Revert the commit. Older code refuses the state it does not know and keeps the last one it knew, normally an open one.

### Seen before

- **Searched:** our records, the pull requests, the spec of the review and the code that reads the checked proofs.
- **Found:** the file of checked proofs knows finished work and lasting rules; a request the person withdraws in words is known too.
- **Changed:** two endings that are neither, each with a proof of its own kind.

### Constitution check

One run, four points. The code stays as it is, for these reasons.

- **"Its moment has passed" could end a wish that is still wanted.** A passed due time is not enough. The entry needs a written reason why the thing itself can no longer be done or used, from a reader who did not do the work. The request is not called finished, the owner sees it that day, and their next word opens it.
- **A clarification after the replacing message blocks the ending.** That is on purpose. After any later word a reader has to look again, and can then name that later message. A request that stays open too long is the smaller harm.
- **A message that replaces only one part takes the whole request off the list.** The code can't judge parts, so the reader has to. The reader checks each part before writing the entry, and a second reader checks a sample of ten after a week. One wrong entry in that sample stops this ending, and all its entries are read again.
- **The proof is only in unit tests.** The two cases run the whole review and read the summary the owner gets, on the day and after it. After the installation the first real entries are read on that summary.

### Framework generality

The review of the owner's requests is the same for every framework.

## Member: A session hears when the agent relay is out of reach

- **Harm:** a machine that could not reach the agent relay wrote that only into a log file. Six times between 20 November and 28 December 2026 a pass found the connection down and a new try did not hold, the last time on 25 December 2026. No message waited in those six cases, so none was late; with a message waiting, it would have stood still until somebody read the log.
- **Smallest change:** one letter at the place where the event is already written down, one line when it is over, and one optional setting that names the reader.
- **Left out on purpose:** no notice to the owner, no start of a session, no repair by this change itself. When nothing waits to go out, nothing is told, also not that messages from outside do not arrive meanwhile.

### Summary of the change

createRelayNoticeLetter in peerDark.ts writes the letter and the line and keeps the note. A2ARedeliverySentinel calls down where it records that the relay is out of reach, and over when the relay is connected. server.ts connects it with the message router and the live setting.

### Decision-point inventory

Whether a letter is written: a session is named, it runs, no letter is open for this incident.

### 1. Over-block

A connection that is down only for the moment brings no letter, because a new connection is tried first. An incident in which nothing waits to go out brings none either.

### 2. Under-block

A letter that is accepted but not read is not written again. The event still stands in logs/a2a-peer-dark.jsonl, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the sentinel already decides that the relay is out of reach. The letter stands at that place and decides nothing about it.

### Framework generality

Agents on different computers reach each other through a relay. When a machine loses that connection, messages to and from other agents stay where they are.

### 4. Signal and authority

It gives no authority and holds nothing back. It is a signal to a session, which decides itself. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The notice about a single agent that does not answer is unchanged. The record in the log is written as before, with and without the letter.

### 6. External surfaces

One letter to a session of the own agent, one optional setting, one page of the guide for the agent.

### 7. Multi-machine posture

Each machine looks after its own connection. The note about the letter is a file of that machine alone, in the folder that is kept out of git sync, so a note of another machine can never keep this one silent. A machine that does not hold the connection says nothing.

### 8. Rollback cost

Reverting the commit ends the letters. A small file state/machine-local/relay-notice-letter.json can stay behind; nothing reads it then.

### Conclusion

A lost connection to other agents now reaches a session that can repair it. To be looked at after the installation: whether the first real incident brings exactly one letter and one line. It is rare, so this may take weeks.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One letter and one line for each incident, and at most one of them in a pass, about every 15 minutes; the note is taken away with the line.

### Evidence pointers

tests/unit/a2a-peer-dark.test.ts. To be looked at after the installation: whether the first real incident brings exactly one letter and one line. It is rare, so this may take weeks.

### Seen before

- **What happens:** when messages to other agents wait, the connection to the relay is down and a new connection did not hold, the named session gets one letter. It says how many messages to how many agents wait, and where the reason stands.
- **Once per incident.** No other letter comes until the connection is back; then one line says so. A restart of the server in between changes nothing.
- **Only for a session that runs.** None is started or woken. If the named one is not running, the letter waits and is written on the first pass that finds it running. If the reader is gone when the connection is back, the next incident is told all the same.
- **Never to the owner.** It is a letter between sessions of the same agent.
- **The setting** `threadline.peerDarkNotice.relayLetterSession` names the session. It is empty as delivered, and then everything is as before. It is read live, so no restart is needed.
- **It also works while the notice about other agents is still being watched,** because this letter goes to no person.
- **Limit:** only a machine that holds the connection looks, and only a session on that same machine can be told.
- **Limit:** if the small file that remembers the letter cannot be written and the server restarts in the middle of the same incident, one second letter can come.
- **Limit:** a connection that goes and comes again and again can bring a new letter each time. A pass runs about every 15 minutes, so that is at most two letters or lines in half an hour.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named seven points. One was right and is corrected, six are answered here.

- **What was observed.** Right: the first version of the change class said that messages had waited. In the six recorded cases none did. The class now says only what was seen: the lost connection stood in a log file where nobody looked.
- **Nothing told when nothing waits.** This is deliberate and named above. The session that gets the letters was asked and agreed: no loss of a message from outside has been seen, and a letter at every short break would be read as noise. Every event still stands in the log.
- **One letter, not repeated.** The letter goes only to a session that is running, and the message router keeps it until it is typed there. A second copy would say nothing new. The record in the log and the health answer of the server go on while the incident lasts.
- **Only a session on the same machine, and none is started.** This was a condition of those who asked for the change: a lost connection to other agents is no reason to start work by itself. If the named session runs on another machine, the letter waits until it runs here.
- **Empty as delivered.** No name of a session is right for every agent, so none can be guessed. Without a name the behaviour is the one of before. On the agent for which it was asked, the session that gets the letters writes the setting itself after the installation.
- **Repeated letters.** Before a letter, a new connection is tried in the same pass. A pass runs about every 15 minutes and writes at most one letter or one line. In the recorded weeks there were six events. A note that cannot be written is remembered by the running server, so only a restart in the middle of an incident can bring one letter more.
- **The first real incident.** Its look has an owner and stands in the list of looks that is worked through after an installation. The whole way, with the real sentinel and a real file, runs in the test.

### Second-pass review

**Reviewer:** echo-claude-builder-two, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading, without running tests; read on 2cc959f17fbc7979da04d481e120983cc6b83363

- The first reading found one fault: the note was kept in the state that all machines share, which refuses writes on a machine that does not lead. The same letter would then have come again every quarter of an hour. The note is now a file of this machine alone and is remembered before it is written.
- It also asked that the file stays out of git sync, because a note of another machine would keep this one silent. It now lies in the folder made for that.
- The remaining limit, a failed write and a restart in the same incident, is honest and small.
- The meaning was read by the session that will get the letters: PASS on 28 December 2026.

Laid on a newer release as bb44ad9eba7514edf839c94de8d450ffa70027df: its added and removed lines equal those that were read, compared by program.

Tier 1. Runtime file: src/threadline/peerDark.ts, src/monitoring/A2ARedeliverySentinel.ts, src/commands/server.ts, src/core/types.ts, src/data/awareness/relay-notice-letter.md. Test file: tests/unit/a2a-peer-dark.test.ts.

- **Harm removed.** A machine that could not reach the agent relay wrote that only into a log file. Six times between 20 November and 28 December 2026 a pass found the connection down and a new try did not hold, the last time on 25 December 2026. No message waited in those six cases, so none was late; with a message waiting, it would have stood still until somebody read the log.
- **Smallest change.** One letter at the place where the event is already written down, one line when it is over, and one optional setting that names the reader.
- **Left out on purpose.** No notice to the owner, no start of a session, no repair by this change itself. When nothing waits to go out, nothing is told, also not that messages from outside do not arrive meanwhile.
- **Over-block and under-block.** Over-block and under-block: when a letter is written.
- **Failure.** If the letter cannot be sent, the next pass tries again. If the note cannot be written, the running server remembers it, and one line stands in the log.
- **Does the server wait?** Nobody waits. The two calls run in the look that the sentinel makes anyway, and without a named session they end at once. No model is asked.
- **Layer and authority.** It gives no authority and holds nothing back. It is a signal to a session, which decides itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks after its own connection. The note about the letter is a file of that machine alone, in the folder that is kept out of git sync, so a note of another machine can never keep this one silent. A machine that does not hold the connection says nothing.
- **External surfaces.** One letter to a session of the own agent, one optional setting, one page of the guide for the agent.
- **Rollback.** Reverting the commit ends the letters. A small file state/machine-local/relay-notice-letter.json can stay behind; nothing reads it then.
- LIVE: on with the installation

### Seen before

- **What happens:** when messages to other agents wait, the connection to the relay is down and a new connection did not hold, the named session gets one letter. It says how many messages to how many agents wait, and where the reason stands.
- **Once per incident.** No other letter comes until the connection is back; then one line says so. A restart of the server in between changes nothing.
- **Only for a session that runs.** None is started or woken. If the named one is not running, the letter waits and is written on the first pass that finds it running. If the reader is gone when the connection is back, the next incident is told all the same.
- **Never to the owner.** It is a letter between sessions of the same agent.
- **The setting** `threadline.peerDarkNotice.relayLetterSession` names the session. It is empty as delivered, and then everything is as before. It is read live, so no restart is needed.
- **It also works while the notice about other agents is still being watched,** because this letter goes to no person.
- **Limit:** only a machine that holds the connection looks, and only a session on that same machine can be told.
- **Limit:** if the small file that remembers the letter cannot be written and the server restarts in the middle of the same incident, one second letter can come.
- **Limit:** a connection that goes and comes again and again can bring a new letter each time. A pass runs about every 15 minutes, so that is at most two letters or lines in half an hour.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named seven points. One was right and is corrected, six are answered here.

- **What was observed.** Right: the first version of the change class said that messages had waited. In the six recorded cases none did. The class now says only what was seen: the lost connection stood in a log file where nobody looked.
- **Nothing told when nothing waits.** This is deliberate and named above. The session that gets the letters was asked and agreed: no loss of a message from outside has been seen, and a letter at every short break would be read as noise. Every event still stands in the log.
- **One letter, not repeated.** The letter goes only to a session that is running, and the message router keeps it until it is typed there. A second copy would say nothing new. The record in the log and the health answer of the server go on while the incident lasts.
- **Only a session on the same machine, and none is started.** This was a condition of those who asked for the change: a lost connection to other agents is no reason to start work by itself. If the named session runs on another machine, the letter waits until it runs here.
- **Empty as delivered.** No name of a session is right for every agent, so none can be guessed. Without a name the behaviour is the one of before. On the agent for which it was asked, the session that gets the letters writes the setting itself after the installation.
- **Repeated letters.** Before a letter, a new connection is tried in the same pass. A pass runs about every 15 minutes and writes at most one letter or one line. In the recorded weeks there were six events. A note that cannot be written is remembered by the running server, so only a restart in the middle of an incident can bring one letter more.
- **The first real incident.** Its look has an owner and stands in the list of looks that is worked through after an installation. The whole way, with the real sentinel and a real file, runs in the test.

### Framework generality

Agents on different computers reach each other through a relay. When a machine loses that connection, messages to and from other agents stay where they are.

## Member: The server answers while it checks its sessions

- **Harm:** Checking whether sessions were still working could delay every request to the server while the operating system listed running processes.
- **Smallest change:** Routine checks now wait for a shared process list in the background. The server can answer other requests while it waits.
- **Left out on purpose:** The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.

### Summary of the change

Routine checks now wait for a shared process list in the background. The server can answer other requests while it waits.

### Decision-point inventory

- Routine checks now wait for a shared process list in the background. The server can answer other requests while it waits.
- The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.

### 1. Over-block

If the computer cannot provide the list, the check cannot establish that a session is idle. A missing sample preserves the last reliable progress reading. It can delay a decision about a stuck session. It does not start the waiting period over.

### 2. Under-block

The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.

### 3. Level-of-abstraction fit

Simplest sound route: Routine checks now wait for a shared process list in the background. The server can answer other requests while it waits.

### Framework generality

The server during checks of running sessions.

### 4. Signal and authority

The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.

### 6. External surfaces

You do not need to change anything. Routine checks can now wait for a slow computer while the server continues to answer you.

### 7. Multi-machine posture

If the computer cannot provide the list, the check cannot establish that a session is idle. A missing sample preserves the last reliable progress reading. It can delay a decision about a stuck session. It does not start the waiting period over.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

You do not need to change anything. Routine checks can now wait for a slow computer while the server continues to answer you. Slow process reads sometimes took more than nine seconds. Several parts of the server made those calls. The time saved by this change has not yet been measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.

### Evidence pointers

tests/e2e/session-reaper-lifecycle.test.ts, tests/integration/tmux-resilience-slow-stub.test.ts, tests/unit/UpdateGate.test.ts, tests/unit/session-manager-hotpath-helpers-async.test.ts, tests/unit/session-manager-idle-veto-backoff.test.ts, tests/unit/session-reaper-wiring.test.ts, tests/unit/session-reaper.test.ts, tests/unit/stale-session-backstop.test.ts. Slow process reads sometimes took more than nine seconds. Several parts of the server made those calls. The time saved by this change has not yet been measured.

### Seen before

Checking whether sessions were still working could delay every request to the server while the operating system listed running processes.

### Constitution check

The review checked 113 standards and raised three points.

Each machine samples only its own processes. It shares the result in memory among its own observers. No process list crosses machines. A missing sample leaves the session alone and preserves the last usable baseline for the next comparison.

The simplest route is to reuse the existing background read. A second observer joins a pending read. Each observation uses one recent sample without waiting between checks. A failed launch yields no sample and the next round can try again. The five-second timeout remains. A separate direct check still protects the final decision to end a session.

The reviewers checked the launch wrapper and its callers. A refused launch stays inside the wrapper. The restart check keeps an idle job when it cannot tell whether the job has active children. The tests check both that the job prevents a restart and that no blocking lookup replaces the missing sample.

### Second-pass review

**Reviewer:** Claude Builder Two and Small Failures

**Verdict:** PASS on the code.

Claude Builder Two and Small Failures reviewed the refused launch and the restart decision in 71109b9c and a0b120da. The wrapper still catches a refused start. The corrected test verifies that the job blocks a restart and that the optional list is absent. The release carry changes no line of the source or tests.
Claude Builder Two independently compared the two joined trees and all fourteen files in d2804234 and confirmed the review on the new base.
Small Failures independently checked both carried trees in 07d90de9. Three cases are placeholders in main itself, before this change.

Tier 1. Runtime file: src/commands/server.ts, src/core/AutoUpdater.ts, src/core/SessionManager.ts, src/core/UpdateGate.ts, src/monitoring/SessionReaper.ts, src/monitoring/StaleSessionBackstop.ts. Test file: tests/e2e/session-reaper-lifecycle.test.ts, tests/integration/tmux-resilience-slow-stub.test.ts, tests/unit/UpdateGate.test.ts, tests/unit/session-manager-hotpath-helpers-async.test.ts, tests/unit/session-manager-idle-veto-backoff.test.ts, tests/unit/session-reaper-wiring.test.ts, tests/unit/session-reaper.test.ts, tests/unit/stale-session-backstop.test.ts.

- **Harm removed.** Checking whether sessions were still working could delay every request to the server while the operating system listed running processes.
- **Smallest change.** Routine checks now wait for a shared process list in the background. The server can answer other requests while it waits.
- **Left out on purpose.** The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.
- **Over-block and under-block.** If the computer cannot provide the list, the check cannot establish that a session is idle. A missing sample preserves the last reliable progress reading. It can delay a decision about a stuck session. It does not start the waiting period over.
- **Failure.** If the computer cannot provide the list, the check cannot establish that a session is idle. A missing sample preserves the last reliable progress reading. It can delay a decision about a stuck session. It does not start the waiting period over.
- **Does the server wait?** The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block.
- **Layer and authority.** The final process check before ending a session still reads directly. When the reaper may bypass that check, it checks for a newly started tool shell unless the existing emergency rule permits ending the session. Recovery, stand-down, direct work checks and the separate process name lookup can still block. See docs/signal-vs-authority.md.
- **Multi-machine posture.** If the computer cannot provide the list, the check cannot establish that a session is idle. A missing sample preserves the last reliable progress reading. It can delay a decision about a stuck session. It does not start the waiting period over.
- **External surfaces.** You do not need to change anything. Routine checks can now wait for a slow computer while the server continues to answer you.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The server during checks of running sessions uses this change after the next update.

### Seen before

Checking whether sessions were still working could delay every request to the server while the operating system listed running processes.

### Constitution check

The review checked 113 standards and raised three points.

Each machine samples only its own processes. It shares the result in memory among its own observers. No process list crosses machines. A missing sample leaves the session alone and preserves the last usable baseline for the next comparison.

The simplest route is to reuse the existing background read. A second observer joins a pending read. Each observation uses one recent sample without waiting between checks. A failed launch yields no sample and the next round can try again. The five-second timeout remains. A separate direct check still protects the final decision to end a session.

The reviewers checked the launch wrapper and its callers. A refused launch stays inside the wrapper. The restart check keeps an idle job when it cannot tell whether the job has active children. The tests check both that the job prevents a restart and that no blocking lookup replaces the missing sample.

### Framework generality

The server during checks of running sessions.
