# Side-Effects Review — Group: closed projects stay closed, two ways back stay open, and your own words come before a summary

**Version / slug:** `group-closed-stays-closed-and-the-ways-back-hold`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code and in a trial with an invented project, a project that was just closed stood in the Work list again as an untracked one; two of twelve steps between installed versions would refuse the way back to the older version only because the regular look at all sessions had changed in other lines; on 2026-12-25 the login between the machines of one agent could only be switched on for all of them at once, and every start of the server removed all its login keys; on 26 December 2026, in a copy of one long conversation, the summary written by a model had grown to about 19,000 characters, and the full text after a compaction held most lasting messages of the operator only as one line — surface: GET /work/projects and the way back to the version before and the login between the machines of one agent and the text an agent receives after a compaction

1. **Harm, one per member:** (1) Closing a project ends its tracking, but its record in the projects registry stays active, and the Work list shows every active record without tracking. So a project that was just closed came back in the same list. Found in the code and shown in a trial with an invented project on 26 December 2026; not yet seen with a real one. (2) When a new version causes trouble, the server can go back to the one before, but only if both treat the records of messages under way the same. It compares whole methods that name these records. One was the long look at all sessions, which changes often for other reasons. Of twelve steps between installed versions two would have been refused only for that. (3) There was one switch for all paired machines together, so a machine that should not take part would have received a key as well. And every start and stop of the server removed all managed login keys, so nobody could get in just when a server was down. (4) After a long conversation is shortened, the agent reads a text in which the lasting words of the operator and a summary by a model share the room. Nobody had said which goes first, so a grown summary pushed most lasting messages down to one line each.
2. **Smallest change:** (1) The list leaves out a topic whose tracking was closed and not opened again. A record made after the closing is a new start and is shown. (2) The lines about deliveries move unchanged into a method of their own, called at the same place, and a test fixes that place. (3) A written list names the machines that take part, both ends included. A key goes only when its machine is revoked or written off the list, or when the feature is switched off in writing. (4) When lasting messages do not all fit, older paragraphs of the summary are left out behind its opening. Its opening and its newest part stay, it keeps at least 4,000 characters, and a line says how much is missing and where the whole summary is stored.
3. **Left out:** (1) The registry and its records, how a project is closed, paused or reopened, and what tracked rows show. (2) The comparison itself, a list of exceptions, and every other place that names these records. (3) No switch is turned on, the practice mode stays, and keys that people made by hand are never touched. (4) The size of the text, the short text, how the summary is written, and conversations in which everything fits.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A project whose tracking was closed gets no row in the Work list until it is reopened or entered anew | group-closed-stays-closed-and-the-ways-back-hold.md | upgrades/side-effects/closed-stays-closed-and-the-ways-back-hold.eli16.md |
| The lines that deal with message deliveries stand in a method of their own, so other changes to the look at all sessions no longer refuse the way back | group-closed-stays-closed-and-the-ways-back-hold.md | upgrades/side-effects/closed-stays-closed-and-the-ways-back-hold.eli16.md |
| The login between the machines of one agent reaches only machines on a written list, and a proven key stays over a stop and a restart | group-closed-stays-closed-and-the-ways-back-hold.md | upgrades/side-effects/closed-stays-closed-and-the-ways-back-hold.eli16.md |
| In the full text after a compaction older paragraphs of the long-term view are left out when lasting messages of the operator would otherwise not fit whole | group-closed-stays-closed-and-the-ways-back-hold.md | upgrades/side-effects/closed-stays-closed-and-the-ways-back-hold.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was shown in a trial, read in the code or counted over installed versions, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** The login between machines has its own setting, multiMachine.mutualSsh.machineIds: without a list no new key is given. The other three need none; a revert does.

## Side-effects questions

1. **Over-block:** If the clocks of two machines differ, a record made within that difference after a closing may stay hidden; reopening the project shows it again. The first step across this change is still refused, because the older version does not have the new method. Without a written list no new key is given, also in practice mode; an agent that wants the login must write the list on each machine. An agent reads fewer older paragraphs of the summary after a compaction when lasting messages need the room; the whole summary stays stored.
2. **Under-block:** A closed project whose registry record has lost its date is still shown. The list keeps its answer for ten seconds, so a closing shows after that time at the latest. The comparison no longer sees where the new method is called; a test fixes that place for every build. A key that was given before stays until its machine is revoked or written off the list; the status names such machines. With very many lasting messages the oldest still stand there as one line that says where to read them.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The rule that decides about the way back is unchanged and reads less unrelated text; whether a project is closed is decided as before; the login between machines reaches fewer machines than before, only those on a written list. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The Work list asks the same records of closings as the tree of conversations, which already leaves closed projects out. Same lines, same order and same error handling, still the last step of the look at all sessions. The login list is read when the server starts; the machine registry only names revoked machines to it. The text after a compaction changes only how it divides its own room.
6. **External surfaces:** the answer of GET /work/projects: fewer rows, and one more possible entry in the list of what could not be checked; the answer whether a way back to the older version is possible; the status of the login between machines: one more reason why it is not ready, and the machines that hold a key without taking part; the managed rows of the login key file; the full text after a compaction.
7. **Multi-machine posture:** closings are shared between the machines of an agent, so each leaves the same projects out; each machine compares its own two installed versions; the login list is written on every machine that takes part; the text after a compaction is made where the conversation runs.
8. **Rollback cost:** revert the commit, or one member's files. No migration; nothing new is stored.

## Framework generality

The server composes the Work list, and no session takes part. The look at the sessions is the same for claude-code, codex-cli and gemini-cli; the lines that move read the deliveries to codex-cli sessions. The text after a compaction and the login between machines do not depend on the engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The closed project: with the repair all 2,134 cases of the 108 named files pass on a second machine, joined with main; 6 more are switched off in main itself. Without the repair exactly four of 51 cases in the three test files fail.
- The way back: joined with main, all 41 cases of four files pass, none skipped. Without the change but with the new test exactly one of 15 cases fails.
- The login list: joined with main, unit 855 of 855, integration 12 of 12 and end to end 5 of 5 pass, none skipped. On the old code exactly the 17 new cases of 32 fail.
- The long summary: 20 files that name the changed module pass on a second machine, joined with main (442 unit, 27 integration, 8 end to end), none skipped. The old program with the new cases fails exactly one.

## 6b. Operator-surface quality

No page and no button changes. The Work list has fewer rows, and one more possible name in the line of what could not be checked.

## 6c. Delight the user

A project you close is gone from the list within seconds, a new version that causes trouble can be undone more often, and after a long conversation the agent reads your own lasting words first.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The pass over the deliveries runs in the same look at the sessions as before, once and last. The rounds of the login between machines are the ones that ran before; they now compare the held keys with the list.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked on 26 December 2026, twice for the closed project, once for the way back and once for the long summary, and on 25 December 2026 twice for the login list; all six runs completed; every point is answered in the member's record: two runs for the closed project; two real points changed the code or the text, the others are answered in the record, one run for the way back, two possible points: one led to the test that fixes the place of the call, one is answered in the record, two runs for the login list, four and five possible points; three changed the text, all are answered in the record, one run for the long summary, three points: two changed the code, one is answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A closed project stays out of the Work list

- **Harm:** closing a project ends the tracking by the Chief of Staff, but its record in the projects registry stays active. The Work list shows each topic with an active registry record and no tracking. So a project the owner has just closed comes back in the same list, with the words "Recorded as active, no progress check". Found on 26 December 2026 in the code and shown in a trial with an invented project; not yet seen with a real one.
- **Smallest change:** the list leaves out a topic whose tracking was closed and not opened again. A registry record made after the closing is a new start and is shown, and so is one without a readable date. If the closings cannot be read, every topic stays in the list and the answer names the gap.
- **Left out on purpose:** the registry itself, its records and its fields; how a project is closed, paused or reopened; the tree of conversations, which already leaves closed projects out; what tracked rows show. The list does not name closed projects either.

### Summary of the change

The fold of the Chief of Staff records keeps the time of a closing. closedProjectTimes gives it by conversation, and closedProjects now rests on the same read. readRegistryTopics drops a registry row whose topic is closed, unless the row is newer than the closing or has no readable date. Tier 1, the lightest of the review levels: one filter in a list that is only read.

### Decision-point inventory

One: a registry row is left out when its topic is closed and the row is dated at or before the closing. It is a rule over recorded facts, without a judgment.

### 1. Over-block

None known. A new record for a closed topic is newer than the closing and is shown; a record without a readable date is shown too.

### 2. Under-block

A closing the records refuse, for instance one for an older version of the project, is no closing and hides nothing.

### 3. Level-of-abstraction fit

Simplest sound route: the place where the registry topics are read for the list, before two projects of one topic become one row.

### Framework generality

The same for every engine: the server composes the list, no session takes part.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

closedProjects, which the tree of conversations uses, answers as before, also when the records cannot be read. A tracked project still wins over its registry record. The tree keeps leaving out a closed topic even if a newer registry record exists; that is not changed here.

### 6. External surfaces

The answer of GET /work/projects, read by the Work page and by agent sessions: fewer rows, and one more possible entry in couldNotCheck.

### 7. Multi-machine posture

The records of closings are shared between the machines of an agent, so each machine leaves the same projects out. The registry is read on the machine that answers, as before. Where the Chief of Staff is off there are no closings, and the list shows the registry topics as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A closed project leaves the Work list and stays away until it is reopened or started anew. A trial with one invented project on 26 December 2026: before the change it stood in the list after the closing, after the change it does not. After the installation each closing can be checked by reading the list once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no timer and nothing stored. Each read of the list decides anew.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/unit/cos-owner-word.test.ts, tests/e2e/project-roster-inventory-alive.test.ts. A trial with one invented project on 26 December 2026: before the change it stood in the list after the closing, after the change it does not. After the installation each closing can be checked by reading the list once.

### Seen before

- **Searched:** every reader of the closing events, both lists that read the projects registry, the rule for untracked topics, the tests of closing and reopening, open pull requests and waiting changes.
- **Found:** the tree of conversations already asks the Chief of Staff which projects are closed (closedProjects in ChiefOfStaffLoop). The Work list did not ask. The change lets the list ask the same records.
- **Set aside:** marking the registry record as finished when a project is closed. That would change a second record for one act, and a reopening would have to change it back.
- **Differs:** closedProjects answers with an empty set when the records cannot be read. A list that must name its gaps needs to know that, so the new read throws and the list says what it could not check.

### Constitution check

Two runs of the check on this record, on 26 December 2026, against 113 standards: on the first text and on the present one.

- **Verify the State, Not Its Symbol** (both times). First: a registry record without a date was treated as older than the closing and would have hidden a new project. Answer: changed. Such a record is now shown. Second: a later rewrite of a record could bring a closed project back, or a new record with the very time of the closing could be hidden. Answer: the date of creation is written once, when the record is made, and a later change of the record does not touch it. Two acts in the same thousandth of a second are not expected; if the clocks of two machines differ, a record made within that difference may be judged the wrong way, and reopening the project shows it again.
- **Cross-Machine Coherence Under Degraded Conditions** (first time). A machine where the Chief of Staff is off shows registry topics that another machine knows as closed. Answer: true, and as before. Such a machine has no records of closings and shows no tracked projects either. Hiding a topic there would need a fact it does not have.
- **Occam's Razor** (first time). The record did not say why this is the simplest route that holds. Answer: it is one filter over records that exist. The other route, marking the registry record as finished at each closing, would write a second record for one act and would have to be undone at each reopening.
- **An Instar Agent Always Serves a Team** (second time). The record did not say who sees the list. Answer: unchanged. The rows go to the owner only; another linked person gets an empty list, and an unknown phone is refused. Whether a project is closed is decided by the owner's word or tap, or by the checks of the Chief of Staff, as before.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth, not the author
**Verdict:** PASS on the code

- Read whole on 26 December 2026 at head e5bb3119: the difference, the fold of the closing records, the confirming of a finished project, the callers of both lists. No point open.
- The four things it looked for hold: the real order through the route, a second active record of the same topic, a reopening that brings the project back once, and a pause that is no closing.
- PASS repeated on the final head 4817d9f2: only one test differs. It now reads the list after the ten seconds for which the route keeps its answer; what it asserts is unchanged.
- PASS repeated on the final head f743041a: four lines of the same test. The case now asks separately that no row is left and that the closings could be read; the test server has no work board, which is not part of this change.
- The same lines were then put on main, head 471521d4; three readers compared them with the head read before.
- PASS carried to the final head 3063f7e7 by echo-jobs-projects-and-one-source-of-truth: one test takes a number from a constant instead of spelling it out, the program files are the same.

Tier 1. Runtime file: src/core/ChiefOfStaffStore.ts, src/core/ChiefOfStaffLoop.ts, src/core/workFrontDoorsGraph.ts, src/server/workProjectsRoutes.ts, src/server/routes.ts. Test file: tests/unit/work-projects-read.test.ts, tests/unit/cos-owner-word.test.ts, tests/e2e/project-roster-inventory-alive.test.ts.

- **Harm removed.** Closing a project ends the tracking by the Chief of Staff, but its record in the projects registry stays active. The Work list shows each topic with an active registry record and no tracking. So a project the owner has just closed comes back in the same list, with the words "Recorded as active, no progress check". Found on 26 December 2026 in the code and shown in a trial with an invented project; not yet seen with a real one.
- **Smallest change.** The list leaves out a topic whose tracking was closed and not opened again. A registry record made after the closing is a new start and is shown, and so is one without a readable date. If the closings cannot be read, every topic stays in the list and the answer names the gap.
- **Left out on purpose.** The registry itself, its records and its fields; how a project is closed, paused or reopened; the tree of conversations, which already leaves closed projects out; what tracked rows show. The list does not name closed projects either.
- **Over-block and under-block.** Over-block: none known. A new registry record always carries a later date than the closing, and one without a readable date is shown. Under-block: a closed project whose registry record has lost its date is still shown; the list keeps its answer for ten seconds, as before, so a closing shows after that time at the latest; a project that was only ever in the registry, and never tracked, has no closing and is shown until its registry record is finished.
- **Failure.** If the closings cannot be read, every topic is shown and couldNotCheck names "which projects are closed". Nothing is hidden silently.
- **Does the server wait?** No. The list reads one more fact from records it has already read and keeps for two seconds.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The records of closings are shared between the machines of an agent, so each machine leaves the same projects out. The registry is read on the machine that answers, as before. Where the Chief of Staff is off there are no closings, and the list shows the registry topics as before.
- **External surfaces.** The answer of GET /work/projects, read by the Work page and by agent sessions: fewer rows, and one more possible entry in couldNotCheck.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every reader of the closing events, both lists that read the projects registry, the rule for untracked topics, the tests of closing and reopening, open pull requests and waiting changes.
- **Found:** the tree of conversations already asks the Chief of Staff which projects are closed (closedProjects in ChiefOfStaffLoop). The Work list did not ask. The change lets the list ask the same records.
- **Set aside:** marking the registry record as finished when a project is closed. That would change a second record for one act, and a reopening would have to change it back.
- **Differs:** closedProjects answers with an empty set when the records cannot be read. A list that must name its gaps needs to know that, so the new read throws and the list says what it could not check.

### Constitution check

Two runs of the check on this record, on 26 December 2026, against 113 standards: on the first text and on the present one.

- **Verify the State, Not Its Symbol** (both times). First: a registry record without a date was treated as older than the closing and would have hidden a new project. Answer: changed. Such a record is now shown. Second: a later rewrite of a record could bring a closed project back, or a new record with the very time of the closing could be hidden. Answer: the date of creation is written once, when the record is made, and a later change of the record does not touch it. Two acts in the same thousandth of a second are not expected; if the clocks of two machines differ, a record made within that difference may be judged the wrong way, and reopening the project shows it again.
- **Cross-Machine Coherence Under Degraded Conditions** (first time). A machine where the Chief of Staff is off shows registry topics that another machine knows as closed. Answer: true, and as before. Such a machine has no records of closings and shows no tracked projects either. Hiding a topic there would need a fact it does not have.
- **Occam's Razor** (first time). The record did not say why this is the simplest route that holds. Answer: it is one filter over records that exist. The other route, marking the registry record as finished at each closing, would write a second record for one act and would have to be undone at each reopening.
- **An Instar Agent Always Serves a Team** (second time). The record did not say who sees the list. Answer: unchanged. The rows go to the owner only; another linked person gets an empty list, and an unknown phone is refused. Whether a project is closed is decided by the owner's word or tap, or by the checks of the Chief of Staff, as before.

### Framework generality

The same for every engine: the server composes the list, no session takes part.

## Member: The way back is not refused for unrelated changes

Tier 1. Files: src/core/SessionManager.ts, tests/unit/delivery-reader-comparison.test.ts, upgrades/next/tick-apart.md (release note).

- **Harm removed.** The way back compares whole methods that name the delivery records. The regular look at all sessions names them only in its last lines, but is changed often for other reasons; each such change refused the way back.
- **Smallest change.** Those lines move unchanged into a method of their own, called from the same place.
- **Left out on purpose.** The comparison itself stays as it is, and so does every other place that names the records.

### Review

- **Over-block.** Less than before: two of seven refused steps are free. The other five have a change in what is compared and stay refused.
- **Under-block.** The comparison itself no longer sees where the method is called. A test therefore fixes the place for every build: called once, as the last step of the look. The method's own text, the observer and the store are compared as before.
- **Behaviour.** Same lines, same order, same error handling, still inside the same try and finally: an error thrown at once ends the look as before.
- **Layer and authority.** See docs/signal-vs-authority.md. No new decision; an existing one is fed with less unrelated text.
- **The first step across this change.** The step from a version before it to one after it is refused, because the method is new there.
- **Interactions.** Two tests read the method's name in the source; it is unchanged.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine compares its own two installed versions.
- **Migration.** None.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the history of the comparison and of the regular look at the sessions.
- **Found:** the comparison itself, written shortly before, which names this limit.
- **Differs:** it left the source as it was; this change moves the lines.

### Constitution check

One run on the full text, 113 standards, two findings.

- **Verify the State, Not Its Symbol.** Right, and changed: a build that moved or dropped the call would have counted as the same. A test now fixes the call at its place, so no build with another place can be made without turning red.
- **Judgment Within Floors.** It names the limit of twenty notices for each look. That line only moves; the rest follows at the next look, a few seconds later. Unchanged.

### Framework generality

The look at the sessions runs in the server and is the same for claude-code, codex-cli and gemini-cli sessions; the lines that move read the deliveries to codex-cli sessions.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The login between machines needs a written list

- **Harm removed.** The login between the machines of one agent has been in practice since the summer, and one switch would have opened it to every paired machine at once, also to a personal laptop. Each stop and each start of the server also removed the keys it had written, so the login was gone exactly when a server was down, which is when it is needed.
- **Smallest change.** A setting names the machines that take part, both ends included; without it no pair is formed and no new key is given, also not in practice; a key from before stays and is shown. A proven key stays over a stop and a restart, and goes only for a machine that was revoked, that was written off the list, or when the feature is switched off in writing.
- **Left out on purpose.** How a pair proves itself, and recovery logins. A warning when two machines carry different lists is tracked as an open action and comes before the first real key is written.

### Over-block and under-block

An agent on several computers that had this in practice mode does not practise any more until a list is written. That is meant: practice without a list told nobody anything. Two machines can carry different lists. Then no pair is formed, because both must agree; the one that lists the other sees its question refused, the other one sees nothing. A well-formed id with a typing error reads as an exclusion, so the ids are compared with the registry before a list is written.

### Failure modes

A missing or broken list, or a missing registry, removes no key. If the key file cannot be read, the status names it as a reason.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded. It only makes the set of machines smaller; the rounds run as often as before.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several machines. The list is the same on each of them and holds both ends. A machine that is updated first and has no list answers nobody, so nothing opens before both are ready.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the change that brought the login between machines in, the ones that hardened it, recovery logins, and open changes that touch login keys.
- **Found:** the change that brought it in, with one switch for all machines and with the removal of keys at every start and stop.
- **Differs:** none of them has a list of machines, and none keeps a proven key over a restart.

### Constitutional review

Two runs on this record on 25 December 2026, both completed, four and five possible findings. Three of them were right and changed the text.

- **Verify the State, Not Its Symbol.** Right. The text said that without a list there is no login between machines. In truth no pair is formed and no new key is given, while a key from before stays, on purpose, because a missing list must not look like an exclusion. The text says so now, and the status names every machine that holds a key without taking part.
- **Cross-Store Coherence Is an Invariant; No Deferrals.** Different lists on two machines open nothing: a pair needs both ends to agree, so the smaller list wins. What is missing is that both sides notice. That is tracked as an open action, with an owner, a date and a test, and it comes before the first real key is written.
- **Side-Effects Review Gate (the way back).** Right. Today both switches are in practice, so a revert changes no login. Once real keys exist, a revert would bring back the removal at every stop; then the way back is the setting that switches the feature off. The text says so now.
- **Judgment Within Floors (practice without a list).** Practice was not only a look: it sent requests about keys to every paired machine every minute, also to one that must not take part, and proved nothing. With a list it practises as before, between the machines that are meant.
- **The Owner Approves Security Trade-offs; questions for the operator; An Instar Agent Always Serves a Team.** The operator has asked for this login between all machines of his own agent. The list only makes that narrower, and it lets no person in. Who may write it is who may write every other setting of that machine. No question is open for the operator.

### Second-pass review

**Reviewer:** Identity and Security Levels, which did not write the change (note a83c66dc)

Read at head e0b37dea, together with the start, the stop, the key file and the start with the feature off. Result: PASS for the code. The runs are read separately.

What the reading changed on the way, five versions in one evening:

1. The first version looked only at the other machine. Now both ends must be on the list, and no list means nobody, also in practice.
2. Every start of the server removed all managed keys. A missing machine registry looked like "nobody belongs here" and would have done the same. Now only a machine that is named as revoked, or that is written off the list, loses its key.
3. A machine that was revoked while the registry was missing would have kept its key. Now each round compares the keys that are really held with the list and the revoked machines.
4. A stray space in the list would have withdrawn every key. Now one such slip makes the whole list broken, and a broken list removes nothing.

Open and said openly: a well-formed id with a typing error reads as an exclusion. Before a list is written for real, its ids are compared with the registry. No switch was changed by this reading.

After a neighbouring change landed (a start no longer waits for the first round), the change was moved onto it. The source lines are the same. Ladder Operations read the changed test lines at head 04136915 (note febb8024), Identity too (note e8b4d4c4): PASS; the cases now wait for the first round themselves, and no expected value changed.

### Framework generality

The change is framework-agnostic: it is about logins between computers and has no branch on claude-code, codex-cli or gemini-cli.

## Member: A long summary gives way to what the owner said to last

After a long conversation is condensed, an agent reads a full text of about 40,000 characters: the operator's words and a summary written by a model. The summary had grown until most lasting messages of the operator stood there only as one line.
When the operator's lasting messages do not fit whole, older paragraphs of the summary now go, never below 4,000 characters; its opening and its newest part stay. A line says how much is missing and where the whole summary is stored.
Left out: a longer text; a second, shorter summary; any new setting, call or model. Without lasting messages nothing changes.

### Summary of the change

Tier 1. In standingPacket.ts, `shortenForFull` already keeps the framing and the newest three messages whole, gives the other messages room in their order, and turns the rest into one line each. It now first adds up what the lasting messages need. If the room is too small, whole paragraphs of the long-term view (H3) go, the oldest behind the opening first, until the messages fit or the view would fall below `LONG_VIEW_MIN_CHARS`. One line in their place says how much is missing and where the whole view is. No sentence is cut. Without lasting messages nothing happens.

### Decision-point inventory

No new judgment. The existing mark `u-lasting` says which messages are lasting; the rest is arithmetic.

### 1. Over-block

Nothing is blocked. An agent sees less of the summary in this text. The whole summary stays stored and the line names the place.

### 1b. Simplest robust route

One subtraction where the room is already divided. A fixed smaller limit for the summary was left out, because it would shorten it also where everything fits. A longer text was left out, because the reader pays for each character.

### 2. Under-block

- With very many lasting messages the oldest still do not fit and stand there as one line, with the way to read them whole.
- A message wrongly marked as not lasting makes no room for itself.
- The short text of 6,000 characters is not touched.

### 3. Level-of-abstraction fit

The rule stands in the one function that divides the room of the full text.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the mark stays a signal. It moves room inside one text and gives no message authority.

### 4b. Judgment-point check

No judgment is added.

### 5. Interactions

- S1341 lies under this change; it brought the mark.
- The view is stored unchanged. Its own builder, the short text and the text for a new session's start are not touched beyond this one cut in the full text.
- The check before delivery compares only the operator's quotes and the size, and both hold.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

A wish said once is in front of the agent in full, not as its first few words.

### 7. Multi-machine posture

Machine-local by design: each machine divides the room of the text it builds itself, from the records it holds.

### 8. Rollback cost

Revert the commit. Nothing stored changes.

### Self-action

None is added.

### Seen before

- **Searched:** the history of standingPacket.ts and h3Builder.ts, on 2026-12-26
- **Found:** S1311 and S1341, both of 2026-12-25 and 2026-12-26
- **Differs:** S1311 set the bound of about 40,000 characters and S1341 the order of the messages. Neither set a bound for the summary, so it could take the room of the messages

### Evidence pointers

- Measured on a copy of the real stores of three long conversations. In the largest, the full text held most lasting messages only as one line before and most of them whole after, at the same size. The two others did not change.
- 20 test files that name the changed module passed on a second machine, joined with main: 442 unit, 27 integration and 8 end-to-end cases, none skipped.
The old program with the new cases fails exactly one: lasting messages do not all fit beside a long summary.
The type-check is green on the same version joined with main.
- Not proven yet: a real compaction with this change.

### Constitutional review

Checked on the second draft; three points. Two were taken up in the final version.

- "Verify the State, Not Its Symbol: an oversized text alone can trigger the cut." True, and repaired. Without a lasting message that needs room the view is not touched; a case with a very long newest message shows it.
- "Never Silently Cut the Data a Decision Depends On: a recent correction at the end can disappear." True, and repaired. In three real views the latest state stood at the end, so older paragraphs behind the opening go instead, and the end stays.
- "Judgment Within Floors: the 4,000 characters have no evidence as the exact bound." True, and left. It is a floor and no target: about the opening and three or four paragraphs of a real view. A lasting message that does not fit beside it keeps its line that says where to read it whole.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt, schedule or call is added.

### Second-pass review

**Reviewer:** Ladder Operations

Read as the one non-author, three versions: the last one replaces the earlier results. Result: PASS on the code of the final version. No test was run by the reviewer.

- First version: the floor of 4,000 characters was applied before the cut, so the view could fall below it. Repaired.
- Second version: passed. The constitutional check then found that a cut could happen without any lasting message, and that the newest part of the view went first. Both were real, and the reviewer had overlooked them.
- Final version: the heading, the opening and the end of the view stay; the floor counts before each paragraph; without a lasting message that needs room nothing is cut; a gain that would not pay for its line changes nothing.
