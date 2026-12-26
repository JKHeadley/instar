# Side-Effects Review — Group: old wishes, old follow-ups, resting sessions and new requests are handled right

**Version / slug:** `group-old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right`

**Change class:** correction — corrects: observed: observed on 26 December 2026: most of the listed lasting decisions from older conversations did not stand before the agent after a compaction; many had been restored from an older record, and the text left restored messages out; observed on 26 December 2026: a server answered nobody for two minutes and 24 seconds during its start, while it archived 694 old follow-ups in one go; counted on 26 December 2026: of 587 "may be stuck" verdicts in one agent's own watcher record since 22 November 2026, 400 could be checked, and in all 400 the session, always a Codex session, had ended its turn and was waiting for its next message; on 26 December 2026 no recorded request had an owner or a project, and a new one waited for them until the daily review at night — surface: the text an agent gets after a long conversation is condensed and the server answers right after its start and the watcher of quiet sessions and the request record names the responsible session and the project at the next tick after a request comes in

1. **Harm, one per member:** (1) Messages that had been lost and were restored from an older record were left out of the text with the lasting wishes. The agent could search them, but did not have them in front of it. And the part of a long message that fits looked like the whole message. (2) The automatic clean-up archived a long list in one go, and its first run came in the middle of the server's start. The server was silent for more than two minutes. Seen once. (3) A Codex session that had ended its turn and was waiting for its next message was reported to the person as possibly stuck. In one agent's own record since 22 November 2026, 400 of 587 such verdicts could be checked, and in all 400 the turn had ended. 187 cannot be told. (4) A person's new request was recorded within seconds but had no responsible session and no project until the daily review at night. The project was filled only when the request named one, although nearly all were written in a project's own conversation.
2. **Smallest change:** (1) The list takes in restored messages that are the operator's own, not forwarded, marked as lasting and not replaced. A sign stands where a line leaves something out. (2) The first run waits five minutes. A run archives at most 25 entries, and if more are waiting the next one follows after a minute. (3) For a Codex session the watcher asks the reader for Codex screens that Instar already has, before it presses Enter, and remembers a resting session until its screen changes. (4) The review that already names the owner looks at a new request at its next tick, about ten minutes, instead of once a day. A request that names no project gets the project of its own conversation.
3. **Left out:** (1) A new setting, a new route, and an automatic marking of restored messages. (2) A new setting, and any change to the index, the rate limit of the journal or the rule for what counts as old. (3) Everything about Claude sessions, the time after which a session counts as quiet, and every text. (4) A new route, setting, job or list, and any way for a session to set a state. Messages from the past keep to the daily review.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A restored message of the operator that is marked as lasting stands in the text too, and a sign shows where a line leaves something out | group-old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.md | upgrades/side-effects/old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.eli16.md |
| The first run waits five minutes, a run archives at most 25 entries, and the next one follows after a minute | group-old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.md | upgrades/side-effects/old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.eli16.md |
| The watcher of quiet sessions asks the existing reader for Codex screens first and remembers a resting session until its screen changes | group-old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.md | upgrades/side-effects/old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.eli16.md |
| The existing review looks at a new request at its next tick, and a request that names no project gets the project of its own conversation | group-old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.md | upgrades/side-effects/old-wishes-old-follow-ups-resting-sessions-and-new-requests-are-handled-right.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was observed on running servers or counted in their records, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A restored message whose sender was not recorded stays out.
2. **Under-block:** Restored messages have to be marked first; without a mark nothing changes. The sign says that something is missing, not how much. A long list takes longer: about an hour for more than a thousand entries. A server that is restarted every few minutes does not clean up; its list stays as it is. A Codex session that hangs behind exactly the empty prompt would count as resting until its next output; no such screen is known. Sessions of other programs are judged as before. A request that belongs to another project than its conversation, and does not say so, gets the project of the conversation.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The heading and the signs take room from a text of fixed size, so in a very full text one more old line is counted instead of shown. At most one run is planned beside the regular interval, so no second chain of runs can start. A resting session does not count as being recovered, so the clean-up of idle sessions still reaches it. A request looked at early is looked at again by the daily review; if nothing changed, it is not judged again.
6. **External surfaces:** the text that is staged on the machine for the agent after a compaction; the agent's other machines get the notes about archived entries in small groups; fewer notices to the person, and one new word in the watcher's record; the request record shows the owner and the project of a new request sooner.
7. **Multi-machine posture:** machine-local by design, as in the members' records: each machine builds its own text, cleans its own list and watches its own sessions; the review of requests runs only on the machine that holds the lease, as before; the notes about archived entries reach the other machines as before.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The text after a compaction, the clean-up and the review of requests belong to the server and are the same for claude-code, codex-cli and gemini-cli. The watcher of quiet sessions asks the screen reader of codex-cli for codex-cli sessions only; claude-code and gemini-cli sessions are judged as before.

## Self-action

unbounded-self-action: the existing clean-up gets a later first run and at most one planned next run; no new job is added.

## Tests

- Four cases fail without the change, by the names written down before the run: one on the restored wishes, three on the sign.
- One case fails without the change: all entries were gone before the five minutes were over.
- Exactly eight of the 17 cases in the two test files of this change fail without it, as planned.
- Exactly three cases fail without the change, as planned.

## 6b. Operator-surface quality

No new button. The text the agent reads after a compaction marks restored and shortened lines.

## 6c. Delight the user

The agent answers right after a restart, has the older wishes in front of it, and a new request has its responsible session within minutes.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The clean-up of old follow-ups runs in portions: at most one next run is planned at a time, each archives at most 25 entries, and it ends when none is left. A new request is looked at once at the next tick of the existing review; after a failed pass the usual interval counts. No other loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026, every run completed; every point is answered in the member's record: two runs, one for the wishes and one for the sign, six points, one repaired, the others answered in the record, one run on the final idea, six findings, one repaired (never more than one planned run), the others answered in the record, one run for the resting sessions, four possible points, all answered in the record, one run for the new requests, five possible points, one repaired (no repeat at every tick after a failed pass), the others answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Lasting wishes that were lost and restored stand before the agent again after a long conversation is condensed

### Summary of the change

Tier 1, three source files. `standingPacket.ts`: `renderLastingText` adds restored messages with a lasting mark to the list it is given and sorts by time, then row number; the rule "every ledger entry on it was replaced or withdrawn" is one function now, used twice. It asks an entry for the message it came from when the ledger bound no row to it, as it does for every restored message. `userCorpus.ts`: `restoredIsOperators` asks of the stored row what a live row is asked (known sender is the operator, not forwarded), through `classifyRow` itself. `standingPacketBoot.ts` connects the two. `lastingWordsOf` in `userCorpus.ts` returns one string instead of a list of passages, with `…` wherever the message goes on before, between or after them; the heading explains the sign, and the old separator ` // ` is gone.

### Decision-point inventory

One rule, no model: may this restored message stand in the second text. It fails closed: no sender, no resolver or no mark means it stays out.

### 1. Over-block

A restored message of the operator whose sender was not recorded stays out.

### 1b. Simplest robust route

Giving restored messages the operator's label would be less code, but every other reader would then take an old message for a fresh instruction. The label stays, and only this one text asks further.

### 2. Under-block

- The program marks only live messages. Restored ones have to be marked by a separate run; without it this change has no effect.
- A restored wish that was replaced by a later word, but whose replacement stands in no ledger, still stands there. Newer lines stand above it, the heading says the newer one counts, and the line names its age.
- The sign says that something is missing, not how much or how important it is. A single comma between two passages is marked too. A sign the operator wrote himself looks the same.
- The text keeps its size; what does not fit is counted in one number with the rest.

### 3. Level-of-abstraction fit

The question who wrote a message stays where it is answered for live messages.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the text informs the agent. A restored message still has no authority and opens no gate.

### 4b. Judgment-point check

No judgment is added or replaced.

### 5. Interactions

- The full packet counts left-out messages since #5335; that line stands unchanged.
- The heading and the signs take room from a text of fixed size. On a copy of the fullest real text one old line moved from shown to counted.
- Live messages without a time go to the end of the list, by row number.
- Cost: one question to the store for each restored lasting message; for the conversation with the most of them this took 4 ms on a copy.

### 6. External surfaces

None. No route, message or setting. The staged file holds the operator's own words, on his own machine, as before.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

He does not have to repeat what he said before the messages were lost, and half a sentence of his is no longer taken for the whole rule.

### 7. Multi-machine posture

Machine-local by design: the text is built where the conversation runs, from that machine's store. Marks do not travel; a second machine needs its own.

### 8. Rollback cost

Revert the commit. The next turn writes the text without restored lines.

### Self-action

None is added.

### Seen before

- **Searched:** the history of standingPacket.ts, userCorpus.ts and the history import, on 2026-12-26
- **Found:** the import of lost messages gives them no authority on purpose; the second text (#5315) took only live ones
- **Differs:** neither looked at a restored message that is lasting

### Evidence pointers

- A list of lasting decisions, made by a session that did not write this change, was counted on copies of real conversations: without the change most were missing, with it nearly all stand in the text. Most second texts that were empty are filled. The restored lines pushed nothing out that stood there before; the signs cost one old line in the fullest text.
- 21 test files that name the changed modules, with the files every source change needs, passed on a second machine, joined with main: 286 unit, 22 integration and 9 end-to-end cases, none skipped.
The old program with the new and changed cases fails exactly four, by the names written down before the run: one on the restored wishes, three on the sign.
A wish taken back later was tried with the real ledger and a real store, outside the tests: an earlier version of this change showed it again, this one does not.
The type-check is green on the same source joined with main; since then one expected text in a test changed, one string for another.
- Not proven yet: the same count on the live server, and that an agent looks up the whole message more often because of the sign.

### Constitutional review

The restored wishes and the sign were checked one after the other, before they were joined. The restored wishes: four points. None names a harm that the change adds; one is answered by the store itself.

- "A message with one withdrawn and one valid decision still stands there whole." True, and on purpose: leaving it out would lose the decision that still holds. Live messages have followed the same rule since it exists. The ledger in the same text says which entry was withdrawn.
- "The author is looked up among ten rows and the last one is taken." The store allows a message number only once in a conversation (`UNIQUE(message_id, topic_id)`), so there is one row to find. The number ten is the one the text's own reader already uses.
- "Fixed sizes can leave out a long or old decision." True, and older than this change. The limit comes from the engine, which passes on only so many characters after a compaction. What does not fit is counted, and the text tells the agent to search the history before it decides.
- "Restored messages must be marked first, and the program does not do it." True, and said plainly in the summary, the release note and the record. Losing and restoring messages is rare. Marking them in the program would add a model run over old messages to every start; that is more than the case is worth.

The sign, checked on its first version: two points.

- "A full stop is always taken as meaningless; .5 would turn into 5 unseen." Right, and repaired: only the full stop that ends a sentence is not marked. A case covers it.
- "The fixed limits of characters can leave out a whole instruction although there is room." This is older than this change and not touched by it. The limit is the size the engine passes on after a compaction; what does not fit is counted, and the text says where to look. This change makes the omission inside a line visible as well.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt, schedule or call is added.

### Second-pass review

**Reviewer:** Ladder Operations

Read by Ladder Operations, who did not write it, in three rounds. Repaired on the way: a restored message could have come from another person or have been forwarded; a decision the ledger calls withdrawn could have come back, first in general and then in the shape the real ledger writes for a restored message (found by a second reader; the case now lets the real ledger write the entry); the sign stood between neighbouring passages where nothing was missing.

## Member: The clean-up of old follow-ups works in small portions and not during a server start

Tier 1. Files: src/core/EvolutionManager.ts, tests/unit/evolution-action-auto-expiry-ledger.test.ts, upgrades/next/late-first-sweep.md (release note).

- **Harm removed.** The server was silent for minutes at a start, seen once, with 694 old actions. Measured beside it: with a long list most notes for the other machines are dropped.
- **Smallest change.** The first run waits five minutes; a run archives at most 25 actions and, if more are waiting, the next one follows after a minute.
- **Left out on purpose.** No new setting, no change to the index, its cache or the journal's rate, and none to what counts as old.

### Review

- **Both parts are needed.** The delay alone would still hold the server for seconds and lose the notes. Batches alone would still fall into the start, where 25 actions take about five seconds.
- **Over-block / under-block.** Nothing is refused or allowed. The rule for old actions is the same.
- **Five minutes is a time, not a proof.** Starts take well under two minutes. If the index is not ready or not trusted, a batch of 25 costs seconds, not minutes.
- **A long list takes longer.** 1,225 actions need 49 minutes. They have been untouched for weeks.
- **Notes that are still dropped.** Other writes of the same minute share the journal's rate. A dropped note leaves the action open on the other machine's view, as it could before; the archive itself is not affected.
- **Failed archive.** As before nothing leaves the list, and no next batch is planned; the regular run tries again.
- **Restart in between.** The rest stays in the list and goes on after the next start. Nothing is archived twice.
- **The review ledger.** A run that archives writes only its own batch; the number of all old actions stands beside it. The trial mode still lists all of them in one line.
- **Short-lived servers.** A server that restarts more often than every five minutes does not clean up. Nothing is lost.
- **Shutdown.** Neither timer keeps the process alive.
- **Signal and authority.** See docs/signal-vs-authority.md. No decision changes.
- **Interactions.** At most one run is planned beside the regular interval. A regular run that falls between two batches archives its own 25 and starts no second chain.
- **External surfaces.** The other machines get the notes in small groups.
- **Multi-machine posture.** Machine-local by design: each server cleans its own list; the archived actions are passed on as before.
- **Rollback.** Revert the commit. No stored form changes.

### Seen before

- **Searched:** the clean-up's own papers and tests, the index's rebuild, the journal's rate limit and every caller of the clean-up.
- **Found:** the clean-up was built and extended in trial mode, where nothing is archived and nothing is passed on.
- **Differs:** the cost only appears in a run that really archives a long list.

### Constitution check

A first version had only the delay. Measuring it showed that this was not enough, so the text changed and was checked again: 113 standards, six findings.

- **Capacity Safety: No Unbounded Self-Action.** Right, and changed: a regular run could have started a second chain of batches. Now at most one run is planned, and the test counts the timers.
- **Verify the State, Not Its Symbol; Judgment Within Floors (two).** Not changed: five minutes and 25 are chosen with a wide margin and not derived. A clean-up of actions untouched for weeks loses nothing by it, and a batch that meets a missing index costs seconds.
- **Cross-Machine Coherence.** Partly right: what the journal may still drop is said above. It was nine in ten before.
- **Bug-Fix Evidence Bar.** The proof on a running server comes with the next machine on which the clean-up is switched on; its start and its batches are timed there.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A Codex session that has finished its turn is no longer called stuck

- **Harm:** a Codex session that has ended its turn and waits for its next message is reported to the person as possibly stuck. The watcher knows a waiting session only by three lines of text that Claude shows and Codex does not. In one agent's own record since 22 November, 400 of 587 such verdicts could be checked, and in all 400 the turn had ended. 187 cannot be told.
- **Smallest change:** for a Codex session the watcher asks the reader for Codex screens that Instar already has, asks before it presses Enter, and remembers a resting session until its screen changes.
- **Left out on purpose:** everything about Claude sessions; when a session counts as quiet, the check for running work and for helpers, what happens in a Codex session with a draft, a dialog or a running turn, and in any session whose screen cannot be read, the limits, the restart setting, and every text. A resting Claude session is still found again and gets a press of Enter each time, as before: its prompt lines are on the screen also when an unsent text stands in the input line, and that text must still get its Enter.

### Summary of the change

ActiveWorkSilenceSentinel asks isRestingSession before the nudge and again before a notice. buildActiveWorkSilenceDeps answers it for Codex only, with codexComposerIdleReading on a fresh full screen; only confirmed-idle counts. A resting session is remembered until it prints something. Resting does not count as recovery, so the clean-up of idle sessions still reaches it. Tier 1.

### Decision-point inventory

Whether a quiet Codex session is called stuck. It is decided by the live screen, as before, now with the reader made for it. Anything uncertain is not resting.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

If a hanging Codex session showed exactly the empty prompt with the cursor at its start and no sign of a running turn, it would count as resting. No such screen is known. Its next output ends the rest.

### 3. Level-of-abstraction fit

Simplest sound route: the watcher itself, where the verdict is made. The reader of the Codex screen stays where it is and is shared.

### Framework generality

claude-code: nothing changes. codex-cli: judged by its own reader, only a confirmed resting screen counts. gemini-cli and others: judged as before by the same three lines, which they do not show, so nothing changes for them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The clean-up of idle sessions spares sessions that are being recovered; a resting session does not count as such, and a case holds this. The resting check reads the screen itself, so it does not depend on the watcher's other capture, which gives a second asker nothing. Resting Codex sessions are read one after another.

### 6. External surfaces

Fewer messages to the person. No page, no route and no setting changes. The watcher's record gets one new word.

### 7. Multi-machine posture

Each machine watches its own sessions, as before. Nothing is shared or stored.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The verdict rests on what the screen of that program really shows, and uncertainty still leads to a notice. Counted on 26 December 2026 in one agent's own watcher record since 22 November, beside times and kinds of entries in its session files: 587 verdicts, 400 checkable, in 400 of them the turn had ended. Whether the task was finished is not known and not claimed. After installation the same record shows the effect: each remembered rest writes one line "suppressed_resting".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The remembered rest ends when the session prints something, when its screen cannot be observed, or when the session is gone. Nothing is stored on disk.

### Evidence pointers

tests/unit/monitoring/ActiveWorkSilenceSentinel-resting.test.ts, tests/integration/quiet-codex-session-watch.test.ts. Counted on 26 December 2026 in one agent's own watcher record since 22 November, beside times and kinds of entries in its session files: 587 verdicts, 400 checkable, in 400 of them the turn had ended. Whether the task was finished is not known and not claimed. After installation the same record shows the effect: each remembered rest writes one line "suppressed_resting".

### Seen before

- **Searched:** the watcher, its wiring, every reader of a Codex screen, the tests, the specifications, what has landed on these files, and open changes.
- **Found:** the reader for a resting Codex screen exists and is in use for delivering messages. The watcher never asked it.
- **Differs:** the neighbouring change about the words of these notices changes texts only. This one is built on it.
- **Its own change:** after a notice a session is not watched again until the server restarts. That has its own order, an owner and a draft built on this one.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Are other programs left out?** Gemini and others are judged as before, by lines they do not show. In the record that was read, every wrong verdict that could be checked was a Codex session. Nothing is claimed about the others: no reader for their resting screen is built here, and a session of theirs that rests can still be reported.
- **Is an empty prompt taken as proof of rest?** For Codex four things must hold together on a fresh screen: the untouched placeholder, the cursor at its start, no sign of a running or waiting turn, and a screen that did not change while it was read. The point stays true in one respect: a session that hangs behind exactly this screen would not be reported. No such case is known, and new output or an unreadable screen ends the rest. Against it stand 400 wrong notices out of 400 that could be checked.
- **Is work put off without a trace?** The point was fair. That a session is not watched again after a notice has its own order since 26 December 2026, with an owner and a finished draft that is built on this change.
- **Is the real screen proven?** Not by these tests, and the paper says so. The reader was made from screens of a real Codex 0.177.3 and is in use for delivering messages. On 26 December 2026 another session of this project tried it on one real session of Codex 0.180.0: an empty screen and the screen after an interrupted turn were recognised as resting; working, working with a message waiting, and a half-typed draft were not. The screen after a turn that ended normally was recognised as resting twice. Both answers were one word long; a long answer that fills the screen was not seen. If its screen were not recognised, the session would be reported as before; nothing would get worse. The watcher's record shows after installation how many rests were remembered.

### Second-pass review

**Reviewer:** No Security Stalls and Ladder Operations, which did not build the change; both read the whole of src in it. Project Alignment read the meaning on its own.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. A Claude session gets the answer "not resting" at once, so its Enter and its notice stay as they are. An earlier version would have kept a Claude session with an unsent text from getting its Enter; that was found in a reading ahead and taken out.
2. Codex is asked with its own reader on a fresh screen. A draft, a dialog, a running turn or a helper at work answers no, and so does anything that cannot be read.
3. After each wait the same record of the session is checked again before anything is done.
4. A rest is remembered and ends by a changed screen, by a screen that cannot be observed, or by output later than at the finding. A later freeze is found.
5. A resting session does not count as being recovered, so the clean-up of idle sessions still reaches it.
6. Limit: the screens are read one after another, each for at most about two seconds. Only if more than about 25 Codex sessions gave no reading at the same time could the next look at a session start beside the first one, and its notice could then come twice.
7. The repeated Enter in resting Claude sessions is not solved here.
8. The tests prove what the watcher does with a given screen. A real session of Codex 0.180.0, read by another session of this project on 26 December 2026, was recognised as resting after a finished turn; a long answer that fills the screen was not seen. After installation the watcher's record then shows how many rests were remembered.

Tier 1. Runtime file: src/monitoring/ActiveWorkSilenceSentinel.ts, src/monitoring/sentinelWiring.ts, src/commands/server.ts. Test file: tests/unit/monitoring/ActiveWorkSilenceSentinel-resting.test.ts, tests/integration/quiet-codex-session-watch.test.ts.

- **Harm removed.** A Codex session that has ended its turn and waits for its next message is reported to the person as possibly stuck. The watcher knows a waiting session only by three lines of text that Claude shows and Codex does not. In one agent's own record since 22 November, 400 of 587 such verdicts could be checked, and in all 400 the turn had ended. 187 cannot be told.
- **Smallest change.** For a Codex session the watcher asks the reader for Codex screens that Instar already has, asks before it presses Enter, and remembers a resting session until its screen changes.
- **Left out on purpose.** Everything about Claude sessions; when a session counts as quiet, the check for running work and for helpers, what happens in a Codex session with a draft, a dialog or a running turn, and in any session whose screen cannot be read, the limits, the restart setting, and every text. A resting Claude session is still found again and gets a press of Enter each time, as before: its prompt lines are on the screen also when an unsent text stands in the input line, and that text must still get its Enter.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the screen cannot be read three times in a row, or the check fails, the session does not count as resting, and the key press and the notice follow as before.
- **Does the server wait?** No. Up to three readings of one screen, at most 750 milliseconds each, and only for a Codex session that has been quiet for half an hour.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches its own sessions, as before. Nothing is shared or stored.
- **External surfaces.** Fewer messages to the person. No page, no route and no setting changes. The watcher's record gets one new word.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the watcher, its wiring, every reader of a Codex screen, the tests, the specifications, what has landed on these files, and open changes.
- **Found:** the reader for a resting Codex screen exists and is in use for delivering messages. The watcher never asked it.
- **Differs:** the neighbouring change about the words of these notices changes texts only. This one is built on it.
- **Its own change:** after a notice a session is not watched again until the server restarts. That has its own order, an owner and a draft built on this one.

### Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Are other programs left out?** Gemini and others are judged as before, by lines they do not show. In the record that was read, every wrong verdict that could be checked was a Codex session. Nothing is claimed about the others: no reader for their resting screen is built here, and a session of theirs that rests can still be reported.
- **Is an empty prompt taken as proof of rest?** For Codex four things must hold together on a fresh screen: the untouched placeholder, the cursor at its start, no sign of a running or waiting turn, and a screen that did not change while it was read. The point stays true in one respect: a session that hangs behind exactly this screen would not be reported. No such case is known, and new output or an unreadable screen ends the rest. Against it stand 400 wrong notices out of 400 that could be checked.
- **Is work put off without a trace?** The point was fair. That a session is not watched again after a notice has its own order since 26 December 2026, with an owner and a finished draft that is built on this change.
- **Is the real screen proven?** Not by these tests, and the paper says so. The reader was made from screens of a real Codex 0.177.3 and is in use for delivering messages. On 26 December 2026 another session of this project tried it on one real session of Codex 0.180.0: an empty screen and the screen after an interrupted turn were recognised as resting; working, working with a message waiting, and a half-typed draft were not. The screen after a turn that ended normally was recognised as resting twice. Both answers were one word long; a long answer that fills the screen was not seen. If its screen were not recognised, the session would be reported as before; nothing would get worse. The watcher's record shows after installation how many rests were remembered.

### Framework generality

claude-code: nothing changes. codex-cli: judged by its own reader, only a confirmed resting screen counts. gemini-cli and others: judged as before by the same three lines, which they do not show, so nothing changes for them.

## Member: A new request gets its responsible session and its project within minutes

- **Harm:** A person's new request is recorded within seconds but has no owner and no project until the daily review at night. On 26 December 2026 no entry of the record had either. The project was filled only when the request named one, which about half of them did, although nearly all were written in a project's own conversation.
- **Smallest change:** The review that already names the owner looks at a new request at its next tick, about ten minutes, instead of once a day. A request that names no project gets the project of its own conversation, by the rule the owner lookup already used.
- **Left out on purpose:** No new route, setting, job or list. No way for a session to set a state. Old messages keep to the daily review and its share of the day. A promise is still joined only by its message number, never by a guess.

### Summary of the change

IntentReview.tick runs the light pass when an open request was never checked and the last pass did not fail, and the light pass takes those requests. projectOf gives the project a request names, else the one of its conversation; evaluate writes it and ownerSessionFor uses it.

### Decision-point inventory

Which request is looked at early: one that is open, was never checked and is not from the past. Which project counts: the named one, then the one of the conversation, then none.

### 1. Over-block

Only open requests that no pass has looked at are taken early, and each only once. A lasting rule is never judged. A conversation that belongs to no project leaves the field empty. A named project that the agent does not know counts as not named, as it already did when the owner was looked up.

### 2. Under-block

A request that belongs to another project than its conversation, and does not say so, gets the project of the conversation. A promise is joined to a request only when it carries the message number; that is unchanged.

### 3. Level-of-abstraction fit

Simplest sound route: The review is the only writer of both fields. It is asked sooner; no second writer was added.

### Framework generality

The record reads messages and projects, not a session of a certain kind. It works the same for any agent framework.

### 4. Signal and authority

The record names who is responsible. It does not start, close, approve or send anything by that. A request that is overdue goes to its owner session once, by the rule that existed before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The judgment of the state is the existing one, by a model with its fixed limits. When to look and which project counts are plain facts and need no judgment.

### 5. Interactions

A request looked at early is looked at again by the daily pass, which reads more; if nothing changed, it is not judged again. When a read or the model does not answer, the review writes its labelled fallback as before, so the request counts as looked at. When a whole pass breaks off, the next one comes after the usual four hours, and after a day of failures the review pauses, as before.

### 6. External surfaces

None for the person. A session can see the owner and the project of a new request sooner in the request record. Requests can be listed by project where the field was empty before. The note about effort spent elsewhere counts these projects as asked for.

### 6b. Operator-surface quality

No page, message or button changes.

### 7. Multi-machine posture

Only the computer that holds the lease runs the review, as before. The record is shared between the computers as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A new request has an owner within minutes. Whether that holds on the running record is read after the installation. Tests with invented requests: after a daily review a new request has its owner session at the next tick, and the tick after that does nothing; an old request is left to the daily review; the project of the conversation is entered, a named project wins, and a conversation without one leaves the field empty; a request that was checked before its project was known gets the project later without a second judgment; after a failed pass the next tick does nothing and the usual interval counts.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry: the tick that exists starts the pass that exists. Every check writes the time of the check, also when the model does not answer, so a request starts at most one early pass. The case "the next tick after the daily pass checks a new request and names its owner session, once" in tests/unit/intent-alignment-review.test.ts proves that the following tick does nothing.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. Tests with invented requests: after a daily review a new request has its owner session at the next tick, and the tick after that does nothing; an old request is left to the daily review; the project of the conversation is entered, a named project wins, and a conversation without one leaves the field empty; a request that was checked before its project was known gets the project later without a second judgment; after a failed pass the next tick does nothing and the usual interval counts.

### Seen before

- **Searched:** every writer of the owner and the project in the request record, and every reason that starts a pass early.
- **Found:** one writer, the review. A repeat, a check-in and a complaint already started a pass early, a new request did not. The owner lookup already fell back to the project of the conversation, the project field did not.
- **Changed:** the same tick, the same pass, and one lookup now serves both fields.

### Constitution check

One completed run, five possible points. One led to a change in the code, four are answered here.

- **No unbounded loops:** right, and changed. A pass that failed would have been tried again at every tick. Now the usual four hours count after a failure, and a test holds it.
- **Intelligence infers, keywords only guard:** the project a request is about is still inferred by the model when the message is read. Only when it names none does the conversation count, and that is a fact about where the request was written. The owner was already found that way; the field now says the same.
- **Verify the state, not its symbol:** right that an entry judged by the fallback counts as looked at. That is older than this change and is marked on the entry as a fallback. The daily pass reads more than the early one, so it judges again when it finds something else.
- **Judgment within floors:** the early look is an addition. Everything that led to another look before still does: a later message, a passed time, the daily pass.
- **Observability:** the record keeps the time a request was made, the time of its check, its owner and its project. The first reading on the running record is planned for the day after the installation and compares with 26 December.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change.

**Verdict:** PASS on the code, on 26 December 2026, by reading the source, the whole review file and the way the record is put together, without a blocker. The proof is the run named in this record, not this reading.

1. No endless repeat in the normal case: lasting rules, done and withdrawn requests do not count as open, and every other path writes a time of the check, also when the model does not answer.
2. The reader named one limit: a read that breaks off a pass made it try again at every tick. That is repaired since; after a failed pass the usual four hours count until one succeeds. The reader read this again and the PASS holds.
3. Messages from the past stay with the daily pass, in the tick and in the pass itself.
4. The project that is added later copies the earlier judgment with its time and changes nothing else. A stuck request is still sent once per episode, so more early passes do not mean more messages.

A second session, Increasing Throughput, read the change on the same day and had no finding.

Tier 1. Runtime file: src/intentAlignment/IntentReview.ts. Test file: tests/unit/intent-alignment-review.test.ts. docs/specs/user-intent-alignment.md already says that the light pass runs on events; it stays as it is.

- **Harm removed.** A person's new request is recorded within seconds but has no owner and no project until the daily review at night. On 26 December 2026 no entry of the record had either. The project was filled only when the request named one, which about half of them did, although nearly all were written in a project's own conversation.
- **Smallest change.** The review that already names the owner looks at a new request at its next tick, about ten minutes, instead of once a day. A request that names no project gets the project of its own conversation, by the rule the owner lookup already used.
- **Left out on purpose.** No new route, setting, job or list. No way for a session to set a state. Old messages keep to the daily review and its share of the day. A promise is still joined only by its message number, never by a guess.
- **Over-block and under-block.** Only open requests that no pass has looked at are taken early, and each only once. A lasting rule is never judged. A conversation that belongs to no project leaves the field empty. A named project that the agent does not know counts as not named, as it already did when the owner was looked up.
- **Failure.** When a read or the model does not answer, the review writes its labelled fallback as before, so the request counts as looked at. When a whole pass breaks off, the next one comes after the usual four hours, and after a day of failures the review pauses, as before.
- **Does the server wait?** No. The tick reads the record it already read; the check of one request is the one that ran at night before, with the same limits.
- **Layer and authority.** The record names who is responsible. It does not start, close, approve or send anything by that. A request that is overdue goes to its owner session once, by the rule that existed before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer that holds the lease runs the review, as before. The record is shared between the computers as before.
- **External surfaces.** None for the person. A session can see the owner and the project of a new request sooner in the request record. Requests can be listed by project where the field was empty before. The note about effort spent elsewhere counts these projects as asked for.
- **Rollback.** Revert the commit. Owners and projects already entered stay and are correct.

### Seen before

- **Searched:** every writer of the owner and the project in the request record, and every reason that starts a pass early.
- **Found:** one writer, the review. A repeat, a check-in and a complaint already started a pass early, a new request did not. The owner lookup already fell back to the project of the conversation, the project field did not.
- **Changed:** the same tick, the same pass, and one lookup now serves both fields.

### Constitution check

One completed run, five possible points. One led to a change in the code, four are answered here.

- **No unbounded loops:** right, and changed. A pass that failed would have been tried again at every tick. Now the usual four hours count after a failure, and a test holds it.
- **Intelligence infers, keywords only guard:** the project a request is about is still inferred by the model when the message is read. Only when it names none does the conversation count, and that is a fact about where the request was written. The owner was already found that way; the field now says the same.
- **Verify the state, not its symbol:** right that an entry judged by the fallback counts as looked at. That is older than this change and is marked on the entry as a fallback. The daily pass reads more than the early one, so it judges again when it finds something else.
- **Judgment within floors:** the early look is an addition. Everything that led to another look before still does: a later message, a passed time, the daily pass.
- **Observability:** the record keeps the time a request was made, the time of its check, its owner and its project. The first reading on the running record is planned for the day after the installation and compares with 26 December.

### Framework generality

The record reads messages and projects, not a session of a certain kind. It works the same for any agent framework.
