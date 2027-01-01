# Side-Effects Review — Group: Windows remote desktop tries again, and a first message to Codex is seen as read

**Version / slug:** `group-a-second-try-and-a-first-message`

**Change class:** correction — corrects: observed: If the Windows desktop helper failed to start once, remote desktop could stay off until the server restarted.; Where the server reads in the transcript of Codex whether a message was taken in, the next message of a conversation could wait up to fifteen minutes behind one that was already answered. It was seen in a trial with invented people. — surface: the start of the Windows desktop helper and the handing over of messages to a Codex conversation

1. **Harm, one per member:** (1) One passing fault at the start cost the person the remote desktop for the whole run of the server. (2) A person who wrote twice right after the start waited for the answer to a third message, although nothing was in the way any more.
2. **Smallest change:** (1) The installer may try up to two more times. Before each new try it asks the helper for a signed status report, and it leaves a running task in place. (2) The first message is tied to its transcript by the existing step before a later message may set the place to read from. After a restart the time of the last typing comes from the record of the message.
3. **Left out:** (1) The first try follows the existing procedure. The server still records any successful exit of the installer as ready, and access to the screen depends on separate live checks as before. (2) A letter of another agent still waits while the session has not read the message before it. A first message that Codex never read keeps its fifteen minutes, and one that is already stuck at the installation is not healed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Windows remote desktop can recover after a failed start | group-a-second-try-and-a-first-message.md | upgrades/side-effects/a-second-try-and-a-first-message.eli16.md |
| The first message of a Codex conversation no longer holds up the next ones | group-a-second-try-and-a-first-message.md | upgrades/side-effects/a-second-try-and-a-first-message.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both end a wait that one unlucky moment at a start used to cause, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the desktop helper no setting is added. For the first message no setting is added.

## Side-effects questions

1. **Over-block:** A first try that takes long can leave no time for another one. A start that Windows accepted can still be reported as failed when its receipt or the saved address is lost and nobody answers. Nothing is refused that was taken before.
2. **Under-block:** When the update of a running helper fails and the old one answers, the result is ready with the old helper, and the reason of the failed update is not kept. If Codex never writes the first message into its transcript, the message stays open until its time is over, as today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. Remote desktop still needs its explicit setup, and the installer cannot grant a look at the screen. No new right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Windows can start the same task at sign-in. A later reply of the helper is still used. The transcript is read from its beginning once when the first message is tied late. A text is never typed over one that still stands in the input line.
6. **External surfaces:** No new page and no new control. Remote desktop on Windows can be there after a short delay instead of staying off; No page, button or message is new. A third message right after the start is answered without a wait.
7. **Multi-machine posture:** It applies on Windows computers that run the agent inside the Linux part of Windows. Each one checks its own helper. The session, its transcript and its terminal are on one computer. A conversation that moved there keeps its existing way.
8. **Rollback cost:** revert the commit, or one member's files. For the desktop helper: revert. The installer then tries once, as before. Nothing is stored. For the first message: revert. Nothing stored has to be repaired.

## Framework generality

The same installer runs whichever program the sessions use. It concerns conversations that run on Codex. Other programs keep their own way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair all ten planned cases of its test file fail. With it all 19131 cases of the 120 named files pass, none skipped.
- Without the change exactly two of the 42 cases in the changed test file fail. With it all 42 pass, and none of the other 264 test files near it failed.

## 6b. Operator-surface quality

The desktop page looks the same. The chat looks the same.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The installer makes three tries at most and starts none later than 45 seconds after the first. It leaves no job behind. No repetition and no store is added.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Windows remote desktop can recover after a failed start: 2026-12-31 #5753 "A Windows computer answers while its desktop helper installs"; 2026-10-31 #2494 "Windows desktop local update handoff"; 2026-10-31 #2483 "Windows desktop boot diagnosis".
  - The first message of a Codex conversation no longer holds up the next ones: 2026-12-25 #5248 "A moved message does not hold up the next ones"; 2026-12-27 #5479 "Group: a Codex session started without a text accepts its first message"; 2026-12-25 #5266 "A message sent around a move is not lost".
- **Differs:** The installer already holds a lock around each try and can ask whether the task runs. This adds the question for an answer and two more tries. The step that ties the first message existed already, and so did the rule for typing beside an unread one. They now run before the reading place is set and after a restart.

## Constitution check

Checked for each change by 1 January 2027 (one check for the desktop helper; one check for the first message), every run completed; every point is answered in the member's record: One completed check for the desktop helper with six possible points: two misread, one true limit named, three answered in the text, One completed check for the first message with two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Windows remote desktop can recover after a failed start

- **Harm:** If the Windows desktop helper failed to start once, remote desktop could stay off until the server restarted.
- **Smallest change:** Give the installer up to two more tries. Ask the helper for a signed status report before trying again. Leave a running task in place on a retry.
- **Left out on purpose:** The first attempt still follows the existing update procedure. The server still records any successful installer exit as ready. Screen access depends on separate live checks.

### Summary of the change

The installer remembers a confirmed start even if later attempts fail. A reply ends recovery. A retry that finds a running task checks once more for a reply and stops.

### Decision-point inventory

A valid reply ends recovery. A retry checks the scheduled task under the installation lock before replacement. A running task ends further attempts. Once an attempt exits successfully, later errors cannot erase that result.

### 1. Over-block

A failed check after a long first attempt can leave no time for a retry. A start that Windows accepted is also reported as failed when its receipt or the saved address is lost and nobody answers afterwards. The same holds for a helper that was already running and hangs in its first update. Desktop access then stays off for this server run, as it did before.

### 2. Under-block

If the UPDATE of a running helper fails but the old one answers, the result is now "ready" with the old helper, where today remote desktop went off. That is the better outcome, but the reason of the failed update is then not kept.

### 3. Level-of-abstraction fit

Simplest sound route: The installer already holds the lock around each attempt and can ask Windows whether the task is running.

### Framework generality

The same installer runs whichever agent framework the server uses.

### 4. Signal and authority

Remote desktop still requires explicit setup. The installer cannot grant permission to view or control the screen. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The installer uses the scheduled task state, the reply to a signed request and elapsed time. No model decides whether to start the helper again.

### 5. Interactions

Windows can start the task at sign-in. A successful installer exit leaves the server able to use a later reply.

### 6. External surfaces

The installer prints ready, screen-locked or started-not-answering on success. The server ignores this output and records ready for setup. The live screen lock report remains separate.

### 7. Multi-machine posture

The change applies on Windows hosts running the agent inside Windows Subsystem for Linux. Each host checks its own helper.

### 8. Rollback cost

Revert the commit. The installer then tries once, as before. Nothing is stored that would have to be undone.

### Conclusion

A temporary failure can clear during startup without another server restart. Without the repair, ten planned cases fail. The installer gives up after a temporary failure and misses the expected sequence ending in a scheduler error after repeated failures. It misses late replies and locked screens. It cannot detect a running task after a lost confirmation, keep a confirmed start pending through later failures or check again on a silent running helper. It also misses the final check after a long first attempt, the time check after a slow reply and the decision to skip replacement after slow preparation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The installer starts no retry at or beyond 45 seconds on its clock, because a retry that began later might be cut off half done by the server. The pauses between tries grow from two to six seconds. It allows at most three attempts and starts no background retry job.

### Evidence pointers

tests/unit/windows-desktop-installer-retry.test.ts. Without the repair, ten planned cases fail. The installer gives up after a temporary failure and misses the expected sequence ending in a scheduler error after repeated failures. It misses late replies and locked screens. It cannot detect a running task after a lost confirmation, keep a confirmed start pending through later failures or check again on a silent running helper. It also misses the final check after a long first attempt, the time check after a slow reply and the decision to skip replacement after slow preparation.

### Seen before

- **Searched:** I compared the server startup call, the Windows task installer and the live status check.
- **Found:** The task already starts at sign-in and the helper can report a locked screen.
- **Difference:** The installer now checks for an answer before another attempt.

### Constitution check

One completed run on 1 January 2027 at 08:07 Pacific, 113 standards, 6 possible points. None changed the code; the text now says more on two of them.

- **Three tries at most (Judgment Within Floors):** text. This is a program that starts another program; no agent or person is refused anything. The time is the real limit: a fourth try would begin after the last moment at which a whole try still fits.
- **No try after 45 seconds (Judgment Within Floors):** text, now with the reason. The server ends the installer after 140 seconds. The longest possible retry needs 90 seconds. A retry that began later could be cut off half done and leave a task in between.
- **A running task ends the tries (Verify the State, Not Its Symbol):** misread. The task state alone ends nothing: the helper is asked once more for a signed answer after it. A running task is not replaced, because that could end a helper that is only slow. It is named as a limit.
- **A failed update with the old helper answering (A Refusal Stays a Refusal):** a true limit, named in the review and in the side effects. The person keeps the remote desktop, where before it went off. The reason of the failed update is not kept.
- **Pauses between tries (No Unbounded Loops):** misread, text made clearer. The pauses are two and then six seconds, and there are three tries at most.
- **The constitution check marked as still to come (No Deferrals):** this section is that check.

### Second-pass review

**Reviewer:** echo-machine-stewardship, a session that did not write the code, on 1 January 2027. It read both versions of the source.

**Verdict:** PASS on the code

1. The first attempt is the old way, unchanged. Only when it fails, or when nobody answers after it, does anything new happen.
2. The first version counted a start that Windows had confirmed as an error when the helper stayed silent, so remote desktop went off before anybody had signed in. Now it counts as started and the server leaves the desktop on.
3. The first version could begin a new try so late that the start of the server waited for it. Now no try begins later than 45 seconds after the first one.
4. The first version could be cut off in the middle of a try. Now a try begins only when there is room for the whole of it.
5. A retry never replaces a helper that is running. It asks Windows under the same lock as before.
6. Known limits: a start that Windows accepted can still be reported as failed when its receipt or the saved address is lost and nobody answers; a helper that hangs in its first update does not count as running. Both end as they did before this change.
7. When the update of a running helper fails and the old helper answers, the result is ready with the old helper, and the reason of the failed update is not kept.
8. Tried on a real Windows computer on 1 January 2027, against the helper that was already running there: the new installer answered "ready", before and after the old installer ran beside it, and the server went on without a break. A failed first try was NOT provoked there; only the tests show the second try.
9. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: scripts/install-windows-desktop-companion.mjs. Test file: tests/unit/windows-desktop-installer-retry.test.ts.

- **Harm removed.** If the Windows desktop helper failed to start once, remote desktop could stay off until the server restarted.
- **Smallest change.** Give the installer up to two more tries. Ask the helper for a signed status report before trying again. Leave a running task in place on a retry.
- **Left out on purpose.** The first attempt still follows the existing update procedure. The server still records any successful installer exit as ready. Screen access depends on separate live checks.
- **Over-block and under-block.** A task that Windows reports as running may still be unable to answer. Recovery leaves it in place.
- **Failure.** Without a confirmed start, a running task reported on retry or a valid reply, the installer exits with an error. The server records a failure code and disables remote desktop for this run.
- **Does the server wait?** A good start takes about two seconds and one signed question longer than today. The question has a timeout of at most 21 seconds, shortened to fit the remaining 135-second budget. The usual pauses before the checks that precede retries are two and six seconds. These are code limits. The 45 seconds follow from the limit of the server of 140 seconds: the longest possible retry needs 90 seconds, and it has to end before that limit. Startup can take longer than the 45 seconds allowed for beginning retries.
- **Layer and authority.** Remote desktop still requires explicit setup. The installer cannot grant permission to view or control the screen. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change applies on Windows hosts running the agent inside Windows Subsystem for Linux. Each host checks its own helper.
- **External surfaces.** The installer prints ready, screen-locked or started-not-answering on success. The server ignores this output and records ready for setup. The live screen lock report remains separate.
- **Rollback.** Revert the commit. The installer then tries once, as before. Nothing is stored that would have to be undone.
- LIVE: on with the installation

### Seen before

- **Searched:** I compared the server startup call, the Windows task installer and the live status check.
- **Found:** The task already starts at sign-in and the helper can report a locked screen.
- **Difference:** The installer now checks for an answer before another attempt.

### Constitution check

One completed run on 1 January 2027 at 08:07 Pacific, 113 standards, 6 possible points. None changed the code; the text now says more on two of them.

- **Three tries at most (Judgment Within Floors):** text. This is a program that starts another program; no agent or person is refused anything. The time is the real limit: a fourth try would begin after the last moment at which a whole try still fits.
- **No try after 45 seconds (Judgment Within Floors):** text, now with the reason. The server ends the installer after 140 seconds. The longest possible retry needs 90 seconds. A retry that began later could be cut off half done and leave a task in between.
- **A running task ends the tries (Verify the State, Not Its Symbol):** misread. The task state alone ends nothing: the helper is asked once more for a signed answer after it. A running task is not replaced, because that could end a helper that is only slow. It is named as a limit.
- **A failed update with the old helper answering (A Refusal Stays a Refusal):** a true limit, named in the review and in the side effects. The person keeps the remote desktop, where before it went off. The reason of the failed update is not kept.
- **Pauses between tries (No Unbounded Loops):** misread, text made clearer. The pauses are two and then six seconds, and there are three tries at most.
- **The constitution check marked as still to come (No Deferrals):** this section is that check.

### Framework generality

The same installer runs whichever agent framework the server uses.

## Member: The first message of a Codex conversation no longer holds up the next ones

- **Harm:** where the server reads in the transcript of Codex whether a message was taken in, the next message of the conversation could wait up to fifteen minutes behind one that was already answered. Seen in a trial with invented people: the first message was answered, the second too, and the third stayed waiting.
- **Smallest change:** The first message is tied to its transcript by the existing step; that step now also runs before a later message sets the place to read from. For the time after a restart the record of the message already holds when it was typed. No setting, no store, no timer.
- **Left out on purpose:** A letter of another agent still waits while the session has not read the message before it, as today. A first message that was typed but never read by Codex keeps its fifteen minutes. A message that is already stuck when this is installed is not healed: its time runs out, and then it counts as unknown, as today.

### Summary of the change

A second message that came before the first was tied to its transcript set the reading place behind it. The first was never seen as answered and held what followed for fifteen minutes. The first one is now tied before. Tier 1.

### Decision-point inventory

- may a message of a person be typed now — invariant; basis: enumerable-domain; evidence: the existing rule asks for an empty input line and two seconds since the last typing; only the source of that time changes after a restart, from memory to the record of the message.

### Two messages in a row at the start

A person writes to an agent that runs on Codex. The agent answers, and the person writes again at once. Both are answered. Before, the third message could wait fifteen minutes, because the server had never looked at the place where the first answer stood. Now it is handed over as usual.

### 1. Over-block

None. Nothing is refused that was taken before.

### 2. Under-block

If Codex never writes the first message into its transcript, the message stays open until its time is over, as today.

### 3. Level-of-abstraction fit

In the session manager, where a message is tied to the transcript and where it is decided who may be typed for. The store and the reader of the transcript are not changed.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The transcript is read from its beginning once when the first message is tied late; messages that were already confirmed stay as they are. After a restart a message of a person is typed beside an unread one only when the input line is visibly empty and at least two seconds have passed since the typing, the same rule as without a restart.

### 6. External surfaces

Nothing new is shown or sent.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen, message or button changes

### 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The session, its transcript and its terminal are on one computer. A conversation that moved here keeps its own existing way.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2027-01-01, on the whole text without the numbers of the test runs: 2 findings. None changed a line of the program.

- Judgment Within Floors, the two seconds: this pause is not new. The rule with the empty input line and the two seconds is in the program already; only where the time of the last typing comes from after a restart changes. Without the pause a text could be typed while the one before it is still being taken in.
- Judgment Within Floors, the fifteen minutes: this wait is not new either, and this change makes it rarer, because an answered first message no longer runs into it. A shorter wait for a letter would be a change of its own and is left out here.

### Conclusion

An answered message no longer holds up the next one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts no repetition and adds no store. No registered class names this fault.

### Evidence pointers

tests/unit/codex-person-before-letters.test.ts.

### Seen before

- **Searched:** the store of messages, the reader of the transcript, the two places that tie a message to a transcript, and the open pull requests.
- **Found:** the position in the transcript is stored and survives a restart, so a restart alone loses nothing. The position is set by whichever message is tied first.
- **Reused:** the existing step that ties the first message, and the existing rule for typing beside an unread message.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2027-01-01 by a session that did not write it. It read the change beside the store, the reader of the transcript and the way a message is typed, and looked for a text typed twice, a text typed onto an unsent one, and a first message tied too early. It found none. The package is read before the change is issued.

Tier 1. Runtime files: src/core/SessionManager.ts, src/core/preparedDeliveryOrder.ts. Test file: tests/unit/codex-person-before-letters.test.ts.

- **Harm removed.** Where the server reads in the transcript of Codex whether a message was taken in, the next message of the conversation could wait up to fifteen minutes behind one that was already answered. Seen in a trial with invented people: the first message was answered, the second too, and the third stayed waiting.
- **Smallest change.** The first message is tied to its transcript by the existing step; that step now also runs before a later message sets the place to read from. For the time after a restart the record of the message already holds when it was typed. No setting, no store, no timer.
- **Left out on purpose.** A letter of another agent still waits while the session has not read the message before it, as today. A first message that was typed but never read by Codex keeps its fifteen minutes. A message that is already stuck when this is installed is not healed: its time runs out, and then it counts as unknown, as today.
- **In both cases.** A person writes to an agent that runs on Codex. The agent answers, and the person writes again at once. Both are answered. Before, the third message could wait fifteen minutes, because the server had never looked at the place where the first answer stood. Now it is handed over as usual.
- **Over-block.** None. Nothing is refused that was taken before.
- **Under-block.** If Codex never writes the first message into its transcript, the message stays open until its time is over, as today.
- **Layer and authority.** In the session manager, where a message is tied to the transcript and where it is decided who may be typed for. The store and the reader of the transcript are not changed. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The transcript is read from its beginning once when the first message is tied late; messages that were already confirmed stay as they are. After a restart a message of a person is typed beside an unread one only when the input line is visibly empty and at least two seconds have passed since the typing, the same rule as without a restart.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The session, its transcript and its terminal are on one computer. A conversation that moved here keeps its own existing way.
- **External surfaces.** Nothing new is shown or sent.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run of the constitution check on 2027-01-01, on the whole text without the numbers of the test runs: 2 findings. None changed a line of the program.

- Judgment Within Floors, the two seconds: this pause is not new. The rule with the empty input line and the two seconds is in the program already; only where the time of the last typing comes from after a restart changes. Without the pause a text could be typed while the one before it is still being taken in.
- Judgment Within Floors, the fifteen minutes: this wait is not new either, and this change makes it rarer, because an answered first message no longer runs into it. A shorter wait for a letter would be a change of its own and is left out here.

### Seen before

- **Searched:** the store of messages, the reader of the transcript, the two places that tie a message to a transcript, and the open pull requests.
- **Found:** the position in the transcript is stored and survives a restart, so a restart alone loses nothing. The position is set by whichever message is tied first.
- **Reused:** the existing step that ties the first message, and the existing rule for typing beside an unread message.
