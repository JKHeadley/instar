- **Harm:** the owner signs in accounts for all machines on one dashboard, which passes each step to the other machine with its own token. Machines do not share tokens, so two of ours refused to show their waiting sign-ins, with 403 (measured on 23 December 2026 at 23:45 and on 24 December at 01:14). Starting, sending the code, cancelling and asking whether it is done go the same way in the code. That they are refused too was read, not tried on a real sign-in.
- **Smallest change:** two more rows in the list of signed reads, one signed command with exactly three steps, and the existing signed read of the account list where the other machine looks up an account it does not hold. All of it goes together: a link that shows while the code is refused is a dead end. The other machine calls its own routes, so every check there stays. The answer limit of the signed connection grows with the time a sign-in may take. No setting removes the harm.
- **Left out on purpose:** the repair of a sign-in on another machine (approve, retry, cancel and its setting), which still sends the token and needs a change of its own; and the order of the time limits for a pasted code, which stays as it was.

# Side-Effects Review — Group: an account sign-in on another machine works from the one dashboard again

**Version / slug:** `group-sign-in-other-machine-signed`

**Change class:** correction — corrects: observed: on 2026-12-24 at 01:14 two machines answered HTTP 403 when the dashboard machine asked for their waiting account sign-ins — surface: the owner can start, finish or cancel a sign-in on another machine from the one dashboard

## Summary of the change

The steps of an account sign-in on another machine, and the reads that belong to them, go over the signed connection. Tier 1, eight runtime files, about 100 lines, most of them one new file.

## Composition

The single member is upgrades/side-effects/sign-in-other-machine-signed.md, with its plain record upgrades/side-effects/sign-in-other-machine-signed.eli16.md and its release fragment upgrades/next/sign-in-other-machine-signed.md.

## Decision-point inventory

None new. The list of signed reads has two more exact rows; the new command passes the existing gate of the mandate.

## 1. Over-block

A machine on an older version refuses the steps until it is updated, also where it shares the token.

## 2. Under-block

Any active machine of the agent can send the steps, as any holder of the token could before.

## 3. Level-of-abstraction fit

Simplest sound route: the reads go into the list that was made for this cause. The steps change something, so they are a command that calls the existing routes.

## Framework generality

The change is framework-agnostic: it sits between the servers of one agent, before any session, and has no branch on claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The mandate still travels before the start and is checked there as before. The answer limits stay in order: the step, the signed connection, the relay, the dashboard's route.

## 6. External surfaces

No route changes its answer for its own machine.

## 7. Multi-machine posture

This is a multi-machine repair. The asking machine signs each step, the other machine carries it out with its own token. The command is taken only from an active registered machine of the same agent while account sign-ins between machines are switched on, the same rule as for the mandate. Both machines need this version: one on an older version refuses, and the owner is told that the step was not taken, also where the two share a token. A one-machine agent, and a sign-in on the machine itself, work as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A sign-in on another machine can be finished where it is started: on the one dashboard.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Evidence pointers

tests/unit/follow-me-action.test.ts, tests/unit/pool-route-get.test.ts, tests/unit/MeshRpc.test.ts, tests/unit/followme-timeout-budget-chain.test.ts, tests/unit/fetch-peer-subscription-views.test.ts and tests/integration/follow-me-action-signed.test.ts.

## Seen before

- **Searched:** the history of the sign-in relays, of the account list between machines and of the list of signed reads; pull requests about sign-ins on other machines.
- **Found:** #4737 of 16 December and #4531 moved many reads between machines to the signed connection for this cause, the account list among them, but not this use of it and none of the steps. #1912 made a sign-in keep the kind of an account that another machine holds; it relies on the same list.
- **Differs:** nothing in kind for the reads. The three steps change something, so they are a command, not a read.

## Constitution check

One run on this record, completed, four possible violations.

- **Migration Parity.** Not one: the change is server code only. It installs or changes no hook, setting, script, skill or agent instruction, so every existing machine gets it with its next ordinary update.
- **Bug-Fix Evidence Bar.** The refusal is reproduced by tests: two servers with different tokens, where every step is refused without the signed connection and arrives with it. The run without the two decisive files is named in the pull request beside the run with them. The reader's verdict is about the code only, and says so.
- **Live-User-Channel Proof Before Done.** Right, and open: it was not shown on the real dashboard, because both machines must have this version first. The author then reads the real list of waiting sign-ins on the dashboard machine, which must no longer name 403. A real sign-in is not started only for a test; the next one that is needed is the proof of the steps.
- **Judgment Within Floors.** Not in this change: the 40 seconds for a pasted code are present code that this change does not touch, and the record names them as left out.

## Second-pass review

**Reviewer:** an independent reader, a separate Claude agent that did not write the change

**Verdict:** PASS on the code, by reading, after one repair. It ran no test.

1. First reading: FAIL. A machine that does not hold the account asks the others for its email, and that question still went by token, so the sign-in could not start there. The question now goes over the signed connection, and a test covers it.
2. Second reading: "Dead end closed." The production wiring uses the existing signed read of the account list, which brings email, provider and framework.
3. No code and no link was found in the logs on the way. A machine with sign-ins from other machines switched off refuses every step by itself.
4. "Not needed: nothing."

Notes that hold nothing: now that the account lists of the other machines arrive, the scan for accounts to set up can make offers again, adding an account finds duplicates, and a start is refused (409) if two machines name different emails for one account; these are the existing rules. The wiring lines in src/commands/server.ts are read, not run by a test. The wait for a pasted code stays at 40 seconds, as before.
