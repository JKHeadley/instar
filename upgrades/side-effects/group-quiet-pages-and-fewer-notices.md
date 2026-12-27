# Side-Effects Review — Group: pages left stay quiet, no notice for answered questions, and a start test with its own programs

**Version / slug:** `group-quiet-pages-and-fewer-notices`

**Change class:** correction — corrects: observed: on 27 December 2026 a full test run was red with no failed case, because a dashboard page drew itself again after it was gone (“document is not defined”); in December 2026 people got the notice that an answer was held by the outgoing message check, mostly after they had been answered; on 27 December 2026 the complete run at GitHub after #5451 went red, because one test looked for an installed Claude program and that machine has none — surface: ten pages of the dashboard after an answer was given and the notice about unanswered messages in Telegram and one test file, tests/e2e/detached-server-runtime-alive.test.ts

1. **Harm, one per member:** (1) After an answer, a page reads its lists again about a second later, also when it was left in the meantime. On 27 December 2026 this made a whole test run red although every case had passed. (2) The outgoing message check sometimes sends an answer back to the agent to be written better. Each time, a question that was already answered was opened again, and the person got a notice that an answer was held. In most cases the answer was there already. (3) Since #5451 the complete run at GitHub is red on main: one test starts the real start command, and that stops with “Claude CLI not found” on a machine without a Claude program. A real new fault would be easy to miss.
2. **Smallest change:** (1) Before a page draws itself again after an answer, it asks whether it is still shown: the same line in ten pages. LIVE: on with the installation. (2) A held text no longer opens a question that was answered. If a question is truly unanswered, one ordinary reminder comes, at the earliest thirty minutes after the message arrived. LIVE: on with the installation. (3) The made-up settings of the test name two programs that are certainly there: the running Node as the Claude program, and the small recorder of the test as tmux. LIVE: it only concerns the tests.
3. **Left out:** (1) Timers are not ended when a page is left. The development, ideas and accounts pages already ask before they draw. (2) The check itself and what it stops, the way the agent hears why its text was held, and every other notice about a silent conversation. (3) No check is removed or loosened, and the start command stays as it is. That it stops without a Claude program is right.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A dashboard page that was left does not read its lists again | group-quiet-pages-and-fewer-notices.md | upgrades/side-effects/quiet-pages-and-fewer-notices.eli16.md |
| An answered question stays answered when a later text is held back | group-quiet-pages-and-fewer-notices.md | upgrades/side-effects/quiet-pages-and-fewer-notices.eli16.md |
| The test of the start command no longer needs an installed Claude program | group-quiet-pages-and-fewer-notices.md | upgrades/side-effects/quiet-pages-and-fewer-notices.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a dashboard page that was left from reading its lists again, one ends the notice about a held answer for questions that were answered, and one lets a test of the start command run on a machine without a Claude program, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the first change a revert does. For the held answer a revert does. For the start test a revert does.

## Side-effects questions

1. **Over-block:** An agent that only wrote “got it” counts as having answered, also when its next text is held.
2. **Under-block:** A redraw that began before the person left still finishes its reads, on a page nobody sees. If a held text is never sent again after a real answer, no notice comes. If the start command one day tried out the named program, this test would fail and say so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No approval and no permission is touched by the first change. The check of outgoing messages decides as before, and nothing lets a held text through. The start test decides nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The ten pages keep their own ways of reading and drawing; the added line only asks the browser whether the page is still there. The agent still learns at once that its text was held, and a question without any answer is still followed up. The start command reads the settings as before; only the made-up settings of the test changed.
6. **External surfaces:** The notice about a held answer is gone for answered questions; without an answer after thirty minutes one reminder comes.
7. **Multi-machine posture:** The line runs in the browser that shows the page. Each machine watches its own conversations, as before. A test runs on one machine.
8. **Rollback cost:** revert the commit, or one member's files. The pages read their lists once more after they were left again; nothing is stored. The stored records keep their form; both versions can read them. The test needs an installed Claude program again.

## Framework generality

The pages speak with the server and are the same for claude-code, codex-cli, gemini-cli or another framework. The store of open questions does not know which program answers. The test names claude-code because the settings of a new agent do the same; the searches for codex-cli and gemini-cli are not touched.

## Self-action

unbounded-self-action: no timer or job is added; the watcher that already runs may give one reminder for one unanswered message.

## Tests

- The page that was left: joined with main, all 1750 cases of 79 test files pass, none skipped. Without the change exactly the one planned case fails.
- The held answer: joined with main, all 3851 cases of the 147 named files pass, none skipped; three empty placeholders of main hold no test. Without the change exactly the eight planned cases fail.
- The start test: on a Linux server without a Claude program its only case fails without the change and passes with it.

## 6b. Operator-surface quality

No page looks different because of the first change. Agent proposes, operator approves: the page with the waiting requests keeps its buttons, its words and its approval step. No page changes with the held answer. No page changes with the start test.

## 6c. Delight the user

What was wrong or incomplete is right.

- Screenshots: no visible change — the only difference on a page is a redraw that no longer happens after the page was left.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing watcher may give one reminder for a message without an answer, at the earliest thirty minutes after it. No new timer, no loop and no retry. The short timer after an answer exists already; it now does nothing when the page is gone. The existing watcher gives at most one reminder for a held answer. The start test starts one short program and ends it, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Three pages already asked before they drew again, and ten did not. The rule that opened answered questions again could not tell a short “got it” from a full answer. The test is new since #5451, and all machines of ours that ran it have a Claude program.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the page that was left; one run for the held answer; one run for the start test), every run completed; every point is answered in the member's record: two possible points for the page that was left, both answered in the record, three possible points for the held answer, all answered in the record, no possible point for the start test.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A page that was left does not draw itself again

### Three questions

1. **Harm removed, and how often:** one full test run was red on 27 December 2026 although every test case passed, and the change in it had no part in that. For a person it costs a few needless reads: the page they left asks the agent for its lists once more.
2. **Smallest change:** before a page draws itself again after an answer, it asks whether it is still shown. The same line in ten pages, and one test case.
3. **Left out on purpose:** timers are not ended when a page is left; that would need a list of timers in every page. The development page and the ideas page already ask before they draw. The accounts page does too.

### What is known and what is inferred

- Known: the error comes from `mandates.js`; the shipped page code gives exactly these words when the page is taken away before the timer ends.
- Known: a page that was left never drew over the next page, because each page change builds a new page area.
- Not measured: at which moment of that run the timer ended. It must have been between two cases or after the last one.

### What changes

- `dashboard/console/agents.js`, `allowed.js`, `learned.js`, `machines.js`, `mandates.js`, `messages.js`, `promises.js`, `schedule.js`, `secrets.js`, `work.js`: the page's own refresh draws only while the page is shown.
- `tests/unit/console-everyday-pages.test.ts`: one new case. While the page is shown the late timer draws it again; after it was left nothing is read.

### 1. Over-block

None found: a page that is shown is always part of the document, so it still draws itself again after every answer.

### 2. Under-block

A redraw that began before the person left still finishes its reads. It draws into a page area nobody sees. In a test that takes the page away in just that moment the same error could still come; that gap is as short as the reads.

### 3. Level-of-abstraction fit

In the refresh of each page, which all its buttons already use.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None. Whether a page is part of the document is a plain fact.

### 5. Interactions

The regular refresh every 30 seconds goes another way and is unchanged.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Ten pages of the dashboard. A person who stays on the page sees the same as before: the answer, and a moment later the fresh list. Nothing on the screen is new, moved or worded differently.

### Agent proposes, operator approves

Unchanged. The page of mandates shows the same requests with the same words from the server, and the owner alone answers them. This change touches only the redraw after the answer: it neither sends, changes nor repeats an answer.

### 6c. Delight the user

It neither adds nor takes away anything a person sees; the dashboard only stops working for a page that was already left.

- Screenshots: no visible change — the only difference is a redraw that no longer happens on a page that is not on the screen any more.

### Self-action
none. One redraw less, no new timer and no repeat.

### Simplest robust route
simplestRobustRoute: Required outcome: after an answer the shown page is fresh, and a page that was left does nothing more. Changing only the test is out: the page itself would go on working after it was left. Ending timers at each page change is out: more code for the same result. Failure prevented: a red run without a failed case. Guard: one test case that fails without the change.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the page runs in one browser.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every page of the dashboard for a redraw behind a timer, and their tests
- **Found:** the accounts, development and ideas pages already ask whether they are still shown
- **Differs:** ten pages did not ask; they now do it the same way.

### Constitution check

One run of the constitution check on this text, 27 December 2026, 10:41, completed, two possible violations named. (1) Verify the State, Not Its Symbol: the new case counts reads, not the drawn page. Kept: the reads are the first thing a redraw does, and "no read after leaving" is the state this change is about; that a page which stays is drawn again is also seen in the trial of the shipped code. (2) Bug-Fix Evidence Bar: the case does not reproduce the original error. The original error was reproduced apart from the test: the shipped page code, with the page taken away before the timer ends, gives "document is not defined"; the repaired code does not.

### Second-pass review

**Reviewer:** No Security Stalls (non-author), verdict PASS on the code, by reading. 2026-12-27. Checked: nobody uses what refresh returns; a shown page is always part of the document in both frames, desktop and phone; the repair covers the red run's error. Limit named by the reader: a redraw that has already begun and waits for its answers can still finish on a page that is gone.

## Member: No notice about a held answer when you were already answered

- **Harm:** the outgoing message check sometimes sends an answer back to the agent to be written better. Each time, a question that was already answered was opened again, and soon the person got the notice “An answer in this conversation was held by the outgoing message check and has not been delivered.” In most cases the answer was there already. The notice made people look for something that was not missing.
- **Smallest change:** a stopped answer no longer opens a question that was answered. If the question is truly unanswered, one ordinary reminder comes, at the earliest thirty minutes after the message arrived.
- **Left out on purpose:** the check itself and what it stops, the way the agent is told why its answer was stopped, every other notice about a silent conversation, and an incident that somebody has released by hand.

### Summary of the change

recordRejectedReply returns without a change when the newest question is answered or released. For an open one it sets the time to thirty minutes after arrival, or later if a longer time is set. rejectedNoticeDue in NeverSilentWatcher decides whether the notice may go. renderNotice uses the ordinary words.

### Decision-point inventory

One: whether the notice about a stopped answer may go. It needs an open question whose answer was stopped, its text still there, no earlier notice about it and thirty minutes since it arrived. The first question that meets this counts for all open ones. Records that an earlier version opened again have lost their text, and so they stay silent.

### 1. Over-block

A person whose agent only wrote “got it” is not told that the text after it was stopped.

### 2. Under-block

An agent that needs more than thirty minutes for the better version still causes one reminder. That reminder is true.

### 3. Level-of-abstraction fit

Simplest sound route: the store that knows which question is open, and the watcher that sends the notices.

### Framework generality

the same on all frameworks. The store of open questions does not know which program answers.

### 4. Signal and authority

None is added. The check of outgoing messages decides as before, and nothing here lets a stopped text through. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Whether the notice goes is decided by code: answered or not, and the time since the message.

### 5. Interactions

The internal class outbound-review stays, so that a stopped answer is not taken for a broken session: no text is sent again and no account is changed because of it. A newer message is judged for itself.

### 6. External surfaces

The text and the time of one notice in Telegram. No route, setting or stored field is added.

### 7. Multi-machine posture

Each machine watches its own conversations, as before. The records stay on that machine.

### 8. Rollback cost

Revert the commit and install. The stored records keep their form; both versions can read them.

### Conclusion

A person hears about a missing answer, and not about the work on an answer. Nothing was measured for this record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing watcher looks at its fixed rhythm. One notice for all open questions; a second refusal does not move the time.

### Evidence pointers

tests/unit/neverSilent-rejected-reply.test.ts, tests/integration/never-silent-rejected-reply.test.ts and tests/e2e/never-silent-alive.test.ts. Nothing was measured for this record.

### Seen before

- **Searched:** the store of open questions, the program that watches them, the texts of its notices, and every place that reports a stopped answer.
- **Found:** change 4217 of 3 December 2026 opened answered questions again on purpose, so that a short “got it” could not hide a stopped answer. It cannot tell a “got it” from a full answer, so it did the same after full answers.
- **Differs:** the rest of change 4217 stays. The agent still gets the reason in the same moment, and a question without any answer is still followed up.

### Constitution check

One completed run of the constitution check, 113 standards, three possible points, all answered here. None changed the code.

- **Is a "got it" enough to count as an answer?** For this notice, yes, and the gap is written down in this record. A program cannot tell a short confirmation from a full answer without judging the text. The state before did not judge it either: it opened every answered question again, and mostly told people that something was missing when nothing was. The agent itself still learns at once that its text was stopped, and it is the one that has to send the better version.
- **Why thirty minutes?** The number is a choice and not an outside limit. It gives the agent time to write the text again. The delay concerns only the notice about a stopped answer. If the person writes again, the new message is judged for itself at the ordinary time, and a longer time set by the operator stays longer.
- **Should another machine know the open question?** This change does not alter that. The records stay on the machine that keeps the conversation, as before.

### Second-pass review

**Reviewer:** Echo Bugs and Ladder Operations. Neither built the change.

**Verdict:** PASS on the code from both, on 27 December 2026.

1. A line that only says "still working" no longer counts as the answer, so the notice can still come.
2. The first stopped answer that is due brings one sentence. It counts all open ones, and no second one follows for the same ones.
3. A later message that was not stopped goes its ordinary way.
4. The three points of the constitution check are answered above. The reviewers agree with them, the short "got it" included.
5. The change must not be combined with another change of the same watcher in one group. None is open on this base.

Nothing on a screen changes, so there are no pictures.

Tier 1. Runtime file: src/monitoring/neverSilent/NeverSilentPolicy.ts, NeverSilentStore.ts and NeverSilentWatcher.ts. Test file: tests/unit/neverSilent-rejected-reply.test.ts, tests/integration/never-silent-rejected-reply.test.ts and tests/e2e/never-silent-alive.test.ts.

- **Harm removed.** The outgoing message check sometimes sends an answer back to the agent to be written better. Each time, a question that was already answered was opened again, and soon the person got the notice “An answer in this conversation was held by the outgoing message check and has not been delivered.” In most cases the answer was there already. The notice made people look for something that was not missing.
- **Smallest change.** A stopped answer no longer opens a question that was answered. If the question is truly unanswered, one ordinary reminder comes, at the earliest thirty minutes after the message arrived.
- **Left out on purpose.** The check itself and what it stops, the way the agent is told why its answer was stopped, every other notice about a silent conversation, and an incident that somebody has released by hand.
- **Over-block and under-block.** An agent that only wrote “got it” counts as having answered, also when its next text is stopped.
- **Failure.** If a stopped answer is never sent again after a real answer, no notice comes. Without any answer the reminder comes as before.
- **Does the server wait?** No for the agent. A person without any answer hears of a stopped one after thirty minutes and not earlier.
- **Layer and authority.** None is added. The check of outgoing messages decides as before, and nothing here lets a stopped text through. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own conversations, as before. The records stay on that machine.
- **External surfaces.** The text and the time of one notice in Telegram. No route, setting or stored field is added.
- **Rollback.** Revert the commit and install. The stored records keep their form; both versions can read them.
- LIVE: on with the installation

### Seen before

- **Searched:** the store of open questions, the program that watches them, the texts of its notices, and every place that reports a stopped answer.
- **Found:** change 4217 of 3 December 2026 opened answered questions again on purpose, so that a short “got it” could not hide a stopped answer. It cannot tell a “got it” from a full answer, so it did the same after full answers.
- **Differs:** the rest of change 4217 stays. The agent still gets the reason in the same moment, and a question without any answer is still followed up.

### Constitution check

One completed run of the constitution check, 113 standards, three possible points, all answered here. None changed the code.

- **Is a "got it" enough to count as an answer?** For this notice, yes, and the gap is written down in this record. A program cannot tell a short confirmation from a full answer without judging the text. The state before did not judge it either: it opened every answered question again, and mostly told people that something was missing when nothing was. The agent itself still learns at once that its text was stopped, and it is the one that has to send the better version.
- **Why thirty minutes?** The number is a choice and not an outside limit. It gives the agent time to write the text again. The delay concerns only the notice about a stopped answer. If the person writes again, the new message is judged for itself at the ordinary time, and a longer time set by the operator stays longer.
- **Should another machine know the open question?** This change does not alter that. The records stay on the machine that keeps the conversation, as before.

### Framework generality

the same on all frameworks. The store of open questions does not know which program answers.

## Member: The test of the detached start brings its own programs

- **Harm:** since #5451 the complete run at GitHub is red on main. One test starts the real start command, and that command stops with "Claude CLI not found" on a machine without a Claude program. As long as main is red for this reason, a real new fault would be easy to miss.
- **Smallest change:** the made-up settings of the test name two programs that are certainly there: the running Node as the Claude program, and the small recorder of the test as tmux.
- **Left out on purpose:** no check is removed or loosened, and the start command itself is not changed. That it stops without a Claude program is right.

### Summary of the change

The settings of one test name the framework, a program that exists for Claude, and the recorder for tmux.

### Decision-point inventory

None. Tests decide nothing in the running program.

### 1. Over-block

None.

### 2. Under-block

The test does not show that a real Claude program is found. It never did; other tests do that.

### 3. Level-of-abstraction fit

Simplest sound route: the made-up settings of the test, the only place that was incomplete.

### Framework generality

The test names claude-code as its framework, because the settings of a new agent do the same. The place that was red is the search for the installed program of claude-code. The searches for codex-cli and gemini-cli are not touched.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

None with other tests; folder and settings belong to this test alone and are removed at the end.

### 6. External surfaces

None.

### 7. Multi-machine posture

A test runs on one machine. Nothing is shared.

### 8. Rollback cost

Revert the commit.

### Conclusion

The test no longer depends on what is installed on the machine that runs it, and it checks the same two things. The red run at GitHub on 27 December 2026 names this one test, with "Claude CLI not found".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing grows.

### Evidence pointers

tests/e2e/detached-server-runtime-alive.test.ts. The red run at GitHub on 27 December 2026 names this one test, with "Claude CLI not found".

### Seen before

- **Searched:** the log of the red run, the place that reads the settings, and the open changes.
- **Found:** one failed test file in that part of the run. The settings may name the programs, and the start command then uses them.
- **Not a repeat:** the test is new since #5451 of the same day; main has no repair of it.
- **Honest limit:** the test passed on our own machines, because they all have a Claude program. So only a machine without one can show the difference.

### Constitution check

One completed run on 27 December 2026 at 10:50 Pacific, 113 standards, no possible point.

### Second-pass review

**Reviewer:** Ladder Operations, a session that wrote neither the test nor this record, read the change on 27 December 2026.

**Verdict:** PASS

1. Only the made-up settings of one test change, no program file.
2. The test must be red on a machine without a Claude program, with "Claude CLI not found", and green there with the new settings. Both runs took place on a Linux server without a Claude program, because our own Macs have one and cannot show the difference. The reader accepted this pair.

Tier 1. Runtime file: none; only tests/e2e/detached-server-runtime-alive.test.ts. Test file: tests/e2e/detached-server-runtime-alive.test.ts.

- **Harm removed.** Since #5451 the complete run at GitHub is red on main. One test starts the real start command, and that command stops with "Claude CLI not found" on a machine without a Claude program. As long as main is red for this reason, a real new fault would be easy to miss.
- **Smallest change.** The made-up settings of the test name two programs that are certainly there: the running Node as the Claude program, and the small recorder of the test as tmux.
- **Left out on purpose.** No check is removed or loosened, and the start command itself is not changed. That it stops without a Claude program is right.
- **Over-block and under-block.** Over-block and under-block: none, nothing in the program changes.
- **Failure.** If the start command one day tried out the named program, this test would fail and say so.
- **Does the server wait?** No. Nothing in the server changes.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A test runs on one machine. Nothing is shared.
- **External surfaces.** None.
- **Rollback.** Revert the commit.
- LIVE: on with the installation; it only concerns the tests.

### Seen before

- **Searched:** the log of the red run, the place that reads the settings, and the open changes.
- **Found:** one failed test file in that part of the run. The settings may name the programs, and the start command then uses them.
- **Not a repeat:** the test is new since #5451 of the same day; main has no repair of it.
- **Honest limit:** the test passed on our own machines, because they all have a Claude program. So only a machine without one can show the difference.

### Constitution check

One completed run on 27 December 2026 at 10:50 Pacific, 113 standards, no possible point.

### Framework generality

The test names claude-code as its framework, because the settings of a new agent do the same. The place that was red is the search for the installed program of claude-code. The searches for codex-cli and gemini-cli are not touched.
