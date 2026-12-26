# Side-Effects Review — Group: computers with their own key answer each other, and a busy one no longer delays the start

**Version / slug:** `group-own-key-answered-and-start-not-delayed`

**Change class:** correction — corrects: observed: on 25 December 2026 one computer refused 93 and 159 questions of the leading one in two hours because of a different access key; the server stood 1.5 to 25 seconds at its start waiting for a round through all other computers, in seven starts of one day; 534 of 597 seconds of server freezes lay in no recorded call, and the line could not tell a wait from a missing processor — surface: the pages that show several computers of one agent and the server takes messages again sooner after a restart and the line about a freeze of the server

1. **Harm, one per member:** (1) A page that shows several computers of an agent asks each for its part. Many of these questions still carried the access key of the asking computer, so one with a key of its own refused them: 93 between 20:00 and 21:00 on 25 December 2026 and 159 in the hour after. The part was missing, and a notice said wrongly that the computer refuses all calls. (2) Messages wait while the server starts, and the start stood still until every other computer had answered one question. In seven starts of one day this took 2, 1.5, 11, 5.5, 25, 16 and 18 seconds. (3) In about seven hours the server stood still 292 times, 597 seconds together, and 534 of these seconds lay in no recorded call. The line could not say whether the main thread waited or other programs had the processor.
2. **Smallest change:** (1) Sixteen of these questions join the list of questions that computers sign and answer for each other, each with its exact address. The page about sign-in keys takes the asking computer from the checked signature. A test looks at every written-out question and fails if one is neither on the list nor a named exception. (2) The first round is started and the start goes on. A round that fails as a whole is written down, and the state says that the listener is there only when it is open. (3) The line about a freeze also says how often the process was interrupted and how often memory was read back from the disk.
3. **Left out:** (1) Two questions about orders, whose answer is too long for a signed one and needs a shorter list first; the team page, files and live streams of the app, and pages whose address is put together while running. (2) The rounds themselves, their order, their time limits, the practice mode and any new setting. (3) Any repair, threshold or verdict. The counts cover the whole process, so they are a hint; where the system does not count, the line leaves them out.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Each question joins the list of signed reads with its exact address, and a test finds a forgotten one | group-own-key-answered-and-start-not-delayed.md | upgrades/side-effects/own-key-answered-and-start-not-delayed.eli16.md |
| The first SSH round runs beside the start, as every later one does | group-own-key-answered-and-start-not-delayed.md | upgrades/side-effects/own-key-answered-and-start-not-delayed.eli16.md |
| Two counts of the system for the same stretch stand in the line that exists | group-own-key-answered-and-start-not-delayed.md | upgrades/side-effects/own-key-answered-and-start-not-delayed.eli16.md |

The members share no file. Each was read alone by somebody other than its author: S1312 and S1336 by the session No Security Stalls, S1337 by Ladder Operations.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does. Signed calls between computers have their present switch.

## Side-effects questions

1. **Over-block:** A listed question with another or an additional part in its address is refused before it is sent, and so is a search text too long for a signed question. Until the first round is through, the state says that nothing is proven yet, which every user of it treats as a no, as before.
2. **Under-block:** Questions that are not on the list still go the old way and are still refused by a computer with another key. The server still waits at its start until its own listener is open or has failed; that needs no other computer. The counts cover all threads of the process and up to a tenth of a second before the freeze; a freeze shorter than a second is not seen, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. With signed calls switched off, the old address check stands in all five places as before. When a computer is asked where a quoted message comes from and its own record says that the message was removed, it also drops its pinned copy, as it does for its own questions. Two rounds at once are prevented by the present mark, and a stop during the first round works as during every later one. The beat, its timing and the limit of lines an hour stay as they are.
6. **External surfaces:** A computer with an older version does not know the new questions; its part is missing until it is updated; One new line in the local log of the SSH rounds when a round fails as a whole; The local log and the protected health answer carry two more numbers in a line they had before.
7. **Multi-machine posture:** the signed questions are about several computers: the one that answers needs this version too, and until then its part is missing, as it says; each computer runs its own SSH round and notes its own freezes.
8. **Rollback cost:** revert the commit, or one member's files. No migration; nothing is stored differently.

## Framework generality

Questions between computers, the start of the server and the line about a freeze belong to the server, before any session is involved; nothing here makes a difference between claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The signed questions: joined with main all 1,057 cases pass (876 unit, 163 integration, 18 end to end), none skipped; without the change exactly the 34 planned cases fail.
- The first SSH round: joined with main all 121 cases of 12 files pass (109 unit, 12 integration), none skipped; without the change exactly the two new ones of 14 cases fail.
- The line about a freeze: joined with main all 440 cases of 12 files pass (416 unit, 24 integration), none skipped; without the change exactly the two planned ones of 16 cases fail.

## 6b. Operator-surface quality

No new button and no new page.

## 6c. Delight the user

A page about several computers also shows the ones with a key of their own, the server is back sooner after a restart, and the reason of a freeze can be told.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The pages ask as often as before, the SSH round keeps its present step of one minute, and the line about a freeze keeps its present beat and limit.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 25 December 2026, all five runs completed; every point is answered in the member's record: three runs for the signed questions, the last with three points, answered in the record, one run for the first SSH round, three points, answered in the record, one run for the line about a freeze, three points, two of which led to a change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Sixteen more questions between computers are signed

- **Harm removed.** A page that shows several machines asks each of them for its part. Many of these questions still carried the access key of the machine that asks. A machine with a key of its own refuses that, rightly. Counted on one of our machines on 25 December 2026: 93 refused questions from 20:00 to 21:00 and 159 from 21:00 to 22:00. The pages then miss the part of that machine, and a notice says that it refuses all calls, although signed calls to it work.
- **Smallest change.** Sixteen of these questions join the list of questions that machines sign and answer for each other, each with its exact address. The passkey page needs to know who asks; the answering machine now takes that from the checked signature. A test looks at every written-out question to another machine and fails if one is neither on the list nor named as an exception with its reason.
- **Left out on purpose.** The two questions about orders and told orders, about 32 an hour: the list of orders is 3.5 MB on our leading machine and grows by about a quarter of a megabyte a day, and a signed answer holds at most 4. They need a shorter list first. And questions that must not be on the list: the team page (reading it can raise a notice to the owner), files and live streams of the app, and pages whose address is put together while running.

### Over-block and under-block

none known. One of the sixteen does a little more than read: when a machine is asked where a quoted message comes from and its own record says that the message was removed, it also drops its pinned copy of it. That is the clean-up it does for its own questions too; until now it did not happen for a refused question. Only the exact addresses on the list are accepted; the same address with another or an additional part is refused before anything is sent. Some questions still go the old way and are still refused by a machine with another key: orders and told orders, the team page, files and live streams of the app, conversation lists and search, chat, the secrets page of the app, the spend and token summaries, and the list of initiatives. The test sees only addresses that are written out where the question is sent.

### Failure modes

If a signed question is refused or fails, the part of that machine is missing and the page says so in its own words, as today; no key is sent instead. The same holds for an answer larger than 4 MiB or slower than 8 seconds, the limits every signed question already has, and for a very long search text with many special letters. If the passkey question arrives without a checked sender, it is refused with the reason.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, n/a. No new loop, timer or retry; every page asks as often as before.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several machines. The machine that answers needs this version too: an older one does not know the question, says so, and its part is missing until it is updated.

### Team posture

There is no new permission.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the earlier changes that made reads between machines signed, the notice about refused calls, and open changes that touch the same list.
- **Found:** several earlier changes moved other views to signed questions, one group after the other; the last one moved the usage numbers.
- **Differs:** none of them has these questions, and none has a test that finds a forgotten one.

### Constitutional review

Three runs on this record on 25 December 2026, all completed. The answer of the first was lost because its folder did not exist yet; the second gave five possible findings, the third, on the corrected record, three: the two limits again and the open rest.

- **Judgment Within Floors (4 MiB).** The limit is not new: it holds for every signed question since they exist, and protects the memory of both machines. Measured on our leading machine on this finding: the largest answers are 172 KB (account choices), 91 KB (quota) and 12 KB, so far below. One was not: the list of orders with 3.5 MB, growing every day. It was taken out of this change again, together with the question that belongs to it.
- **Judgment Within Floors (8 seconds).** Also the limit of every signed question today. Measured on this finding: every answer came within 0.6 seconds, one within 2.7.
- **Verify the State, Not Its Symbol.** Right about the first wording, which said "not reached" for everything. Corrected: the part is missing, and the page says so in its own words. The signed answer carries its reason (refused, too large, too slow).
- **Cross-Machine Coherence.** Right, and named in the record: conversation lists, search, chat and the summaries put their address together while running and still go the old way. Each needs its own reading of what may be asked. They are not worse than before, and this change does not claim them.
- **An Instar Agent Always Serves a Team.** The passkey question is asked by a machine, not by a person, and before this change too. It answers only to a paired machine of the same agent. What a person may see on the page is decided where the person is signed in, and that is not touched. New is only that the name of the asking machine now comes from the checked signature.
- **No Deferrals.** Right: the record named what stays open but no place where it is kept. Now it has one: action ACT-2779 with an owner and a date holds both, the two questions about orders (first a shorter list, then signed together) and the questions whose address is put together while running.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change (note 29ae811e)

Read at f7a652b3 on 25 December 2026, with the routes behind all sixteen questions: pass, by reading.

1. Fifteen only read. One, the question where a quoted message comes from, also drops the pinned copy of a message that the machine's own record shows as removed. That is right, and the record says so now.
2. There is no way past the signature for the passkey question. The name comes from the checked sender, a missing one is refused, and the page's own check for paired machines then runs on it. The old way with the key, without a name, still skips that check as before; it is not part of this change.
3. No key goes to a refused address. With signed calls switched off the old address check stands in all five places, and a listed address with a wrong addition is never sent with the key.
4. It is right to leave out the two questions about orders together.

Two notes that hold nothing: a search text of 500 mostly special letters can be too long for a signed question and is refused; and a machine on an older version does not know the new questions, so the refusals fall only when both sides are updated.

### Framework generality

The change is framework-agnostic: it is about messages between computers and has no branch on claude-code, codex-cli or gemini-cli.

## Member: The start of the server does not wait for other computers

Tier 1. Files: src/core/MutualSshRuntime.ts, tests/unit/mutual-ssh-hardening.test.ts, upgrades/next/ssh-first-round.md (release note).

- **Harm removed.** Messages wait while the start stands at `await this.tick()`.
- **Smallest change.** The first round runs like every later one: started, not waited for.
- **Left out on purpose.** The round's order, its time limits and its results.

### Review

- **Over-block and under-block.** Nothing is allowed or refused differently. Proof that is not there yet counts as missing, as before.
- **Who uses the state.** The two handlers for messages from other machines, the journal's proofs, the guard list, the health answer and the recovery route. All ask at the moment of use; none keeps a copy from the start.
- **Local listener.** Outside practice mode the start still waits until the machine's own listener is open or has failed. That needs no other machine.
- **State during a try.** While a round tried to open the listener again, the state said that it was there. That was so for a moment in every later round and would now be seen right after the start. The state now says so only when the listener is open; an existing test caught this.
- **Two rounds at once.** The existing mark `running` prevents it. A caller of `tick()` during a round gets its answer at once; the one test that relied on a finished first round now waits for the result.
- **A failing round.** The first one used to end the check until the next restart; a later one was a rejected promise that nobody caught. Both are now one line in the log, with the class of the fault only, and the next round tries again.
- **Stop during the first round.** The server can now be stopped while the first round runs. That was already so for every later round.
- **Layer and authority.** See docs/signal-vs-authority.md. No decision is added.
- **External surfaces.** The questions to the other machines are the same.
- **Multi-machine posture.** Each machine runs its own round. Old and new versions talk to each other as before.
- **Migration.** None.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the history of this file and of the server's start.
- **Found:** another wait of the same kind in the start, for the presence of the other machines, is being repaired in a change of its own.
- **Differs:** a different place and a different question.

### Constitution check

One run on the full text, 112 standards, three findings.

- **No Unbounded Loops.** The round's fixed step of one minute is not new, and a failing round costs no more than a good one: one line, as a good round in practice mode writes too. The loop ends with the server.
- **Judgment Within Floors.** The 15 seconds are not changed here. They no longer hold anything up.
- **Live-User-Channel Proof Before Done.** The time from the stop to the open server is measured at every installation of this server. The first start with this change is compared with the seven before it, and messages are taken from the moment the server is open.

### Framework generality

The round runs in the server, before any session of claude-code, codex-cli or gemini-cli is involved.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The line about a freeze tells a wait from a busy processor

Tier 1. Files: src/core/eventLoopSpans.ts, src/data/awareness/event-loop-freeze-attribution.md (the agent's guide), tests/unit/event-loop-freeze-attribution.test.ts, upgrades/next/freeze-kinds.md (release note).

- **Harm removed.** A freeze in which the main thread hardly computed has two possible causes with different repairs, and the record does not part them.
- **Smallest change.** Two counters that the system keeps anyway are read at each beat and their growth is written into the line that exists.
- **Left out on purpose.** Any repair, any threshold and any verdict. The third counter (processor given up by itself) stayed at zero for a lock and for a started program, so it would say nothing here.

### Review

- **Over-block and under-block.** Nothing is decided or refused here.
- **Limits of the counts.** They cover all threads of the process and up to 100 ms before the freeze. The guide says that they are a hint. A freeze shorter than a second is not seen, as before.
- **Cost.** About half a microsecond for each reading, ten readings a second.
- **Form of the line.** The two counts stand between the computed time and the largest sums. Nothing in the source reads the line by its form; one test did and is changed with it.
- **Systems without the counters.** Node returns zero there. A running process has always been interrupted at least once, so a total of zero means "not counted", and the line leaves both counts out.
- **Layer and authority.** See docs/signal-vs-authority.md. This is a signal only.
- **Interactions.** None: the beat, its timing and the limit of lines an hour stay as they are.
- **External surfaces.** The local log and the authenticated health answer, which carries the same text. Who may read that answer does not change: it carried the freeze line before, and two more numbers in it say nothing about a person or a conversation.
- **Privacy.** Two numbers, nothing else.
- **Multi-machine posture.** Machine-local by design: each server notes its own thread.
- **Migration.** None. The guide reaches present agents by the ordinary way.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the history of the freeze line and its tests.
- **Found:** earlier steps named the longest step, then the computed time and the largest sums, then memory cleaning.
- **Differs:** none of them parts a wait from a missing processor.

### Constitution check

One run on the full text, 112 standards, three findings.

- **Verify the State, Not Its Symbol.** Right, and changed: where the system does not count, the line no longer shows a zero that looks like a measurement. A test covers it.
- **Quantitative Claims Must Bind a Subject.** Right, and changed: the texts now say that the counts begin at the beat before, up to 100 ms ahead of the freeze.
- **An Instar Agent Always Serves a Team.** The readers of the health answer and its access check stay as they are. The same line was in it before.

### Framework generality

The beat runs in the server and does not ask which engine a session runs. The guide for the agent has one text for claude-code, codex-cli and gemini-cli.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
