# Side-Effects Review — Group: late answers in plain words, a named standstill and notes that go on

**Version / slug:** `group-plain-words-and-notes-that-go-on`

**Change class:** correction — corrects: observed: on 16 and 26 December 2026 a reply that another computer could not deliver made an entry in the words of the machinery, and one for a waiting reply is made in the first second; and on 28 and 29 December 2026 the server stood still for 0.2 to 3.3 seconds right after a message of its owner, and its log named no cause; and in December 2026 the notes of recent work were no longer written while one Claude account was nearly full, although these notes ran on another engine, and agents were handed old notes after their conversation was shortened — surface: the entries of the attention list about replies that another computer should send, and the log line about a standstill and the list of the last fifty on the health page, and the recovery text an agent gets after its conversation was shortened

1. **Harm, one per member:** (1) A reply that one computer hands to another made an entry in the first second and a second one at the end. Both used words of the machinery and came also when a newer answer had arrived. (2) Right after a message of the owner the server stands still for up to 3.3 seconds, and its log does not say in what. Without a name the cause cannot be repaired. (3) The server pauses some background work when an account is nearly full. When that is a Claude account, the pause also hit work that does not run on Claude, such as the notes of recent work. An agent whose conversation was shortened then got an old note of what it had been doing.
2. **Smallest change:** (1) These entries use the words that every lost reply gets. The entry for a waiting reply comes once, half an hour after the reply was written. LIVE: on with the installation. (2) The line about a standstill also prints up to three sums: which function, asked by which caller, how often and how long. LIVE: on with the installation. (3) Before the pause counts, the server asks which engine the work really runs on. One small function, used at the six places that held the same line. LIVE: on with the installation, on every machine that watches how full its account is.
3. **Left out:** (1) How a reply is handed over, how often it is tried and when it ends stay as they are. (2) The repair of the standstill itself, which follows when the line has named it; the line of the hour keeps its form. (3) A pause of its own for each other engine: when such an engine is full, its calls fail and end as before. The start of scheduled jobs keeps its rule.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A reply that waits for another computer is told in plain words | group-plain-words-and-notes-that-go-on.md | upgrades/side-effects/plain-words-and-notes-that-go-on.eli16.md |
| The line about a standstill names many short calls | group-plain-words-and-notes-that-go-on.md | upgrades/side-effects/plain-words-and-notes-that-go-on.eli16.md |
| A full Claude account no longer stops work on other engines | group-plain-words-and-notes-that-go-on.md | upgrades/side-effects/plain-words-and-notes-that-go-on.eli16.md |

Two members change `src/commands/server.ts` in different places: one where late replies are told, one where background work pauses for a full account. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes true, shorter or up to date what somebody reads about work or about the server, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; the entries about late replies and the pause do not read each other.
- **Which setting removes it?** For the entries a revert does. For the line a revert does. For the notes a revert does.

## Side-effects questions

1. **Over-block:** A reply that is late by less than half an hour makes no entry. Nothing is refused. Nothing new is paused: the pause now holds less work than before, never more.
2. **Under-block:** If a newer reply arrived in that conversation, the lost one is not mentioned. A standstill under one second gets no such line, as before; the health page still counts it. Work on another engine goes on while a Claude account is full, so that engine is used a little more; its own daily limits stay.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** An entry gives no right. The line only reports. For the notes no permission changes. See docs/signal-vs-authority.md.
5. **Interactions:** none; the entries about late replies and the pause do not read each other. The lines that are sent into the conversation are unchanged. The recorder times every blocking call already; it now also adds each one to the sums of the current stretch. The router names the engine in the same way as for the call itself. If it cannot name one, the work pauses as before.
6. **External surfaces:** Entries of the attention list about late and lost replies; One log line and one list on the health page; The text an agent reads after its conversation was shortened.
7. **Multi-machine posture:** The computer that handed the reply over makes the entry. Each computer writes about its own server. Each computer reads its own account and asks its own router.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored for the entries. Nothing is stored for the line. Nothing is stored for the notes.

## Framework generality

The entries are written by the server for every engine. The recorder counts the calls of the server for every engine. For the notes the engine named by the router decides, for every engine alike; pi-cli counts as Claude, because it may use a Claude login.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The entries: without the change but with the new tests, joined with main, on free machines of GitHub on 29 December 2026: 13 of 128 cases fail, nine of them on what the program does today; four cannot run without it, because the functions they test are new. With the change, joined with main, on the same machines on 29 December 2026: the 272 files of its own list are green with 4,543 cases, none failed; 13 were skipped, all outside this change.
- The line: on 29 December 2026, joined with that day's main branch: without the change one of 44 cases fails, on its assertion, because the line ends after the named steps. With it the 56 files of its own list are green with 833 cases, three of them skipped because they need the local speech model.
- The notes: without the change but with the new tests, joined with main, on the Mac mini on 29 December 2026: two of the four cases in the two test files fail, exactly the planned ones; one of these files tests a new source file and does not load without it. With the change, joined with main, on the MacBook Pro on 29 December 2026: all 626 cases of its 45 named files pass, none skipped.

## 6b. Operator-surface quality

Two entries of the attention list have new words. No page changes for the line. No page changes for the notes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The look that runs anyway makes the entry once. The line adds no loop or timer. The notes add no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The plain words existed for every other lost reply; these entries now use them. The recorder already timed each call; it now also adds them up. The question to the router is not new; it is now also asked at the place of the pause.

## Constitution check

Checked for each change by 29 December 2026 (one check for the entries; one check for the line; one check for the notes), every run completed; every point is answered in the member's record: One completed check for the entries, with every possible point answered in its record, One completed check for the line against 113 standards with five remarks, each answered in its record, One completed check for the notes against 113 standards with four possible points, each answered in its record; one led to a repair.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A reply that waits for another computer is told in plain words

### Three questions

1. **Harm removed, and how often:** a reply that one computer hands to another made up to two entries: "Reply to topic ... is held" in the first second, and "Held reply ... expired" at the end. Both used words of the machinery, asked for nothing, and came also when a newer answer had arrived. Rare: the kind for a lost reply was seen on 16 and 26 December 2026, the kind for a waiting one last in November.
2. **Smallest change:** the words that every lost reply gets now live in one small file, and these entries use them. The entry for a waiting reply is made by the look that runs anyway, once, half an hour after the reply was written. A newer reply that arrived there makes any entry needless.
3. **Left out on purpose:** how a reply is handed to another computer, how often it is tried and when it ends (after six hours) stay as they are. So do the lines sent into the conversation. A link from the entry to its conversation is not built, because no page shows these entries.

### What is known and what is inferred

- Known: a message the program wrote by itself gets no entry while it waits, only when it is lost. The record names no session that could send it again.
- Known: the entry promises no further try. From half an hour on, a waiting reply is not sent any more but goes back to the session that wrote it.
- Known: a waiting reply that may already have arrived is told after half an hour as one that may be missing, not as late.
- Known: an entry is written once. A reply that is late at half an hour and becomes unclear afterwards keeps the word late until its end, and the joint entry for several conversations says "They haven't arrived yet" also when one of them is unclear.
- Known: whether a conversation was told of the delay is remembered for six hours in memory by the running server. After a restart one entry can appear beside that line.
- Known: the handler for an expired reply beside this one is never reached while the handler for a handed-back reply is set, as it always is. It was so before and is left as it is.
- Known: lost replies of one conversation share one entry, and the newest sets its words.
- Known: a newer answer sent by another computer is not seen here, so the entry stays; that errs on the side of telling.

### What changes

- `src/messaging/telegram-origin/ReplyEntryWords.ts`: new, the words for a lost, a missing and a late reply, taken out of two files.
- `src/messaging/telegram-origin/OriginForwardToHolder.ts`: the entries for replies that wait or were handed back use them; three functions with old words are gone.
- `src/messaging/telegram-origin/TelegramOriginRuntime.ts`: the session is told first, then the entry is made; the half-hour look; no entry beside a newer reply.
- `src/messaging/telegram-origin/SessionDeliveryReporter.ts` and `SessionDeliveryNotice.ts`: read the words from the new file.
- `src/commands/server.ts`: one maker of the entry instead of two calls at the moment of the hold; the joint entry for several conversations now closes when nothing waits any more.
- Three specs with their overviews, and four test files.

### 1. Over-block

An entry can be left out although the newer answer spoke of something else. The session that wrote the lost reply has been told in any case.

### 2. Under-block

A computer that stands still for more than half an hour makes the entry when it looks again. When the record cannot be read, the next look, half a minute later, asks again.

### 3. Level-of-abstraction fit

In the one regular look at waiting replies and in the maker of these entries. Sending, trying again and the limits are not touched.

### 4. Signal vs authority compliance

No permission is touched. As before, only the owner is shown entries of this kind.

### 4b. Judgment-point check

None. Proof of arrival, state and time decide.

### 5. Interactions

For a reply that was handed back, the session is told first and the entry is made afterwards, so it never says that a session knows when it does not. The mark that an entry was made is written only after it was made. The entry for waiting replies closes when none is left waiting in that conversation, as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set. An entry asks for nothing and is recorded without a message.

### 6c. Delight the user

The same sentence means the same thing everywhere: an answer is late, may be missing, or was lost.

### Self-action
class unbounded-self-action, closure n/a: no new action. One entry comes later than before, and fewer are made.

### Simplest robust route
simplestRobustRoute: Required outcome: a person learns once, in plain words, that an answer is late or lost, and only while that matters. Failure prevented: an entry in the first second for something that settles by itself, or a loss nobody hears of. Guard: the cases hold both sides of the half hour, a newer reply and none, and a session that can be told and one that cannot.

### 7. Multi-machine posture
machine-local BY DESIGN: machine-local. Reason: only the computer that wrote a reply holds its text and knows that it waits; the entry is made there and is read together with those of the other computers, as before.

### Team posture
Who may see: unchanged, entries of this kind are shown to the owner only. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the forwarding of replies between computers, its entries and the three specs that fixed their words
- **Found:** the words for lost replies from the change before this one, and a look at waiting replies that runs every half minute
- **Differs:** the change before this one covers replies a computer sent itself; this one covers those that wait for another computer

### Constitution check

The constitution check ran twice, on 28 December 2026 at 17:57 with ten remarks and, on the final text, on 29 December 2026 at 08:18 with eight, each time against 113 rules. One remark of the first run changed the code, with a case; the second run asked for no further change.
- A waiting reply that may already have arrived was told as late and "still trying": repaired. After half an hour it is told as one that may be missing. The joint entry for several conversations, and an entry whose reply becomes unclear later, keep the word late: named under what is known.
- Half an hour before a person is told: a choice. Nearly every waiting reply arrives sooner, and the session that wrote it knows at once and can act on anything urgent.
- A newer reply that spoke of something else: named under what can go wrong. The session has been told in any case.
- Messages the program wrote by itself: no entry while they wait, only when they are lost.
- "Write there again": said only where no session can be told. Where one can, it sends the reply again by itself.
- No link in the entry: unchanged, no page shows these entries. A conversation without a known name is told by the time of the reply.
- An entry that cannot be written is tried again every half minute: one small local write, for as long as the reply waits, at most six hours. Giving up sooner would hide a loss.
- A newer answer sent by another computer is not seen here: named under what is known; it errs on the side of telling.
- From the first run: the session that can act on a refusal still gets the exact reason, while the person gets what it means for them. The mark of an entry that was not needed only keeps the question from being asked again.

### Second-pass review

**Reviewer:** Claude Builder One (non-author) read the whole difference on 28 December 2026 before the seal and found one harm: the joint entry for several conversations never closed when the replies had arrived. Repaired with one function and one case; one needless question was taken out. CODE PASS on the repaired head. After the installation the next joint entry must close by its cause within about an hour after the last reply arrived. The line added after the constitution check, for a reply that may already have arrived, was read as well: CODE PASS.

On 29 December 2026, on the new base: the comparison is right and one sentence was untrue. The entry said "We're still trying" at an age from which nothing is sent any more. The sentence is gone, for every waiting reply, with its case: CODE PASS on that head.

## Member: The line about a standstill names many short calls

### Three questions

1. **Harm removed, and how often:** right after a message of the owner the server stands still for 0.2 to 3.3 seconds, and its log does not say in what. Seen at ten of ten messages on 28 and 29 December 2026. Without a name the cause cannot be repaired.
2. **Smallest change:** the line about a standstill also prints up to three sums: which function, asked by which caller, how often and how long altogether. The recorder of blocking calls times every call already; it now also adds each one to the sums of the current stretch.
3. **Left out on purpose:** no new probe, no setting and no repair of the standstill itself: that follows when the line has named it. The line of the hour keeps its form.

### What is known and what is inferred

- Known: calls under one millisecond stand together under the name of the function, with one caller as an example, because naming the caller of each would cost more than the call.
- Known: the stretch begins up to a tenth of a second before the standstill, as for the other sums of the line.
- Known: a file question that Node asks inside another function, and the reading of a long database answer row by row, are not seen by the recorder and so not by this line.

### What changes

- `src/core/eventLoopSpans.ts`: a second set of sums, for blocking calls, emptied with the first at every beat.
- `src/monitoring/SyncCallRecorder.ts`: each finished call is added to it.
- `src/data/awareness/event-loop-freeze-attribution.md`: what the new part of the line means.
- `tests/unit/event-loop-freeze-attribution.test.ts`: one case.

### 1. Over-block

None: nothing is refused or held back.

### 2. Under-block

A standstill made of calls the recorder does not see still has no name; then the line says how much of it was computing and how much waiting, as before.

### 3. Level-of-abstraction fit

In the place that already writes the line and the place that already times the calls. No second record is kept.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The recorder stays usable without the watch of standstills: then the sums are never read, and they hold at most one entry for each caller. If the recorder is switched off, the line reads as it did.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a standstill of a second or more that is made of many short calls says whose calls they were. Ruled out: a profile of the running server, which has ended it before. Guard: a case makes several hundred short calls inside a standstill and others before it, and reads the line.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine writes about its own server only. Nothing is sent or shared.

### Team posture
Who may see: unchanged, the health page shows this list to the same people as before. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the two files, everything that reads the line, and the changes to them since the middle of December
- **Found:** the line already sums named steps, and the recorder already sums calls every five minutes
- **Differs:** the five-minute sums do not say which calls lay inside a standstill, and the named steps do not contain calls made outside them

### Constitution check

The constitution check was run once, on the final text, on 29 December 2026 at 09:29, against 113 rules, with five remarks. None changed the code.
- Three sums at most: the line already prints three named steps, and it stays one readable line; the sums of all callers stand in the recorder's own log every five minutes.
- Standstills under one second get no such line: unchanged, that limit belongs to the line as it is. Shorter ones are still counted on the health page.
- Without the watch the sums are never emptied: true, and small. An entry is one place in the program's own code, so their number ends with the code. Named under how it works with other parts.
- Up to a tenth of a second before the standstill counts too: named under what is known, as for the other sums of the line.
- The repair of the standstill is not in this change: it cannot be, its cause has no name yet. The one who measured the standstills has a recorded order to read the line after the installation and to bring the repair.

### Second-pass review

**Reviewer:** CODE PASS by App Performance (non-author), who read the change in full with the recorder around it on 29 December 2026: each call counts once, nothing from before the stretch counts, names of functions only.

## Member: A full Claude account no longer stops work on other engines

- **Harm:** the server pauses some background work when an account is nearly full. It reads one account. When that is a Claude account, the pause also hit work that does not run on Claude: the notes of recent work, the rebuilding of purposes and decisions from older conversations, the hints about earlier decisions, and learning from corrections. The notes grew old while nothing was saved for the full account. An agent whose conversation was shortened then got an old note of what it had been doing.
- **Smallest change:** before the pause counts, the server asks which engine the work really runs on. If the reading comes from a Claude account and the work runs elsewhere, the work goes on. One small function, used at the six places that held the same line.
- **Left out on purpose:** a pause of its own for each other engine: when such an engine is full, its calls fail and end as before. Also left out: other users of the same reading, such as the start of scheduled jobs; they start sessions, and their rule is not touched.

### Summary of the change

Tier 1. src/monitoring/quotaBrake.ts: critical or stop pauses, unless the source is anthropic-oauth or claude-jsonl and previewPrimary(part) names an engine that may not use a Claude login. That statement stands for every engine in the table MAY_USE_CLAUDE_LOGIN in src/core/frameworkFacts.ts, so a new engine does not compile without it. Six shouldShed lines in src/commands/server.ts use it with the name their calls carry. previewPrimary follows an enforced plan as evaluate does. The calls are neither gating nor deferrable, so tryNonGatingSwap applies, which leaves out claude-code and the default engine.

### Decision-point inventory

No decision about a message or an action. The pause of background work is decided by the reading, its source and the engine named by the router, by fixed rules.

### 1. Over-block

An engine that cannot be named pauses as before, even if it is not Claude.

### 2. Under-block

When the other engine is nearly full itself, this pause does not see it; its calls then fail and are counted, as before. Where pi-cli is installed and the swap after a failure is on, one failed call can go on to pi-cli, which may use a Claude login; that order is older and unchanged.

### 3. Level-of-abstraction fit

Simplest sound route: the pause stays at the place where the work begins; the router stays the one place that knows the engine.

### Framework generality

claude-code, codex-cli, gemini-cli, grok-build and antigravity-cli alike: the engine named by the router decides. pi-cli counts as Claude, because it may use a Claude login.

### 4. Signal and authority

No permission changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model decides here.

### 5. Interactions

The daily limits of the notes and the limits per conversation stay. The start of scheduled jobs reads the same account and is unchanged.

### 6. External surfaces

The text an agent reads after a shortening. No page and no route changes.

### 7. Multi-machine posture

Machine-local by design: each machine reads its own account and asks its own router.

### 8. Rollback cost

Revert the commit. No migration and no stored data.

### Conclusion

The pause now protects the account it was made for and leaves other work alone. Seen on a running installation: notes were put off while the reading of one Claude account said stop, and in the same hours all calls for these notes ran on another engine. Not proven: that every gap in the notes of that morning had this cause. After the installation the age of the notes at the last shortening is counted again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The existing pass and its limits bound the calls.

### Evidence pointers

tests/unit/quota-brake.test.ts, tests/e2e/context-layer-topic-intent-alive.test.ts. Seen on a running installation: notes were put off while the reading of one Claude account said stop, and in the same hours all calls for these notes ran on another engine. Not proven: that every gap in the notes of that morning had this cause. After the installation the age of the notes at the last shortening is counted again.

### Seen before

- **Searched:** the tracker of account use, the router that picks an engine, the six places with the pause, and what happens after a failed call.
- **Found:** the router can already name the engine a call would really use, in the same way as the call itself. After a failure, background calls of this kind already leave out Claude and the default engine.
- **Differs:** nothing new is measured or stored; the existing question to the router is asked at the place of the pause.

### Constitution check

One completed run, 113 standards, four possible points. One changed the code, the others none.

- **Does the protection of the account hang on a list of names?** The point was right. The two names stood in the new file, and an engine added later would have been missed there. The statement now stands for every engine in the one table of engine facts, and a new engine does not compile without it. The name itself comes from the router.
- **Is pi-cli really Claude?** Not always: it may use a Claude login or another one, and the router does not say which. Such work pauses as before, so nobody is worse off than today. Telling the two apart needs a statement from that engine about its login, which does not exist yet.
- **Why may a fixed rule pause work at all?** That rule is older. This change only makes it narrower: it now pauses less, and never something it did not pause before. The work is put off, not refused; the next look comes a minute later or with the next message.
- **Are the daily limits of the notes derived?** They are older and are not touched here.

### Second-pass review

**Reviewer:** Claude Builder Two, independent of the author.

**Verdict:** PASS on the code of the whole change, on aa55d326 (red 57965344), read as text; the reader ran no tests. A first version, b9f9c9d4, had passed the reading too; a code rule then refused two engine names in the new file. They moved into the one table of engine facts, and the reader compared every line between the two versions: the answer is the same for each of the six engines and for none. Before the code was written the reader named three points, and all are in: the engine is asked in the same way as the call itself, an engine that cannot be named counts as Claude, and the names are those the calls carry. The reader checked who calls it: exactly the six places in the server, and the place that only shows the reading is unchanged. The reader asked for one sentence in this paper and no change of the code: where pi-cli is installed and the swap after a failure is on, one failed call can go on to pi-cli, which may use a Claude login. It stands under the limits.

Tier 1. Runtime file: src/monitoring/quotaBrake.ts, src/core/frameworkFacts.ts, src/commands/server.ts. Test file: tests/unit/quota-brake.test.ts, tests/e2e/context-layer-topic-intent-alive.test.ts.

- **Harm removed.** The server pauses some background work when an account is nearly full. It reads one account. When that is a Claude account, the pause also hit work that does not run on Claude: the notes of recent work, the rebuilding of purposes and decisions from older conversations, the hints about earlier decisions, and learning from corrections. The notes grew old while nothing was saved for the full account. An agent whose conversation was shortened then got an old note of what it had been doing.
- **Smallest change.** Before the pause counts, the server asks which engine the work really runs on. If the reading comes from a Claude account and the work runs elsewhere, the work goes on. One small function, used at the six places that held the same line.
- **Left out on purpose.** A pause of its own for each other engine: when such an engine is full, its calls fail and end as before. Also left out: other users of the same reading, such as the start of scheduled jobs; they start sessions, and their rule is not touched.
- **Over-block and under-block.** Work on another engine now goes on while a Claude account is full, so that engine is used a little more. Its own daily limits stay as they are.
- **Failure.** If the router is missing or cannot name the engine, the work pauses as before. If the other engine fails, the call never moves to claude-code, as before. One limit: where pi-cli is installed and the swap after a failure is on, one failed call can go on to pi-cli, which may use a Claude login.
- **Does the server wait?** No. It is one look at settings that are already in memory, right before background work.
- **Layer and authority.** No permission changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each machine reads its own account and asks its own router.
- **External surfaces.** The text an agent reads after a shortening. No page and no route changes.
- **Rollback.** Revert the commit. No migration and no stored data.
- LIVE: on with the installation, on every machine that watches how full its account is

### Seen before

- **Searched:** the tracker of account use, the router that picks an engine, the six places with the pause, and what happens after a failed call.
- **Found:** the router can already name the engine a call would really use, in the same way as the call itself. After a failure, background calls of this kind already leave out Claude and the default engine.
- **Differs:** nothing new is measured or stored; the existing question to the router is asked at the place of the pause.

### Constitution check

One completed run, 113 standards, four possible points. One changed the code, the others none.

- **Does the protection of the account hang on a list of names?** The point was right. The two names stood in the new file, and an engine added later would have been missed there. The statement now stands for every engine in the one table of engine facts, and a new engine does not compile without it. The name itself comes from the router.
- **Is pi-cli really Claude?** Not always: it may use a Claude login or another one, and the router does not say which. Such work pauses as before, so nobody is worse off than today. Telling the two apart needs a statement from that engine about its login, which does not exist yet.
- **Why may a fixed rule pause work at all?** That rule is older. This change only makes it narrower: it now pauses less, and never something it did not pause before. The work is put off, not refused; the next look comes a minute later or with the next message.
- **Are the daily limits of the notes derived?** They are older and are not touched here.

### Framework generality

claude-code, codex-cli, gemini-cli, grok-build and antigravity-cli alike: the engine named by the router decides. pi-cli counts as Claude, because it may use a Claude login.
