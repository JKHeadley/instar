# Side-Effects Review — Group: signed stand-down reads and a steady clock test

**Version / slug:** `group-signed-stand-down-reads-and-a-steady-clock-test`

**Change class:** correction — corrects: observed: on 2026-12-24 at 07:37 two machines answered HTTP 403 when another machine of the same agent asked for their stand-down view — surface: the pool views of stand-downs and of the completion-claim audit show the other machines, and the check against two silent copies of one conversation gets an answer

1. **Harm, one per member:** two machines refused two reads of another machine of the same agent with 403 (measured on 23 December 2026 at 23:45, and the stand-down view again on 24 December at 07:37). One full run on a rented Linux server failed on 24 December at 07:32 PT in a test that could not tell a new folder from the old one.
2. **Smallest change:** two more rows in the list of signed reads, one call that uses it and one time limit; one test helper waits 20 milliseconds.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Two reads between machines go over the signed connection, and the audit waits 4 seconds instead of 250 milliseconds | group-signed-stand-down-reads-and-a-steady-clock-test.md | upgrades/side-effects/signed-stand-down-reads-and-a-steady-clock-test.eli16.md |
| One test helper waits 20 milliseconds | group-signed-stand-down-reads-and-a-steady-clock-test.md | upgrades/side-effects/signed-stand-down-reads-and-a-steady-clock-test.eli16.md |

The two members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only one of them exists.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. The first changes how machines ask each other; the second changes one test about old work folders.
- **Which setting removes it?** None.

## Framework generality

The change is framework-agnostic: it sits between the servers of one agent and has no branch on claude-code, codex-cli or gemini-cli.

## Side-effects questions

1. **Over-block:** a machine on an older version is not read until it is updated, also where it shares the token.
2. **Under-block:** only the two queries that are sent are taken; the pooled forms are refused.
3. **Level of abstraction:** the reads go into the list that was made for this cause; the pause stands in the helper that makes the old folder.
4. **Signal vs authority:** no new authority. The reads only show; the release of a stand-down stays local and behind the owner's PIN.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** no route changes its answer for its own machine.
7. **Multi-machine posture:** the first member is a multi-machine repair, and both machines need this version. The second is a test.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

unbounded-self-action: no loop, timer or retry is added.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** the history of the list of signed reads and of the stand-down view; the history of the sweep test (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its own run on 24 December 2026. Answers, with no change of direction:

- **Judgment Within Floors (first; the time limits):** the 4 seconds are the limit the stand-down view already has. A later answer is not lost: that machine is shown as not read and is asked again with the next read.
- **Verify the State, Not Its Symbol (first; the age of a saved answer):** true that the check does not look at it. That is present code for every machine that answers; it is named in the review record and not changed along the way.
- **Bug-Fix Evidence Bar (first; the real views):** the refusal is reproduced by tests with two servers and different tokens. The real views are read again after the install.
- **No Deferrals (first; the sign-in repair steps):** another defect with another command. In the 55 repairs on record no refused step was found.
- **One remark (second; the pause is trusted):** true, the file times are not read back, and that server's clock step was not measured. Ordinary Linux steps are 1 to 10 milliseconds.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Machines of one agent can read each other's stand-downs and claim audit again

- **Harm:** an agent on several machines asks the others which copies of a conversation are standing down, and for their audit of completion claims. It asked with its own token. Machines do not share tokens, so two of ours refused both with 403 (measured on 23 December 2026 at 23:45, and the stand-down view again on 24 December at 07:37). The check that keeps two machines from silencing each other in one conversation asks the same way, so it got no answer either; that it then released a stand-down wrongly was not seen.
- **Smallest change:** two more rows in the list of signed reads, and the one call in that check. The audit waited only 250 milliseconds, too short for a signed answer, and now waits 4 seconds like the stand-down view. No setting removes the harm.
- **Left out on purpose:** the approve and retry steps of a sign-in repair on another machine, which still send the token and need a change of their own.

### Summary of the change

Two reads between the machines of one agent go over the signed connection. Tier 1, three runtime files, about ten lines.

### Decision-point inventory

None new. The list of signed reads has two more exact rows.

### 1. Over-block

A machine on an older version is not read until it is updated, also where it shares the token.

### 2. Under-block

Only the two queries that are sent are taken; the pooled forms are refused.

### 3. Level-of-abstraction fit

Simplest sound route: the reads go into the list that was made for this cause.

### Framework generality

The change is framework-agnostic: it sits between the servers of one agent and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check against two silent copies and the view share one short-lived cache entry, as before; both now fill it over the signed connection. Under high load that cache may serve an older answer, and the check does not look at its age; that holds for every machine that answers and is not changed here.

### 6. External surfaces

No route changes its answer for its own machine.

### 7. Multi-machine posture

This is a multi-machine repair. The answering machine reads its own route with its own token and answers only another registered machine of the same agent. A machine on an older version refuses the two new reads, also where the two share a token, and is shown as not read, as a refusal was before. An agent on one machine works as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Each machine can see again which copies of a conversation are silent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/pool-route-get.test.ts and tests/integration/pool-views-signed.test.ts.

### Seen before

- **Searched:** the history of the list of signed reads, of the stand-down view and of the claim audit; open changes that touch the same files.
- **Found:** #4737 of 16 December and #5070 of 24 December moved other reads between machines to the signed connection for the same cause. The stand-down view was left out then because its rows were thought to be acted on from another machine; read again, its release is local and needs the owner's PIN.
- **Differs:** nothing in kind.

### Constitution check

One run on this record, completed, four possible violations.

- **Judgment Within Floors.** The three seconds are present code. The four seconds are the limit the stand-down view already has. A later answer is not lost: that machine is shown as not read and is asked again with the next read.
- **Verify the State, Not Its Symbol.** Right that the check does not look at the age of a saved answer. That is present code and holds today for every machine that answers; a saved answer is older than the short interval only while the machine is under high load. Counting it as unknown would end stand-downs under load and let two copies answer, so it is not changed along the way. It is named here and in the interactions.
- **Bug-Fix Evidence Bar.** The refusal is reproduced by tests: two servers with different tokens, where both views are refused without the signed connection and arrive with it. The run without the repair is named in the pull request beside the run with it. Open and said so: the real views are read again when both machines have this version, and must then no longer name 403.
- **No Deferrals.** The sign-in repair steps are another defect with another command. In the 55 repairs on record no refused step was found, so there is no observed harm to repair yet.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test.

1. Both machines use the same exact list; only the two queries that are sent pass, and the pooled forms are refused on both sides.
2. The answering routes only read. The claim audit crosses as counts, without text.
3. In the check against two silent copies every outcome keeps its meaning: switched off stays "none there"; starting, timed out, refused or an older version stays "unknown". The time limit of 3 seconds covers both ways of asking.
4. Named, not a hold: under high load the shared cache may serve an older answer, and this check does not look at its age. So a release could come later while the load stays high. That is how the cache already works for every machine that answers.
5. No caller in the code depends on the old limit of 250 milliseconds. No test covers the new one, and the call in server.ts is checked by its source text only.

Tier 1. Runtime files: src/core/poolRouteGet.ts, src/commands/server.ts and src/server/routes.ts. Test files: tests/unit/pool-route-get.test.ts and tests/integration/pool-views-signed.test.ts.

- **Harm removed.** An agent on several machines asks the others which copies of a conversation are standing down, and for their audit of completion claims. It asked with its own token. Machines do not share tokens, so two of ours refused both with 403 (measured on 23 December 2026 at 23:45, and the stand-down view again on 24 December at 07:37). The check that keeps two machines from silencing each other in one conversation asks the same way, so it got no answer either; that it then released a stand-down wrongly was not seen.
- **Smallest change.** Two more rows in the list of signed reads, and the one call in that check. The audit waited only 250 milliseconds, too short for a signed answer, and now waits 4 seconds like the stand-down view. No setting removes the harm.
- **Left out on purpose.** The approve and retry steps of a sign-in repair on another machine, which still send the token and need a change of their own.
- **Over-block.** Once the signed connection is up, the two reads use only that. A machine that shares the token but has an older version is not read until it is updated.
- **Under-block.** The list takes exactly the two queries that are sent. The pooled forms are refused, so one machine cannot make another ask all the others.
- **What the operator sees.** The stand-downs and claim counts of the other machines. With a machine that does not answer, the claim audit may take up to four seconds.
- **Now working again.** The check against two silent copies gets real answers, so it can hold a stand-down where it had to treat the other machine as unknown, and release one where every copy is silent. These are the existing rules.
- **Layer and authority.** Reads only. The release of a stand-down stays local and behind the owner's PIN. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a multi-machine repair. The answering machine reads its own route with its own token and answers only another registered machine of the same agent. A machine on an older version refuses the two new reads, also where the two share a token, and is shown as not read, as a refusal was before. An agent on one machine works as before.
- **External surfaces.** No route changes its answer for its own machine.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the list of signed reads, of the stand-down view and of the claim audit; open changes that touch the same files.
- **Found:** #4737 of 16 December and #5070 of 24 December moved other reads between machines to the signed connection for the same cause. The stand-down view was left out then because its rows were thought to be acted on from another machine; read again, its release is local and needs the owner's PIN.
- **Differs:** nothing in kind.

### Constitution check

One run on this record, completed, four possible violations.

- **Judgment Within Floors.** The three seconds are present code. The four seconds are the limit the stand-down view already has. A later answer is not lost: that machine is shown as not read and is asked again with the next read.
- **Verify the State, Not Its Symbol.** Right that the check does not look at the age of a saved answer. That is present code and holds today for every machine that answers; a saved answer is older than the short interval only while the machine is under high load. Counting it as unknown would end stand-downs under load and let two copies answer, so it is not changed along the way. It is named here and in the interactions.
- **Bug-Fix Evidence Bar.** The refusal is reproduced by tests: two servers with different tokens, where both views are refused without the signed connection and arrive with it. The run without the repair is named in the pull request beside the run with it. Open and said so: the real views are read again when both machines have this version, and must then no longer name 403.
- **No Deferrals.** The sign-in repair steps are another defect with another command. In the 55 repairs on record no refused step was found, so there is no observed harm to repair yet.

### Framework generality

The change is framework-agnostic: it sits between the servers of one agent and has no branch on claude-code, codex-cli or gemini-cli.

## Member: A test lets the clock move on before it replaces a folder

### Three questions

1. **Harm removed, and how often:** one red full run on a rented Linux server on 24 December 2026 at 07:32 PT. local-verify-attempt-sweep failed with "expected [ Array(1) ] to deeply equal []" after 4.6 ms: the sweep had removed the new folder. The other red of that run is not touched here. One run, one case.
2. **Smallest change:** the helper that makes an old folder waits 20 ms at its end. So every later entry has other file times than the old one, in all cases of the file.
3. **Left out on purpose:** the program. Its check still cannot tell two entries apart that share the inode number and all times. That needs a delete and a remake within one clock step of a few milliseconds. No real path does this: every attempt has a random id of its own, its marker is created once and never removed, and a second claim of the same id is refused. Also left out: moving the old entry aside instead of deleting it. Then the inode number would always differ, and no case would test the comparison of the times any more.

### What is known and what is inferred

- Known: on Linux with an ext4 disk a folder deleted and made again got the same inode number in 2,000 of 2,000 tries. On a Mac: none of 500.
- Known: the case took 4.6 ms, and the list of removed folders was not empty.
- Inferred: that the times were equal too. The program compares them, and with the same inode number only equal times let the new folder pass as the old one.
- Not measured: the kernel of the rented server and the length of its clock step. Ordinary Linux settings give 1 to 10 ms. On the Linux machine that was measured (kernel 6.18) the times always differed.
- Not seen: a red run on Linux with the old test and a green one with the new.

### What changes

- `tests/unit/local-verify-attempt-sweep.test.ts`: one line and its comment in the helper `finished`.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None new. Every case deletes and remakes exactly as before and still asks that the new entry is kept.

### 3. Level-of-abstraction fit

The helper makes every old entry of the file, so one place covers the four cases that replace one.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The file took 1.5 seconds in the focused run instead of 0.2.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: one pause in the one place that all cases use.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the log of all test runs since 7 December, the changes of this file on main, and the review texts about this sweep
- **Found:** the correction of 16 December that added the change time and the birth time to the comparison, after two cases of this file had failed on Linux
- **Differs:** that correction helps when the times differ; here they can be equal, because the test is faster than one clock step.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
