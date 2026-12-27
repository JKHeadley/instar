# Side-Effects Review — Group: machines without a tunnel address learn what is answered, and seven slow test files prepare once

**Version / slug:** `group-marks-for-every-machine-and-quicker-tests`

**Change class:** correction — corrects: observed: on 27 December 2026 a machine was read live that had announced addresses and had no stored tunnel address, and three senders skip such a machine; seven slow test files prepared the same thing again for every case, 49 seconds together on 27 December 2026 — surface: the senders between the machines of one agent and seven slow test files

1. **Harm, one per member:** (1) A machine that announced addresses but has no stored tunnel address gets no note that a message is already answered and no copy of the running conversation. If it takes over, it can answer a message a second time. Found on 27 December 2026 by reading the code and one live machine; no double answer from this cause is known. (2) Seven test files took 49 seconds on the small Mac, mostly for preparing the same thing again for every case. Every change waits for them.
2. **Smallest change:** (1) The loops of the senders become one function, which also asks the address finder that other calls between machines already use; in a planned handoff the answer goes to the machine that began it. The source gets shorter. LIVE: on with the installation. (2) Each file prepares once and every case gets its own copy; three fixed waits end when the awaited thing has happened. LIVE: from its landing, in the tests only.
3. **Left out:** (1) A machine with a stored tunnel address is reached exactly as before. When a planned handoff begins, nobody names the machine that takes over, so the begin and the final yield still go to the first one in the list; and reading the guard state of another machine still needs a stored address. (2) No case and no check is removed; the 20-second case of the voice test stays, because it was written for a real failure.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One function names the machines that get signed notes, also those without a stored tunnel address | group-marks-for-every-machine-and-quicker-tests.md | upgrades/side-effects/marks-for-every-machine-and-quicker-tests.eli16.md |
| Seven slow test files prepare once, and every case gets its own copy | group-marks-for-every-machine-and-quicker-tests.md | upgrades/side-effects/marks-for-every-machine-and-quicker-tests.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a machine without a tunnel address learn what is already answered, and one shortens seven test files without removing a case, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the senders a revert does. For the test files a revert does.

## Side-effects questions

1. **Over-block:** No machine is refused that was reached before. If the shared preparation of the update test fails, all its cases of that kind fail together.
2. **Under-block:** A machine whose only address is dead is tried again at each new message or changed conversation. The gain on the test Mac is not claimed; it is read there from the first full run.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The senders keep their signatures and encryption and give nobody a right. The test files give nobody a right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The senders use the address finder that other calls between machines already use. A machine that is switched off and has no tunnel can hold the copy of the running conversation, and with it a planned handoff, for up to 30 seconds; no answer to a person waits for it. The seven files share nothing with each other, and tests/helpers/ecosystemFixture.ts gives every case its own copy.
6. **External surfaces:** Machines without a tunnel address get the marks of answered messages, the copy of the running conversation and requests for private pages; Nothing of the seven test files is visible outside the tests.
7. **Multi-machine posture:** Several machines of one agent are the subject of the first change: every active machine with an address gets the notes, revoked ones get none; with one machine nothing is sent. The test files are no part of a running server.
8. **Rollback cost:** revert the commit, or one member's files. The senders skip a machine without a stored tunnel address again; nothing is stored in a new form. The test files go back to their longer form.

## Framework generality

The notes between machines are sent by the server and are the same for every engine. The seven test files run without any engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The senders between machines: without the change, with the new tests, 31 of 36 cases of the five test files pass and exactly five fail; with it, joined with main, all 917 cases of the 45 named files pass (784 unit, 53 integration, 80 end to end), none skipped.
- The seven slow test files: 199 of 202 cases pass before and after, the same 3 skipped, because they need the real speech program; 49 seconds became 35 on the small Mac. With faults planted on purpose, twelve cases turned red, eleven in one run and the twelfth in a run of its own.

## 6b. Operator-surface quality

No page changes with the senders. No page changes with the test files.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The senders make one try for each new message or changed conversation, as before. The test files add no loop to the program.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The address finder was already used by other calls between machines; only these senders did not ask it. The seven test files only prepare and wait in another way; no case goes.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the senders between machines; one run for the slow test files), every run completed; every point is answered in the member's record: five points for the senders between machines, all answered in the record, nothing to answer for the slow test files.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A machine without a tunnel address also learns which messages are answered

- **Harm:** on 27 December 2026 a machine was read live that has announced addresses but no stored tunnel address. Three senders skip such a machine. It gets no note that a message is already answered and no copy of the running conversation. If it takes over, it can answer a message a second time. It was found by reading; no double answer from this cause is known.
- **Smallest change:** the loops of the senders become one function, which also asks the address finder that other calls between machines already use. The source gets shorter.
- **Left out on purpose:** a machine with a stored tunnel address is reached exactly as before. Signing and encryption are the same. Two things are left as they were, both not seen to do harm: when a planned handoff begins, nobody names the machine that takes over, so the begin and the final yield go to the first one in the list; and reading the guard state of another machine still needs a stored address.

### Summary of the change

resolveMeshPeerUrl.ts gets machineSendPeers, the list of machines with one address each; server.ts uses it in four places instead of its own loops; HandoffWireTransport.ts and handoffReceiverWiring.ts carry the name of the machine that began the handoff.

### Decision-point inventory

One, by a fixed rule: which address a machine is reached at. No model is asked.

### 1. Over-block

A machine whose entry is not marked active gets nothing any more, also when it carries no date of revocation. An answer in a handoff is not sent when the machine that began it is not known; before, it went to whichever stood first.

### 2. Under-block

These senders do not tell the address finder that a try failed, so a machine without a tunnel that is reachable at none of its addresses is tried each time. This is why a machine with a tunnel keeps that address: a dead first choice would otherwise stay the choice.

### 3. Level-of-abstraction fit

Simplest sound route: the list of receivers, the one place that all these senders ask.

### Framework generality

This is traffic between machines, made by the server. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The address finder keeps its own rules: which kinds of address it accepts and which network must be shared. The receiving side checks the signature as before.

### 6. External surfaces

No setting, no route, no page, no new kind of message between machines.

### 7. Multi-machine posture

It is about several machines of one agent. With one machine nothing is sent, as before. Revoked machines get nothing.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

Every active machine of an agent that has any usable address learns what is answered, and a machine with a tunnel is reached as before. Two made-up machines with real keys: the first sends a signed note over real HTTP to the second, which has only announced an address. The note arrives and the message counts as answered there. After the second is revoked, the next note does not arrive. Five checks fail without the change.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The number of messages grows only by the machines that were skipped. The limits per try and for log lines are unchanged.

### Evidence pointers

tests/unit/resolve-mesh-peer-url.test.ts, tests/unit/HandoffWireTransport.test.ts, tests/unit/handoff-receiver-wiring.test.ts, tests/e2e/reply-marker-cross-machine-e2e.test.ts, tests/e2e/planned-handoff-e2e.test.ts. Two made-up machines with real keys: the first sends a signed note over real HTTP to the second, which has only announced an address. The note arrives and the message counts as answered there. After the second is revoked, the next note does not arrive. Five checks fail without the change.

### Seen before

- **Searched:** every place in the server that skips a machine without a stored address, the landed changes and the open pull requests on that file.
- **Found:** other calls between the machines already use the address finder. These places were not repaired by another change.
- **Not a repeat:** the earlier repairs were in the views over all machines and in the choice of the leader.
- **Honest limit:** no message is known that was answered twice because of this. The gap was seen in the code and on one live machine.

### Constitution check

One completed run, 113 standards, five possible points, all answered; none led to a change in the code.

- **Can a machine stay unreached because its tunnel is down while a private address works?** Yes, as before this change. It is named in this record. These senders do not report a failed try, so the address finder could not move on from a dead first choice either; keeping the stored address keeps the known behavior for machines that have one. The change only adds machines that were never reached
- **Is a machine that is switched off tried without end?** It is tried once for each new message or changed conversation, never in a loop of its own, and each try has a fixed end. The log line is written first and then rarely. The same holds today for a machine whose tunnel is down
- **Is the limit of 30 seconds supported by anything?** It is the existing limit of the live copy and not touched here. It is an upper end; a machine that answers is never kept waiting for it
- **Can a planned handoff go to a machine nobody meant?** The begin and the final yield go to the first machine in the list, as before, because the request names none. This is written down as left out. The one part where the right machine is known, the answer, now goes to it
- **Which questions are open for the owner?** None. No decision of the owner is needed for this change

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and the tests on 27 December 2026. Ladder Operations read the part in server.ts.

**Verdict:** PASS on the code

1. A stored address is kept and stays first; the order among those machines is the old one.
2. The answer in a handoff goes to the machine whose signature the route has checked.
3. Revoked machines stay out, signing and encryption are unchanged.
4. The live copy can wait up to 30 seconds for a machine that is switched off and has no tunnel. This is named in the record and accepted.
5. The final yield of a planned handoff still goes to the first machine in the list. It is named as left out; no harm from it was seen.

Tier 1. Runtime file: src/commands/server.ts, src/core/resolveMeshPeerUrl.ts, src/core/HandoffWireTransport.ts, src/core/handoffReceiverWiring.ts. Test file: tests/unit/resolve-mesh-peer-url.test.ts, tests/unit/HandoffWireTransport.test.ts, tests/unit/handoff-receiver-wiring.test.ts, tests/e2e/reply-marker-cross-machine-e2e.test.ts, tests/e2e/planned-handoff-e2e.test.ts.

- **Harm removed.** On 27 December 2026 a machine was read live that has announced addresses but no stored tunnel address. Three senders skip such a machine. It gets no note that a message is already answered and no copy of the running conversation. If it takes over, it can answer a message a second time. It was found by reading; no double answer from this cause is known.
- **Smallest change.** The loops of the senders become one function, which also asks the address finder that other calls between machines already use. The source gets shorter.
- **Left out on purpose.** A machine with a stored tunnel address is reached exactly as before. Signing and encryption are the same. Two things are left as they were, both not seen to do harm: when a planned handoff begins, nobody names the machine that takes over, so the begin and the final yield go to the first one in the list; and reading the guard state of another machine still needs a stored address.
- **Over-block and under-block.** Over-block: none; nothing is refused that was sent before to an active machine. Under-block: a machine whose only address is dead is tried again and again.
- **Failure.** A failed try is written to the log in the way it was, first and then rarely. The copy of the running conversation goes out one conversation after the other and waits for the slowest machine. A machine without a tunnel that is switched off can hold such a try for up to 30 seconds, so the copy on the other machines lags by that time and a planned handoff waits. Nothing is lost, it catches up. No answer to a person waits for it.
- **Does the server wait?** The one just named: up to 30 seconds for a machine that is switched off and has no tunnel.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** It is about several machines of one agent. With one machine nothing is sent, as before. Revoked machines get nothing.
- **External surfaces.** No setting, no route, no page, no new kind of message between machines.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place in the server that skips a machine without a stored address, the landed changes and the open pull requests on that file.
- **Found:** other calls between the machines already use the address finder. These places were not repaired by another change.
- **Not a repeat:** the earlier repairs were in the views over all machines and in the choice of the leader.
- **Honest limit:** no message is known that was answered twice because of this. The gap was seen in the code and on one live machine.

### Constitution check

One completed run, 113 standards, five possible points, all answered; none led to a change in the code.

- **Can a machine stay unreached because its tunnel is down while a private address works?** Yes, as before this change. It is named in this record. These senders do not report a failed try, so the address finder could not move on from a dead first choice either; keeping the stored address keeps the known behavior for machines that have one. The change only adds machines that were never reached
- **Is a machine that is switched off tried without end?** It is tried once for each new message or changed conversation, never in a loop of its own, and each try has a fixed end. The log line is written first and then rarely. The same holds today for a machine whose tunnel is down
- **Is the limit of 30 seconds supported by anything?** It is the existing limit of the live copy and not touched here. It is an upper end; a machine that answers is never kept waiting for it
- **Can a planned handoff go to a machine nobody meant?** The begin and the final yield go to the first machine in the list, as before, because the request names none. This is written down as left out. The one part where the right machine is known, the answer, now goes to it
- **Which questions are open for the owner?** None. No decision of the owner is needed for this change

### Framework generality

This is traffic between machines, made by the server. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## Member: Seven slow test files prepare their set-up once

### What this change holds

Harm. Seven test files took 49 seconds on the small Mac, mostly for preparing the same thing again for every case. Every change waits for them.
Smallest change. Each file prepares once and every case gets its own copy; three fixed waits end when the awaited thing has happened.
Left out. No case and no check is removed. The 20-second case of the voice test stays: it was written for a real failure.

### Decision points

None. Tests decide nothing in the running program.

### Over-block and under-block

Named and accepted: if the shared preparation of the update test fails, all cases of that kind fail together. The gain is measured on the small Mac; on the test Mac, where many files run side by side, it will be smaller.

### Failure modes

A shared preparation could let one case disturb the next. Every case that writes therefore gets its own copy, and the change is one commit that can be taken back alone.

### Cases per file

The same number before and after, counted in the test reports: voice transcription 35, framework names 19, standards list 30, work folders 17, update promise 50, project ideas 47, ideas page 4. Together 202.
### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, only tests change and no action is added.

### Signal vs authority

Unchanged. No check and no permission of the program changes; only tests.

### Multi-machine posture

machine-local BY DESIGN: the change is test code and holds no state that machines could share. Only tests change, so an installed version is the same with and without it and no migration is needed.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** open and landed changes to the seven files.
- **Found:** three more slow files that another change already treats; they are left out here.
- **Differs:** no case is removed here, only the preparation and the waiting change.

### Constitutional review

One run on 27 December 2026: 113 standards, no possible finding.

### Second-pass review

**simplestRobustRoute** Outcome: the same checks in less time. Failure prevented: every change waits for work that is done again and again. Simpler route: leaving out cases would be shorter and would lose checks. Guard: the same 202 cases run, and faults planted on purpose were noticed.

**Reviewer:** No Security Stalls, who did not write it, read every changed file: CODE PASS on e46b6da9 on 26 December 2026, carried on 27 December to 03ff7b23, where one test file differs. The voice test's new form was accepted once its planned red was in.
