# Side-Effects Review — Group: a refused message names the wait, and a session starts with its briefing

**Version / slug:** `group-refusals-name-the-wait-and-starts-are-briefed`

**Change class:** correction — corrects: observed: a message to another agent was refused as rate-limited, and tries 5 and 35 minutes later got the same answer, which names no time (reported on 23 December 2026); in 32 of 32 session starts read on one machine between 18 and 25 December 2026 the startup briefing did not reach the model whole — surface: the answer of the messaging tool and of POST /threadline/relay-send and the session start hook, its time limit and the updater

1. **Harm, one per member:** (1) On 23 December 2026 an agent could not send a message to another one: rate-limited. It tried again after 5 and after 35 minutes and got the same answer. The relay knows how long the wait is and did not say so. (2) Of 32 session starts read on one machine between 18 and 25 December 2026, none delivered the whole startup briefing: 26 were over the length Claude Code passes on, and 6 were cut off at 5 seconds and delivered nothing.
2. **Smallest change:** (1) The relay puts the number of seconds into its refusal, and the answer to the sender gets one more sentence with that time. (2) The existing shortening program is also used at a start and a resume, with the four essential sections first, and the time limit is the 45 seconds that a compaction already has.
3. **Left out:** (1) Every limit, who is refused, all codes, the words "do not resend now", and the rule that no text of the relay reaches an agent. (2) Making the briefing itself shorter, asking the server for all parts in one request, and a new switch.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The answer to a message that was refused for its rate says when the relay takes messages again | group-refusals-name-the-wait-and-starts-are-briefed.md | upgrades/side-effects/refusals-name-the-wait-and-starts-are-briefed.eli16.md |
| A new or resumed session receives the essentials of its startup briefing, and the hook has 45 seconds | group-refusals-name-the-wait-and-starts-are-briefed.md | upgrades/side-effects/refusals-name-the-wait-and-starts-are-briefed.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A part of a long briefing that does not fit is not printed; it stands in the saved file.
2. **Under-block:** The relay names the first limit it meets, and a second one can still hold. That is why the sentence says "about". The four sections are looked for only after the end of the conversation, so quoted text there cannot pose as the owner. A section longer than its share is cut.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The relay is released on its own. An older relay sends no number, and the answer is then as before; an older agent ignores the number. If the shortening program or the temporary file is missing, or the program fails, the whole briefing is printed as before. The branch after a compaction is unchanged.
6. **External surfaces:** One more sentence and one optional field in the answer of POST /threadline/relay-send, and one optional field in the refusal of the relay.; No page changes. A session knows from its first answer what is still open and what the person prefers..
7. **Multi-machine posture:** each machine writes the hook and its time limit at its own update; the wait is named once the relay itself is renewed, and until then the answer is as before.
8. **Rollback cost:** revert the commit, or one member's files. The updater raises the time limit of the session start hook where it is still exactly 5 seconds. Nothing has to be converted back.

## Framework generality

The refusal of a message is the same for claude-code, codex-cli, gemini-cli and every other program. The startup briefing is fitted for claude-code only, because only that program cuts the text of a hook; for every other program it is printed as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The refused message: without the repair exactly the four planned of 6 cases fail; with it all 1309 cases of the 87 named files pass (783 unit, 320 integration, 206 end to end), and 4 more are switched off in main itself.
- The startup briefing: without the change exactly the four planned cases of the 39 named files fail; with it, joined with main and two other changes, all 14470 cases of the 39 named files pass (14293 unit, 27 integration, 150 end to end), none skipped.

## 6b. Operator-surface quality

No new button. A refused sender reads one more sentence with the wait.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all two runs completed; every point is answered in the member's record: one for the refused message, with two possible points that are answered in its record, one for the startup briefing, 112 standards, eight advisory findings that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A refused message names the wait

- **Harm:** on 23 December 2026 an agent could not send a message to another one: rate-limited. It tried again after 5 and after 35 minutes and got the same answer. The relay knows how long the wait is and did not say so, so the sender can only guess.
- **Smallest change:** the relay puts the number of seconds into its refusal, and the answer to the sender gets one more sentence with that time.
- **Left out on purpose:** every limit, who is refused, all codes, the words "do not resend now", and the rule that no text of the relay reaches an agent. Only a number does, and only up to a day.

### Summary of the change

AbuseDetector.checkSybilLimit and RelayRateLimiter give resetInMs; RelayServer puts it into both refusals as whole seconds. ThreadlineClient keeps it only for rate-limited and only as a number above 0 and up to a day (relayRetryAfterSec). The route adds relayRetryHint to both texts and the field. Tier 1.

### Decision-point inventory

None new. Both limits decide as before; only the time is passed on.

### 1. Over-block

None.

### 2. Under-block

The relay names the first limit it meets. If the hour is full too, the next refusal names the longer time. That is what "about" stands for.

### 3. Level-of-abstraction fit

Simplest sound route: the refusal itself, because the relay alone knows the time, and the text of the route, because the messaging tool shows only that text.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The messaging tool passes on the text of the route. Held messages, full queues and absent recipients have no known time and stay as they are.

### 6. External surfaces

One more sentence and one optional field, retryAfterSec, in the answer of POST /threadline/relay-send; one optional field in the refusal of the relay. No new route, no setting and no stored data.

### 7. Multi-machine posture

The relay stands between the machines and is released on its own. An older relay sends no number, and the answer is then word for word as before. An older agent ignores the number.

### 8. Rollback cost

Revert the commit. A relay that still sends the number is ignored by an agent without the change. Nothing is stored.

### Conclusion

A refusal for rate names the wait. On 25 December 2026, outside the test runner, with a real relay, a real client, the real route and the real messaging tool: the answer of the tool ends with "The relay takes messages again in about 30 minutes." With a relay that sends no number the tool shows the earlier words.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing is sent again by itself.

### Evidence pointers

tests/integration/threadline/relay-refusal-retry-time.test.ts. On 25 December 2026, outside the test runner, with a real relay, a real client, the real route and the real messaging tool: the answer of the tool ends with "The relay takes messages again in about 30 minutes." With a relay that sends no number the tool shows the earlier words.

### Seen before

- **Searched:** both places of the relay that refuse for rate, the client, the route, the messaging tool, open changes and changes not yet landed.
- **Found:** both limits already work out the time and drop it. For held messages a number of hours is already passed on in the same way, with a day as its bound.
- **Differs:** no earlier change names a time for a refusal.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Judgment Within Floors.** The bound of one day decides nothing about a message: nothing is held back or sent because of it. It says only which numbers may stand in a sentence. The number comes from outside, from a relay that this agent does not control, so it needs some bound. A day is the one this file already uses for the other time a relay names, and it leaves room: the longest wait today is two hours. A longer or senseless number gives the earlier answer, without a time.
- **Claims Carry Their Evidence and Its Limits.** The relay names the first limit it meets, and a second one can still hold. That is why the sentence says "about", and why the words "do not resend now" stay. The record says so openly under under-block. A sender who comes back too early gets the next time and loses one try, not one message.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. One day is the right upper bound: the longest wait the relay can mean is one hour in the ordinary limit and two in the one for new agents.
2. Only "rate-limited" carries the number. For a full queue or an absent recipient nobody knows a time.
3. The ordinary limit gives the moment when the oldest message leaves its window, so one message really gets through then. An older relay changes nothing.
4. A wrong number from a relay can only make a sentence wrong. It never holds back or sends anything.

Tier 1. Runtime file: src/server/routes.ts, src/threadline/relayVerdict.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/relay/AbuseDetector.ts, src/threadline/relay/MessageRouter.ts, src/threadline/relay/RelayServer.ts, src/threadline/relay/types.ts. Test file: tests/integration/threadline/relay-refusal-retry-time.test.ts.

- **Harm removed.** On 23 December 2026 an agent could not send a message to another one: rate-limited. It tried again after 5 and after 35 minutes and got the same answer. The relay knows how long the wait is and did not say so, so the sender can only guess.
- **Smallest change.** The relay puts the number of seconds into its refusal, and the answer to the sender gets one more sentence with that time.
- **Left out on purpose.** Every limit, who is refused, all codes, the words "do not resend now", and the rule that no text of the relay reaches an agent. Only a number does, and only up to a day.
- **Over-block and under-block.** None. The same messages are refused as before.
- **Failure.** If the number is missing, is no number, is not above zero or is more than a day, the answer is as before.
- **Does the server wait?** None. A number that is already known is passed on.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The relay stands between the machines and is released on its own. An older relay sends no number, and the answer is then word for word as before. An older agent ignores the number.
- **External surfaces.** One more sentence and one optional field, retryAfterSec, in the answer of POST /threadline/relay-send; one optional field in the refusal of the relay. No new route, no setting and no stored data.
- **Rollback.** Revert the commit. A relay that still sends the number is ignored by an agent without the change. Nothing is stored.

### Seen before

- **Searched:** both places of the relay that refuse for rate, the client, the route, the messaging tool, open changes and changes not yet landed.
- **Found:** both limits already work out the time and drop it. For held messages a number of hours is already passed on in the same way, with a day as its bound.
- **Differs:** no earlier change names a time for a refusal.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Judgment Within Floors.** The bound of one day decides nothing about a message: nothing is held back or sent because of it. It says only which numbers may stand in a sentence. The number comes from outside, from a relay that this agent does not control, so it needs some bound. A day is the one this file already uses for the other time a relay names, and it leaves room: the longest wait today is two hours. A longer or senseless number gives the earlier answer, without a time.
- **Claims Carry Their Evidence and Its Limits.** The relay names the first limit it meets, and a second one can still hold. That is why the sentence says "about", and why the words "do not resend now" stay. The record says so openly under under-block. A sender who comes back too early gets the next time and loses one try, not one message.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A start delivers its briefing

Of 32 session starts read on one machine between 18 and 25 December, none delivered the whole startup briefing: 26 were over the length Claude Code passes on, and 6 were cut off at 5 seconds and delivered nothing.
The existing shortening program is now also used at a start and a resume, with the four essential sections first, and the time limit is the 45 seconds that a compaction already has.
Left out: making the briefing itself shorter, asking the server for all parts in one request, and a new switch.

### Summary of the change

`session-start.sh` collects its output in a private temporary file and passes it to `fit-recovery-output.mjs` in a new startup mode. Under 9,000 characters the text passes unchanged. Above, the whole text is saved and the printed part holds open orders, the verified operator, the Telegram instructions and learned preferences, then the conversation, then the place of the saved file. Without a conversation the room goes to the beginning of the briefing. Other engines are untouched. The limit for start and resume goes from 5 to 45 seconds in `init.ts`, the setup template and the updater.

### Decision-point inventory

One: which parts of a long briefing are printed. It is a fixed order and no judgment.

### 1. Over-block

Nothing is blocked. A part that does not fit is not lost; it stands in the saved file.

### 1b. Simplest robust route

Moving one section to the top would help that section only and nothing at a cut start. A longer limit alone would not help either, because all starts that finished were over the length. The shortening program exists and is in use after a compaction.

### 2. Under-block

- The sections are looked for only after the end of the conversation, so quoted text there cannot pose as the operator. The cross-session notes also stand before the operator's section. A line there that began exactly like an operator tag would be taken first. This was never seen.
- An upgrade guide now arrives as a hint that it may need action, with the file that holds it. Before, it was beyond the preview.
- One section is cut when it is longer than its share: 2,000 characters for orders, 700 each for operator and Telegram, 2,400 for preferences.

### 3. Level-of-abstraction fit

The limit belongs to the engine, and the hook that prints for this engine keeps to it, as it does after a compaction.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md nothing here has authority. The text informs a session.

### 4b. Judgment-point check

No judgment by a model is added.

### 5. Interactions

If node, the shortening program or the temporary file is missing, or the program fails, the whole text is printed as before. The background refresh started by the hook writes nowhere. A new session is given 90 seconds to become ready and a resumed one 120, so 45 fits. The compaction branch is unchanged. A command of somebody's own that calls our script with exactly 5 seconds gets 45 as well, which is harmless. A changed limit chosen by somebody stays, because only our own entry with exactly 5 is touched. Our entry is known by the path of the script, so an older install that still carries the path without the project folder gets the limit in the same update.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Unchanged.

### 6c. Delight the user

Unchanged on every page. A session knows from its first answer what the person has asked for and prefers.

### 7. Multi-machine posture

Each machine writes the hook and the limit at its own update. Until then it behaves as before.

### 8. Rollback cost

A revert and an update. The raised limit can stay without harm. Saved briefings, about 70 KB each, are removed after seven days by the existing cleanup.

### Self-action

None.

### Related work

#3808 raised the same limit for compaction and left start and resume out.

### Seen before

Yes, after a compaction: the same length limit and the same 5 seconds. This change closes the start and the resume.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added.

### Tests

Three new cases in `recovery-output-fit.test.ts`: the four sections survive and a quoted operator does not take the real one's place; without a conversation the room is used; the real hook prints under 10,000 characters with the program and everything without it. One changed case in `context-budget-claude-recovery-timeout.test.ts`: the updater raises the limit at a start and leaves a foreign hook alone. These four fail on the code before this change. The first version failed in its run: `hook-command-project-dir-anchor.test.ts` showed that on an older install, whose settings carry the bare path of the script, the limit was raised only at the second update. The updater compared the whole command, and the bare path is rewritten later in the same update. It now knows our script in either spelling. The test files were not changed for this repair.

Results on 25 December, 39 test files each: the tests alone, without the change, fail in exactly these four cases and pass in all others; the repaired change passes in all 39 files, joined with the main line of that hour and two other changes.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at cdcf6cef and again at bea7d95b, where one condition was widened to the older spelling. By reading only. No change of code asked. Its three notes stand in sections 2 and 8.

### Constitution check

One run at 15:19 Pacific on 25 December on this record and the patch, by the session for constitutional alignment, 112 standards, eight advisory findings. No change of code was made. The findings under rule numbers were cited without the text of the rule at hand. Evidence for the answers: the shortening program of this change was run on 26 real startup briefings of one machine. No section was lost, the longest result had 8,874 characters, and no briefing held more than one line that begins like an operator tag.

- **"Judgment Within Floors", length and shares:** 9,000 is the value already used after a compaction, under the engine's 10,000. The shares lost nothing in the 26 briefings.
- **"Judgment Within Floors", 45 seconds:** the 26 starts that finished needed between 0.8 and 4.5 seconds. A start over 45 seconds would still be cut, as today at 5.
- **"Never Silently Cut the Data a Decision Depends On":** the cut is not silent. The text gives the full length, the saved file and what else it holds. If the program fails, the whole text is printed as before and can again be too long; that is the state of today and not worse.
- **"No Manual Work" (Rule 78):** right as far as it goes. The four essentials arrive without any reading; the rest depends on the session opening the file. After the installation it is counted how many starts open it.
- **"Know Your Principal" (Rule 28):** the search begins after the conversation, so a quoted message cannot pose as the operator. The cross-session notes remain a possible place, never seen, named in section 2.
- **"A Session Grounds in Its Full History" (Rule 96):** a start gets more of the history than the 2,000 characters of today, and the file with all that the briefing holds.
- **"Scrape/Parser Fixture Realness" (Rule 36):** the 26 real briefings above were used outside the repository, because they hold private conversations. The cases in the repository use made-up text.
- **"Bug-Fix Evidence Bar" (Rule 70):** open until the installation. Then one real start and one real resume are looked at for the four sections.

### Framework generality

Only the output for claude-code is fitted, because only that program cuts the text of a hook. For codex-cli, gemini-cli and every other program the briefing is printed as before.
