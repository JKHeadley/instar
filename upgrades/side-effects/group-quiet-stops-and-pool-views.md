# Side-Effects Review — Group: three small repairs

**Version / slug:** `group-quiet-stops-and-pool-views`

**Change class:** correction — corrects: observed: on 23 and 24 December 2026 the stop gate stopped finished turns 44 times in 23 hours in one session, two machines answered HTTP 403 to three pooled views, and one test file needed a second try in four checks and only one of its last five failed cases kept the reason — surface: the stop gate's check for unkept promises, three views of an agent on several machines, and one test file

1. **Harm, one per member:** the stop gate stopped 44 finished turns of one session in 23 hours; each stop cost one more model turn and an empty message to the owner. Two machines refused three pooled views with 403, so the views showed only part of the agent. One test file needed a second try in four checks from 22 to 24 December, and only one of its last five failed cases kept its reason.
2. **Smallest change:** one existing check asks for both words in one of the last two sentences; three rows in an existing list of signed reads; one test file.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The check for unkept promises asks for the promise and its "now" in one of the last two sentences | group-quiet-stops-and-pool-views.md | upgrades/side-effects/quiet-stops-and-pool-views.eli16.md |
| Decision quality, decision records and agent pairings are read over the signed connection | group-quiet-stops-and-pool-views.md | upgrades/side-effects/quiet-stops-and-pool-views.eli16.md |
| One test file reports why a call failed and gives the helper program 18 seconds in place of 6 | group-quiet-stops-and-pool-views.md | upgrades/side-effects/quiet-stops-and-pool-views.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one full test run serves all three. Each can be undone alone, because no file is shared.
- **What was screened:** the three members' whole test lists on this head.
- **Interactions between the members:** none. One is a hook at the end of a turn, one a read between servers, one a test.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** the stop gate stops less often. No other member blocks anything.
2. **Under-block:** a promise further up in a long message is no longer seen by this check. It costs what it cost before the check existed.
3. **Level of abstraction:** each repair is in the place that caused the harm.
4. **Signal vs authority:** no authority is added; one existing check is narrower.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the owner gets fewer messages that only say the agent has finished; three pages show more rows.
7. **Multi-machine posture:** the hook is written on each machine by its own update. A machine that is not updated yet is missing from the three views until it is.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored changes.

## Self-action

unbounded-self-action: n/a. No new loop, timer or retry.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** each member's cause in source, tests, pull requests and release notes (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its one run on 24 December 2026. The stop gate and the pool views had two findings each, the test file one; all are answered here, with no change of direction:

- **Signal vs. Authority (a text check that may stop a turn):** the check is from June and stays; this change only narrows it.
- **Judgment Within Floors (evidence for the last two sentences):** the case the check was made for is a promise at the end of a message. All 44 wrong stops counted pass with the rule.
- **Migration Parity (pool views):** server code only, nothing to migrate.
- **Judgment Within Floors (pool views):** the time limit named belongs to code this change does not touch.
- **A fixed limit without a reason (watch-end test):** 18 seconds come from the existing helper for waits on a loaded machine. It is a test, and the limit ends nothing but a call that hangs.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A finished turn is not stopped for two unrelated words

The stop gate stopped 44 turns of one session in 23 hours on 23 and 24 December because two unrelated words stood in the last message; each stop cost one more model turn and an empty message to the owner.
The promise and its "now" must stand in the same sentence, one of the last two; no setting narrows this guard.
Left out: a model call, a new setting, the second guard in the same hook, and the server's own stop decision.

### Summary of the change

Tier 1. `statedContinuationGuard` in the generated `stop-gate-router.js` splits the last message into sentences and reads the last two, once with and once without list lines, because "I'll fix these now:" stands above its list. It stops the turn when one of them holds a promise ("I'll", "I'm going to", "about to") and a word for at once ("now", "this turn"), or opens with "Next step:", "Starting now" or "On it". "For now", "from now on", "until now" and "by now" do not count as at once, and only whole words count: "next up" is not found in "next update". The reason it gives quotes the sentence.

### Decision-point inventory

One: does the last message promise to act at once. It is narrower than before in place, and unchanged in effect: it stops a turn once.

### 1. Over-block

Less than before. The 44 stops counted in one session all pass now. A last sentence such as "I'll check it when it is now running" would still be stopped once.

### 1b. Simplest robust route

Removing single words from the lists would not help, because "I'll" and "now" are the two most frequent and the ones the guard is for.

### 2. Under-block

A promise that stands before the last two sentences, or whose "now" stands in another sentence, is no longer stopped. The guard saw those before.

### 3. Level-of-abstraction fit

The rule stays where it was, in the hook, without a call to the server.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a brittle text check that may stop a turn once. The change takes authority away from it and adds none.

### 4b. Judgment-point check

No judgment by a model is added.

### 5. Interactions

The false-excuse guard and the server's stop decision in the same hook run after it, as before. A turn this guard lets pass still goes through both.

### 6. External surfaces

None.

### 6b. Operator-surface quality

The owner gets fewer messages that only say that the agent is stopping.

### 6c. Delight the user

Fewer empty messages.

### 7. Multi-machine posture

Each machine writes the hook at its own update. An older machine keeps the wider rule until then.

### 8. Rollback cost

A revert and an update. Nothing is stored.

### Self-action

None. The hook still stops a turn at most once in a row.

### Related work

#635 added the guard, #1246 the second one.

### Seen before

No earlier change to its word lists was found among the pull requests and in the history of the hook.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added.

### Tests

Seven finished turns must pass; they fail on the code before this change. Eight promises at the end must be stopped. The new cases run the guard's text out of the generated hook without starting a process, so they do not depend on load; the older cases still start the hook. No integration or e2e test is added: no route, setting or stored data changes.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. It ran the draft over 662 final messages of its own session: the old rule catches 39, all finished turns, the new one none. It found two promises that slipped through, one followed by a list and one with "next phase"; both are now caught and have cases. It named one finished turn that is still stopped, as before: a promise for later and an unrelated "now" in one sentence.

### Constitution check

One run at 01:20 Pacific on 24 December on the side-effects record, 111 standards, two advisory findings, no change of direction. Afterwards the lists became whole words and the review sections were added.

- **"Signal vs. Authority", a text check that may stop a turn:** the guard is from June and stays. This change only narrows it.
- **"Judgment Within Floors", evidence for the last two sentences:** the case the guard was made for is a promise at the end of a message. All 44 wrong stops counted pass with the rule. A promise further up that is missed costs what it cost before June, and the record names it under "Under-block".

## Member: Three pool views show the other machines again

- **Harm:** the lead machine reads three views of the other machines with its own token. Machines do not share tokens, so two of ours refused all three with 403 (measured on 23 December 2026 at 23:45 and again on 24 December at 01:14). The views then show only part of the agent. Nothing is lost on the other machines.
- **Smallest change:** three more rows in the list of reads that already go over the signed connection. No setting removes the harm.
- **Left out on purpose:** four other views the same machines refuse, because reading alone would do harm or is not proven: sign-ins waiting (the pasted code would still be refused), corrections (the repair job would get work it cannot claim), stand-down (its stored answer is shared with the code that silences duplicate sessions) and the claims audit (it waits only 250 ms). Also left out: a test that compares every pool path with the list, since many paths are built only at run time.

### Summary of the change

Three pooled read-only views ask the other machines over the signed connection. Tier 1, one runtime file, six lines.

### Decision-point inventory

None new. The list of signed reads has three more exact rows.

### 1. Over-block

A machine on an older version is missing from the three views until it is updated, also where it shares the token.

### 2. Under-block

An address the guard rejects before the read is still rejected.

### 3. Level-of-abstraction fit

Simplest sound route: the rows go into the list that was made for this cause.

### Framework generality

The change is framework-agnostic: it sits between the servers of one agent, before any session, and has no branch on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

All three are views only. Rows that something acts on afterwards are left out, and a comment in the list says so.

### 6. External surfaces

No route changes its answer for its own machine.

### 7. Multi-machine posture

This is a multi-machine repair. The asking machine signs its question, the other machine reads its own route with its own token. A machine on an older version refuses the signed read, so it is missing from these views until it is updated, also where the two share a token. A one-machine agent has no peers and sees no change.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The three views show every updated machine again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

### Evidence pointers

tests/unit/pool-route-get.test.ts and tests/integration/pool-views-signed.test.ts.

### Seen before

- **Searched:** the history of the list of signed reads and of the three routes; pull requests that name a pool view together with a refused token.
- **Found:** #4737 of 16 December moved many pool reads to the signed connection for exactly this cause, and #4531 did it for the account list. These three views were not on the list. The repair of the disk view (S565) has the same cause.
- **Differs:** nothing in kind. This adds three missing rows.

### Constitution check

One run on this record, completed, two possible violations.

- **Migration Parity.** Not one: the change is server code only. It installs or changes no hook, setting, script, skill or agent instruction, so every existing machine gets it with its next ordinary update, and there is nothing to migrate. The sentence about older machines describes only the time until that update.
- **Judgment Within Floors.** Not in this change: the 250 ms belong to the claims audit's present code, which this change does not touch. The record names them only as the reason why that view is left out until the signed way has been measured against them.

### Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading. It ran no test.

1. "Real by code reading." The three paths are not in the list at the base, so the asking machine's own token is sent.
2. "No harm found." Among the readers it found, nothing acts on the merged rows of the three views.
3. "Nothing extra." The other machine runs the same route and leaves out the same fields as before.
4. "Nothing needs removing."

Notes that hold nothing: a number of hours that is negative, a million or more, written with an exponent or with more than 17 decimals is refused for the other machines and shown as such; before, it worked where two machines share a token. The machines' real refusal in the pairing route can also be a 401; the tests use a 403. It did not check live machines or the phone app's own code.

Tier 1. Runtime file: src/core/poolRouteGet.ts. Test files: tests/unit/pool-route-get.test.ts and tests/integration/pool-views-signed.test.ts.

- **Harm removed.** The lead machine reads three views of the other machines with its own token. Machines do not share tokens, so two of ours refused all three with 403 (measured on 23 December 2026 at 23:45 and again on 24 December at 01:14). The views then show only part of the agent. Nothing is lost on the other machines.
- **Smallest change.** Three more rows in the list of reads that already go over the signed connection. No setting removes the harm.
- **Left out on purpose.** Four other views the same machines refuse, because reading alone would do harm or is not proven: sign-ins waiting (the pasted code would still be refused), corrections (the repair job would get work it cannot claim), stand-down (its stored answer is shared with the code that silences duplicate sessions) and the claims audit (it waits only 250 ms). Also left out: a test that compares every pool path with the list, since many paths are built only at run time.
- **Over-block.** Once the signed connection is up, these reads use only that and never the token. A query that no caller builds is refused; a number of hours that is negative or not a plain number is one.
- **Under-block.** An address the guard rejects before the read (seen for one of our machines on two of the views) is still rejected.
- **What the operator sees.** The rows of the other machines in place of "HTTP 403".
- **Layer and authority.** Read-only. The other machine answers its own route with its own token, as for every row in the list. No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is a multi-machine repair. The asking machine signs its question, the other machine reads its own route with its own token. A machine on an older version refuses the signed read, so it is missing from these views until it is updated, also where the two share a token. A one-machine agent has no peers and sees no change.
- **External surfaces.** No route changes its answer for its own machine.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the list of signed reads and of the three routes; pull requests that name a pool view together with a refused token.
- **Found:** #4737 of 16 December moved many pool reads to the signed connection for exactly this cause, and #4531 did it for the account list. These three views were not on the list. The repair of the disk view (S565) has the same cause.
- **Differs:** nothing in kind. This adds three missing rows.

### Constitution check

One run on this record, completed, two possible violations.

- **Migration Parity.** Not one: the change is server code only. It installs or changes no hook, setting, script, skill or agent instruction, so every existing machine gets it with its next ordinary update, and there is nothing to migrate. The sentence about older machines describes only the time until that update.
- **Judgment Within Floors.** Not in this change: the 250 ms belong to the claims audit's present code, which this change does not touch. The record names them only as the reason why that view is left out until the signed way has been measured against them.

### Framework generality

The change is framework-agnostic: it sits between the servers of one agent, before any session, and has no branch on claude-code, codex-cli or gemini-cli.

## Member: A failed call in the watch-end test names its reason

### Three questions

1. **Harm removed, and how often:** one test file needed a second try in four checks between 22 and 24 December 2026. In the last two checks five cases failed in it, and only one of them kept its reason.
2. **Smallest change:** a call that fails reports the script's own words, or the limit that ended it. The call may take three times its 6 seconds. One test file.
3. **Left out on purpose:** the script's own limits. A longer one was drafted and taken out: the simulated watch lasts only 2.5 to 5 seconds, so it would have changed nothing.

### What is known and what is inferred

- Known: in all five cases the first call, `arm`, failed.
- Known for one of them, on 23 December: "supervisor ready ACK not confirmed", the script's own limit of 3 seconds for the start of its monitor.
- Not known for the other four: the message said only that an object did not match.
- So this change makes the next failure readable. It does not claim to end the failures.

### What changes

- `tests/unit/locked-proof-watch-end.test.ts`: the eight places that compare a whole result object use one helper instead. It asks for the same two things, exit code 0 and an empty error output, and names the reason when either is wrong.
- The limit for one call goes through the existing helper for waits under load.

### 1. Over-block

None. The same two conditions are asked as before.

### 2. Under-block

A call that hangs is ended after 18 seconds in a full run, not 6, and the case still fails.

### 3. Level-of-abstraction fit

The test knows which call it made, so it names it.

### 4. Signal vs authority compliance

No authority: a test file only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The case that wants a refusal within 2 seconds measures that itself and is not changed.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: the place where the reason was lost.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run logs of the last 14 days on one machine for this file, and the test helpers
- **Found:** the passkey test, which since 24 December names the step and the reason in the same way
- **Differs:** another test and another program; nothing is shared.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
