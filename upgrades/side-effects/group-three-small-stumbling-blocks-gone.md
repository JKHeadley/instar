# Side-Effects Review — Group: three small stumbling blocks are gone

**Version / slug:** `group-three-small-stumbling-blocks-gone`

**Change class:** correction — corrects: observed: reports confirmed on 2026-12-24 and 2026-12-25 (fb-bf1cce04, fb-b6d1bd1a, fb-db851a57, 9978f89d) say that the example for registering work is refused, that each server start blames shipped jobs, and that one notice with an odd origin stops the hourly pass over the attention list — surface: the page of the agent, the start warning about jobs and the attention list

1. **Harm, one per member:** (1) Every agent has a page that explains how to note finished work. The example there used field names the server does not know, so an agent that followed it was refused, and the work was not noted. (2) At every start the server warned about jobs that ship with the product, which nobody there can change: 8 of 125 names on one agent, at each of 20 starts on 25 December 2026. (3) The list of notices is tidied once an hour. One single notice whose origin was saved in an odd form stopped the whole pass, reported 16 times up to 24 December.
2. **Smallest change:** (1) The example sends the fields the server asks for. (2) A job that says it ships with the product is left out of the warning. (3) An origin that is not text counts as no origin given.
3. **Left out:** (1) the server and its fields; (2) the warning for own jobs, its words and what those settings do; (3) the entrance through which notices come, and all rules for merging, closing and expiring.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A test sends the example from the page to the real route | group-three-small-stumbling-blocks-gone.md | upgrades/side-effects/three-small-stumbling-blocks-gone.eli16.md |
| Own jobs stay named, also one that bears the name of a shipped job | group-three-small-stumbling-blocks-gone.md | upgrades/side-effects/three-small-stumbling-blocks-gone.eli16.md |
| The odd notice stays in the list; all rules stay | group-three-small-stumbling-blocks-gone.md | upgrades/side-effects/three-small-stumbling-blocks-gone.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is one line that made an agent stumble over something nobody there could change, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** other examples on the agent's page are not checked against the server by this. An old job without a mark is still judged by the list of names kept by hand.
3. **Level of abstraction:** the server was right and the page was wrong, so the page changes; the mark that every newer job carries decides; the shared rule for notices reads an odd origin as none.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members. The page is written again for every agent at each update from the same source.
6. **External surfaces:** one line of the agent's own page, a shorter warning in the log, and an attention list that is tidied again.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each machine gets its page with its own update, reads its own jobs and tidies its own list.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

No member branches on the program that runs a session (claude-code, codex-cli or gemini-cli).

## Self-action

unbounded-self-action: no timer, retry or job is added.

## Tests

- Example for registering work: without the repair 11 of 12 cases of the test file pass and exactly the planned one fails; with it all 740 cases of the 85 named files pass, none skipped.
- Start warning: without the repair 77 of 79 cases of the test file pass and exactly the two planned fail; with it all 740 cases of the 39 named files pass, none skipped.
- Hourly tidying: without the repair 9 of 10 cases of the test file pass and exactly the planned one fails; with it all 195 cases of the 22 named files pass, none skipped.

## 6b. Operator-surface quality

Finished and double notices leave the attention list again. No new text or button.

## 6c. Delight the user

The attention list stays short, because one odd notice no longer keeps the finished ones in it.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place that was wrong; no list of names or examples grows.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, all three runs completed; every point is answered in the member's record: two for the example, one for the start warning and two for the hourly tidying.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The example for registering work is accepted

- **Harm:** every agent has a page that explains how to note finished work, so that the next run need not do it again. The example on that page used field names that the server does not know. An agent that followed it was refused each time, and the work was not noted.
- **Smallest change:** the example now sends the fields the server asks for. A test takes the example out of the page and sends it to the real server.
- **Left out on purpose:** the server and its fields, and what the note is used for.

### Summary of the change

The documented example for registering work uses the fields of the route. Tier 1, one line in one runtime file.

### Decision-point inventory

None added.

### 1. Over-block

None.

### 2. Under-block

Other examples on the same pages are not checked against the server by this.

### 3. Level-of-abstraction fit

Simplest sound route: the server was right and the text was wrong, so the text changes.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: all of them read the same page.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The page is built for new agents and written again for existing ones from the same source.

### 6. External surfaces

An agent that registers finished work as its page says is accepted.

### 7. Multi-machine posture

Each machine gets the page with its own update, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

What the page says works. Two reports, and the page of a running agent on 25 December 2026 still shows the wrong example. How often it was tried is not known.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/integration/guardian-jobs.test.ts. Two reports, and the page of a running agent on 25 December 2026 still shows the wrong example. How often it was tried is not known.

### Seen before

- **Searched:** all places that show this example, the history of the page and of the route, and open changes that touch the file.
- **Found:** only this one place had the wrong fields. The page is written again for every agent at each update.
- **Differs:** no new check for all examples; one test for the one that was wrong.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the test sends the old example to the real server and it is refused. The reader reads the code and runs no tests; the runs are separate.
- **Was the check itself still open in the record?** Yes, because the run reads the record before its own result can stand in it. This section is that result. The rule served is that agents must know what they can do, and that what they are told must be true.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder made the test. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading, after one repair. It ran no tests.

1. The fields of the example are the four that the route asks for.
2. The page of an existing agent is written again at every update from the same source; the wrong line was found there today.
3. The builder had first replaced an old case of the test file. It stands again beside the new one.

Tier 1. Runtime file: src/scaffold/templates.ts. Test file: tests/integration/guardian-jobs.test.ts.

- **Harm removed.** Every agent has a page that explains how to note finished work, so that the next run need not do it again. The example on that page used field names that the server does not know. An agent that followed it was refused each time, and the work was not noted.
- **Smallest change.** The example now sends the fields the server asks for. A test takes the example out of the page and sends it to the real server.
- **Left out on purpose.** The server and its fields, and what the note is used for.
- **Over-block and under-block.** None.
- **Failure.** Nothing new can fail; one line of a page is different.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine gets the page with its own update, as before.
- **External surfaces.** An agent that registers finished work as its page says is accepted.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** all places that show this example, the history of the page and of the route, and open changes that touch the file.
- **Found:** only this one place had the wrong fields. The page is written again for every agent at each update.
- **Differs:** no new check for all examples; one test for the one that was wrong.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the test sends the old example to the real server and it is refused. The reader reads the code and runs no tests; the runs are separate.
- **Was the check itself still open in the record?** Yes, because the run reads the record before its own result can stand in it. This section is that result. The rule served is that agents must know what they can do, and that what they are told must be true.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: all of them read the same page.

## Member: A server start no longer blames shipped jobs

- **Harm:** at every start the server warns about jobs that say nothing about their identity and safety needs. The warning is meant for jobs that the owner or the agent has made. It also named jobs that ship with the product, which nobody there can change. On one agent 8 of the 125 names were such jobs; an agent with no jobs of its own was blamed only for ours, at every start.
- **Smallest change:** a job that says it ships with the product is left out of the warning. The list of names kept by hand is used only for old entries that say nothing about where they come from.
- **Left out on purpose:** the warning for own jobs, its words, and what those settings do. No job is changed, started or stopped by this.

### Summary of the change

Shipped jobs are left out of the start warning by their origin mark. Tier 1, one condition in one runtime file.

### Decision-point inventory

None added. One condition is changed.

### 1. Over-block

None.

### 2. Under-block

A shipped job that really lacks the settings is no longer named at the agent. That belongs to our own tests of the shipped jobs.

### 3. Level-of-abstraction fit

Simplest sound route: the mark is set where the job is read, and the warning is made in the same file.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the list of jobs is read by the server.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An own job that borrows the name of a shipped one was silent before and is named now. Old entries without a mark behave as before.

### 6. External surfaces

The warning in the log is shorter by the shipped jobs, or does not come at all on an agent without own jobs.

### 7. Multi-machine posture

Each machine reads its own list of jobs, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The reminder goes only to those who can act on it. One agent on 25 December 2026: 20 warnings since midnight UTC. The last one named 125 jobs: 8 shipped, 117 made by the agent itself. The 117 are still named.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/scheduler/JobLoader.agentmd.test.ts. One agent on 25 December 2026: 20 warnings since midnight UTC. The last one named 125 jobs: 8 shipped, 117 made by the agent itself. The 117 are still named.

### Seen before

- **Searched:** the history of the warning and of the list of names, all places that read the list, and open changes that touch the file.
- **Found:** every job in the new form already says where it comes from. The list by hand had not been kept up with new shipped jobs.
- **Differs:** no name is added to the list. The mark that exists decides.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the mark only a label?** No. The mark decides from which folder the job is read: shipped ones come from the folder that every update writes again, own ones from the folder of the agent. A job marked as shipped without a file there is not loaded. So the mark says exactly what matters here: whether a change at the agent would last.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder chose the condition. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The mark is set when a job in the new form is read; old entries have none, so the list stays for them.
2. An own job with the name of a shipped one is now named. That is right and has a test.
3. The names of the last real warning were sorted by their mark: 8 shipped, 117 own. The gain is small but real.

Tier 1. Runtime file: src/scheduler/JobLoader.ts. Test file: tests/unit/scheduler/JobLoader.agentmd.test.ts.

- **Harm removed.** At every start the server warns about jobs that say nothing about their identity and safety needs. The warning is meant for jobs that the owner or the agent has made. It also named jobs that ship with the product, which nobody there can change. On one agent 8 of the 125 names were such jobs; an agent with no jobs of its own was blamed only for ours, at every start.
- **Smallest change.** A job that says it ships with the product is left out of the warning. The list of names kept by hand is used only for old entries that say nothing about where they come from.
- **Left out on purpose.** The warning for own jobs, its words, and what those settings do. No job is changed, started or stopped by this.
- **Over-block and under-block.** None.
- **Failure.** If the mark is missing, the list of names decides, as before.
- **Does the server wait?** No. One mark is read for each job.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own list of jobs, as before.
- **External surfaces.** The warning in the log is shorter by the shipped jobs, or does not come at all on an agent without own jobs.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the warning and of the list of names, all places that read the list, and open changes that touch the file.
- **Found:** every job in the new form already says where it comes from. The list by hand had not been kept up with new shipped jobs.
- **Differs:** no name is added to the list. The mark that exists decides.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the mark only a label?** No. The mark decides from which folder the job is read: shipped ones come from the folder that every update writes again, own ones from the folder of the agent. A job marked as shipped without a file there is not loaded. So the mark says exactly what matters here: whether a change at the agent would last.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the list of jobs is read by the server.

## Member: One odd notice no longer stops the hourly tidying

- **Harm:** the list of notices for the owner is tidied once an hour: double notices are merged, finished ones closed, old ones expire. One single notice whose origin was saved in an odd form stopped the whole pass, every hour. Everything finished stayed in the list.
- **Smallest change:** one line: an origin that is not text counts as "no origin given".
- **Left out on purpose:** the entrance through which notices come, the notice itself, and all rules for merging, closing and expiring.

### Summary of the change

A non-text origin of a notice no longer throws in the shared rule. Tier 1, one line in one file.

### Decision-point inventory

None added or removed. The rule that decides whether a notice is shown at once gives the same answer for every text origin.

### 1. Over-block

A notice from the agent itself with an odd origin is held as a routine one; before, the call ended with an error.

### 2. Under-block

None known.

### 3. Level-of-abstraction fit

Simplest sound route: the shared rule is the only place that all readers go through, also for notices that are already saved.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the list belongs to the server.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Two other changes of the same day extend the same test file in other places and change other rules of the list.

### 6. External surfaces

Finished and double notices leave the attention list again on agents where such a notice lies.

### 7. Multi-machine posture

Each machine tidies its own list. Nothing is exchanged between them.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

One odd notice costs nothing but itself. One agent reported it 16 times, four of them in one digest. The pass runs once an hour, so every hour was lost while such a notice was there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop. The hourly pass that was stuck ends again.

### Evidence pointers

tests/unit/attention-lifecycle-store.test.ts. One agent reported it 16 times, four of them in one digest. The pass runs once an hour, so every hour was lost while such a notice was there.

### Seen before

- **Searched:** every place in the store and in the rules that reads the origin of a notice, and the two open changes that touch the same list.
- **Found:** three rules read the origin through one shared function. The repair sits there, once.
- **Differs:** one more place, only for notices about the health of the agent itself, would trip over the same value. Nobody has seen that, so it stays as it is.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the test ran separately. It fails without the repair and passes with it; both results stand in this record.
- **Why does each machine keep its own list?** This is older than the change and is not touched. The change only lets the tidying of that list come to its end.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. For every origin that is text, and for none at all, the answer is the same as before.
2. The other rules that read the origin only put it into a text, which cannot fail.
3. The odd notice keeps its content; the test compares it after the pass.

Tier 1. Runtime file: src/messaging/attentionHubPolicy.ts. Test file: tests/unit/attention-lifecycle-store.test.ts.

- **Harm removed.** The list of notices for the owner is tidied once an hour: double notices are merged, finished ones closed, old ones expire. One single notice whose origin was saved in an odd form stopped the whole pass, every hour. Everything finished stayed in the list.
- **Smallest change.** One line: an origin that is not text counts as "no origin given".
- **Left out on purpose.** The entrance through which notices come, the notice itself, and all rules for merging, closing and expiring.
- **Over-block and under-block.** Almost none. A notice with an odd origin that was meant as an important one is treated like an ordinary one, unless it is urgent or marked as needing you.
- **Failure.** A notice can still have an odd origin. It is then sorted as one without a known origin.
- **Does the server wait?** No. It is one comparison per notice.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine tidies its own list. Nothing is exchanged between them.
- **External surfaces.** Finished and double notices leave the attention list again on agents where such a notice lies.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place in the store and in the rules that reads the origin of a notice, and the two open changes that touch the same list.
- **Found:** three rules read the origin through one shared function. The repair sits there, once.
- **Differs:** one more place, only for notices about the health of the agent itself, would trip over the same value. Nobody has seen that, so it stays as it is.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the test ran separately. It fails without the repair and passes with it; both results stand in this record.
- **Why does each machine keep its own list?** This is older than the change and is not touched. The change only lets the tidying of that list come to its end.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the list belongs to the server.
