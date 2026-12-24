# Side-Effects Review — Group: a test machine is back at once, and two jobs run without a model

**Version / slug:** `group-test-machine-back-at-once-and-two-jobs-without-model`

**Change class:** correction — corrects: observed: on 2026-12-23 the test line gave its main test machine no work for 16 minutes after three missed status reads, although it answered again (on 2026-12-12 it was 26 minutes); and with default settings two shipped jobs start up to 336 model sessions a day although a script exists for each — surface: Local Verify, pause of a remote test machine that did not answer, and how two scheduled jobs run

1. **Harm, one per member:** (1) After three missed answers a test machine gets no work for 30 minutes, even when it answers again sooner: 16 minutes and a restart of the whole server on 23 December 2026, 26 minutes on 12 December. (2) On an agent with default settings the health check starts 288 model sessions a day and the feedback drain up to 48 (read from the shipped schedules on 24 December 2026), although a finished script exists for each.
2. **Smallest change:** during a pause for not answering, the machine is asked for its status every 30 seconds, and its first answer ends the pause; two names leave the shipped list of jobs that keep a session, and an update takes them once out of the list saved in each agent.
3. **Left out:** the pauses after a failed check of a result and after refused work, which keep their 30 minutes; the other jobs on the list; the way back to a session when a script run cannot be recorded. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A pause for not answering ends at the first status answer | group-test-machine-back-at-once-and-two-jobs-without-model.md | upgrades/side-effects/test-machine-back-at-once-and-two-jobs-without-model.eli16.md |
| Two names leave the list of jobs that keep a model session | group-test-machine-back-at-once-and-two-jobs-without-model.md | upgrades/side-effects/test-machine-back-at-once-and-two-jobs-without-model.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, among them the tests of the shipped jobs, and once the tests that read whole source folders.
- **Interactions between the members:** none. One decides when a test machine is offered work again, the other how two scheduled jobs run.
- **Which setting removes it?** None for the pause. A job goes back to a session when its name is put on the list again.

## Side-effects questions

1. **Over-block:** an owner who had listed one of the two names on purpose loses that once at the update; listing it again keeps it.
2. **Under-block:** a machine that answers its status but fails its work is still paused, by the other two reasons, which keep their 30 minutes. A job whose script run cannot be recorded still goes back to a session.
3. **Level of abstraction:** the pause ends where it is decided; the list decides between script and session. The scripts and the scheduler are unchanged.
4. **Signal vs authority:** a status answer only makes a machine eligible again; the ordinary read follows before any work is offered. The scripts have fixed rules where a model used to judge. No new authority. See docs/signal-vs-authority.md.
5. **Interactions:** a critical health problem is still sent at once; other problems become a calm item first and a message after six hours or when they keep returning.
6. **External surfaces:** fewer model sessions, and one status question per 30 seconds while a pause lasts.
7. **Multi-machine posture:** each machine changes its own settings at its own update; the pause belongs to the machine that hands out the tests.
8. **Rollback cost:** revert the commit, or one member's files. On an agent that was already updated the two job names do not come back by themselves; they have to be listed again, by the owner or by a further update.

## Framework generality

Framework-agnostic: no branch on claude-code, codex-cli or gemini-cli is touched. The two jobs no longer start a model session of any kind.

## Self-action

unbounded-self-action: no new loop or timer. One status read per 30-second interval while a pause lasts; the schedules of the two jobs stay as they are.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The repeated status read sits in the existing round, is asked at most once per interval and ends with the pause; the jobs member makes each run cheaper and adds none.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #3050 ran the health check as a script on development agents; #4491 switched scripts on for all agents but left both jobs on the list.
- **Differs:** this is the step both left open; the pause of a silent test machine had no early end before.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Test machine: two possible findings, the pace and end of the repeated status read and the fixed 30 seconds and 30 minutes, both answered in the record. Two jobs: six points; one was right and is corrected (a revert alone does not put the names back on lists an update has already changed), the others are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. It read both members, among them the test line's own files under `src/localVerify/`. Its verdict on the combined commit is given with the hand-in.

## Member: A lockout ends when the test machine answers

Tier 1. Runtime files: src/localVerify/LocalVerifyService.ts and src/localVerify/peer.ts. Test file: tests/unit/localVerify/peerVerifier.test.ts. The specification docs/specs/local-verify-capacity.md and its overview now say the same.

- **Harm removed.** After three missed answers a test machine gets no work for 30 minutes, even when it answers again sooner. On 23 December 2026 that cost 16 minutes and a restart of the whole server, made only to clear the pause. On 12 December it cost 26 minutes. A third pause, on 20 December, was a real network loss.
- **Smallest change.** During a pause for not answering, the machine is asked for its status once per status interval (30 seconds). The first answer ends the pause, and the ordinary read follows before any work is offered.
- **Left out on purpose.** A pause after a failed check of a result and a pause after refused work, which both keep their 30 minutes; the number of misses that open a pause; a new setting.
- **Over-block.** Less than before: a machine that answers is no longer kept out.
- **Under-block.** A machine whose status answers but whose results do not arrive is not asked while that attempt runs. Once the attempt is over it gets work again and can be paused again after three misses. This was never seen.
- **Cost.** While a machine is silent, the round waits up to 10 seconds for its answer, at most once in 30 seconds, before it looks at the next machine. Until now that wait ended with the pause.
- **Layer and authority.** The pause and its three misses are unchanged; only its end can come sooner. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that hands out the work decides, as before. It asks the paused machine through the existing status read; nothing new is sent, stored or copied.
- **External surfaces.** The message says "for up to 30 minutes" instead of "for the next 30 minutes". The log gets one line when a pause ends early.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** merged and open changes about the pause of a test machine, and the action list.
- **Found:** #4940 corrected the text of the message, and #2517 kept merge conflicts from opening the pause. The early end was named on 12 December (ACT-1492) and never built.
- **Differs:** no earlier change ends the pause early.

### Constitution check

One run on this record, completed, two possible findings.

- **No Unbounded Loops.** The repetition has an end and a pace of its own: it runs only while a pause lasts, a pause lasts at most 30 minutes, so there are at most 60 small status reads. That is the pace at which the same machine is read when it is not paused. There is no new timer; the read is part of the round that hands out work. After the 30 minutes three new misses are needed for the next pause, as before.
- **Judgment Within Floors.** The 30 seconds and the 30 minutes are existing numbers and are not changed. Whether a machine answers is a fact and needs no judgment.

### Framework generality

The change is framework-agnostic: it concerns which test machine gets work and has no branch on claude-code, codex-cli or gemini-cli.

- **Harm:** after three missed answers a test machine gets no work for 30 minutes, even when it answers again sooner. On 23 December 2026 that cost 16 minutes and a restart of the whole server, made only to clear the pause. On 12 December it cost 26 minutes. A third pause, on 20 December, was a real network loss.
- **Smallest change:** during a pause for not answering, the machine is asked for its status once per status interval (30 seconds). The first answer ends the pause, and the ordinary read follows before any work is offered.
- **Left out on purpose:** a pause after a failed check of a result and a pause after refused work, which both keep their 30 minutes; the number of misses that open a pause; a new setting.

### Summary of the change

A pause remembers whether it was opened because the machine did not answer. Only then the dispatcher asks for the status during the pause, and an answer ends it. Tier 1, two runtime files, about fifteen lines.

### Decision-point inventory

One existing decision is changed: whether a paused machine may get work again before 30 minutes are over. It may, when the pause was for not answering and it has answered.

### 1. Over-block

Less than before.

### 2. Under-block

A machine that answers its status but never delivers results is not asked while the attempt runs, and can be paused again afterwards. While a machine is silent, the round waits up to 10 seconds for its answer, at most once in 30 seconds.

### 3. Level-of-abstraction fit

Simplest sound route: the dispatcher already reads the status of every machine before it offers work. During a pause it now does the same read at the same interval. A shorter pause for all reasons would have been one number, but it would also have shortened the pause after a failed check.

### Framework generality

The change is framework-agnostic: it concerns which test machine gets work and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority is added. The checks before work is handed out are all still made after the pause ends. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If a failed check of a result falls into the moment of asking, its own pause counts: the mark is read again after the answer. A machine that is switched off is not offered at all by the earlier fitness filter, so it is usually not asked either.

### 6. External surfaces

One word in the message and one log line.

### 7. Multi-machine posture

The machine that hands out the work decides, as before. It asks the paused machine through the existing status read; nothing new is sent, stored or copied.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A test machine that was only briefly out of reach gets work within about a minute of answering again, and every other pause is as long as before.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. At most one status read per 30-second interval while the pause lasts.

### Evidence pointers

tests/unit/localVerify/peerVerifier.test.ts, group "a paused peer that answers again".

### Seen before

- **Searched:** merged and open changes about the pause of a test machine, and the action list.
- **Found:** #4940 corrected the text of the message, and #2517 kept merge conflicts from opening the pause. The early end was named on 12 December (ACT-1492) and never built.
- **Differs:** no earlier change ends the pause early.

### Constitution check

One run on this record, completed, two possible findings.

- **No Unbounded Loops.** The repetition has an end and a pace of its own: it runs only while a pause lasts, a pause lasts at most 30 minutes, so there are at most 60 small status reads. That is the pace at which the same machine is read when it is not paused. There is no new timer; the read is part of the round that hands out work. After the 30 minutes three new misses are needed for the next pause, as before.
- **Judgment Within Floors.** The 30 seconds and the 30 minutes are existing numbers and are not changed. Whether a machine answers is a fact and needs no judgment.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026 at 11:29 Pacific. It did not run types or tests.

1. A failed check that falls into the moment of asking keeps its 30 minutes: it clears the mark, and the mark is read again after the answer.
2. Recognising the silence by the reason's text is enough today: only three reasons contain the word, and no refusal does.
3. No repeated reports while an attempt runs, because the ordinary status refresh comes first in the same round.
4. It asked for two corrections in the specification and its overview, which still named 30 minutes in every case, and for the cost of one waiting question per 30 seconds to be named. All are in the package.
5. After the first run one test case was corrected, because its pause never opened. Read again at 12:46: the corrected case holds the right rule, three refusals open the pause, the machine answers, no work goes out and the pause stands. The source is unchanged. PASS stands.

## Member: The health check and the feedback drain run as scripts

### Three questions

1. **Harm removed, and how often:** on an agent with default settings the health check starts 288 model sessions a day and the feedback drain up to 48 (read from the shipped schedules on 24 December 2026, not measured on another agent). One health check takes 2 model calls and 22 seconds, one drain 2 calls and 45 seconds (medians of 162 and 255 runs).
2. **Smallest change:** two names leave the shipped list of jobs that keep a session, and an update takes them once out of the list saved in each agent.
3. **Left out on purpose:** the other jobs on that list, and the way back to a session when the record of a script run cannot be written.

### What is known and what is inferred

- Known: both scripts ship already. On one agent the health check ran 8,402 times as a script or was skipped in the 14 days before 24 December 2026, and 2 times as a session.
- Known: the shipped list was written into the settings of each agent, so a new default alone changes only new agents.
- Known: #4491 switched scripts on for every agent and left these two jobs for a later step, without naming a reason against them.
- Known: where the feedback drain is dark, its script asks for the state first and ends as skipped.
- Known: one real run of the drain script by hand on 24 December 2026 ended as succeeded in 0.5 seconds without a session. The session run 20 minutes earlier took 19 seconds and ended as no-op. Both count as success, and the hand run left the work counts as they were.
- Known: on an agent without Telegram nobody is told of a health problem by this job, before or after. The report of a job session goes out through the scheduler's messenger, which only the Telegram setup provides. The instructions of the job name no other way.
- Not known: whether a session on such an agent ever found another way by itself, and how many such agents there are.
- Not known: a failing or slow drain run in real use (compared by reading and in tests only), and its start by the scheduler, which is to be checked after the install.

### What changes

- `src/config/ConfigDefaults.ts`: `health-check` and `feedback-factory-process` leave the list.
- `src/core/PostUpdateMigrator.ts`: an update takes both names out of the saved list, once. The sentence for agents names the three script jobs.
- `src/scheduler/JobCostAuditReadiness.ts`: the comment says what holds.
- Tests: the default for new agents, the update (rest of the list and a later choice are kept), the job list route, and on an agent with default settings a sick server that raises an item and a dark drain that is skipped, both without a session.

### 1. Over-block

An owner who had listed one of the two names on purpose loses that once at the update. Listing it again keeps it.

### 2. Under-block

A job whose record of script runs cannot be written still goes back to a session, as before.

### 3. Level-of-abstraction fit

At the list that decides between script and session. The scripts and the scheduler are unchanged.

### 4. Signal vs authority compliance

No new authority. The scripts read the health route and ask for the same drain run as the sessions did.

### 4b. Judgment-point check

Less judgment: a model no longer decides whether a health answer is worth a message. The script has fixed rules for that, written in the job cost specification, section 5.4.

### 5. Interactions

A critical problem (disk under 5 percent) is still sent at once. Other problems become a calm item first and a message after 6 hours or when they keep returning; the session wrote at once. Repeated failures of the job alert as for every job.

### 6. External surfaces

Fewer model sessions. No new call to anything outside.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The agent uses less of its allowance. Small problems no longer interrupt; they stand in the list until they last.

### Self-action
unbounded-self-action: the schedules stay as they are; each run is cheaper.

### Simplest robust route
simplestRobustRoute: this is it: the list that kept the finished scripts from running.

### 7. Multi-machine posture
machine-local BY DESIGN: each machine changes its own settings at its own update; the job runs where it ran before.

### Team posture
Nothing more is read or shown than before.

### 8. Rollback cost
Revert the commit. For new agents that is all. On an agent that was already updated the two names do not come back by themselves: its list stays shorter and both jobs go on as scripts until the names are listed again, by the owner or by a further update. One marker in the settings says that the update was done.

### Seen before

- **Searched:** the list and its history, the job cost specification, pull requests that name the health check and script runs, and the open commitment for this step
- **Found:** #3050 ran the health check as a script on development agents; #4491 switched scripts on for all agents but left both jobs on the list
- **Differs:** this is the step both left open.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), who also recommended this change. Asked for on 2026-12-24; the answer is recorded in the pull request's description.
