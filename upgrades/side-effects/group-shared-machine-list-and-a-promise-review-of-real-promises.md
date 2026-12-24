# Side-Effects Review — Group: shared machine list and a promise review of real promises

**Version / slug:** `group-shared-machine-list-and-a-promise-review-of-real-promises`

**Change class:** correction — corrects: observed: on 23 and 24 December 2026 three of one agent's five machines had an incomplete machine list, and one of them refused about 3,700 requests a day; on 24 December 1,253 of the 1,440 open entries before the promise review were messages between two of the agent's own sessions that nobody had confirmed — surface: machine list and lease message between an agent's own machines; the promise review job

1. **Harm, one per member:** three of one agent's five machines had an incomplete machine list, and one of them refused about 3,700 requests a day (measured on 23 and 24 December 2026). 1,253 of 1,440 open entries before the promise review were messages between the agent's own sessions that nobody had confirmed (24 December 2026).
2. **Smallest change:** the signed lease message that is sent anyway carries the list, and a receiver adds only machines it does not have; one condition where the due promises are chosen and one sentence in the text of the job.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The signed lease message carries the public entries of the known machines | group-shared-machine-list-and-a-promise-review-of-real-promises.md | upgrades/side-effects/shared-machine-list-and-a-promise-review-of-real-promises.eli16.md |
| Messages between two own sessions that nobody confirmed are left out of the review | group-shared-machine-list-and-a-promise-review-of-real-promises.md | upgrades/side-effects/shared-machine-list-and-a-promise-review-of-real-promises.eli16.md |

The two members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only one of them exists.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders. The first member's full list runs for the first time in this screen; its receipt is the proof.
- **Interactions between the members:** none. The first changes which machines an agent knows; the second changes which promises a job reads.
- **Which setting removes it?** None.

## Framework generality

The change is framework-agnostic: it sits in the agent's server and has no branch on claude-code, codex-cli or gemini-cli. The text of the job is the same for every framework.

## Side-effects questions

1. **Over-block:** a request that one session only passed on to another is not reviewed until somebody confirms it; it ends by itself after seven days, as before.
2. **Under-block:** a removal of a machine is not passed on; it stays an act of the owner.
3. **Level of abstraction:** the list travels in the message that already goes to every machine; the condition stands where the due promises are chosen.
4. **Signal vs authority:** no new authority. Only the machine that is in charge now is listened to, over the signature check that exists.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none outside the agent's own machines.
7. **Multi-machine posture:** the first member is a multi-machine repair and works between machines that both have this version. The second reads this machine's own list, as before.
8. **Rollback cost:** revert the commit, or one member's files. Machines already learned stay in the list and can be removed in the usual way.

## Self-action

unbounded-self-action: no loop, timer or retry is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the machine list and of the lease message; the history of the promise review (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its own run on 24 December 2026. Answers, with no change of direction:

- **No Manual Work (first; removals stay by hand):** true, and as before. A removal that arrives late could cut off a machine that was paired anew, so it needs an order of events of its own.
- **Cross-Machine Coherence (first; a missed removal is passed on):** possible while the machine that missed it is in charge. The entry can be removed again and nothing is lost.
- **Least revelation (first; keys and addresses go to every machine):** all receivers are paired machines of the same agent. The entries hold no secret.
- **Close the Loop (second; skipped entries):** an entry that nobody confirms ends by itself after seven days, as before. A request that one session only passed on to another is skipped until somebody confirms it; that is said openly in the record.
- **Judgment Within Floors, Intelligence Infers and Multi-Machine (second):** answered in the member's section.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: The machine in charge passes on the machines it knows

New pairings were never passed on: on 24 December three of one agent's five machines had an incomplete machine list, and one of them refused about 3,700 requests a day.
The machine in charge now sends the public entries of the machines it knows with the signed lease message it already sends; a receiver adds only machines it does not have.
Left out: passing on removals, changing entries that are already known, a new message, a setting and a job.

### Summary of the change

Tier 1. `MachineIdentityManager` gets two methods: `knownMachines` lists the active machines with their public identity and addresses, and `learnMachines` adds those that are missing. `HttpLeaseTransport.broadcast` puts the list into its signed body. The route `/api/lease` hands it to `learnMachines` after the sender was found to be the holder of the current lease. `src/commands/server.ts` connects the list with one line.

### Decision-point inventory

One is added: whether an entry is taken over. It is taken only if the machine is unknown here, the message comes from the holder named in the lease, and that lease is the newest one this machine has seen.

### 1. Over-block

An entry whose identity store refuses it, for example a machine that has changed its keys since its pairing, is not added. That is as before, and the reason is logged once.

### 1b. Simplest robust route

A new route or a job would be a second channel to keep alive. Sending the list only once, at the pairing, would miss a machine that is off at that moment. The lease message already goes to every machine, is signed and is repeated, and it already carries the sender's own addresses.

### 2. Under-block

A removal is not passed on. An old removal that arrives late could cut off a machine that was paired anew. A machine must still be removed on each machine, as before. A machine that the holder cannot reach learns nothing until it can be reached. The newest machine of the observed agent is reached: signed confirmations between it and the holder are on record since its pairing, over the same dialling path, and that connection shows no failure on 24 December. While a machine that missed a removal is in charge, it can pass the removed machine on to one that never heard of either; that entry is then removed there too. A machine that did record the removal is never affected.

### 3. Level-of-abstraction fit

The manager owns the machine list, the transport owns the message, the route owns the check of the sender. Each does its own part.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the authority is the pairing itself, which the holder accepted. The list only carries it to the agent's other machines, by the same two methods that a pairing uses. The identity store keeps its own refusals.

### 4b. Judgment-point check

No judgment by a model is added.

### 5. Interactions

A machine on an earlier version ignores the new field and answers the lease as before; a case proves it on the earlier code. A machine without this change does not send a list, and nothing is done. The recovery key of a learned machine is marked as a copy, which the re-announcement check already treats with more care. For shared conversations only the signed members count, so a further known machine changes nothing there.

### 6. External surfaces

One more field in a message between the agent's own machines, a few hundred bytes for each machine, public keys and addresses only. One security-log line for each machine learned.

### 6b. Operator-surface quality

The machine views show the learned machine under a name made from the computer's own name, as after a pairing. A name the owner gave it appears once that machine reports itself.

### 6c. Delight the user

A computer that was added is known everywhere at once. A request to move a conversation there is no longer answered with `unknown machine`.

### 7. Multi-machine posture

This change is about several machines: every machine sends while it is in charge, and every machine receives. One machine alone sends nothing.

### 8. Rollback cost

A revert. Machines already learned stay in the list and can be removed in the usual way.

### Self-action

No loop, timer or retry is added. The message that carries the list is sent as often as before.

### Related work

The sender's own addresses travel in the same message since the mesh endpoint change. #5070 and #5073 repaired other places where one machine did not see another.

### Seen before

Yes: the merge of the machine list in the git sync carries pairings, but only for agents whose files are shared by git. Mini's list was repaired by hand on 23 December, Mama PC's on 24 December.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added; the list travels with a message that is already sent.

### Tests

Five integration cases send the signed message through the real route to a real machine list: the answer is the same with the list as without it; an unknown machine is added with keys and addresses; known, removed and own entries stay as they are; an outdated lease adds nothing; unusable entries and a second entry for one machine are skipped. Two unit cases cover the sender and its connection in the server's start file. The existing end-to-end lease cases run unchanged.

### Second-pass review

**Reviewer:** Ladder Operations, not the author. It read the first draft and found no fault that holds it and one small hole: the same unknown machine twice in one list would have been written twice. It is now taken once, and a case holds it. Its two remarks, the owner's name for a machine and a machine that cannot be reached, stand in sections 2 and 6b. The identity session found no accident in adding only absent entries from the current lease.

### Constitution check

One run at 07:58 Pacific on 24 December on the side-effects record, 111 standards, five advisory findings. No change to the code was made; the second finding is now named openly in section 2.

- **"No Manual Work", removals stay by hand:** true, and as before this change. A removal that arrives late could cut off a machine that was paired anew, so it needs an order of events of its own and is left out here.
- **"Cross-Machine Coherence Under Degraded Conditions", a missed removal is passed on:** possible while the machine that missed it is in charge and the receiver never heard of the removal. The entry can be removed again and nothing is lost. All machine lists of the observed agent were compared on 24 December.
- **"Least revelation", public keys and addresses go to every machine of the agent:** all receivers are machines of the same agent that this one has paired. The entries hold no secret.
- **"Verify the State, Not Its Symbol", the newest lease seen may be outdated during a split:** then the receiver can only learn a machine that was really paired with the earlier holder. Adding it overwrites nothing.
- **"Testing Integrity", no real pairing across machines in the tests:** the cases use the real route, signature check and machine list of one receiver. The proof across real machines is read after the install.

## Member: The promise review reads real promises first

- **Harm:** the agent reviews its open promises several times a day, at most 30 a run. Every dated message between two of its own sessions also files an entry there by itself. On 24 December 2026 these were 1,253 of 1,440 open entries, so most places in a run went to them and real promises waited. None of the 1,253 was confirmed or had a person waiting. They need no review: one that nobody confirms ends by itself after seven days, and only one of the 1,253 was older.
- **Smallest change:** one condition where the due entries are chosen, and one sentence in the text of the job: a promise counts as delivered only if the proof covers every part of what was asked.
- **Left out on purpose:** more runs a day, a larger number for each run, and any change to how such entries are filed or end.

### Summary of the change

The list of entries due for review leaves out those that filed themselves. Tier 1, one runtime file and one job text, about 12 lines.

### Decision-point inventory

One condition over stored fields: the origin of an entry, whether it was confirmed, and whether a person waits.

### 1. Over-block

A real promise that exists only as an unconfirmed entry is not reviewed; it stays in the list of orders until it ends after seven days.

### 2. Under-block

An entry without the stored mark is reviewed as before.

### 3. Level-of-abstraction fit

Simplest sound route: the condition sits where the due entries are chosen, and uses the function that already says whether an order is confirmed.

### Framework generality

The change is framework-agnostic: it chooses stored entries and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The job starts only when enough entries are due, so it starts less often. The pass that ends such entries after seven days is not touched.

### 6. External surfaces

The review queue and its count leave these entries out; no field changes.

### 7. Multi-machine posture

Machine-local, as before: each machine reviews its own entries only. The mark that is read travels with the entry.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The review reads promises again, not the agent's own mail.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/PromiseReview.test.ts.

### Seen before

- **Searched:** the history of the promise review and of the orders between sessions; open changes that touch the same files.
- **Found:** the specs promise-review-and-priority and orders-come-back. The second one files these entries and ends them; it did not say what the first should do with them.
- **Differs:** nothing else skips an entry by where it came from.

### Constitution check

One run on this record, completed, four possible violations. Nothing was changed after it.

- **Close the Loop.** Partly right, and said openly above: a request that one session only passed on to another is skipped too. It is not lost without a trace: it stands in the list of orders and in the digest of the session that sent it, and either session can confirm it; a confirmed one is reviewed. The promise made to the person is a row of its own and stays in the review. On 24 December 2026 none of the 1,253 skipped entries had a person recorded as waiting.
- **Judgment Within Floors.** Not in this change: the 30 entries a run, the number that starts a run and the seven days are present values.
- **Intelligence Infers, Keywords Only Guard.** No words are read. Two stored facts decide: the entry was filed by the server from a message, and nobody confirmed it. An entry that a person or a session has judged to be a task carries the confirmation and is reviewed.
- **Always a Multi-Machine Entity.** Each machine reviewed only its own entries before, and still does. This change does not widen or narrow that.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test.

1. The stored mark is right: one place creates such an entry, for a dated message between two running sessions. An order row carries no topic, so a promise recorded in the owner's conversation is never skipped.
2. Corrected after the reading: a person's request that one session passes on to another is filed the same way and is skipped too. The papers now say so.
3. Corrected after the reading: the entries end after seven days only where follow-through runs. The papers now name the exceptions.
4. Only the queue and its count use the condition. Acting on a skipped entry still works. The job text is replaced at every update, so no migration is needed.

Tier 1. Runtime files: src/monitoring/PromiseReview.ts and the job text src/scaffold/templates/jobs/instar/promise-review.md. Test files: tests/unit/PromiseReview.test.ts.

- **Harm removed.** The agent reviews its open promises several times a day, at most 30 a run. Every dated message between two of its own sessions also files an entry there by itself. On 24 December 2026 these were 1,253 of 1,440 open entries, so most places in a run went to them and real promises waited. None of the 1,253 was confirmed or had a person waiting. They need no review: one that nobody confirms ends by itself after seven days, and only one of the 1,253 was older.
- **Smallest change.** One condition where the due entries are chosen, and one sentence in the text of the job: a promise counts as delivered only if the proof covers every part of what was asked.
- **Left out on purpose.** More runs a day, a larger number for each run, and any change to how such entries are filed or end.
- **Over-block.** A real promise that exists only as such an unconfirmed entry is not reviewed. That can be a request of a person that one session passed on to another. A promise recorded for the person itself is a row of its own and is still reviewed. The entry stays in the list of orders and in the digest of the session that sent it.
- **Where entries do not end.** With follow-through switched off, or for a copy another machine has taken over, nothing ends them after seven days. There they stay open and unreviewed; no reviewed promise is lost.
- **Under-block.** An entry without the stored mark is reviewed as before, whatever its words say.
- **What the operator sees.** The number of due entries falls. The open entries themselves do not change.
- **Never skipped.** An order given on purpose, a confirmed one, and a row of high priority, once of high priority, or with a check-in date.
- **Layer and authority.** The condition only leaves entries out of a reading list. It closes nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local, as before: each machine reviews its own entries only. The mark that is read travels with the entry.
- **External surfaces.** The review queue and its count leave these entries out; no field changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the promise review and of the orders between sessions; open changes that touch the same files.
- **Found:** the specs promise-review-and-priority and orders-come-back. The second one files these entries and ends them; it did not say what the first should do with them.
- **Differs:** nothing else skips an entry by where it came from.

### Constitution check

One run on this record, completed, four possible violations. Nothing was changed after it.

- **Close the Loop.** Partly right, and said openly above: a request that one session only passed on to another is skipped too. It is not lost without a trace: it stands in the list of orders and in the digest of the session that sent it, and either session can confirm it; a confirmed one is reviewed. The promise made to the person is a row of its own and stays in the review. On 24 December 2026 none of the 1,253 skipped entries had a person recorded as waiting.
- **Judgment Within Floors.** Not in this change: the 30 entries a run, the number that starts a run and the seven days are present values.
- **Intelligence Infers, Keywords Only Guard.** No words are read. Two stored facts decide: the entry was filed by the server from a message, and nobody confirmed it. An entry that a person or a session has judged to be a task carries the confirmation and is reviewed.
- **Always a Multi-Machine Entity.** Each machine reviewed only its own entries before, and still does. This change does not widen or narrow that.

### Framework generality

The change is framework-agnostic: it chooses stored entries and has no branch on claude-code, codex-cli or gemini-cli.
