# Side-Effects Review — Group: everyday work cards need no second PIN, one refused read ends no sign-in, and a test no longer waits real seconds

**Version / slug:** `group-one-pin-and-a-sign-in-that-stays`

**Change class:** correction — corrects: observed: on 26 December 2026 the test of the outage notice took 92 to 98 seconds in each full run on the test machine, partly because the watchdog script waits one real second before each reload; the dashboard asked for the PIN at every single work card although the owner had just signed in; on 26 December 2026, with the real page code and invented answers, one refused read on the maturation page removed the sign-in that all dashboard pages share, a late answer to an earlier sign-in ended the new one, and every unlock left one more refresh timer running — surface: the test runs the same script and the same cases without those waits and the work board of the dashboard and the maturation page of the dashboard

1. **Harm, one per member:** (1) Since 26 December 2026 one new test file took 51 to 98 seconds in each full run, and each landing waits for that run. The watchdog script it starts waits one real second before each reload, and the test starts it again and again. (2) The dashboard asks for the PIN at every tap on a work card, also when the owner typed it a minute ago or has just opened the page with Face ID in the phone app. In the code of 26 December 2026 the routes of the work board do not look at the 15-minute sign-in that the dashboard itself hands out. (3) The maturation page shares its sign-in with the console. It took every refusal of the server for the end of that sign-in and removed it, so one refused read locked every open dashboard page, and the page did not say why. A late answer to an earlier sign-in did the same to the new one. Each unlock also started one more refresh that nothing stopped. Reproduced on 26 December 2026 with the real page code; how often it happened to somebody was not counted.
2. **Smallest change:** (1) The test already puts its own folder first in the path. A stand-in for "sleep" in that folder writes the asked wait into a file and returns at once. (2) One list on the server says which card counts as everyday; the page sends the sign-in it already holds and asks only when the server says that something is missing. (3) The page uses the same rule as the console for which answer ends a sign-in, and remembers which sign-in a read belongs to. The rule moves to one shared place; the console loses its own copy.
3. **Left out:** (1) The watchdog script itself keeps its waits; on a real machine they are wanted. How much shorter a full run becomes is not claimed. (2) Approving several cards at once, the settings of the board, removing the text of a card, "do not ask me again", every other page of the dashboard, a passkey in the browser, and any change of how long a sign-in lasts. (3) The old dashboard page, which has a sign-in rule of its own; and the line for a refused read, which stays as it is today.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The same cases run without the real seconds of waiting | group-one-pin-and-a-sign-in-that-stays.md | upgrades/side-effects/one-pin-and-a-sign-in-that-stays.eli16.md |
| After one sign-in everyday cards on the dashboard need no PIN for 15 minutes | group-one-pin-and-a-sign-in-that-stays.md | upgrades/side-effects/one-pin-and-a-sign-in-that-stays.eli16.md |
| The maturation page keeps the shared sign-in when one read is refused | group-one-pin-and-a-sign-in-that-stays.md | upgrades/side-effects/one-pin-and-a-sign-in-that-stays.eli16.md |

Two members stand on each other: the one about the maturation page was sealed on the one about the PIN, with one import line joined. They share dashboard/console/console.js and dashboard/console/ui.js. The third member shares no file with anybody. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was read in the source or measured on the test machine, and two of them mend how the dashboard treats a sign-in that is still good. One test run serves them. The test can be undone alone; of the two about the sign-in the later one goes first.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** when the maturation page ends a sign-in, the console locks through the stored mark, and then it also forgets the proof and the typed drafts that the change about the PIN keeps.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A card that does not say whether it stays inside keeps the PIN, also when it is harmless.
2. **Under-block:** A card that the agent wrongly marked as staying inside is answered without a fresh PIN; the sheet that shows what the tap covers stands before every tap. A server that refused an invalid sign-in with a new, unknown reason and a 403 would leave the page open with an unreadable board; the server itself still gives nothing out.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** the tap of the owner stays, and only the second typing of the PIN goes. The key of the agent alone never counts as the owner. Spending, sending outside, credentials, trust and pairing keep the PIN. On the maturation page the server alone decides whether a sign-in is valid; the page follows its answer. The test adds nothing. See docs/signal-vs-authority.md.
5. **Interactions:** the two about the sign-in change different functions of the shared files, and one import line holds the names of both. The stand-in answers only for programs that the test starts with its own path. The limit on wrong PINs counts as before. Other routes do not know the new proof. When the sign-in ends on the maturation page, the console locks through the same stored mark as before and keeps its waiting messages.
6. **External surfaces:** the work board of the dashboard and "Make a card" ask for the PIN less often, and the PIN sheet has one more sentence; the unlock page of the maturation page gets one sentence.
7. **Multi-machine posture:** both sign-ins count only on the machine that gave them; when the board is opened on another machine the page asks once there. The test holds no state.
8. **Rollback cost:** revert the commit, or one member's files. No migration. The PIN then comes at every card again; no record changes its form.

## Framework generality

The page and the server do not depend on the engine: the same for claude-code, codex-cli and gemini-cli. The test runs without any engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The test of the outage notice: 25 of 25 cases pass before and after, 46.9 seconds before and 31.6 after on a second Mac, one run each. With a script whose waits were removed exactly the two cases that count them fail.
- Everyday cards: without the change exactly the 43 planned cases of 103 fail. With it, joined with the main branch of 26 December and taken over three runs, 5,758 unit, 1,349 integration and 569 end-to-end cases pass; 8 more are switched off in main itself. In the first two runs one new case failed because of one line of the case, which is corrected; the whole file passes in the third.
- The maturation page: without the change exactly the eight planned cases fail. With it, joined with the main branch of 26 December, 2,282 unit, 119 integration and 22 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

The way of an act is unchanged: a tap on the card, the sheet with what it covers, Continue. Only the PIN sheet after it goes away when the owner is signed in. When it stays, one line says why in plain words. No number of a record, no route and no setting is on the page. There is no new button. After one refused read the maturation page stays and says so when nothing was read yet; after an ended sign-in its unlock page says why it is there.

## 6c. Delight the user

Twenty small answers take twenty taps, not twenty times the PIN, and one refused read closes no page.

The pictures show made-up cards and made-up data in Chrome on 26 December 2026, no live dashboard and no physical phone.

The sheet that says what an approval covers, phone:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-390.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-390.png

The sheet that says what an approval covers, computer:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-1280.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-1280.png

The first card asks for the PIN, phone:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-390.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-390.png

The first card asks for the PIN, computer:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-1280.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-1280.png

The second everyday card: the PIN again before, sent at once after, phone:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-3-second-card-390.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-3-second-card-390.png

The second everyday card: the PIN again before, sent at once after, computer:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-3-second-card-1280.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-3-second-card-1280.png

A card that sends something outside, with the reason for its PIN, phone:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-390.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-390.png

A card that sends something outside, with the reason for its PIN, computer:

Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-1280.png
After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-1280.png

The maturation page: one read was refused, phone:

Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-390.png
After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-390.png

The maturation page: one read was refused, computer:

Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-1280.png
After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-1280.png

The maturation page: the sign-in ended, phone:

Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-390.png
After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-390.png

The maturation page: the sign-in ended, computer:

Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-1280.png
After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-1280.png

Of the new version alone, in the record of the member: an answer that was not sent and is kept, the same card opened again, and the sheet that makes a card.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. When a sign-in ran out in between, the page asks once more, only for this refusal and never twice. The maturation page has one refresh a minute, however often it is unlocked; before, each unlock added one. Both sign-ins live in memory and end by themselves.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the test, 113 standards, no finding, one run for the everyday cards, 113 standards, six points, all answered in the record, one run for the maturation page, 113 standards, three possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-3-second-card-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-3-second-card-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-3-second-card-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-3-second-card-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-1280.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-390.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-390.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-1280.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-1280.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-390.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-390.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-1280.png, upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-6-answer-kept-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-6-answer-kept-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-7-opened-again-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-7-opened-again-1280.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-8-make-a-card-390.png, upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-8-make-a-card-1280.png. The words are as the record says, and nothing is cut at the side.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. The card already names what is needed, what the agent recommends and what the approval covers. The owner taps each card, as before; only the second typing of the PIN goes.
2. **Is the authority text authored by the server from structured data?** Yes. What a sign-in may do is one list on the server, asked with the stored card. The key of the agent alone never counts as the owner. Spending, sending outside, credentials, trust and pairing keep the PIN.

## Member: The test of the outage notice no longer waits real seconds

### What this change holds

Harm. Since 26 December 2026 one new test file took 51 to 98 seconds in each full run, and each landing waits for that run. The watchdog script it starts waits one real second before each reload, and the test starts it again and again.
Smallest change. The test already puts its own folder first in the path. A stand-in for "sleep" in that folder writes the asked wait into a file and returns at once.
Left out. The watchdog script itself keeps its waits; on a real machine they are wanted. Other test files with real waits are counted separately.

### Decision points

None.

### Over-block and under-block

None. No case is left out or judged differently; two cases demand more than before.

### Failure modes

A case that needs real time between two rounds would behave differently; all cases passed without the waits, and rounds are half an hour apart by the marks the test itself sets. The stand-in answers only for programs that the test starts with its own path. If the script called the sleep program by its full path, the stand-in would not be used, the list of waits would be missing and two cases would fail. The same holds if a wait is removed from the script: proven with a damaged copy, where exactly those two cases fail. The third wait of the script, for a restart asked for by the agent itself, is not reached by this test and stays covered as before.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, only one test file changes and no action is added.

### Signal vs authority

Unchanged. The change adds no check and no permission.

### Multi-machine posture

machine-local BY DESIGN: a test file, run on the machine that tests the commit; it holds no state.

### Team posture

There is no new permission.

### Rollback cost

Revert the change. It sits in one test file; nothing is stored and nothing is installed.

### Seen before

- **Searched:** the tests that start the watchdog script, and the helper for stand-in programs.
- **Found:** the same file already uses a stand-in for launchctl, made by the helper that spares the first check of a new program on a Mac (#5172).
- **Differs:** nothing new is built; the same helper is used once more.

### Constitutional review

One run on 26 December 2026, 113 standards, no finding.

### Second-pass review

**simplestRobustRoute** Outcome: the same cases in less time. Failure prevented: every landing waits for seconds in which nothing is computed. Simpler routes: a link to a program that does nothing would save the same time, but nobody would notice if the wait vanished from the script; shortening the wait in the script would change real machines. Guard: two cases demand exactly three waits of one second.

**Reviewer:** Ladder Operations, who did not write this change, read all three lines on 26 December 2026: passed. It asked for two things: the real script must still run, with only its "sleep" coming from the test's own folder, and one case must keep proving that the wait stands in the script. Both are met; two cases demand exactly three waits of one second.

## Member: Everyday work cards need no second PIN

- **Harm:** the dashboard asks for the PIN at every tap on a work card, also when the owner typed it a minute ago or has just opened the page with Face ID in the phone app. In the code of 26 December 2026 the routes of the work board do not look at the 15-minute sign-in that the dashboard itself hands out.
- **Smallest change:** one list on the server says which card counts as everyday; the page sends the sign-in it already holds and asks only when the server says that something is missing.
- **Left out on purpose:** approving several cards at once, the board's settings, removing the text of a card, "do not ask me again", every other page of the dashboard, a passkey in the browser, and any change of how long a sign-in lasts.

### Summary of the change

everydayCards.ts holds the one list of what a sign-in may do. workBoardRoutes.ts asks it for each card, change and tap. PhoneDesktopSessionStore.ts can tie a proof to one sign-in. mobileConsoleTicket.ts hands the proof out with a redeemed ticket. AgentServer.ts keeps the proofs and ends them with a new PIN. owner-send.js sends an act with the least asking; work.js and make-card.js use it.

### Decision-point inventory

Is this one card everyday? The stored card decides, with the fields that a change would leave. Is the proof still good? The server's memory, the clock, the phone and the sign-in decide at every use.

### 1. Over-block

A card without the word whether it stays inside keeps the PIN, also when it is harmless. A card from before the change that names a sensitive act keeps it too.

### 2. Under-block

A card that the agent wrongly marked as staying inside is answered without a fresh PIN. The sheet that shows what the tap covers stands before every tap, and the same card could be approved with one PIN before.

### 3. Level-of-abstraction fit

Simplest sound route: the board's existing routes, beside the check of the PIN they already had.

### Framework generality

The owner had just signed in and was still asked for the PIN at every card. The sign-in now counts for everyday cards; everything else asks as before.

### 4. Signal and authority

Agent proposes, operator approves: the owner's tap stays, and the sheet with what it covers stays before it. Only the second typing of the PIN goes. The agent's own key alone never counts as the owner. A card marked as sending something outside or costing money keeps the PIN, and so does one that names a sensitive act, such as credentials, trust or pairing. An inside card that names no act counts as everyday on the board; answering it gives no right to spend, to hand out a secret or to send something outside. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The limit on wrong PINs counts as before, also when a PIN comes beside a sign-in. The phone's own signed answers are unchanged. Other routes do not know the new proof.

### 6. External surfaces

The work board of the dashboard and "Make a card"; one more sentence in the PIN sheet.

### 6b. Operator-surface quality

The way of an act is unchanged: a tap on the card, the sheet with what it covers, "Continue". Only the PIN sheet after it goes away when the owner is signed in. When it stays, one line says why in plain words, for example "This one sends something outside or costs money, so it needs your PIN." No number of a record, no route and no setting is on the page. Agent proposes, operator approves: the owner still taps each card, and the agent's own key never counts as the owner.

### 6c. Delight the user

Twenty small answers take twenty taps, not twenty times the PIN.

1. Clear visual hierarchy: the sheets look as before; the reason is one more sentence in the text above the field.
2. One obvious next action: "Continue" sends the everyday card at once.
3. Calm spacing and type: no new element, no new colour and no new size.
4. No internal ids or raw formatting: only sentences a person would say.
5. On a phone everything fits on the first screen, and after Face ID in the app no PIN sheet comes at everyday cards.

The pictures show the page of the old and the new version with made-up cards, at 390 by 844 and 1280 by 728 in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone.

The sheet that says what an approval covers. Phone

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-390.png

![Before: The sheet that says what an approval covers. Phone](shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-390.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-390.png

![After: The sheet that says what an approval covers. Phone](shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-390.png)

The sheet that says what an approval covers. Computer

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-1280.png

![Before: The sheet that says what an approval covers. Computer](shots/everyday-cards-need-no-second-pin/before-1-what-it-covers-1280.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-1280.png

![After: The sheet that says what an approval covers. Computer](shots/everyday-cards-need-no-second-pin/after-1-what-it-covers-1280.png)

The first card asks for the PIN. Phone

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-390.png

![Before: The first card asks for the PIN. Phone](shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-390.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-390.png

![After: The first card asks for the PIN. Phone](shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-390.png)

The first card asks for the PIN. Computer

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-1280.png

![Before: The first card asks for the PIN. Computer](shots/everyday-cards-need-no-second-pin/before-2-first-card-pin-1280.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-1280.png

![After: The first card asks for the PIN. Computer](shots/everyday-cards-need-no-second-pin/after-2-first-card-pin-1280.png)

The second everyday card: the PIN again before, sent at once after. Phone

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-3-second-card-390.png

![Before: The second everyday card: the PIN again before, sent at once after. Phone](shots/everyday-cards-need-no-second-pin/before-3-second-card-390.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-3-second-card-390.png

![After: The second everyday card: the PIN again before, sent at once after. Phone](shots/everyday-cards-need-no-second-pin/after-3-second-card-390.png)

The second everyday card: the PIN again before, sent at once after. Computer

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-3-second-card-1280.png

![Before: The second everyday card: the PIN again before, sent at once after. Computer](shots/everyday-cards-need-no-second-pin/before-3-second-card-1280.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-3-second-card-1280.png

![After: The second everyday card: the PIN again before, sent at once after. Computer](shots/everyday-cards-need-no-second-pin/after-3-second-card-1280.png)

A card that sends something outside, with the reason for its PIN. Phone

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-390.png

![Before: A card that sends something outside, with the reason for its PIN. Phone](shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-390.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-390.png

![After: A card that sends something outside, with the reason for its PIN. Phone](shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-390.png)

A card that sends something outside, with the reason for its PIN. Computer

- Before: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-1280.png

![Before: A card that sends something outside, with the reason for its PIN. Computer](shots/everyday-cards-need-no-second-pin/before-4-card-that-sends-outside-1280.png)

- After: upgrades/side-effects/shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-1280.png

![After: A card that sends something outside, with the reason for its PIN. Computer](shots/everyday-cards-need-no-second-pin/after-4-card-that-sends-outside-1280.png)

Three more pictures of the new version alone: an answer that was not sent and is kept, the same card opened again with that answer still in its field, and the sheet that makes a card.

![New version: An answer that was not sent is kept. Phone](shots/everyday-cards-need-no-second-pin/after-6-answer-kept-390.png)

![New version: An answer that was not sent is kept. Computer](shots/everyday-cards-need-no-second-pin/after-6-answer-kept-1280.png)

![New version: The card opened again, the answer still there. Phone](shots/everyday-cards-need-no-second-pin/after-7-opened-again-390.png)

![New version: The card opened again, the answer still there. Computer](shots/everyday-cards-need-no-second-pin/after-7-opened-again-1280.png)

![New version: The sheet that makes a card. Phone](shots/everyday-cards-need-no-second-pin/after-8-make-a-card-390.png)

![New version: The sheet that makes a card. Computer](shots/everyday-cards-need-no-second-pin/after-8-make-a-card-1280.png)

### 7. Multi-machine posture

Both sign-ins count only on the machine that gave them. When the board is opened on another machine the page asks once there.

### 8. Rollback cost

Reverting the commit brings back the PIN at every card. No record changes its form.

### Conclusion

One sign-in is enough for the everyday, and the PIN is kept for what leaves the house. After the installation two everyday cards are answered one after the other on the real page, with one PIN in all. The way through the phone app is tried on a phone together with the next app version.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored: both sign-ins live in memory and end by themselves.

### Evidence pointers

tests/unit/everyday-cards.test.ts, tests/unit/console-everyday-cards.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-board-alive.test.ts, tests/e2e/mobile-console-ticket-lifecycle.test.ts. After the installation two everyday cards are answered one after the other on the real page, with one PIN in all. The way through the phone app is tried on a phone together with the next app version.

### Seen before

- **Tried by hand before the tests:** the real page and the real card routes in a browser at 390 and 1280 pixels, before and after: first card, second card, a card that sends something outside, 16 minutes later, a page opened with the phone's ticket, and a card opened by its link with a saved sign-in. The app's own part was made up in this trial.
- **Limit:** it helps only at everyday cards that wait for the owner. Other pages of the dashboard still ask for the PIN; they are not part of this change.
- **Limit:** the proof from the phone follows the unlock of the app. The app may use an unlock that is up to 5 minutes old, and the phone passcode counts like Face ID, so the last everyday tap can come about 20 minutes after the unlock.
- **Limit:** a phone that kept an older sign-in gets the proof only with an app version that answers the page's question. Until then the PIN is asked once in 15 minutes there, as on a computer.
- **Limit:** where the short-lived dashboard sign-in is switched on and the phone kept an older one, the PIN is asked, because the new proof belongs to another sign-in.
- **Limit:** after a reload of the page the PIN is asked once more, because the sign-in lives only in the page's memory.
- **Limit:** the agent can read the dashboard PIN on its own machine. That was so before and is so now; this change makes it neither better nor worse.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named six points; all are answered here.

- **The agent can read the PIN.** True before and after this change: the PIN is kept on the agent's own machine. The change hands out no new way to it and takes no weaker proof than the PIN itself for anything that leaves the agent. The part for the phone goes the other way: its proof comes from a key that only the phone holds. A passkey for the browser is a piece of its own and is planned.
- **The card says of itself that it stays inside.** The same word already decides today whether a card needs an approval at all, and which warning the owner sees. The list here is stricter: a missing word counts as outside, a sensitive act keeps the PIN whatever the word says, and a change across the border keeps it too. The owner sees "Nothing is sent outside your team and nothing is spent" before each tap and can say no.
- **A fixed list instead of a judgment.** The question is which proof opens the owner's authority. A judgment that can be talked into "harmless" must not decide that. The cost of the strict side is one PIN.
- **The PIN remains in some places.** This change takes it away where the owner had just signed in. What stays was left out on purpose: sending outside, money, removing, and acts a card names as sensitive (credentials, trust, pairing).
- **The phone way was tried with a made-up app part.** The server and the page were tried as they are; the first opening uses what the installed app already sends. The paper says so and claims no trial on a real phone. That trial is written down with its owner and its day in the list of checks after the installation.
- **Nothing is put off without a record.** The trial on a phone is on that list for the day the next app version is installed. The other pages of the dashboard are a change of their own with its own number and day.

### Second-pass review

**Reviewer:** Ladder Operations, not the author; second reader Identity and Security Levels

**Verdict:** CODE PASS on 26 December 2026 by both, head 0bff7a48ca09a0ce3f013f5a7a941b544f8f4b0c (73173c00 and 045f22cf, carried by 69d87d1b; red accepted 0d74204c, 43 of 43)

- The proof counts on the work board only and is checked against phone, sign-in, PIN version and clock at every use; the tap is judged from the stored card and written in the same step.
- Two repairs came out of the reading: typed words stay when the PIN sheet is closed, and Cancel also holds while an old sign-in is being renewed.
- An inside card that names no act counts as everyday; only named sensitive acts keep the PIN.
- **Pictures reviewed (c1-onepin):** before-1-what-it-covers-390.png, before-1-what-it-covers-1280.png, before-2-first-card-pin-390.png, before-2-first-card-pin-1280.png, before-3-second-card-390.png, before-3-second-card-1280.png, before-4-card-that-sends-outside-390.png, before-4-card-that-sends-outside-1280.png, after-1-what-it-covers-390.png, after-1-what-it-covers-1280.png, after-2-first-card-pin-390.png, after-2-first-card-pin-1280.png, after-3-second-card-390.png, after-3-second-card-1280.png, after-4-card-that-sends-outside-390.png, after-4-card-that-sends-outside-1280.png, after-6-answer-kept-390.png, after-6-answer-kept-1280.png, after-7-opened-again-390.png, after-7-opened-again-1280.png, after-8-make-a-card-390.png, after-8-make-a-card-1280.png: opened by Ladder Operations and in part by One Decision Card, on 26 December 2026. The last one was taken again after its field was made lower; both buttons stand on the first screen.

Tier 1. Runtime file: src/server/everydayCards.ts (new), src/server/workBoardRoutes.ts, src/server/PhoneDesktopSessionStore.ts, src/server/mobileConsoleTicket.ts, src/server/AgentServer.ts, src/server/routes.ts, dashboard/console/owner-send.js (new), dashboard/console/work.js, dashboard/console/make-card.js, dashboard/console/ui.js, dashboard/console/ticket-model.js, dashboard/console/console.js, docs/design/screens.json. Test file: tests/unit/everyday-cards.test.ts, tests/unit/console-everyday-cards.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-board-alive.test.ts, tests/e2e/mobile-console-ticket-lifecycle.test.ts.

- **Harm removed.** The dashboard asks for the PIN at every tap on a work card, also when the owner typed it a minute ago or has just opened the page with Face ID in the phone app. In the code of 26 December 2026 the routes of the work board do not look at the 15-minute sign-in that the dashboard itself hands out.
- **Smallest change.** One list on the server says which card counts as everyday; the page sends the sign-in it already holds and asks only when the server says that something is missing.
- **Left out on purpose.** Approving several cards at once, the board's settings, removing the text of a card, "do not ask me again", every other page of the dashboard, a passkey in the browser, and any change of how long a sign-in lasts.
- **Over-block and under-block.** Over-block and under-block: which card counts as everyday.
- **Failure.** If the sign-in is missing, unreadable, too old or not known, the page asks for the PIN. If the app gives no answer, the page asks for the PIN. Nothing is ever written as the owner without one of the proofs.
- **Does the server wait?** No wait is added. On a tap inside the phone app the page waits at most one minute for the app, then it asks for the PIN.
- **Layer and authority.** Agent proposes, operator approves: the owner's tap stays, and the sheet with what it covers stays before it. Only the second typing of the PIN goes. The agent's own key alone never counts as the owner. A card marked as sending something outside or costing money keeps the PIN, and so does one that names a sensitive act, such as credentials, trust or pairing. An inside card that names no act counts as everyday on the board; answering it gives no right to spend, to hand out a secret or to send something outside. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Both sign-ins count only on the machine that gave them. When the board is opened on another machine the page asks once there.
- **External surfaces.** The work board of the dashboard and "Make a card"; one more sentence in the PIN sheet.
- **Rollback.** Reverting the commit brings back the PIN at every card. No record changes its form.
- LIVE: on with the installation

### Seen before

- **Tried by hand before the tests:** the real page and the real card routes in a browser at 390 and 1280 pixels, before and after: first card, second card, a card that sends something outside, 16 minutes later, a page opened with the phone's ticket, and a card opened by its link with a saved sign-in. The app's own part was made up in this trial.
- **Limit:** it helps only at everyday cards that wait for the owner. Other pages of the dashboard still ask for the PIN; they are not part of this change.
- **Limit:** the proof from the phone follows the unlock of the app. The app may use an unlock that is up to 5 minutes old, and the phone passcode counts like Face ID, so the last everyday tap can come about 20 minutes after the unlock.
- **Limit:** a phone that kept an older sign-in gets the proof only with an app version that answers the page's question. Until then the PIN is asked once in 15 minutes there, as on a computer.
- **Limit:** where the short-lived dashboard sign-in is switched on and the phone kept an older one, the PIN is asked, because the new proof belongs to another sign-in.
- **Limit:** after a reload of the page the PIN is asked once more, because the sign-in lives only in the page's memory.
- **Limit:** the agent can read the dashboard PIN on its own machine. That was so before and is so now; this change makes it neither better nor worse.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named six points; all are answered here.

- **The agent can read the PIN.** True before and after this change: the PIN is kept on the agent's own machine. The change hands out no new way to it and takes no weaker proof than the PIN itself for anything that leaves the agent. The part for the phone goes the other way: its proof comes from a key that only the phone holds. A passkey for the browser is a piece of its own and is planned.
- **The card says of itself that it stays inside.** The same word already decides today whether a card needs an approval at all, and which warning the owner sees. The list here is stricter: a missing word counts as outside, a sensitive act keeps the PIN whatever the word says, and a change across the border keeps it too. The owner sees "Nothing is sent outside your team and nothing is spent" before each tap and can say no.
- **A fixed list instead of a judgment.** The question is which proof opens the owner's authority. A judgment that can be talked into "harmless" must not decide that. The cost of the strict side is one PIN.
- **The PIN remains in some places.** This change takes it away where the owner had just signed in. What stays was left out on purpose: sending outside, money, removing, and acts a card names as sensitive (credentials, trust, pairing).
- **The phone way was tried with a made-up app part.** The server and the page were tried as they are; the first opening uses what the installed app already sends. The paper says so and claims no trial on a real phone. That trial is written down with its owner and its day in the list of checks after the installation.
- **Nothing is put off without a record.** The trial on a phone is on that list for the day the next app version is installed. The other pages of the dashboard are a change of their own with its own number and day.

### Framework generality

The owner had just signed in and was still asked for the PIN at every card. The sign-in now counts for everyday cards; everything else asks as before.

## Member: One refused read no longer ends the sign-in of every open page

- **Harm:** the maturation page shares its sign-in with the console. It took every refusal of the server for the end of that sign-in and removed it, so one refused read locked every open dashboard page, and the page did not say why. A late answer to an earlier sign-in did the same to the new one. Each unlock also started one more refresh that nothing stopped. Reproduced on 26 December 2026 with the real page code; how often it happened to somebody was not counted.
- **Smallest change:** the page uses the same rule as the console for which answer ends a sign-in, and remembers which sign-in a read belongs to. The rule moves to one shared place; the console loses its own copy.
- **Left out on purpose:** the old dashboard page, which has a sign-in rule of its own; and the line for a refused read, which stays as it is today.

### Summary of the change

signInRefused in the shared dashboard file says whether an answer ends a sign-in: a 401, or a 403 with "Invalid auth token". The console and the maturation page both use it. The maturation page counts its sign-ins and drops answers to an earlier one. It removes the shared key only if the stored key and the stored mark are still its own. Tier 1.

### Decision-point inventory

One: which refusal ends the shared sign-in from this page. Before, every 401 and 403 did; now only the two answers with which the server says that it does not know the sign-in.

### 1. Over-block

None found. A sign-in that is no longer valid is still locked at the first read that needs it.

### 2. Under-block

A server that refused an invalid sign-in with a new, unknown reason and a 403 would leave the page open with an unreadable board. The server itself still gives nothing out.

### 3. Level-of-abstraction fit

Simplest sound route: the one function through which this page reads, with the rule in the file both pages already share.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.

### 4. Signal and authority

The server alone decides whether a sign-in is valid. The page only follows its answer. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

When the sign-in ends here, the console locks through the same stored mark as before and keeps its waiting messages. When it was renewed elsewhere, only this page locks. This change is joined on the one for everyday work cards: one import line in the console, everything else is as it was tested, and the earlier runs stand.

### 6. External surfaces

The unlock page of the maturation page gets one sentence. A refused read is treated as other failed reads are today: a list that is there stays, and without one the page says "Can't tell". No route and no setting changes.

### 6b. Operator-surface quality

After one refused read the person stays on the page. With nothing read yet it says so; a list that is already there stays as last read, without a word about the refused read, as with every other failed read today. After an ended sign-in the unlock page says why it is there. No raw values or ids are added; the number in the line for a refused read is there today. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Somebody who looks at the maturation page keeps the whole dashboard open when one read is refused.

1. Clear visual hierarchy: on the unlock page the PIN box first, the button below it, the reason under both.
2. One obvious next action: Unlock.
3. Calm spacing and type: the same card and the same style as before.
4. No internal ids or raw formatting: plain sentences.
5. Polish matched across surfaces: phone and computer show the same, and the sentence is the one of the console.

The pictures show both versions with made-up data in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone. The two situations have the same pictures before the change on purpose: the old page showed the same lock screen in both. The refused read is the first one of the page, with nothing read yet.

One read was refused. Phone

- Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-390.png

![Before: One read was refused. Phone](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-390.png)

- After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-390.png

![After: One read was refused. Phone](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-390.png)

One read was refused. Computer

- Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-1280.png

![Before: One read was refused. Computer](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-one-read-refused-1280.png)

- After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-1280.png

![After: One read was refused. Computer](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-one-read-refused-1280.png)

The sign-in ended. Phone

- Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-390.png

![Before: The sign-in ended. Phone](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-390.png)

- After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-390.png

![After: The sign-in ended. Phone](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-390.png)

The sign-in ended. Computer

- Before: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-1280.png

![Before: The sign-in ended. Computer](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/before-sign-in-ended-1280.png)

- After: upgrades/side-effects/shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-1280.png

![After: The sign-in ended. Computer](shots/one-refused-read-ends-no-sign-in-on-the-maturation-page/after-sign-in-ended-1280.png)

### 7. Multi-machine posture

The sign-in belongs to one browser and one machine, as before.

### 8. Rollback cost

Revert the commit. Nothing stored changes its form.

### Conclusion

One refused read on the maturation page no longer locks the whole dashboard. Tried on 26 December 2026 with the real page code and invented answers: six situations were wrong on the old page and right on the new one. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One refresh a minute, stopped when the page locks. Before, each unlock added one.

### Evidence pointers

tests/unit/maturation-page-sign-in.test.ts. Tried on 26 December 2026 with the real page code and invented answers: six situations were wrong on the old page and right on the new one. No time was measured.

### Seen before

- **Searched:** every place in the dashboard that removes the shared sign-in, the reasons the server gives with a refusal, the tests of the maturation page, what has landed on these files, and open changes.
- **Found:** the console got the right rule in the change before this one. The maturation page still had the old one, and no test opened the page itself.
- **Differs:** the board on this page is the console's own and already shows a failed read in words. Only the page around it was wrong.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Does the page ask for ever while it is refused?** Once a minute and only while the page is visible, as before. It is a page a person has open, and the next read is how it recovers. New is that there is only one such timer: before, each unlock added one that nothing stopped.
- **Is an old list shown without a word?** Yes, when a later read is refused, and the record says so in three places. It is what the page does today with every other failed read. Saying it there is a change to the shared board, which the console uses too, and is not part of this one.
- **Was it seen on a live dashboard?** No, and the record says so beside the pictures: the real page in Chrome with invented answers. The new cases open the page itself. The first look at a live page follows after the installation.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change and read the code. Identity and Security Levels read the sign-in part, asked for one correction in the first version and passed the second. One Decision Card read the words a person sees and looked at the pictures.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. One shared function says which answer ends a sign-in, and the console and this page both use it. The console's rule is unchanged; its own copy is gone.
2. An answer to an earlier sign-in is dropped, and this is checked again after its text has been read.
3. The shared sign-in is removed only when the stored key and the stored mark are both still this page's own. Otherwise only this page locks.
4. The page notes key and mark before its first question to the server. The first version noted the mark after it, and could have taken over a newer sign-in made meanwhile. Corrected, with a case for it.
5. One refresh runs, however often the page is unlocked, and it stops when the page locks.
6. A list that was already read stays when a later read is refused, and the page does not say so. This is how every other failed read is treated today; not changed here.

**Pictures reviewed (Ladder Operations):** before and after of one refused read and of an ended sign-in, each at 390 and 1280. All eight were opened by the reviewer; they match their captions: `after-one-read-refused-1280.png`, `after-one-read-refused-390.png`, `after-sign-in-ended-1280.png`, `after-sign-in-ended-390.png`, `before-one-read-refused-1280.png`, `before-one-read-refused-390.png`, `before-sign-in-ended-1280.png`, `before-sign-in-ended-390.png`. Before, both situations show the same lock screen without a word. After one refused read the page stays and says that it can't tell. After an ended sign-in the lock screen says what happened. Nothing is cut off or wider than the screen. The number in the line for a refused read says little to a person; the line is not new and stays for now.

Tier 1. Runtime file: dashboard/maturation/app.js, dashboard/console/ui.js, dashboard/console/console.js. Test file: tests/unit/maturation-page-sign-in.test.ts.

- **Harm removed.** The maturation page shares its sign-in with the console. It took every refusal of the server for the end of that sign-in and removed it, so one refused read locked every open dashboard page, and the page did not say why. A late answer to an earlier sign-in did the same to the new one. Each unlock also started one more refresh that nothing stopped. Reproduced on 26 December 2026 with the real page code; how often it happened to somebody was not counted.
- **Smallest change.** The page uses the same rule as the console for which answer ends a sign-in, and remembers which sign-in a read belongs to. The rule moves to one shared place; the console loses its own copy.
- **Left out on purpose.** The old dashboard page, which has a sign-in rule of its own; and the line for a refused read, which stays as it is today.
- **Over-block and under-block.** A sign-in made in another page while this one is still checking its own is not taken over; this page then asks for the PIN.
- **Failure.** If the browser cannot use its storage, this page still locks. If the reason of a refusal cannot be read, it counts as a refusal of that one read, and the sign-in stays.
- **Does the server wait?** No. The page reads the reason from an answer it already has.
- **Layer and authority.** The server alone decides whether a sign-in is valid. The page only follows its answer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The sign-in belongs to one browser and one machine, as before.
- **External surfaces.** The unlock page of the maturation page gets one sentence. A refused read is treated as other failed reads are today: a list that is there stays, and without one the page says "Can't tell". No route and no setting changes.
- **Rollback.** Revert the commit. Nothing stored changes its form.
- LIVE: on with the installation

### Seen before

- **Searched:** every place in the dashboard that removes the shared sign-in, the reasons the server gives with a refusal, the tests of the maturation page, what has landed on these files, and open changes.
- **Found:** the console got the right rule in the change before this one. The maturation page still had the old one, and no test opened the page itself.
- **Differs:** the board on this page is the console's own and already shows a failed read in words. Only the page around it was wrong.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Does the page ask for ever while it is refused?** Once a minute and only while the page is visible, as before. It is a page a person has open, and the next read is how it recovers. New is that there is only one such timer: before, each unlock added one that nothing stopped.
- **Is an old list shown without a word?** Yes, when a later read is refused, and the record says so in three places. It is what the page does today with every other failed read. Saying it there is a change to the shared board, which the console uses too, and is not part of this one.
- **Was it seen on a live dashboard?** No, and the record says so beside the pictures: the real page in Chrome with invented answers. The new cases open the page itself. The first look at a live page follows after the installation.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the dashboard is the same for each.
