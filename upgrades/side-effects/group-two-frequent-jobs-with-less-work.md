# Side-Effects Review — Group: the server does two frequent jobs with less work

**Version / slug:** `group-two-frequent-jobs-with-less-work`

**Change class:** correction — corrects: observed: on 25 December 2026, with many sessions open, the start of one terminal program per session every five seconds took about a quarter of the time the server spent in blocking calls; 130 and 157 full reads of the archive of learned things in five minutes on 25 December 2026, two of three only to save a note of less than 1 KB — surface: the time the server has to answer when many sessions are open and the comparison of learned things between machines

1. **Harm, one per member:** (1) Every five seconds the server checks whether each running session is still alive, and it started one terminal program per session for that. With many sessions open this took about a quarter of the time the server spent in blocking calls. (2) When two machines compare what they have learned, the server saves a small note before and after every page. For each note it read and checked its whole archive again, and could do nothing else in that time.
2. **Smallest change:** (1) The server asks once for all sessions. A session that this answer does not show as alive gets its own check as before, and every decision that a session has ended is made there. (2) The note is added to the notes already saved in their own small file. Only when that file is missing or damaged is the archive read, as before.
3. **Left out:** (1) the reading of the screen, a second start per session; there is no cache and no new setting. (2) how often machines compare, the pages, the check of every entry, and the form of both files.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only a session that this answer does not show as alive gets its own check | group-two-frequent-jobs-with-less-work.md | upgrades/side-effects/two-frequent-jobs-with-less-work.eli16.md |
| What the machines compare, and how often, stays the same | group-two-frequent-jobs-with-less-work.md | upgrades/side-effects/two-frequent-jobs-with-less-work.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A session that is missing, dead, a bare shell or shown in another window gets the single check. The archive is still read before the first request and at each page.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the shared question gets no answer, every session is checked singly, as today. A session that ends during a pass is noticed on the next one, five seconds later.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The shared question reads the sessions of claude-code, codex-cli and gemini-cli alike, and the rule that tells alive from ended is the existing one. The archive does not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The question for all sessions: without the change 33 of 34 cases of the test file pass and exactly the planned one fails; with it all 470 cases of the 20 named files pass (427 unit, 24 integration, 19 end to end), none skipped.
- The note: without the repair 39 of 40 cases of the test file pass and exactly the planned one fails; with it all 1268 cases of the 8 named files pass (1253 unit, 13 integration, 2 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

The server answers more evenly.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Both checks run as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the question for all sessions, two for the note.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The server asks once whether its sessions are alive

Tier 1. The file belongs to the session lifecycle, so a second reader looks at it before it lands. Files: src/core/SessionManager.ts, tests/unit/session-manager-is-session-alive-async-tristate.test.ts, upgrades/next/one-question-for-all-sessions.md (release note).

- **Harm removed.** About one program start per session every five seconds. For the liveness check one start remains, however many sessions run.
- **Smallest change.** One method that reads all sessions in one call, one line that calls it, one line that uses it.
- **Left out on purpose.** The reading of the screen, a second start per session. No cache, no new setting.

### Review

- **Over-block and under-block.** The shared answer can only say "alive". A session that is missing, dead, a bare shell or shown in another window gets the single check, and every "dead" comes from there, as today.
- **How old the answer is.** It is read at the start of a pass and can be a few seconds old for the last session. A session that ends in between is noticed five seconds later, on the next pass.
- **No answer, or a slow one.** Every session gets its single check, exactly as today. The same time limit applies.
- **One session.** With fewer than two sessions nothing changes.
- **The older way of asking.** When the non-blocking tmux setting is off, nothing changes.
- **Sessions of other agents on the same machine.** They appear in the list and are skipped by name. Nothing about them is written down.
- **Start commands.** Only the first 64 characters are asked for. The check needs to know only that it is not a bare shell.
- **Layer and authority.** See docs/signal-vs-authority.md. No new authority. The rule that tells alive from dead is the existing one, used unchanged.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine reads its own terminal sessions.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.
- **Test runs.** Without the change 33 of 34 cases of the test file pass and only the first new test fails, because the shared question is never asked. With it, joined with main: 427 unit, 24 integration and 19 end to end cases pass, none skipped. The second new test (no answer to the shared question) is green without the change too; it guards the fallback.
- **Note of the reviewer.** A bare shell writes its log line twice in that pass.

### Seen before

- **Searched:** the callers of the non-blocking liveness check and the uses of a list over all panes in src/core and src/monitoring.
- **Found:** four other places already read all panes in one call, one of them in this file for the process ids. This check was made non-blocking earlier and was cut from two calls to one per session. The start of a program still holds the server for some milliseconds each time.
- **Differs:** this removes the starts themselves instead of making each one shorter.

### Constitution check

One run on the full text, 112 standards, one finding.

- **Never Silently Cut the Data a Decision Depends On.** It asks why 64 characters of the start command are enough. The existing rule uses this text for one thing: when the program in the pane is bash, zsh or sh, it compares whether the start command is that same short word or empty. A text cut at 64 characters equals a word of at most four letters exactly when the whole text does. The verdict is therefore the same for every length, and the comment in the code now says so.

### Framework generality

The shared question reads the sessions of claude-code, codex-cli and gemini-cli alike, and the rule that tells alive from ended is the existing one, unchanged.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A note about another machine is saved without reading the whole archive

- **Harm:** when two machines compare their archives, the server saves a small note before and after every page. For each note it read and checked the whole archive again, and could do nothing else in that time.
- **Smallest change:** the note is added to the notes already saved in their own small file. Only when that file is missing or damaged is the archive read, as before.
- **Left out on purpose:** how often machines compare, the pages, the check of every entry, the reading of the archive before the first request and at each page, and the form of both files.

### Summary of the change

writeSyncPeer builds on readSyncPeers() and falls back to read().syncPeers. read() still merges both, so older notes inside the archive stay visible. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. A damaged archive still refuses every request, because the archive is read before the first one.

### 2. Under-block

If the archive is damaged during a visit, this is noticed at the import of the next page and no longer at the note before it. Nothing is stored from that page.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that writes a note.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The earlier change that asks the notes before a visit stays as it is; both join without a conflict.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine keeps its own archive and its own notes, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A note costs what a note is worth. On 25 December 2026, right after a start: 130 and 157 full reads in two windows of five minutes. One full read with its checks takes about 9 milliseconds on a quiet machine, reading the small file far less than a tenth of one. The gain, about two of three reads during a visit, is an estimate until it is installed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/evolution-archive.test.ts. On 25 December 2026, right after a start: 130 and 157 full reads in two windows of five minutes. One full read with its checks takes about 9 milliseconds on a quiet machine, reading the small file far less than a tenth of one. The gain, about two of three reads during a visit, is an estimate until it is installed.

### Seen before

- **Searched:** every place that reads the archive, the visit of a peer, the file with the notes, what landed on both, and open changes.
- **Found:** the notes already have a file of their own, and an earlier change asks it first whether a peer is due at all.
- **Differs:** that change helps while a peer is not due. This one is about the saving during a visit.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Each machine keeps its own archive and notes. Is information out of reach when another machine is away?** A note says only how far THIS machine has read from another one and when it may ask again. It means nothing to any other machine, so there is nothing to share. The learned entries themselves are what the machines copy to each other, and that is unchanged.
- **Could a note be lost without anybody noticing?** The place and the form of the notes are as before; this change only stops reading the archive beforehand. A missing or damaged file with notes is recognised, and the archive is used instead, as before. What a lost note costs is one repeated visit, in which nothing is imported twice. No learned entry is ever kept only in a note.

### Second-pass review

**Reviewer:** Increasing Throughput. It named the solution in its order and sharpened one test case, so this is not an independent reading. Ladder Operations reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The file with the notes has held all notes since its first writing. A note that stands only in the archive is not copied any more, but every reader still puts both together.
2. Before the first request the whole archive is read and checked. A damaged one stops the visit there, and at each page the import reads it again.
3. A missing or damaged file with the notes leads to the archive, as before.
4. The second case first ran on the old way, because no file with notes existed yet. It now starts with one that does not name the peer.
5. The count in the first case was traced by hand: three reads for each page with content, of which the change removes those for the notes.

Tier 1. Runtime file: src/core/EvolutionArchive.ts. Test file: tests/unit/evolution-archive.test.ts.

- **Harm removed.** When two machines compare their archives, the server saves a small note before and after every page. For each note it read and checked the whole archive again, and could do nothing else in that time.
- **Smallest change.** The note is added to the notes already saved in their own small file. Only when that file is missing or damaged is the archive read, as before.
- **Left out on purpose.** How often machines compare, the pages, the check of every entry, the reading of the archive before the first request and at each page, and the form of both files.
- **Over-block and under-block.** None known.
- **Failure.** A missing or damaged file with the notes leads to the archive, as before.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own archive and its own notes, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that reads the archive, the visit of a peer, the file with the notes, what landed on both, and open changes.
- **Found:** the notes already have a file of their own, and an earlier change asks it first whether a peer is due at all.
- **Differs:** that change helps while a peer is not due. This one is about the saving during a visit.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Each machine keeps its own archive and notes. Is information out of reach when another machine is away?** A note says only how far THIS machine has read from another one and when it may ask again. It means nothing to any other machine, so there is nothing to share. The learned entries themselves are what the machines copy to each other, and that is unchanged.
- **Could a note be lost without anybody noticing?** The place and the form of the notes are as before; this change only stops reading the archive beforehand. A missing or damaged file with notes is recognised, and the archive is used instead, as before. What a lost note costs is one repeated visit, in which nothing is imported twice. No learned entry is ever kept only in a note.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
