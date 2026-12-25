# Side-Effects Review — Group: two answers that are checked first

**Version / slug:** `group-two-answers-that-are-checked-first`

**Change class:** correction — corrects: observed: a review on 24 December 2026 ran the released version and saw a machine take over a list of machines from a sender that was not the machine in charge; and two agents reported, and a test on the same day showed again, that four requests about a memory answer as if they were done although the memory does not exist — surface: the lease message between an agent's own machines, and DELETE /semantic/forget/:id, POST /semantic/verify/:id, POST /semantic/supersede, POST /semantic/connect

1. **Harm, one per member:** (1) A machine takes over a list of the agent's machines that comes with the lease message. A review on 24 December 2026 showed, once and in a test setup, that it also took the list from a machine that only said it was in charge. (2) A person asks an agent to forget something, the agent mistypes the id, and the server answers that it is deleted while the memory stays; confirming, replacing and linking do the same. Two reports from agents, and shown for all four on 24 December 2026.
2. **Smallest change:** the list is taken only when the sender is the machine in charge that the receiver recognizes itself, from signed leases; and the server asks first whether the memory exists, and says so if it does not.
3. **Left out:** a note on every machine about who introduced it, a message to the owner, a setting; links to missing memories that older requests may have left behind. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The honest machine in charge is heard as before | group-two-answers-that-are-checked-first.md | upgrades/side-effects/two-answers-that-are-checked-first.eli16.md |
| Every other answer stays the same | group-two-answers-that-are-checked-first.md | upgrades/side-effects/two-answers-that-are-checked-first.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** in both the server believed what a message said and did not look at what it knows itself; one test run serves them. Each can be undone alone.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. The message between machines and the four requests about a memory are separate paths.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** a machine in charge whose lease the receiver does not recognize yet adds nothing; its next message after the recognition does. Deleting the same memory a second time is now answered with 404; a caller that repeats a deletion after a lost answer must read it as "already gone".
2. **Under-block:** any paired machine can become the one in charge in the ordinary way, and its list is then taken. Parts of the program that call the memory store directly are not asked.
3. **Level of abstraction:** the route decides what it takes from a message, and who is in charge comes from the part that decides it; the request looks in the store it is about to change.
4. **Signal vs authority:** a message that names its sender the holder is a signal; the verified lease is the authority, and the route now uses the authority. See docs/signal-vs-authority.md.
5. **Interactions:** the answer to the lease message, the recorded addresses of the sender and the lease itself are handled as before. A removed machine that stands in a list stays removed.
6. **External surfaces:** four requests answer 404 for an id that does not exist. The message between the machines keeps its form, so older and newer versions understand each other.
7. **Multi-machine posture:** every receiving machine decides for itself; one with an older version behaves as before until its update. Each machine answers for its own memory store.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored in a new form.

## Framework generality

Neither has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added.

## Tests

- Machine list: without the repair exactly two of 14 cases fail, the two new ones; with it all 207 cases of 24 files pass, none skipped.
- Memory: without the repair exactly one of 17 cases fails; with it all 534 cases of 32 files pass, none skipped.

## 6b. Operator-surface quality

No page, button or message changes.

## 6c. Delight the user

A person who asks an agent to forget something no longer hears "done" when nothing was deleted.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** #5077 of 24 December introduced the list in the lease message; its record did not say that the receiver does not check who is in charge. The request that reads one memory already says when there is none.
- **Differs:** the first member corrects #5077; the second covers the four requests that change a memory.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Machine list: one finding (a machine with an older version takes the list as before until its update). Memory: two (one store for each machine, another program writing in the same moment). Every one is answered in the member's record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition; Echo's session for identity and security levels read the first member too. The verdict on the combined commit is given with the hand-in.

## Member: The machine list is taken only from the machine in charge

A machine takes over a list of the agent's machines that comes with the lease message. A review on 24 December showed, once and in a test setup, that it also took the list from a machine that only said it was in charge.
The list is now taken only when the sender is the machine in charge that the receiver recognizes itself, from signed leases.
Left out: a note on every machine about who introduced it, a message to the owner, a setting.

### Summary of the change

Tier 1. In `src/server/machineRoutes.ts` the route `POST /api/lease` takes over the machine list only when the sender is the holder this machine recognizes. `src/server/AgentServer.ts` hands the route that holder: `getSyncStatus().leaseHolder` of the coordinator, which other parts of the server already use for the same question. The holder is asked for after the message has been recorded, so the first message of a new holder counts.

### Decision-point inventory

One: may the machines in this message be added. Before: the epoch in the message is the observed one. Now: that, and the sender is the recognized holder.

### 1. Over-block

A machine that is in charge but whose lease the receiver does not recognize yet adds nothing; its next message after the recognition does. As before this change, the list also waits while a higher epoch has been claimed, until the holder's own epoch passes that number. With no coordinator there is no list to take over.

### 1b. Simplest robust route

One comparison with a value that exists. Checking the signature again in the route would repeat what the coordinator has done.

### 2. Under-block

Any paired machine can become the machine in charge in the ordinary way, and its list is then taken; it is recorded as a change of holder. Who introduced a machine is only in the log line that exists already.

### 3. Level-of-abstraction fit

The route decides what it takes from a message; who is in charge comes from the part that decides it.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md a message that names its sender the holder is a signal; the verified lease is the authority. The route now uses the authority.

### 4b. Judgment-point check

No model judges here.

### 5. Interactions

The answer to the lease message, the recorded addresses of the sender and the lease itself are handled as before. A removed machine that stands in a list stays removed, as before.

### 6. External surfaces

None. The message between the machines keeps its form, so older and newer versions understand each other.

### 6b. Operator-surface quality

No screen changes.

### 6c. Delight the user

Nothing to notice.

### 7. Multi-machine posture

Every receiving machine decides for itself. A machine with an older version behaves as before until its update.

### 8. Rollback cost

A revert. Nothing is stored in a new form.

### Self-action

None is added.

### Related work

#5077 of 24 December introduced the list in the lease message. Its record said that the list travels with the signed lease message; it did not say that the receiver does not check who is in charge. This change corrects that.

### Seen before

No. The path is new since #5077.

### Class-Closure Declaration

unbounded-self-action: not applicable, no loop, timer or retry is added.

### Tests

Two integration cases over the real route. One: a sender that is not the recognized holder, or when none is recognized, adds nothing. Two, with real signatures and the real lease check: the holder adds; a claim without a signature adds nothing, at the same and at a higher epoch; after a change of holder the new holder adds and the former one does not. The older cases for the honest holder and for a removed machine stay.

### Constitution check

One run at 13:33 Pacific on 24 December on the side-effects record and the patch, 112 standards, one advisory finding, no change to the code made.

- **"Cross-Machine Coherence Under Degraded Conditions", a machine with an older version still takes the list as before:** true until its update, a few minutes to a few hours. Both versions take the list of the real machine in charge in the same way, so their lists do not drift apart in ordinary use. The message keeps its form, and no version refuses another.

### Second-pass review

**Reviewer:** Echo's session for identity and security levels, not the author and owner of the finding, 13:33 on 24 December. PASS on the code and the cases, by reading. It found no honest holder that would be refused for good, because the recognized holder is read after the message is recorded, and it confirmed that the second case covers a claim without a signature at the same and at a higher epoch, a change of holder and the former holder. Echo's session for ladder operations read it too, 13:33, with the same result, and asked for the sentence about a claimed higher epoch.

## Member: A memory that does not exist is not reported as deleted

Tier 1. Runtime files: src/memory/SemanticMemory.ts, src/server/routes.ts. Test file: tests/integration/semantic-memory.test.ts.

- **Harm removed.** A person asks an agent to forget something, the agent mistypes the id, and the server answers "deleted: true" while the memory stays. Verifying, replacing and connecting do the same, and replacing a good memory by a mistyped id also halves how much the agent trusts the good one. Two reports from agents, and shown for all four on 24 December 2026 on an empty test database.
- **Smallest change.** Before each of the four the server asks whether the memory exists, and answers "Entity not found" (404) if not, in the same words as the request that reads one memory.
- **Left out on purpose.** Links to missing memories that older requests may have left behind, the command line, which already asks first, and what the memory store itself does when other parts of the program call it.
- **Over-block.** Deleting the same entry a second time is now answered with 404 instead of "deleted: true". No part of the program and no existing test relies on the old answer. A caller that repeats a deletion after a lost answer must read it as "already gone".
- **Under-block.** Parts of the program that call the store directly are not asked.
- **Layer and authority.** A request for an entry that does not exist is refused as malformed input is. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine answers for its own memory store, as before. An id that exists only on another machine is answered as not found, which is true for the store that was asked.
- **External surfaces.** Four requests answer 404 for an id that does not exist. All other answers are unchanged.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the two files, open changes that touch them, and earlier changes about answers that claim more than was done.
- **Found:** the request that reads one memory and the command line already say when there is none. Open change #3262 repairs a similar answer in another store, the one for the messages of conversations.
- **Differs:** this change covers the four requests that change a memory by its id.

### Constitution check

One run on this record, completed, two possible findings.

- **Always a Multi-Machine Entity.** The change does not decide where memories live; that was so before. For an entry that exists only on another machine the old answer was worse: "deleted", although it stayed there. "Entity not found" is true for the store that was asked. Sharing the store between machines is a subject of its own.
- **Verify the State, Not Its Symbol, another writer in between.** Right in theory. Inside the server nothing can come between the question and the change. A second program, the command line, could delete the same entry in that moment, a few millionths of a second. The answer would then say "deleted" about an entry that is in fact gone; only verifying or linking could then be answered as done without being so. No such case is known, and a lock for it would cost more than it protects.

### Framework generality

The change is framework-agnostic: it concerns requests to the server and has no branch on claude-code, codex-cli or gemini-cli.

- **Harm:** a person asks an agent to forget something, the agent mistypes the id, and the server answers "deleted: true" while the memory stays. Verifying, replacing and connecting do the same, and replacing a good memory by a mistyped id also halves how much the agent trusts the good one. Two reports from agents, and shown for all four on 24 December 2026 on an empty test database.
- **Smallest change:** before each of the four the server asks whether the memory exists, and answers "Entity not found" (404) if not, in the same words as the request that reads one memory.
- **Left out on purpose:** links to missing memories that older requests may have left behind, the command line, which already asks first, and what the memory store itself does when other parts of the program call it.

### Summary of the change

One question, "is there such an entry", stands before the four requests that change an entry by its id. Tier 1, two runtime files, about nine lines.

### Decision-point inventory

One: does the entry exist. It is a fact read from the store, no judgment.

### 1. Over-block

The second deletion of the same entry is answered with 404.

### 2. Under-block

Parts of the program that call the store directly are not asked.

### 3. Level-of-abstraction fit

Simplest sound route: the answer is wrong at the request, so it is corrected there, in the words the reading request already uses. The question and the change run one after the other without a pause between them, so no other request can come in between. Asking does not count as using the entry.

### Framework generality

The change is framework-agnostic: it concerns requests to the server and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

A refusal of input that names nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The file that logs changes no longer gets lines for entries that never existed.

### 6. External surfaces

Four requests answer 404 for an id that does not exist.

### 7. Multi-machine posture

Machine-local by design: each machine answers for its own memory store, as before. An id that exists only on another machine is answered as not found, which is true for the store that was asked.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The server says "done" only for an entry that exists.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/integration/semantic-memory.test.ts, and the four calls tried on an empty test database.

### Seen before

- **Searched:** the history of the two files, open changes that touch them, and earlier changes about answers that claim more than was done.
- **Found:** the request that reads one memory and the command line already say when there is none. Open change #3262 repairs a similar answer in another store, the one for the messages of conversations.
- **Differs:** this change covers the four requests that change a memory by its id.

### Constitution check

One run on this record, completed, two possible findings.

- **Always a Multi-Machine Entity.** The change does not decide where memories live; that was so before. For an entry that exists only on another machine the old answer was worse: "deleted", although it stayed there. "Entity not found" is true for the store that was asked. Sharing the store between machines is a subject of its own.
- **Verify the State, Not Its Symbol, another writer in between.** Right in theory. Inside the server nothing can come between the question and the change. A second program, the command line, could delete the same entry in that moment, a few millionths of a second. The answer would then say "deleted" about an entry that is in fact gone; only verifying or linking could then be answered as done without being so. No such case is known, and a lock for it would cost more than it protects.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026 at 10:15 Pacific. It did not run the type check; that belongs to the focused run.

1. All four requests ask before they write; replacing and connecting ask for both ids. The new question does not count as a use of the memory.
2. The functions of the store stay as they are for the program's own callers. Nothing else in the source calls these four requests.
3. It asked for one line in the record: a caller that repeats a deletion after a lost answer must read "not found" as "already gone". It is there.
