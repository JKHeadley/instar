# Side-Effects Review — Group: after a shortening an agent reads only what it lacks and gets the phase and the long view

**Version / slug:** `group-less-to-read-and-the-long-view`

**Change class:** correction — corrects: observed: in December 2026 every recovery text ordered the agent to read two whole files again, also when nothing of the operator was missing from the short text, and most sessions followed neither order; in December 2026 the summaries of the current phase and of the whole conversation were written and kept, but almost never stood in the text an agent gets after a shortening — surface: the recovery text a Claude session gets after its conversation was shortened and the pages of lasting words beside that text

1. **Harm, one per member:** (1) After every shortening the agent was told to read two whole files again, whether it lacked something or not. Most sessions did not follow the order, so it was also ignored when messages of the operator were missing. (2) The summaries of the current phase and of the whole conversation were kept, but after a shortening the agent almost never saw them. They were the first to be left out when the short text was full.
2. **Smallest change:** (1) The order to read the full packet at once stands only when a message of the operator is missing, and it names those messages; beside a packet only the identity file is read at once. LIVE: on with the installation. (2) Both summaries stand at the end of the first page of lasting words, which the agent gets anyway; from the long summary only its opening is shown, at most 1,500 characters. LIVE: on with the installation.
3. **Left out:** (1) The size of the short text, the order in which it is filled, and the lines on open requests stay. No text is removed from the full packet. (2) The summary of the most recent work where it is missing, and any change to when a conversation is shortened, are separate steps.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An agent reads again only what it lacks | group-less-to-read-and-the-long-view.md | upgrades/side-effects/less-to-read-and-the-long-view.eli16.md |
| The phase and the long view reach the agent | group-less-to-read-and-the-long-view.md | upgrades/side-effects/less-to-read-and-the-long-view.eli16.md |

S1845 and S2030 both change src/monitoring/contextLayers/standingPacket.ts, one the order to read, the other the line that says where the summaries stand. S1845 and S2030 both add cases to tests/unit/standing-packet-hook.test.ts. S2030 was built on top of S1845, and the joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one stops an order to read what is not missing, and one delivers two summaries that were kept but not shown, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the reading order the next update writes the earlier hook. The pages are written again at the next shortening.

## Side-effects questions

1. **Over-block:** Nothing is refused. No message of the operator loses its place for a summary.
2. **Under-block:** The order is a sentence. An agent can still ignore it; that is measured after the installation. A summary can be older than the last messages. Its date stands beside it, and so does the number of messages since.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The verified operator is only shown earlier. The summaries are marked as derived; the words of the operator stay the authority. See docs/signal-vs-authority.md.
5. **Interactions:** S1845 and S2030 both change src/monitoring/contextLayers/standingPacket.ts, one the order to read, the other the line that says where the summaries stand; S2030 was built on top of S1845. The verified operator is taken from the part that the hook writes itself, after the files, so a file that quotes such a block cannot name another one. The pages are shown only to the person they belong to, as before; the summaries follow the same rule.
6. **External surfaces:** The text that a Claude session reads after a shortening is shorter; The first page of lasting words ends with two summaries.
7. **Multi-machine posture:** Each machine builds the text for its own sessions. Each machine writes the pages from the layers it holds.
8. **Rollback cost:** revert the commit, or one member's files. The hook is written again with the next update. The pages are written again at the next shortening.

## Framework generality

The reading order is for Claude Code sessions; the recovery text of Codex is built in another way and does not change. A Codex session sees the summaries only when the short text has room, as before.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The reading order, joined with main, on 27 December 2026: without the repair but with the new tests 136 of 144 cases of the three test files pass and exactly eight fail. With it all 17549 cases of the 276 named files pass, none skipped.
- The summaries, joined with main, on 27 December 2026: without the repair but with the new tests 113 of 125 cases of the three test files pass and exactly twelve fail. With it all 16668 cases of the 85 named files pass, none skipped.

## 6b. Operator-surface quality

No page shows the recovery text. No page of the dashboard shows the summaries.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The recovery text is written once at each shortening, as before. The pages are written at each shortening, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The place that builds the short text is the only one that knows what did not fit. The pages are delivered already and have room.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the reading order; one run for the summaries), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, five possible points, all answered in the record of the change, One completed run on 27 December 2026, four possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: After a shortening an agent reads only what it lacks

- **Harm:** after every shortening the agent was told to read two whole files again, whether it lacked something or not. Most sessions did not follow the order, so it was also ignored when messages of the operator were missing. A session that followed it read far more than it lacked.
- **Smallest change:** the order to read the full packet at once stands only when a message of the operator is missing from the short text, and it names those messages. Otherwise one line says where the rest is. Beside a packet, the agent reads its identity file at once instead of the whole recovery block. The verified operator now stands in the short text itself.
- **Left out on purpose:** the size of the short text, the order in which it is filled, and the lines on open requests. No text is removed from the full packet or from the saved block.

### Summary of the change

Tier 1. standingPacket.ts compares the messages of the operator in the full and in the short packet and writes one of two lines. The check of the packet accepts the softer line only when no message is missing. The hook that condenses the recovery text names the identity file beside a packet, lists what else the block holds, and adds the block that names the verified operator, at most 700 characters.

### Decision-point inventory

One: is a message of the operator missing from the short text? It is a comparison of message numbers, no judgment.

### 1. Over-block

Nothing is refused.

### 2. Under-block

The order is a sentence. An agent can still ignore it; that is measured after the installation.

### 3. Level-of-abstraction fit

Simplest sound route: the place that builds the short text is the only one that knows what did not fit.

### Framework generality

claude-code only. The recovery text of codex-cli is built in another way and does not change.

### 4. Signal and authority

No permission changes. The verified operator is only shown earlier. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The verified operator is taken from the part that the hook writes itself, after the files, so a file that quotes such a block cannot name another one. The rule that recovery text is shown only to the person it belongs to stands before this and is not touched.

### 6. External surfaces

The text that a Claude session reads after a shortening. No route and no page changes.

### 7. Multi-machine posture

Each machine builds the text for its own sessions. Nothing new is shared between machines.

### 8. Rollback cost

Revert the commit. The hook is written again with the next update.

### Conclusion

An agent that lacks nothing goes on at once, and one that lacks words of its operator is told which. Measured before the change: on average about 9,400 characters were read again after a shortening, because most sessions read nothing. The same is measured again after the installation, and also how often the order is followed when messages are missing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no model call.

### Evidence pointers

tests/unit/context-layer-standing-packet.test.ts, tests/unit/recovery-output-fit.test.ts, tests/unit/standing-packet-hook.test.ts. Measured before the change: on average about 9,400 characters were read again after a shortening, because most sessions read nothing. The same is measured again after the installation, and also how often the order is followed when messages are missing.

### Seen before

- **Searched:** the packet of a conversation, the hook that condenses the recovery text, and earlier changes to both.
- **Found:** the two orders were added when the short text held much less of the words of the operator than today.
- **Differs:** an order that always stands is now one that stands when it is needed.

### Constitution check

One completed run, 113 standards, five possible points in four questions, all answered here.

- **Why at most 700 characters for the verified operator, and is a cut one shown as cut?** The block that the hook writes has a fixed form and stays under 500 characters with an ordinary name. The limit only guards the size that Claude Code passes on. A longer one is cut with a note that says how many characters are missing, and its end mark is kept.
- **Is context missing now that the whole recovery block is not read at once?** Nothing is removed from it. The line names each thing it holds: memory, dispatch table, state of the server, secrets and browser profiles, documents and files. The identity is still read at once, and without a packet or an identity the whole block is read as before. An order that always stood was mostly not followed.
- **Does a message number prove that the words are there?** Here it does. The number counts only for a message whose words stand whole in the short text; a message is shown whole or left out and named, never cut. The check of the packet compares the words with the record before it is delivered.
- **May a session go on when other history is missing?** The short text says what it left out and where it is, and derived text can be read when a question needs it. What must not be missing are the words of the operator, and for those the order stands and names them.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code, on 70a1371f (118e81ac); the head after it, f95a6e90, differs in one line of a test only. The first version went back with one point: beside a packet the short text did not say who the verified operator is, and the line about the saved block did not name everything in it. Both are repaired, with a case.

Tier 1. Runtime file: src/monitoring/contextLayers/standingPacket.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/context-layer-standing-packet.test.ts, tests/unit/recovery-output-fit.test.ts, tests/unit/standing-packet-hook.test.ts.

- **Harm removed.** After every shortening the agent was told to read two whole files again, whether it lacked something or not. Most sessions did not follow the order, so it was also ignored when messages of the operator were missing. A session that followed it read far more than it lacked.
- **Smallest change.** The order to read the full packet at once stands only when a message of the operator is missing from the short text, and it names those messages. Otherwise one line says where the rest is. Beside a packet, the agent reads its identity file at once instead of the whole recovery block. The verified operator now stands in the short text itself.
- **Left out on purpose.** The size of the short text, the order in which it is filled, and the lines on open requests. No text is removed from the full packet or from the saved block.
- **Over-block and under-block.** An agent may leave a file unread that would have helped. The line names what the file holds, so it can look when the question comes up. A missing message of the operator still gives the order.
- **Failure.** If the full block cannot be saved, or there is no packet or no identity, the text is the one from before: read the whole block, or the two files by name.
- **Does the server wait?** No. The same texts are built at the same moment; only their last lines differ.
- **Layer and authority.** No permission changes. The verified operator is only shown earlier. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine builds the text for its own sessions. Nothing new is shared between machines.
- **External surfaces.** The text that a Claude session reads after a shortening. No route and no page changes.
- **Rollback.** Revert the commit. The hook is written again with the next update.
- LIVE: on with the installation; each session has it at its next shortening

### Seen before

- **Searched:** the packet of a conversation, the hook that condenses the recovery text, and earlier changes to both.
- **Found:** the two orders were added when the short text held much less of the words of the operator than today.
- **Differs:** an order that always stands is now one that stands when it is needed.

### Constitution check

One completed run, 113 standards, five possible points in four questions, all answered here.

- **Why at most 700 characters for the verified operator, and is a cut one shown as cut?** The block that the hook writes has a fixed form and stays under 500 characters with an ordinary name. The limit only guards the size that Claude Code passes on. A longer one is cut with a note that says how many characters are missing, and its end mark is kept.
- **Is context missing now that the whole recovery block is not read at once?** Nothing is removed from it. The line names each thing it holds: memory, dispatch table, state of the server, secrets and browser profiles, documents and files. The identity is still read at once, and without a packet or an identity the whole block is read as before. An order that always stood was mostly not followed.
- **Does a message number prove that the words are there?** Here it does. The number counts only for a message whose words stand whole in the short text; a message is shown whole or left out and named, never cut. The check of the packet compares the words with the record before it is delivered.
- **May a session go on when other history is missing?** The short text says what it left out and where it is, and derived text can be read when a question needs it. What must not be missing are the words of the operator, and for those the order stands and names them.

### Framework generality

claude-code only. The recovery text of codex-cli is built in another way and does not change.

## Member: The middle and the long view reach the agent after a shortening

- **Harm:** the summaries of the current phase and of the whole conversation were kept, but after a shortening the agent almost never saw them. They were the first to be left out when the short text was full, and the phase a conversation begins with counted as missing.
- **Smallest change:** both summaries stand at the end of the first page of lasting words, which the agent gets anyway. There they take no room from the short text. From the long summary only its opening is shown, at most 1,500 characters.
- **Left out on purpose:** the summary of the most recent work where it is missing, and any change to when a conversation is shortened. Both are separate steps.

### Summary of the change

Tier 1. renderLevels writes the two summaries, and renderLastingPages puts them at the end of the first page; when the pages are full it is called again without them. layerProjection.ts gives the first phase the status "initial", which readers that ask for a live boundary do not take for one. h3Opening cuts the long view at the end of a sentence.

### Decision-point inventory

None. Which summary is shown follows from what exists and from the room on the page.

### 1. Over-block

Nothing is refused.

### 2. Under-block

A summary can be older than the last messages. Its date stands beside it, and so does the number of messages since.

### 3. Level-of-abstraction fit

Simplest sound route: the pages are delivered already and have room; a larger short text would go over the size that Claude Code passes on.

### Framework generality

claude-code only: the pages are delivered by its start hook. A codex-cli session has no such pages; it sees the summaries only when the short text has room, as before.

### 4. Signal and authority

No permission changes. The summaries are marked as derived; the words of the operator stay the authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The pages are shown only to the person they belong to, as before. The summaries stand on the same page and follow the same rule. The change to the order to read stands before this one and touches other lines of the same file.

### 6. External surfaces

The text that a Claude session reads after a shortening. No route and no page of the dashboard changes.

### 7. Multi-machine posture

Each machine writes the pages from the layers it holds. Nothing new is shared between machines.

### 8. Rollback cost

Revert the commit. The pages are written again at the next shortening.

### Conclusion

After a shortening the agent has the words of its operator, the phase and the long view together. Tried on copies of real conversations, old form beside new form: no message of the operator was lost, and every summary that existed was delivered.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no model call. The long view is written as often as before.

### Evidence pointers

tests/unit/context-layer-cadence.test.ts, tests/unit/context-layer-h3.test.ts, tests/unit/standing-packet-hook.test.ts. Tried on copies of real conversations, old form beside new form: no message of the operator was lost, and every summary that existed was delivered.

### Seen before

- **Searched:** the packet, the pages of lasting words, the writers of the summaries and their readers.
- **Found:** a first form put the summaries into the short text; on real conversations it pushed out messages of the operator, so it was dropped.
- **Differs:** the summaries now have room of their own and give way when the pages are full.

### Constitution check

One completed run, 113 standards, four possible points, all answered here.

- **A Codex session does not get the pages.** True, and said openly in the text. The pages are delivered by the start hook of Claude Code. A Codex session is not worse off than before: it sees the summaries when the short text has room. Pages for Codex are a separate step.
- **Why 1,500 characters of the long view?** The whole is often over 10,000 characters, more than one page can hold. The writer is asked to begin with an overview of at most 500 characters; the limit leaves room for that and the next paragraphs, and it ends at a paragraph or a sentence. What the operator decided does not depend on it: his words stand on the same pages, whole.
- **Is it said that only the beginning is shown?** Yes. The line above it says "its beginning", gives the date, and names the file with all of it.
- **Are the summaries lost silently when the pages are full?** No. The short text lists what it left out, by section, and names the full packet, where they stand. They give way together, because then every line of the page belongs to the words of the operator.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code, on 3063aac1 (5cdce668). The first version went back with one point: with all pages full, the summaries would have pushed out the oldest words of the operator. Now the summaries give way, with a case. Before that, an Opus 5.6 review of the design asked for changes; they were taken, among them that the first phase gets a status of its own.

After the runs named above, one import line in tests/unit/context-layer-cadence.test.ts was moved two lines down, so that it joins a neighbour change; the lines are the same, and the file runs again in the joined run.

Tier 1. Runtime file: src/monitoring/contextLayers/standingPacket.ts, src/monitoring/contextLayers/layerProjection.ts, src/monitoring/contextLayers/h3Builder.ts. Test file: tests/unit/context-layer-cadence.test.ts, tests/unit/context-layer-h3.test.ts, tests/unit/standing-packet-hook.test.ts.

- **Harm removed.** The summaries of the current phase and of the whole conversation were kept, but after a shortening the agent almost never saw them. They were the first to be left out when the short text was full, and the phase a conversation begins with counted as missing.
- **Smallest change.** Both summaries stand at the end of the first page of lasting words, which the agent gets anyway. There they take no room from the short text. From the long summary only its opening is shown, at most 1,500 characters.
- **Left out on purpose.** The summary of the most recent work where it is missing, and any change to when a conversation is shortened. Both are separate steps.
- **Over-block and under-block.** A summary can be left out when the pages are full of the words of the operator. That is intended.
- **Failure.** A missing or unreadable summary is named as missing, and the rest of the page is as before.
- **Does the server wait?** No. The pages are written at the same moment as before, from layers that are already in memory.
- **Layer and authority.** No permission changes. The summaries are marked as derived; the words of the operator stay the authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the pages from the layers it holds. Nothing new is shared between machines.
- **External surfaces.** The text that a Claude session reads after a shortening. No route and no page of the dashboard changes.
- **Rollback.** Revert the commit. The pages are written again at the next shortening.
- LIVE: on with the installation; each session has it at its next shortening

### Seen before

- **Searched:** the packet, the pages of lasting words, the writers of the summaries and their readers.
- **Found:** a first form put the summaries into the short text; on real conversations it pushed out messages of the operator, so it was dropped.
- **Differs:** the summaries now have room of their own and give way when the pages are full.

### Constitution check

One completed run, 113 standards, four possible points, all answered here.

- **A Codex session does not get the pages.** True, and said openly in the text. The pages are delivered by the start hook of Claude Code. A Codex session is not worse off than before: it sees the summaries when the short text has room. Pages for Codex are a separate step.
- **Why 1,500 characters of the long view?** The whole is often over 10,000 characters, more than one page can hold. The writer is asked to begin with an overview of at most 500 characters; the limit leaves room for that and the next paragraphs, and it ends at a paragraph or a sentence. What the operator decided does not depend on it: his words stand on the same pages, whole.
- **Is it said that only the beginning is shown?** Yes. The line above it says "its beginning", gives the date, and names the file with all of it.
- **Are the summaries lost silently when the pages are full?** No. The short text lists what it left out, by section, and names the full packet, where they stand. They give way together, because then every line of the page belongs to the words of the operator.

### Framework generality

claude-code only: the pages are delivered by its start hook. A codex-cli session has no such pages; it sees the summaries only when the short text has room, as before.
