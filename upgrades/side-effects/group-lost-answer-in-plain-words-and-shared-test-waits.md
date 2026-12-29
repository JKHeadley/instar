# Side-Effects Review — Group: a lost answer is named in plain words, and long test waits stand side by side

**Version / slug:** `group-lost-answer-in-plain-words-and-shared-test-waits`

**Change class:** correction — corrects: observed: in December 2026 the attention list filled every day with the entry that a reply needs delivery attention, which asked a person to look at something only the agent can repair, and on 27 and 28 December 2026 two of the four slowest test files each sat out the same 65 real seconds — surface: the attention list and the conversation lines about replies that did not arrive, and the full test run

1. **Harm, one per member:** (1) Every reply whose delivery ended without proof made an entry with a delivery state in it. It named no conversation in plain words, there was nothing the person could do, and it stayed although a newer answer had long arrived. (2) Two of the four slowest files of a full run wait the same 65 real seconds, one case waits 20 seconds for a silent server and three wait 5 seconds each for a silent computer.
2. **Smallest change:** (1) The entry first asks a question the sender asks elsewhere already: did a newer reply arrive in the same conversation? Then there is no entry, and an open one closes. Otherwise it says in plain words which conversation lost an answer. LIVE: on with the installation. (2) The three cases with the real 65 seconds stand in one file and wait side by side. The other four wait with a shorter limit and check that the program asked for its own full one. LIVE: on with the landing, in the test runs only.
3. **Left out:** (1) Replies that were handed to another machine keep their old words for now; they follow as their own change. Entries that are open today keep their words until they close. (2) No case is taken out and none asks less. The program is not touched.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A lost answer is named in plain words, and not at all once a newer one arrived | group-lost-answer-in-plain-words-and-shared-test-waits.md | upgrades/side-effects/lost-answer-in-plain-words-and-shared-test-waits.eli16.md |
| Tests that wait for a real minute share it, and tests with a silent partner give up sooner | group-lost-answer-in-plain-words-and-shared-test-waits.md | upgrades/side-effects/lost-answer-in-plain-words-and-shared-test-waits.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one tells a person in plain words which conversation lost an answer, and only while no newer one arrived, and one lets the slowest tests wait together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the lost reply a revert does. For the shared waits a revert does.

## Side-effects questions

1. **Over-block:** An entry can close although the newer answer spoke of something else; the session that wrote the lost reply is told in any case. None: nothing is held back.
2. **Under-block:** When the record of sent replies cannot be read, no entry is made in that round; the next round asks again. A newer answer that another machine sent is not seen, so the entry stays. A shorter wait could end too early on a very busy machine; ten runs in a row were green.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the owner alone sees these entries, as before. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The session is told first and the entry is made afterwards, so the entry never says that a session knows when it does not. Each of the three long cases has its own folder, identity and storage, so one that breaks does not spoil another.
6. **External surfaces:** The attention list of the owner; None.
7. **Multi-machine posture:** Each machine reports the replies it sent itself, from its own record. Test runs only.
8. **Rollback cost:** revert the commit, or one member's files. The old entry with its delivery state comes back; nothing is stored. The tests wait as long as before.

## Framework generality

The entry is the same for every engine. Test runs only; no engine is concerned.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The lost reply, joined with main, on 28 December 2026: without the change exactly the 16 planned cases of 67 fail. With it 230 files with 3,619 cases are green on Linux and 285 cases in 16 files on a Mac; ten cases that need an extra script were skipped.
- The shared waits, joined with main, on 28 December 2026: all 55 cases of five files pass. With the program damaged on purpose the cases fail as planned: four of 55, three of three, and one of three.

## 6b. Operator-surface quality

The attention list keeps its form; only the words of one kind of entry change. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats more often; fewer entries are made and they close by themselves. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The question for a newer reply existed for replies that got stuck before their start; the other entries did not ask it. Two of the three long cases stood side by side already; the third did not.

## Constitution check

Checked for each change between 26 and 28 December 2026 (two runs for the lost reply; one run for the shared waits), every run completed; every point is answered in the member's record: Two runs for the lost reply on 28 December 2026 with nine and eleven remarks; none changed the code, all are answered in its record, One completed run for the shared waits on 28 December 2026 with two findings; both are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A lost reply is told in plain words

### Three questions

1. **Harm removed, and how often:** every reply whose delivery ended without proof made an entry "A reply needs delivery attention" with a delivery state in it. It named no conversation in plain words, there was nothing the person could do, and it stayed although a newer answer had long arrived. Seen every day in December 2026.
2. **Smallest change:** the entry first asks the question the sender already asks elsewhere: did a newer reply of ours arrive in the same conversation? Then there is no entry, and an open one closes. Otherwise it says in plain words which conversation lost an answer. A reply still under way is no entry for the first half hour.
3. **Left out on purpose:** replies that were handed to another machine keep their old words for now; they are made in another place and follow directly as their own change, which is already ordered and dated. Entries that are open today keep their words until they close. The line "a reply is delayed" in the conversation stays as it is.

### What is known and what is inferred

- Known: "newer reply" means a reply of a session with a proof of arrival. A status notice does not count, so an entry can stay although a notice arrived later.
- Known: a reply that was stopped on purpose makes no entry when its session is gone. It stands in the retirement record.
- Known: the lookup for a newer reply runs in the store's own process, only for entries that are open or about to be made.
- Known: a conversation whose name is not known is described by the time the reply was written, when a time zone is set.
- Known: the lookup reads this machine's own send record. A newer answer that another machine sent is not seen, so the entry stays; that errs on the side of telling.
- Known: the entry carries the conversation it belongs to, but no page turns that into a link yet.
- Known: among several stopped replies of one conversation, the one stopped last decides whether a newer answer closes the entry.

### What changes

- `src/messaging/telegram-origin/SessionDeliveryReporter.ts`: when an entry is made, what it says, when it closes.
- `src/messaging/telegram-origin/SessionDeliveryNotice.ts`: the lines for the conversation, and the entry for replies that were never sent.
- `src/messaging/telegram-origin/TelegramOriginRuntime.ts`: the session is told first, so that the entry can say whether it knows.
- `src/messaging/telegram-origin/OriginStoreBackend.ts` with its two callers: the existing lookup for a newer reply, now usable for every reply.
- `src/commands/server.ts`: the wiring; the list of ids kept in memory is gone.
- The two specs that fixed the old words, and four test files.

### 1. Over-block

An entry can close although the newer answer spoke of something else. The person has then heard from us in that conversation, and the session that wrote the lost reply has been told in any case.

### 2. Under-block

When the store cannot be read, no entry is made in that round; the next round, five minutes later, asks again.

### 3. Level-of-abstraction fit

In the one place that makes these entries. The sender, its retries and its record are not touched.

### 4. Signal vs authority compliance

No permission is touched. Entries of this kind are shown to the owner only, as before; no member receives one, whatever conversation it names.

### 4b. Judgment-point check

None. Proof of arrival, state and time decide.

### 5. Interactions

The session is told first and the entry is made afterwards, so the entry never says that a session knows when it does not. A line that arrived in the conversation closes the entry, so the same loss is not told twice. After a restart nothing that was closed opens again, also when it was told in the older words.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set. An entry asks for nothing and is recorded without a message.

### 6c. Delight the user

The list no longer holds riddles. "An answer in “Roadmap” was lost" can be understood at once.

### Self-action
no new action. One kind of entry closes by itself, and fewer are made.

### Simplest robust route
simplestRobustRoute: Required outcome: a person learns once, in plain words, that an answer is missing, and only while it is missing. Failure prevented: an entry nobody can act on, or a loss nobody hears of. Guard: the cases hold both sides, a newer answer and none; an uncertain reply is never called "lost" or "not sent".

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: each machine reports the replies it sent itself, from its own send record. Replies handed to another machine are not touched here.

### Team posture
Who may see: unchanged, the owner only. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the send record, its reports, the specs on held and late replies, and the changes of the last days in the same files
- **Found:** the lookup for a newer reply, used so far only for a reply that got stuck before its start; the line for the conversation; the entry for replies never sent
- **Differs:** none of them asked whether the person already has a newer answer before making an entry

### Constitution check

The constitution check has run on the first text on 28 December 2026 at 14:51 (113 rules, nine remarks) and once more on this text at 17:39 (113 rules, eleven remarks, seven of them the same). None changed the code; three made the paper clearer.
- A newer reply may answer something else: true, and named under what goes too far. The session that wrote the lost reply is told in any case and decides whether to send it again.
- Thirty minutes before a slow reply becomes an entry: the same bound after which a held reply is no longer sent by itself. Before that it usually still arrives, and an entry would be wrong a moment later.
- The release bound of thirty minutes itself: older than this change and not touched.
- Reading the kind of an entry from its words: kept, since the entries already in the list have nothing else. The cases pin the old and the new words.
- Conversation names in the list: an entry of this kind is shown to the owner only; nobody else ever receives it.
- "Write there again": said only when no session could be told. Otherwise the agent does it itself.
- No way to the conversation: the entry names it and carries its reference; that no page makes a link of it is now named.
- A newer answer sent by another machine: now named; the entry then stays, so nothing is hidden.
- Replies handed to another machine: ordered as the next change, with its own date.
- One entry for every lost reply: as before. This change makes no further entries; it leaves out those whose conversation has a newer answer. Replies that were never sent stay joined into one entry for each conversation.
- The look at older conversations on every round: it runs in the store's own process, every five minutes, over the stopped replies that still made an entry; measured on a live record it takes about a millisecond. Rows leave the record with its retention.
- Twenty attempts to tell the session: older than this change and not touched.
- Who sees the names: the paper said it in two ways. The code shows entries of this kind to the owner only, and the paper now says so everywhere.

### Second-pass review

**Reviewer:** Claude Builder One (non-author) read the whole difference on 28 December 2026 before the seal and found one harm: a session that runs but refused the line was never asked again when a newer reply was there. Repaired with one line and one case. CODE PASS: the case is green with the repair and red without it. Nothing has to go. Known and kept: among several stopped replies the one stopped last decides whether a newer answer closes the entry.

## Member: Long waits in tests stand side by side

### What this change holds

Harm. The test files of a full run took 6,324 seconds of work together on 27 December 2026 and 6,522 on the evening of 28 December. Part of that is plain waiting: two files of the slowest four sit out the same 65 real seconds (69 and 66 seconds in the middle of five runs), one case waits 20 seconds for a silent server, and three wait 5 seconds each for a silent computer.
Smallest change. The three cases with the real 65 seconds stand in one file and wait side by side. The other four wait for the same silence with a shorter limit, and check that the program asked for its own full one.
Left out. No case is taken out and none asks less. The program is not touched and gets no switch for tests.

### Decision points

None. No program code changes.

### Over-block and under-block

Under-reach: the four cases with a shorter limit no longer show that a real clock ends the full 5 or 20 seconds; they check that the full time was asked for (the two pages) or that the line with it stands in the shipped script exactly once. Over-reach: on a very busy machine 300 milliseconds could end before a healthy answer; in these cases the other side never answers while the short limit stands.

### Failure modes

Somebody puts one of the three long cases into a group of its own: it would wait a second minute again, and the comment at the top of the file says so. The line with the limit in the reply script gets another form: the case stops at its start and says so.

### Self-action

None added.

### Class-Closure Declaration

`unbounded-self-action`: guard, the list of fixed waits in tests may only shrink (tests/unit/test-fixed-wait-ratchet.test.ts).

### Signal vs authority

No judgement: fixed times.

### Multi-machine posture

machine-local BY DESIGN: test files.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back; nothing else depends on it.

### Seen before

- **Searched:** the slowest files of five full runs, and the files that grew most between two evenings.
- **Found:** app-conversations-lease-renewal.test.ts already let two cases wait side by side; the same way is used for the third. The pages for several computers already take their limit through one call, so a test can shorten it there.
- **Differs:** nothing new is built; the third case moves in unchanged, only its clean-up belongs to the case and no longer to the file.

### Constitutional review

One run on 28 December 2026: two findings, each answered.
- **Verify the State, Not Its Symbol** (a limit that was asked for is not yet a limit that is kept): the cases show both. The other side never answers, so a case can only end because the program itself gives up when its limit is over; the check of the full number comes on top. A program that ignores its limit was tried on purpose, once for each place, and those cases turn red.
- **Judgment Within Floors** (the list of fixed waits forbids a useful new test with a real clock): that list is not made here, only two entries shorter. It does not forbid one: a deliberate wait carries the marker `fixed-wait-ok:` with its reason and is not counted.

### Second-pass review

**simplestRobustRoute** Outcome: the same questions with less waiting. Failure prevented: every full run sits out the same minute twice. Simpler route: shorter times in the program; it fails because the product would then give up on a slow computer too soon. Guard: the cases check the program's full limit.

**Reviewer:** Ladder Operations, who did not write it, read all six files whole on 28 December 2026: CODE PASS on d2a4c754. The moved case is line for line the old one, all three long cases still wait their full 65 seconds, a short limit stands only where the program's own five seconds are checked beside it, and nothing names the deleted file.
