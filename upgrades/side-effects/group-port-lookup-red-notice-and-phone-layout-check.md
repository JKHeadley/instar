# Side-Effects Review — Group: a port lookup without an answer is not a free port, and a red notice says what waits

**Version / slug:** `group-port-lookup-red-notice-and-phone-layout-check`

**Change class:** correction — corrects: observed: on 27 December 2026 a full test run on a busy machine needed a second try, because the lookup of a port that was in use was ended after one second and its missing answer was read as free; on 27 December 2026 the message about a red main said that one change was held until it is green, while the hold was switched off and no change was held; on 27 December 2026 the phone layout test failed on Linux, where a scrollbar took 15 of 390 pixels — surface: agent setup and the message about a red shared version and one browser test

1. **Harm, one per member:** (1) A new agent could be given a port although nobody could say whether it is in use. Seen once, in a full test run on a busy machine. (2) The message about a red main said that one change was held, although the hold was switched off. Three sessions stopped their work and searched for a standstill that did not exist. (3) The phone layout test failed on Linux when its scrollbar occupied 15 pixels of a 390-pixel frame. That failure obscured the results of unrelated changes.
2. **Smallest change:** (1) A lookup that was cut off before it answered no longer counts as free, and it may take three seconds instead of one. LIVE: on with the installation. (2) The message asks the switch before it speaks of held changes, and it names a failing file that a later landing has changed. LIVE: on with the installation. (3) The browser compares the document width and the right edge of the long label with the space available inside the frame, and then checks that a label forced onto one line is rejected by the same measurement. LIVE: a test only.
3. **Left out:** (1) A second try of the lookup, and a longer time for the whole search: the server also asks for a port once when it pairs with another machine, and must not wait longer there than today. (2) When the shared version counts as red, what a hold keeps waiting, and on which commit a red check is repeated. (3) The test covers one phone width and one long label; clipping inside a smaller container stays outside it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A new agent on a busy machine takes the next number instead of one that may be in use | group-port-lookup-red-notice-and-phone-layout-check.md | upgrades/side-effects/port-lookup-red-notice-and-phone-layout-check.eli16.md |
| The message asks the switch before it speaks of held changes | group-port-lookup-red-notice-and-phone-layout-check.md | upgrades/side-effects/port-lookup-red-notice-and-phone-layout-check.eli16.md |
| A test of the project page measures the space that is really there | group-port-lookup-red-notice-and-phone-layout-check.md | upgrades/side-effects/port-lookup-red-notice-and-phone-layout-check.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a new agent off a port that may be in use, one stops a message from reporting a standstill that is not there, and one lets the phone layout check pass where a scrollbar takes space, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the port lookup a revert does. For the message a revert does. For the phone layout check a revert does.

## Side-effects questions

1. **Over-block:** A free port can be passed over on a very busy machine; the next one is taken. The message about a red main refuses nothing. A label that fits inside the space beside a scrollbar passes.
2. **Under-block:** A program that starts to listen right after the lookup is not seen, as before. A repair in another file than the failing one is not named in the message. Text cut off inside a smaller box is not found by the phone layout check.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The port lookup changes no rights. The message informs and decides nothing. The phone layout check changes no rights. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Only the middle one of the three steps that look for a free port changes; the limit of five seconds for the whole search stays. The message is still sent once for each red spell; the message about a red run at GitHub reads as before. The forced style of the phone layout check applies only inside its own frame.
6. **External surfaces:** The port of a new agent on a busy machine; The words of one message to the session that runs the test line; One automated browser check.
7. **Multi-machine posture:** Each machine chooses its own ports. The machine that runs the test line writes the message; it alone knows the switch. The phone layout check runs the same on Linux and on a Mac.
8. **Rollback cost:** revert the commit, or one member's files. A lookup that was cut off counts as free again. The message counts held changes again without asking the switch. The phone layout check fails on Linux again.

## Framework generality

The port lookup is the same for every engine. The message about a red main is written by the server and is the same for every engine. The phone layout check takes no engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The port lookup, joined with main, on 27 December 2026: before the repair exactly the one planned case of its test file fails and the other 47 pass. With the repair all 43 named files pass on Linux, 732 cases, none failed; one case is skipped on every machine with and without the change.
- The message about a red main, joined with main, on 27 December 2026: before the repair exactly the three planned cases of the two changed test files fail and the other eleven pass. With the repair all 195 named files pass on Linux, 4460 cases, none failed.
- The phone layout check, joined with main, on Linux and on the Mac mini on 27 December 2026: the old check failed with 375 instead of 390 pixels. With the repair all 217 cases of the 10 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes with the port lookup. No page changes with the message. The project page itself is unchanged.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The port lookup starts nothing new. The message about a red main goes out as often as before. The phone layout check starts nothing.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The lookup existed; a missing answer was read as free. The hold already asked its switch; only the message did not. The check existed; it expected exactly 390 pixels.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the port lookup; one run for the message about a red main; one run for the phone layout check), every run completed; every point is answered in the member's record: One completed run on 27 December 2026 for the port lookup, four remarks, none of them leads to a change, One completed run on 27 December 2026 for the message about a red main, three remarks, none of them a fault of the change, Checked on 27 December 2026 against 113 standards; one point about what the measurement proves is answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A port lookup that was cut off no longer counts as a free port

### Three questions

1. **Harm removed, and how often:** a new agent is no longer given a port because nobody could say whether it is in use. Seen once, on 27 December 2026 at 22:41, as a second try in a full test run on a busy machine.
2. **Smallest change:** a lookup that was cut off before it answered no longer counts as free. It may take three seconds instead of one. A missing or broken lookup program changes nothing, as before.
3. **Left out on purpose:** a second try of the lookup, and a longer time for the whole search: the server also asks for a port once, when it pairs with another machine, and must not wait longer there than today.

### What is known and what is inferred

- Known: on a machine so busy that the lookup needs more than three seconds for one port, that port is passed over although it may be free. The search goes on with the next one, within the same five seconds for all as before.
- Known: on a machine so busy that the lookup is cut off, giving out a port can now fail with the words No free ports after at most five seconds, instead of handing out one that may be taken. A repeat a moment later works.
- Known: a lookup program that is missing or broken still does not stop a setup; the two other steps then decide alone, as before.

### What changes

- `src/core/AgentRegistry.ts`: the step that looks for a listener on other network addresses no longer reads a lookup that was ended by its time limit as free.
- `tests/unit/agent-registry.test.ts`: a lookup program that is ended before it answers.

### 1. Over-block

A free port can be passed over on a very busy machine; the next one is taken.

### 2. Under-block

A program that starts to listen right after the lookup is not seen, as before.

### 3. Level-of-abstraction fit

In the one place that chooses a port for a new agent.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

Whether the lookup was cut off is a plain fact that the system reports. No case has to be weighed.

### 5. Interactions

The search first asks whether something answers on the machine itself, then looks for listeners on its other addresses, and then takes the port for a moment. Only the middle step changes.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A new agent starts on a port of its own at the first try, also on a busy machine.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: no answer is not an answer. A longer limit alone is out, because a machine can always be busier. Failure prevented: two agents on one port. Guard: a test in which the lookup is ended before it answers.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine chooses its own ports. Reason: machine-local, since a port belongs to one machine.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every caller that asks for a port, and the tests of the file
- **Found:** the setup of an agent, the first start, and one pairing step of the server
- **Differs:** the case for a listener on another address exists already; the case of a lookup without an answer did not.

### Constitution check

run once on 27 December 2026 at 23:24; the check completed. Four remarks, none leads to a change:
- A missing lookup program does not stop the setup: as before. The port must still pass the two other steps, the question on the machine itself and taking it for a moment.
- After the check the rule was made narrower: only a lookup that was cut off counts as no answer; a broken program is treated as before.
- Three seconds and five seconds are fixed: true. Five is the limit of today for the whole search. Three leaves room inside it for the next port; by hand on a busy machine the whole search took 0.2 to 3.3 seconds.
- When the time is used up the search says that no port is free although some were not looked at: as before, named below.
- Nobody repeats a search that ran out of time by itself: as before, named below.

### Second-pass review

**Reviewer:** Ladder Operations (did not write it) read the code on 27 December 2026, a first form and then the final one: PASS. A lookup that is ended by its time limit and one that is killed both count as no answer; a lookup program that is broken goes on to the two other steps, as before. Leaving the wait of the server alone was found right. The reader asked for one sentence on what happens when the time is used up; it stands under the known points.

## Member: The message about a red shared version says truthfully whether a change waits

### Three questions

1. **Harm removed, and how often:** on 27 December 2026 at 22:42 the message about a red main said that one change was held, although the hold was switched off. Three sessions stopped their work and searched for a standstill that did not exist.
2. **Smallest change:** the message asks the switch before it speaks of held changes, and it names a failing file that a later landing has changed. The second part uses the read and the sentence that the message about a red run at GitHub already has.
3. **Left out on purpose:** when main counts as red, what a hold keeps waiting, and on which commit a red check is repeated.

### What is known and what is inferred

- Known: that a failing file was changed later does not prove that the fault is gone. The message says only that it changed.
- Known: a repair that changes only the program and not the failing test file is not named.
- Known: when the switch cannot be read, the server treats the hold as on and really holds; the message then counts the held changes, which is true in that case.
- Known: the message goes out after the read of the changed files, so a moment later than before.

### What changes

- `src/localVerify/mainRedNotice.ts`: with the hold switched off the message says "No PR is held for it." instead of a number. The sentence about later landings stands here once, for both messages.
- `src/localVerify/LocalVerifyService.ts`: the two places that send this message use one function, and the read of later landings is one function too.
- `src/localVerify/hostMain.ts`: takes the shared sentence instead of its own copy.
- `tests/unit/local-verify-main-red-notice.test.ts` and `tests/unit/localVerify/mainRedHoldService.test.ts`: one line and one case for both positions of the switch.

### 1. Over-block

None: the message refuses nothing.

### 2. Under-block

A repair in another file than the failing one is not named.

### 3. Level-of-abstraction fit

Where the message is written; the service hands it what it needs.

### 4. Signal vs authority compliance

None. The message informs; it decides nothing.

### 4b. Judgment-point check

None.

### 5. Interactions

The message is still sent once for each red spell, from whichever of the two places comes first. The message about a red run at GitHub reads word for word as before. The message that main is green again no longer says that held changes run again, because that was untrue with the hold switched off.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change in the app or the dashboard.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: whoever reads that main is red knows whether anything waits. Leaving out the number altogether is out: with the hold on it is the first thing to know. Failure prevented: a search for a standstill that does not exist, or a real one that is overlooked. Guard: one case with the switch on and off.

### 7. Multi-machine posture
machine-local BY DESIGN: The machine that runs the test line writes the message, as before. Reason: it alone knows the switch and the queue.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the message about a red main, the one about a red run at GitHub, the hold and its switch
- **Found:** the read of files changed by later landings exists for the GitHub message; the hold itself already asks its switch, only the message did not
- **Differs:** both now stand in one place and serve both messages.

### Constitution check

The check ran once on this text, on 27 December 2026: 113 rules looked at, three remarks, none of them a fault of this change. (1) The look for later landings happens between the decision to tell and the message: it is one short read with its own time limit, and the next full check of main takes many minutes, so the state does not change in between. (2) One message for each red spell: that rule stood before and is untouched. (3) The reader is told to look at the landings: the reader is the agent's own session that runs the test line, not a person.

### Second-pass review

**Reviewer:** PASS. Ladder Operations, not the author, read the code on 27 December 2026: both places that tell of a red main use one function; the switch that decides the sentence is the one that really holds; when the switch cannot be read, the message says what the server does. The message about the hosted check keeps its words. Named by the reader: the message now goes out after the read of the changed files, so a moment later than before.

## Member: The phone layout check accounts for the space that a scrollbar takes

- **Harm:** The phone layout test failed on Linux when its scrollbar occupied 15 pixels of a 390-pixel frame. That failure obscured the results of unrelated changes.
- **Smallest change:** A browser may reserve part of the screen for a vertical scrollbar. In that case, a page that fits perfectly is narrower than the frame. A check that demands exactly 390 pixels can therefore report a problem even when everything fits. The browser compares the document width and the right edge of the long label with the space available inside the frame. It then forces the label onto one line and checks that the same measurement rejects it.
- **Left out on purpose:** This case covers a single phone width and a long unbroken label. It does not detect clipping inside a smaller container when the text stays inside the phone frame.

### Summary of the change

The phone layout test failed on Linux when its scrollbar occupied 15 pixels of a 390-pixel frame. That failure obscured the results of unrelated changes. A browser may reserve part of the screen for a vertical scrollbar. In that case, a page that fits perfectly is narrower than the frame. A check that demands exactly 390 pixels can therefore report a problem even when everything fits. The browser compares the document width and the right edge of the long label with the space available inside the frame. It then forces the label onto one line and checks that the same measurement rejects it.

### Decision-point inventory

A browser may reserve part of the screen for a vertical scrollbar. In that case, a page that fits perfectly is narrower than the frame. A check that demands exactly 390 pixels can therefore report a problem even when everything fits. The browser compares the document width and the right edge of the long label with the space available inside the frame. It then forces the label onto one line and checks that the same measurement rejects it. The same browser test runs with reserved and overlay scrollbars. The measurement comes from the document inside the frame on each machine.

### 1. Over-block

This case covers a single phone width and a long unbroken label. It does not detect clipping inside a smaller container when the text stays inside the phone frame.

### 2. Under-block

If the text extends beyond the right edge of the phone frame, the page scrolls sideways, the expected wording changes or the private key appears, the test fails. It also fails if forcing the long label onto one line escapes detection.

### 3. Level-of-abstraction fit

Simplest sound route: Only the existing integration test changes.

### Framework generality

The browser measures the rendered text directly. No agent framework or model takes part.

### 4. Signal and authority

The test uses invented data and grants no access. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The forced style applies only inside the disposable test frame.

### 6. External surfaces

Only the automated browser check for project milestones changes.

### 7. Multi-machine posture

The same browser test runs with reserved and overlay scrollbars. The measurement comes from the document inside the frame on each machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A scrollbar may consume space while the entire label stays visible. The Linux run reported 375 pixels inside the 390-pixel frame. The revised check exercises both normal wrapping and a deliberately overflowing line in the same browser. GitHub Linux run 52250115790 and the Mac mini passed all eight browser cases, including the check that rejects forced overflow.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The browser fixture is discarded at the end of the case.

### Evidence pointers

tests/integration/console-project-list-first-screen.test.ts. The Linux run reported 375 pixels inside the 390-pixel frame. The revised check exercises both normal wrapping and a deliberately overflowing line in the same browser. GitHub Linux run 52250115790 and the Mac mini passed all eight browser cases, including the check that rejects forced overflow.

### Seen before

- **Searched:** The project list browser checks and the dashboard overflow rules.
- **Found:** The old check assumed an exact width. Clipping can hide text that extends past the frame.
- **Reused:** The existing phone frame, milestone and browser test.

### Constitution check

The review checked 113 standards and raised one point about what the measurement proves.

**Verify the State, Not Its Symbol.** The required boundary is the phone frame. Comparing the right edge of the text range with the available width tests that boundary even when the document clips overflow. The same text forced onto one line must cross the boundary. A smaller container could hide text that remains inside the phone frame. The description now states this limit and makes no claim about clipping inside arbitrary containers.

### Second-pass review

**Reviewer:** No Security Stalls.

**Verdict:** PASS on the code at 7b89c448 on 27 December 2026, message 81bae96b-036b-477c-b53a-8d62d0a498b0. The reviewer read the test. Browser results are recorded separately.

The test measures the document and the text against the available width. It also forces the same text onto a single line and requires the fit check to reject that layout. The expected wording and the check that the private key stays hidden are unchanged.

GitHub Linux run 52250115790 and the Mac mini passed all eight browser cases, including the check that rejects forced overflow. The test named “wraps the linked condition inside a phone without exposing the check key” passed in scrollbar3G. The same Linux run reproduced the original failure on the separate dashboard counter branch.

Tier 1. Runtime file: tests/integration/console-project-list-first-screen.test.ts. Test file: tests/integration/console-project-list-first-screen.test.ts.

- **Harm removed.** The phone layout test failed on Linux when its scrollbar occupied 15 pixels of a 390-pixel frame. That failure obscured the results of unrelated changes.
- **Smallest change.** A browser may reserve part of the screen for a vertical scrollbar. In that case, a page that fits perfectly is narrower than the frame. A check that demands exactly 390 pixels can therefore report a problem even when everything fits. The browser compares the document width and the right edge of the long label with the space available inside the frame. It then forces the label onto one line and checks that the same measurement rejects it.
- **Left out on purpose.** This case covers a single phone width and a long unbroken label. It does not detect clipping inside a smaller container when the text stays inside the phone frame.
- **Over-block and under-block.** This case covers a single phone width and a long unbroken label. It does not detect clipping inside a smaller container when the text stays inside the phone frame.
- **Failure.** If the text extends beyond the right edge of the phone frame, the page scrolls sideways, the expected wording changes or the private key appears, the test fails. It also fails if forcing the long label onto one line escapes detection.
- **Does the server wait?** The existing case reads layout synchronously without adding a timer.
- **Layer and authority.** The test uses invented data and grants no access. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same browser test runs with reserved and overlay scrollbars. The measurement comes from the document inside the frame on each machine.
- **External surfaces.** Only the automated browser check for project milestones changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: GitHub Linux run 52250115790 and the Mac mini passed all eight browser cases, including the check that rejects forced overflow.

### Seen before

- **Searched:** The project list browser checks and the dashboard overflow rules.
- **Found:** The old check assumed an exact width. Clipping can hide text that extends past the frame.
- **Reused:** The existing phone frame, milestone and browser test.

### Constitution check

The review checked 113 standards and raised one point about what the measurement proves.

**Verify the State, Not Its Symbol.** The required boundary is the phone frame. Comparing the right edge of the text range with the available width tests that boundary even when the document clips overflow. The same text forced onto one line must cross the boundary. A smaller container could hide text that remains inside the phone frame. The description now states this limit and makes no claim about clipping inside arbitrary containers.

### Framework generality

The browser measures the rendered text directly. No agent framework or model takes part.
