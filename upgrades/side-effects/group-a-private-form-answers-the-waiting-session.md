# Side-Effects Review — Group: a private form answers the session that asked, running work is not started twice, usage numbers of other machines arrive, and the weekly idea review runs

**Version / slug:** `group-a-private-form-answers-the-waiting-session`

**Change class:** correction — corrects: observed: a private submission started a second session even though a live session was already handling the conversation; a running session was declared not running and started again at 00:33, 00:41 and 00:47 on 25 December 2026; since 24 December 2026 nine starts of the leading machine each gave a false notice that other machines refuse its calls; 415 of 415 runs since 20 November 2026 ended with "Refusing to run ecosystem-ideas clone source root against the instar source tree" — surface: the notice about a private submission in a Slack conversation and the check whether an autonomous run still has its session and how the leading machine reads the usage numbers of the other machines and src/ecosystem/sourceSearch.ts

1. **Harm, one per member:** (1) A private submission started a second session even though a live session was already handling the conversation. Reported on 24 November 2026. (2) When an agent works by itself for hours, a check looks every minute whether its session still lives. It asked only a file, and the file named an old session. The check took the running work for dead, started it again three times within a quarter of an hour, and then told the owner that it was not running. (3) The leading machine asks each other machine for its usage numbers a minute after its start, and it sent its own access key with that question. A machine with a key of its own refuses that, rightly. After each of nine starts since 24 December 2026 a false notice said that the machine refuses all calls, and numbers kept there did not arrive. (4) The weekly review of similar projects has never run on a server whose agent home is a checkout of Instar: 415 of 415 runs since 20 November 2026 stopped at the first step. Its search index would also hold up the server.
2. **Smallest change:** (1) Before the usual way, the server looks for the live Slack session of exactly that conversation on this machine. (2) If the file has no answer for a running session, the conversation number on the session itself counts. An entry that names a session which no longer runs is corrected. (3) This one question joins the list of questions that machines sign and answer for each other, in one allowed form. A page of the answer holds at most 3 MiB, so that it fits into one signed answer. (4) The guard stays, the place moves: the copies of our sources lie in a scratch folder outside the agent home, one commit deep, and go away after each run with their index. The index is built one text at a time, with a pause as long as the work.
3. **Left out:** (1) Who may send a receipt to a session, and how the submitted information is stored. (2) How a dead session is started again, and what happens on other machines. (3) The way back, where another machine shows the numbers that the leading one has collected; the pace of the reading; and everything else on that list. (4) Any change to the guard; a new setting for the size; a thread of its own for the search index.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The receipt of a private form goes to the Slack session that is already working | group-a-private-form-answers-the-waiting-session.md | upgrades/side-effects/a-private-form-answers-the-waiting-session.eli16.md |
| The check on long work recognises a running session by the conversation the session itself names | group-a-private-form-answers-the-waiting-session.md | upgrades/side-effects/a-private-form-answers-the-waiting-session.eli16.md |
| The question for the usage numbers of another machine is signed like the other reads between machines | group-a-private-form-answers-the-waiting-session.md | upgrades/side-effects/a-private-form-answers-the-waiting-session.eli16.md |
| The weekly review of similar projects works on an agent whose home is a checkout of Instar | group-a-private-form-answers-the-waiting-session.md | upgrades/side-effects/a-private-form-answers-the-waiting-session.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A session that was cut loose from its conversation by hand still counts as running for it, so the work is not started a second time.
2. **Under-block:** If the link between the conversation and its session is missing or old, a new session can still be started, as before. A machine that does not lead still asks the leading one in the old way; with different keys that question is refused as before. This has not been seen. The search index is not kept between runs, so each run computes it anew, about 4 to 6 minutes a week.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The machine that made the form answers it, as before. A conversation copied from another machine is not used for this lookup. The check now also corrects an entry in the file that names a session which no longer runs. If it cannot, that is logged and tried again in the next round. The machine that answers needs this version too. An older one says that it does not know the question, and its numbers wait until it is updated. The step that computes missing search data for the memory uses the same function and takes up to twice as long; the server answers other requests meanwhile.
6. **External surfaces:** The notice arrives in the session that is already working in the Slack conversation. Its words stay the same.; The wrong message that the work is not running no longer comes in this case.; The false notice after a start stops, and the usage page also shows other machines that keep a usage record.; None for the idea review; its results appear on the existing page..
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The private form, the check on long work, the usage numbers and the idea review are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The private form: without the repair exactly the two planned of 20 cases fail; with it all 1994 cases of the 89 named files pass (1479 unit, 252 integration, 263 end to end).
- The running session: without the repair exactly the five planned of 21 cases fail; with it all 410 cases of the 9 named files pass (379 unit, 16 integration, 15 end to end).
- The usage numbers: without the repair exactly the four planned of 252 cases fail; with it all 739 cases of the 49 files of one joined run pass (600 unit, 115 integration, 24 end to end), 23 of the files chosen for this change.
- The idea review: on the old code exactly the two planned cases fail; with the repair the files of three parts pass, on Linux 16920 unit, 285 integration and 184 end-to-end cases, on a Mac 715, 76 and 2. One case that needs the built program failed on Linux, where nothing is built, and passes on a Mac.

## 6b. Operator-surface quality

No new button, page or text. Two wrong messages stop.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the private form, with two possible points that are answered in its record, one for the running session, with two possible points that are answered in its record, one for the usage numbers, with four possible points that are answered in its record, one for the idea review, 112 standards, six remarks; one was right and is corrected, the others are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A private form answers the session that asked

- **Harm:** A private submission started a second session even though a live session was already handling the conversation. Reported on 24 November 2026.
- **Smallest change:** Look for the live local Slack session for that exact conversation before using the usual receipt delivery path.
- **Left out on purpose:** The rules for who may send a receipt to a session and how the submitted information is stored stay the same.

### Summary of the change

Inside the mintReachesSession branch, resolve the negative conversation ID and check the exact local Slack channel or thread binding before topic-session-registry.json. The prior fallback remains. Tier 1.

### Decision-point inventory

The stored permission, local conversation and live session must all agree.

### 1. Over-block

A request that cannot reach a session still cannot use the new lookup.

### 2. Under-block

The lookup never substitutes a different thread or a replicated binding.

### 3. Level-of-abstraction fit

Simplest sound route: The submission route already decides whether to notify an existing session or start another.

### Framework generality

The decision uses the Slack conversation and the live session. It does not depend on the program running that session.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The new lookup comes after the authorization check. Receipt storage and the previous fallback remain separate.

### 6. External surfaces

The agent receives a private submission notice in its existing conversation.

### 7. Multi-machine posture

The lookup ignores a conversation copied from another machine. Only a live binding on the receiving machine can qualify.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A matching live Slack session can continue the same conversation. The report of 24 November 2026 described a second session starting when a private submission arrived for an active conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/integration/secret-drop-self-mint-hardening.test.ts. The report of 24 November 2026 described a second session starting when a private submission arrived for an active conversation.

### Seen before

- **Searched:** I checked the submission route, permission check, Slack channel and thread bindings, the stored session list and pending changes.
- **Found:** The receipt looked only in the stored list before deciding to start a session. Slack keeps its current bindings in the adapter.
- **Differs:** The Slack reply path already knows about channel and thread sessions. A receipt needs the matching local conversation.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Can a machine that no longer owns the conversation still take the receipt?** A submission is answered by the machine that made the form, because only that machine knows it. The old way did not ask for the owner either, and this change does not widen it: it looks only at a conversation known here and at a session that is alive here. Making receipts follow a conversation that has moved is a change of its own.
- **Who may get the notice when several people share the conversation?** Nothing changes there. The notice goes to the agent's session and says that something was submitted, never what. People in the shared conversation see neither the notice nor the content. The permission check in front of it is untouched.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at 862712b2. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The key for a channel or a thread is built as everywhere else in the server, so the receipt reaches the thread's own session.
2. Only a living session is taken. A conversation copied from another machine is left out; one that this machine has taken over counts as its own.
3. A receipt without permission still sends no notice. Everything else goes the old way.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/secret-drop-self-mint-hardening.test.ts.

- **Harm removed.** A private submission started a second session even though a live session was already handling the conversation. Reported on 24 November 2026.
- **Smallest change.** Look for the live local Slack session for that exact conversation before using the usual receipt delivery path.
- **Left out on purpose.** The rules for who may send a receipt to a session and how the submitted information is stored stay the same.
- **Over-block and under-block.** A missing or stale Slack binding can still lead to the existing session start path.
- **Failure.** Without a matching live binding, the existing lookup and delivery rules apply.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The lookup ignores a conversation copied from another machine. Only a live binding on the receiving machine can qualify.
- **External surfaces.** The agent receives a private submission notice in its existing conversation.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I checked the submission route, permission check, Slack channel and thread bindings, the stored session list and pending changes.
- **Found:** The receipt looked only in the stored list before deciding to start a session. Slack keeps its current bindings in the adapter.
- **Differs:** The Slack reply path already knows about channel and thread sessions. A receipt needs the matching local conversation.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Can a machine that no longer owns the conversation still take the receipt?** A submission is answered by the machine that made the form, because only that machine knows it. The old way did not ask for the owner either, and this change does not widen it: it looks only at a conversation known here and at a session that is alive here. Making receipts follow a conversation that has moved is a change of its own.
- **Who may get the notice when several people share the conversation?** Nothing changes there. The notice goes to the agent's session and says that something was submitted, never what. People in the shared conversation see neither the notice nor the content. The permission check in front of it is untouched.

### Framework generality

The decision uses the Slack conversation and the live session. It does not depend on the program running that session.

## Member: Running work is not started a second time

- **Harm:** when an agent works by itself for hours, a check looks every minute whether its session still lives. It asked only a file that notes which session belongs to which conversation. In one case the file named an old session, while the right one was running under another name. The check took the work for dead, started it again three times within a quarter of an hour, and then told the owner that it was not running.
- **Smallest change:** if the file has no answer for a running session, the check now uses the conversation number that the session itself carries. If the file names a session that no longer runs, its entry is corrected.
- **Left out on purpose:** how a dead session is started again, and what happens on other machines.

### Summary of the change

The three lookups of the liveness check share one resolver: the registry first, then the topic id on the running record. Tier 1, one new small file, wired in the server start.

### Decision-point inventory

None added.

### 1. Over-block

If two sessions carry the same conversation, nothing is started and nothing is corrected, as before.

### 2. Under-block

None known.

### 3. Level-of-abstraction fit

Simplest sound route: the wiring in the server start is where the check gets its answers; the check itself is not changed.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Every session carries the number.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The entry is corrected with the same function that links a session today. Another change of the day touches the server start in another place.

### 6. External surfaces

The wrong message that the work is not running no longer comes in this case.

### 7. Multi-machine posture

The check looks only at sessions of its own machine, as before. Whether another machine has the conversation is asked before, and that is unchanged.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A session that runs is recognised by what it carries itself. One conversation on 25 December 2026: three needless starts at 00:33, 00:41 and 00:47 (Pacific), then a wrong message to the owner.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It ends a loop: the repeated start of a running session. It adds none; the entry is corrected once.

### Evidence pointers

tests/unit/localTopicSessions.test.ts and tests/e2e/autonomous-liveness-reconciler-lifecycle.test.ts. One conversation on 25 December 2026: three needless starts at 00:33, 00:41 and 00:47 (Pacific), then a wrong message to the owner.

### Seen before

- **Searched:** every place in the check that asks which session belongs to a conversation, and open changes that touch it.
- **Found:** three places, all asking only the file. The running session has carried the number itself for a long time.
- **Differs:** the file still comes first, because the owner may have linked a session to another conversation on purpose.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. One case runs the real check for three rounds with the old name in the file and nothing is started. A second case shows that the old way does start with the same input.
- **Why a look every minute?** That is how the check has always run, and this change does not touch it. It changes only how a running session is recognised.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the resolver but set its conditions. It sent the first version back once and then added one safeguard itself (an error while correcting the file no longer ends the check).

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The first version took the number on the record before the file. That was our own condition and wrong: a session the owner had linked elsewhere would have counted for the old conversation.
2. In the first version two sessions for one conversation no longer counted as running. They do now, as before.
3. An entry is only corrected if the file names a session that does not run. If it names none, nothing is written, so a link removed by hand stays removed.
4. A job session counts only if the file names it.
5. For the run without the repair the new file was kept and filled with the old way of looking up a session, as it stood in three places before. So the five cases fail because of what the old way does, not because a file is missing.

Tier 1. Runtime file: src/commands/server.ts and the new src/monitoring/localTopicSessions.ts. Test file: tests/unit/localTopicSessions.test.ts and tests/e2e/autonomous-liveness-reconciler-lifecycle.test.ts.

- **Harm removed.** When an agent works by itself for hours, a check looks every minute whether its session still lives. It asked only a file that notes which session belongs to which conversation. In one case the file named an old session, while the right one was running under another name. The check took the work for dead, started it again three times within a quarter of an hour, and then told the owner that it was not running.
- **Smallest change.** If the file has no answer for a running session, the check now uses the conversation number that the session itself carries. If the file names a session that no longer runs, its entry is corrected.
- **Left out on purpose.** How a dead session is started again, and what happens on other machines.
- **Over-block and under-block.** A session that was cut loose from its conversation by hand still counts as running for it. The work is then not started a second time beside it.
- **Failure.** If the entry in the file cannot be corrected, that is noted in the log and tried again in the next round. The session still counts as running.
- **Does the server wait?** No. There are fewer starts than before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The check looks only at sessions of its own machine, as before. Whether another machine has the conversation is asked before, and that is unchanged.
- **External surfaces.** The wrong message that the work is not running no longer comes in this case.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place in the check that asks which session belongs to a conversation, and open changes that touch it.
- **Found:** three places, all asking only the file. The running session has carried the number itself for a long time.
- **Differs:** the file still comes first, because the owner may have linked a session to another conversation on purpose.

### Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Is the repair proven?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. One case runs the real check for three rounds with the old name in the file and nothing is started. A second case shows that the old way does start with the same input.
- **Why a look every minute?** That is how the check has always run, and this change does not touch it. It changes only how a running session is recognised.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Every session carries the number.

## Member: Usage numbers of other machines are read signed

- **Harm removed.** The leading machine asks each other machine for its usage numbers a minute after its start. It sent its own access key with that question. A machine with an access key of its own refuses that, rightly. Seen on two of our machines after each of nine starts since 24 December 2026: a notice that the machine refuses all calls, although signed calls to it work. If such a machine keeps a usage record, its numbers do not arrive.
- **Smallest change.** This one question joins the list of questions that machines sign and answer for each other, with one allowed form. A page of the answer holds at most 3 MiB instead of 5, because a signed answer carries at most 4.
- **Left out on purpose.** The way back, where another machine shows the numbers that the leading one has collected; the pace of the reading; and everything else on that list.

### Over-block and under-block

none known. Only the one form with a whole number is accepted; any other form of this question is refused on both sides before anything is sent. The way back is not changed: a machine that does not lead and asks the leading one for the collected numbers still uses the old way. If the two have different access keys, that question is still refused and can give the same false notice there. This has not been seen.

### Failure modes

If the signed question is refused or fails, the reader waits longer before each new try and shows the machine as not reached, as today. All changes of one moment always travel together, even if they are larger than a page; if they were larger than 4 MiB, that machine would stay not reached with the reason shown. The largest such group in the real records of two machines is about 59 thousand bytes. A signed answer is cleaned of the access key and the PIN of the machine that gives it. If a session or conversation number happens to hold the digits of that PIN, it arrives changed; its counts stay right.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, n/a. No new loop, timer or retry; the pace of the existing reading and its pauses after failures are unchanged.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several machines. The machine that answers needs this version too: an older one does not know the question and says so, and its numbers wait until it is updated. Machines are updated together as a rule.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the earlier changes that made reads between machines signed, the notice about refused calls, and open changes that touch the same list.
- **Found:** several earlier changes moved other views to signed questions, one group after the other.
- **Differs:** none of them has the usage numbers. They are read by a timer and not by a page, so they were not among the views.

### Constitutional review

One run on this record on 25 December 2026, completed, four possible findings.

- **Judgment Within Floors (why 3 MiB).** The page limit counts only the text of the rows. Around every row comes a frame of about 40 bytes, at most 5,000 rows a page, so about 200 KB; and the limit counts letters, while the signed answer counts bytes, of which some letters need two or three. The 1 MiB in between covers both. Nothing is lost by a smaller page: the rest follows on the next one in the same pull.
- **Cross-Machine Coherence (a group larger than 4 MiB).** The largest group in the real records of two machines is about 59 thousand bytes, so roughly seventy times smaller. A transfer in parts with reassembly would be new machinery against a case never seen. If it ever came, the machine is shown as not reached with the reason, not silently left out.
- **An Instar Agent Always Serves a Team (who may read).** Only another machine of the same agent, registered with it, can ask: the question is checked by its signature. No person gains a view. Who may see the collected numbers on the usage page is not changed. The page carries hours, models, counts, names of functions and jobs, and which session belongs to which conversation, as it did before.
- **Simplest Robust Route.** One line on a list that exists. Weighed against it: leaving this read out of the notice about refused calls, which would silence the notice and still bring no numbers from a machine that keeps them; and giving all machines the same access key, which gives up a protection for one read.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change (note 72d4a116)

Read at 346f1c89 on 25 December 2026: pass, by reading.

1. The reader of the usage pages is the only one that sends this question, and it always sends one whole number. Nobody else is refused now.
2. One form is enough. The page carries nothing it did not carry before, and only a registered machine of the same agent can ask.
3. The cleaning of signed answers now touches the rows. No row can be lost by it, because only the machine's own key and PIN are replaced. The sentence about numbers that hold the digits of the PIN was added on this reading.
4. An older machine answers that it does not know the question. Its numbers wait, no key is sent, and there is no false notice.

Named as a limit on this reading: the way back to the leading machine still carries the old key.

### Framework generality

The change is framework-agnostic: it is about messages between computers and has no branch on claude-code, codex-cli or gemini-cli.

## Member: The weekly idea review copies our sources outside the home folder

### Three questions

1. **Harm removed, and how often:** the weekly review of similar projects has never run on a server whose agent home is a checkout of Instar: 415 of 415 runs since 20 November 2026 stopped at the first step. Its search index would also hold up the server: 2,500 texts in groups of 32 without a pause, 157 ms each, longest measured gap 397 ms.
2. **Smallest change:** the guard stays, the place moves: the copies of our sources lie in a scratch folder outside the agent home, one commit deep, and go away after each run with their index. The index is built one text at a time, with a pause as long as the work.
3. **Left out on purpose:** any change to the guard; a new setting for the size (the 2 GiB brake for foreign projects applies); a thread of its own for the embedding.

### What is known and what is inferred

- Known: the guard is right to refuse; it protects a checkout of Instar from destructive steps.
- Known: a single text can hold the server for up to 216 ms on a fully loaded machine (measured), 46 ms in the middle.
- Known: if the server ends during a run, the scratch folder stays until the system clears its temporary folder, as with the copies of foreign projects today.
- Known: copying and indexing took 14 seconds without the meanings of the texts; computing those adds about 4 to 6 minutes for 2,500 texts. Both come off the 30 minutes of a run.
- Known: a source may name a branch, a tag or a commit id; "origin/main" is not a name there, "main" is.
- Known: the monthly look back does not put the earlier claims of the ledger into its index, as before with a new index.
- Inferred: that two freezes of 8 and 21 seconds on a test server came from this index.

### What changes

- `src/ecosystem/sourceSearch.ts`: `refresh` makes fresh shallow copies and the index in one scratch folder; `close` removes both. The code for fetching into old copies and for rebuilding is gone.
- `src/ecosystem/EcosystemIdeaService.ts`: closes the search after each run, also after a failed one.
- `src/ecosystem/buildEcosystemIdeas.ts`: no longer hands over a folder of the agent home.
- `src/memory/SemanticMemory.ts`: `embedAllEntities` works one text at a time with a pause.
- `docs/specs/ecosystem-idea-pipeline.md` with its plain-words page and `src/data/state-coherence-registry.json`: say where the copies lie.
- Two existing integration cases extended.

### 1. Over-block

None. Nothing is refused that was allowed.

### 2. Under-block

The search index is not kept between runs, so each run computes it anew: about 4 to 6 minutes a week.

### 3. Level-of-abstraction fit

In the part that owns the copies. Loosening the guard would weaken a protection for every caller in order to serve one.

### 4. Signal vs authority compliance

No blocking power is added or removed. The review stays advisory; the guard stays in force.

### 4b. Judgment-point check

No judgment: a fixed place, a fixed depth and a pause that follows the measured work.

### 5. Interactions

`POST /semantic/embeddings/migrate` uses the same function and takes up to twice as long; the server answers other requests meanwhile. The monthly look back copies the sources by itself before the run copies them again; that is one more copy a month.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The review can do its work for the first time.

### Self-action
the review already runs by its own rhythm, once a week per project, with its limits on tokens, time and attempts; none of these is changed. New is only that it gets past its first step.

### Simplest robust route
simplestRobustRoute: Required outcome: the review runs on a maintainer's own machine. An exception in the guard was left out: the guard cannot tell a harmless copy from a harmful one. A cache folder with its own clearing was left out: only the newest commit is read, and a fresh copy of both sources takes 14 seconds. Failure prevented: a weekly job that fails 415 times without doing anything. Guard: the case whose agent home is itself a checkout of Instar.

### 7. Multi-machine posture
machine-local BY DESIGN: Only the machine that holds the serving role runs the review, as before. The copies serve one run there and are read by no other machine; the results go into the shared ledger.

### Team posture
Who may see: nothing new; both sources are public. Who may act: nobody gains a right.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** pull requests of all states, the history of the files, the design of the review, every caller of the embedding loop, and the existing helper for caches
- **Found:** the change that brought the review; the copies of foreign projects, which already lie in a scratch folder; the helper for caches, whose place is inside the agent home and would be refused too
- **Differs:** this uses the same way for our own sources.

### Constitution check

Constitution check, one run, 25 December 2026 16:22, on the text before the correction named here: completed, 112 standards, six remarks. (1) Boundaries Come From Governance: a source pinned to a commit id could no longer be copied. Right, and corrected: the copy is fetched by name, so a branch, a tag and a commit id all work, with a case for the commit id. (2) Judgment Within Floors, the 2 GiB brake: it exists already for foreign projects and guards the disk; both real sources together with the search index take 155 MB. (3) Judgment Within Floors, the pause: it follows the measured time of each text, so a quiet machine pauses briefly and a loaded one longer; no number is fixed. (4) Verify the State: the test proves that other work gets its turn between two texts, not how fast a server answers; the measurement with the real model stands beside it and is named as a measurement. (5) One Provider Is Enough: that sentence of the plain-words page is older and not changed here; the design itself allows a single provider and marks its result. (6) Attributed Statements: the sentence that named an approval is gone.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading, without a run of its own, renewed after the correction for pinned commits. The guard is untouched, both callers of the copying step run inside the part that removes the copies at the end, also after an error. 25 December 2026.
