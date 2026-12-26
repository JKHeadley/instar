# Side-Effects Review — Group: after a long conversation is condensed, lasting wishes come first and learned preferences are loaded again

**Version / slug:** `group-lasting-wishes-and-preferences-after-a-compaction`

**Change class:** correction — corrects: observed: on 25 December 2026, in copies of three long conversations, the short text after a compaction held only about half of the listed lasting decisions of the operator while finished single orders stood in it; on 25 December 2026, in long sessions, the preferences learned from the corrections of the operator were missing after a compaction although every session start loads them — surface: the text an agent receives after a compaction and the learned preferences in that text

1. **Harm, one per member:** (1) After a long conversation is condensed, an agent gets a short text of 6,000 characters, filled newest first. A finished order pushes out a wish that still holds. Seen on 25 December 2026 in copies of three long conversations. (2) What an agent learned from the corrections of its operator is put before it when a session starts, but not after a compaction. Seen on 25 December 2026: from the first compaction on, a long session works without those preferences.
2. **Smallest change:** (1) The call that already reads each message of the operator also says whether the message still holds once it is answered. Lasting messages come first whatever their age, single orders and questions last. (2) The compaction script fetches the preferences with the same piece of script as the start script, and the step that shortens the text keeps them, up to about 1,200 characters.
3. **Left out:** (1) Marks for older messages, a longer short text, and any new setting, call or model. (2) Any change to what is learned or how, a new setting, and the second text on the same list that only the start loads.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| After a compaction lasting wishes come first whatever their age, single orders and questions last | group-lasting-wishes-and-preferences-after-a-compaction.md | upgrades/side-effects/lasting-wishes-and-preferences-after-a-compaction.eli16.md |
| What an agent learned from corrections stands before it after a compaction too, as at the start of a session | group-lasting-wishes-and-preferences-after-a-compaction.md | upgrades/side-effects/lasting-wishes-and-preferences-after-a-compaction.eli16.md |

The members share no file. Each was read alone by somebody other than its author: S1341 and S1342 by Ladder Operations.

## Decision points

- **Why together:** each corrects one thing that was seen in long conversations, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** one text holds both. The short text of the first member is never cut for the preferences of the second; see point 5.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A message wrongly marked as not lasting moves behind others in the short text; it still stands in the full text or is counted there. Beside a full packet the head of the identity text shrinks by up to 1,200 characters and the head of the memory usually goes; the line that says to read the whole saved text stays.
2. **Under-block:** Messages from before the change have no mark and keep their ordinary place, and so does a message for which the model gives no answer. A block over 1,200 characters is cut at its end, with a note that says how much is missing. With a server that does not answer, the text comes without the block, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The mark only orders one text, and the learned preferences keep the envelope that calls them a signal. See docs/signal-vs-authority.md.
5. **Interactions:** the members share no file and meet in one text: the short text of the first goes in whole, and the preferences of the second take their room after it, before the heads of identity and memory. A mark counts only while the stored message has the same text and is labelled as the own word of the operator. Only the last such block after the conversation or the packet counts, so one quoted inside a message does not pose as the preferences. An agent with its own hook for this shows the block twice until that hook is removed.
6. **External surfaces:** The short text after a compaction; the mark itself is on no page and in no route; the learned preferences in the text the compaction script prints.
7. **Multi-machine posture:** each computer marks the messages it receives, orders the text it builds and asks its own server for the preferences. A message without a mark keeps its ordinary place.
8. **Rollback cost:** revert the commit, or one member's files. No migration. The marks are a new local kind of line beside the stored messages; after a revert they have no reader and do no harm. Both scripts are built in and written again at every update.

## Framework generality

The order of the short text and the marks are worked out in the server and do not ask which program runs a session. The script that loads the learned preferences again is the compaction hook of claude-code; codex-cli and gemini-cli sessions are started and continued as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The lasting wishes: 70 test files that name the changed modules pass on a second machine, joined with main (686 unit, 80 integration and 74 end-to-end cases, none skipped); the old program with the new cases fails exactly eight.
- The learned preferences: 69 test files that name the two scripts pass on a second machine, joined with main (15,523 unit, 51 integration and 154 end-to-end cases, none skipped); the old program with the new cases fails exactly two.

## 6b. Operator-surface quality

No new button and no new page.

## 6c. Delight the user

A wish or a correction said once is still in front of the agent after a long conversation, and need not be said again.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The mark comes with a call that already takes place once per message, and the preferences are read once per compaction.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, both runs completed; every point is answered in the member's record: one run for the lasting wishes, five points, answered in the record, one run for the learned preferences, five points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: What the operator said to last comes before finished orders

After a long conversation is condensed, an agent gets a short text of 6,000 characters, filled newest first. So a finished order pushes out a wish that still holds, and in the texts built on 25 December 2026 only about half of the characters were the operator's words.
The recorder's existing call now also marks whether a message of the operator still holds once it is answered. Lasting messages come first whatever their age, single orders and questions last. Lines without words, lists of entry numbers and long keys leave the short text.
Left out: marks for older messages; a longer short text; any new setting, call or model. The mark only orders, it gives no message more authority.

### Summary of the change

Tier 1. In TopicIntentExtractor.ts the prompt that already asks for a stub about the operator's own message also asks for "lasting": true or false; the answer is read only as a boolean. TopicIntentCapture.ts hands it to `UserCorpus.acceptLasting`, which stores it beside the message together with the hash of its text, in a new local record type `u-lasting`. In standingPacket.ts the short text takes the framing, the newest three messages, lasting ones newest first, unmarked ones, and those marked as not lasting last; a message does not go first when every decision on it was replaced or withdrawn. Older messages marked lasting join the list of messages the text may show. Lines that only point at another line, lists of left-out entry numbers and long keys are gone from it; decisions it only pointed to are counted among what it leaves out.

### Decision-point inventory

One new judgment: does a message of the operator still hold once it is answered? A model makes it, in a call that already took place. It decides only the order in one text of limited size.

### 1. Over-block

Nothing is blocked. A message wrongly marked as not lasting moves behind others in the short text. It still stands in the full text, whole or as one line, or is counted there.

### 1b. Simplest robust route

One field in an existing answer and one order. A list of words such as "always" was left out, because many lasting wishes do not contain them. A second model call and a longer text were left out too.

### 2. Under-block

- Messages from before this change have no mark and keep their ordinary place. A single silent run that only writes marks is a later step.
- In one conversation the lasting messages of twelve days have about 21,000 characters. Order alone cannot fit them into 6,000.
- When the model gives no answer, or the message meets the limit per minute, there is no mark and the message keeps its ordinary place.

### 3. Level-of-abstraction fit

The question stands where the message is already read once. The order stands where the short text already chose its lines.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the mark is a signal. It gives no message authority, confirms no decision and stops no action.

### 4b. Judgment-point check

The judgment is about meaning, so a model makes it and no word list does. Its rule is one text in one place, LASTING_RULE.

### 5. Interactions

- S1311 lies under this change. It makes sure that the operator's messages reach the recorder at all.
- A mark counts only while the stored message has the same text and is labelled as the operator's own.
- Without stub candidates the prompt is unchanged, and the fixed hashes in the tests show it.
- The full text shows the older lasting messages too and keeps its bound of about 40,000 characters.

### 6. External surfaces

None. The mark is on no page and in no route.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

A wish said once is still in front of the agent after a long conversation, and need not be said again.

### 7. Multi-machine posture

Machine-local by design: each machine marks the messages it receives and orders the text it builds. On another machine the message is unmarked and keeps its ordinary place.

### 8. Rollback cost

Revert the commit. The stored marks then have no reader and do no harm.

### Self-action

None is added. The answer comes with a call that already takes place once per message.

### Seen before

- **Searched:** the history of standingPacket.ts, TopicIntentExtractor.ts and userCorpus.ts, on 2026-12-25
- **Found:** S1287 and S1311 of 2026-12-25
- **Differs:** they bring the operator's words into the text and into the record. Neither tells a lasting wish from a finished order

### Evidence pointers

- A small model marked real messages of three conversations by the same rule without seeing the list of decisions. It called more than four of five listed lasting decisions lasting. The list was made by the author of this change.
- With those marks, on copies of the real stores, the short text held about half of the listed decisions before and about two of three after; the full text about two of three before and more than four of five after. In the largest conversation the gain in the short text is one decision.
- 70 test files that name the changed modules passed on a second machine, joined with main: 686 unit, 80 integration and 74 end-to-end cases, none skipped.
The old program with the new cases fails exactly eight: five new ones for what this change adds, and three existing ones whose expected text it changes.
The type-check is green on the same code joined with main.
- Not proven yet: the marks the live recorder makes. The trial used the rule in a separate call for many messages, not inside the recorder's own prompt.

### Constitutional review

Checked on the first draft; five points. The fifth was taken up after the check, together with the reviewer's points.

- "Judgment Within Floors: three newest messages can displace an older binding limit." True, and left. Those three are what the operator has just said, and S1287 already put them first. Lasting messages come directly after them.
- "A Directive Holds Until Superseded or Done: a single order moves back without a check that it is done." True, and left. This text cannot know whether an order is done; the list of requests keeps that. An order among the newest three stays in front, a later one gets the room that is left, and what is missing is counted beside the line that says to read the full text now.
- "Always a Multi-Machine Entity: the marks are not copied to other machines." True, and named under point 7. Copying them needs a new kind of record that every machine must know first. Without a mark a message keeps the place it has today, so a move to another machine is no worse than before.
- "Nothing that mattered is silently lost: a failed write of a mark is not reported." True, and left. The message itself is stored before and apart from its mark, so nothing of his is lost; it keeps the place it has today.
- "Never Silently Cut the Data a Decision Depends On: counts instead of numbers." The short text now counts every entry it leaves out, also those it only pointed to, and then always says where the full text is. The numbers said nothing to the reader and took the room of the operator's words.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt, schedule or call is added.

### Second-pass review

**Reviewer:** Ladder Operations

Read as the one non-author: the whole difference to the change under it, then the whole difference to the final version. Result: PASS on the code of the final version, after two points of the first reading had been taken up.

- A message with two decisions lost its lasting place when only one of them was replaced. Now it is over only when no entry on it still stands; one case shows it.
- Lines of the decision list that only point at a quote had left the short text without being counted, so the text could call itself the whole one. They are counted now; two cases show it, one of them at one character over the budget.

An entry of the agent cannot push a wish of the operator back, because only a word with the operator's standing replaces one. The prompt without candidates is unchanged. One note that holds nothing: a message of the operator with no agent message before it gets no mark and keeps its ordinary place. The reviewer ran no test.

## Member: Learned preferences are loaded again after a compaction

What an agent learned from the operator's corrections is put before it when a session starts, but not after a compaction. Seen on 25 December 2026: from the first compaction on, a long session works without those preferences.
The compaction script now fetches them with the same piece of script as the start script, and the step that shortens the recovery text keeps them, up to about 1,200 characters.
Left out: any change to what is learned or how; a new setting; the second start-only text on the same list, the organization's intent.

### Summary of the change

Tier 1, one source file, PostUpdateMigrator.ts, which writes both scripts. The piece that fetches the learned preferences stands there once and is used by the start and by the compaction script. The program that shortens the recovery text finds the block and keeps it. The start script changes by one flag: it gives up after one second without a connection.

### Decision-point inventory

None added. One order of what is kept in a text of limited size: conversation or packet, Telegram, preferences, identity, memory.

### 1. Over-block

Nothing is blocked. COST: beside a full packet of 6,000 characters the head of the identity text shrinks by up to 1,200 characters and the head of the memory usually goes. The line that says to read the whole saved text stays.

### 1b. Simplest robust route

One shared piece instead of a second copy. A separate hook was considered; it would be a second place that must be kept in step.

### 2. Under-block

- A block over 1,200 characters is cut at its end. The server orders them by confidence, count and date together, so a new preference can stand behind an older one and be the one that is cut. Today's block is far shorter than the limit; the order is repaired in a separate change.
- With a server that does not answer, the text comes without the block, as before.

### 3. Level-of-abstraction fit

Fetching stands beside the other texts the compaction script loads; keeping stands in the program that decides what is kept.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the block keeps its envelope, which says that it is a signal and that real instructions and safety win.

### 4b. Judgment-point check

No judgment by a model or a word list is added.

### 5. Interactions

- Only the last such block after the conversation or the packet counts, so one quoted inside a message cannot pose as the preferences.
- The packet is never cut for it: the other heads go first.
- An agent that has its own hook for the same purpose shows the block twice until that hook is removed.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

A correction made once need not be made again because a conversation became long.

### 7. Multi-machine posture

Each machine asks its own server, as at the start.

### 8. Rollback cost

Revert the commit; the next update writes the old scripts.

### Self-action

None. One read per compaction.

### Migration parity

Both scripts are built-in and are written again at every update, so existing agents receive the change.

### Seen before

- **Searched:** the history of the compaction script and of session-context-compaction-parity.test.ts, on 2026-12-25
- **Found:** that test, which lists texts loaded only at the start and may only shrink; the preferences stood on its list
- **Differs:** the list named the gap and left it open. This change closes it for one of the two entries

### Evidence pointers

- On a real recovery text: the old shortening drops the block even when the script prints it, the new one keeps it, and the text stays within its limit with the packet whole.
- 69 test files that name the two scripts passed on a second machine, joined with main: 15,523 unit, 51 integration and 154 end-to-end cases, none skipped.
The old program with the new cases fails exactly two: the block is missing in the shortened text, and the compaction script has no twin for a text the start script loads.
The type-check is green on the same version joined with main.
- Not proven yet: real compactions after the install.

### Constitutional review

Checked on the final version of the code; five points, no change to the code.

- "Compaction Parity: the shortening can discard the whole block when a packet takes the room." In principle, yes; the packet comes first by design. With its limit of 6,000 characters the text of 9,000 has room for the block, and the case with a full packet shows it. The memory and the identity heads go before it.
- "Never Silently Cut the Data a Decision Depends On: 1,200 characters are not derived." The number is a share of a text of 9,000 characters that also holds the conversation, the identity and the memory. A longer block says how many characters are missing and where the whole text is, so nothing is cut in silence.
- "Judgment Within Floors: one second for the connection is too tight." The server is on the same machine, and the neighbouring calls of the same script have the same limit. The four seconds for the answer stay.
- "Verify the State, Not Its Symbol: a quoted end line with a block can still pose as the preferences when the real fetch fails." True for that one case, and left. The block is a signal in its own envelope and gives nobody more rights than the quoted message already has.
- "Nothing that mattered is silently lost: a failed fetch looks like no preferences." True, and the same as at the start of a session. A line in every recovery text about a server that is down would repeat what the text already says about the server.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added; one read per compaction.

### Second-pass review

**Reviewer:** Ladder Operations

Read as the one non-author: the whole change. Result: PASS on the code, with three notes; two were taken up, the third is named under point 1.

- The new call had no limit for making the connection. It now gives up after one second.
- A message that quotes both the end line of the conversation and such a block could have posed as the preferences. Now the last block counts, and the case quotes both.

A server that is down costs nothing, and a hung one a few seconds once. The server's text is only printed and never run by the shell. The packet is never cut. The reviewer ran no test.
