# Side-Effects Review — Group: corrections show your own words, and machines prove their connection

**Version / slug:** `group-corrections-show-your-own-words`

**Change class:** correction — corrects: observed: a stored correction held only the words of the model and no message number, so nobody could compare it with what was really said; a stored correction can be compared with the exact words of the owner, but no page showed them; a machine that had started later was refused by the other with “ssh-proof-expired” in 15 of 15 rounds on 27 December 2026 — surface: the detail answer of one correction for the owner at the unlocked page and for the proven sessions of the agent and the sheet of a correction on the page "What I’ve learned about you" and connection evidence between two machines of one agent

1. **Harm, one per member:** (1) The agent writes down a correction in short words of a model. The record did not say which message it came from, so nobody could notice that a message had been misread. (2) A correction is kept in the short words of the agent. The exact message can be looked up, but no page did it, so the owner could not see whether the agent had understood it. (3) Two machines of one agent prove to each other that their direct connection works. The evidence carried a time counted from the start of the sending program, and the receiver compared it with the time since its own start. A machine that had started later was refused in every round, although its evidence was seconds old.
2. **Smallest change:** (1) One message number per occurrence, and one lookup when a record is opened. The words are not copied anywhere. LIVE: on where the learning from corrections is switched on. (2) The tap that opens a correction already exists. Its sheet now reads that one record and shows the words. LIVE: on where the learning from corrections is switched on. (3) The sender leaves its own running time out of what it sends, and the receiver ignores it when an older sender still adds it. LIVE: on with the installation.
3. **Left out:** (1) The list of corrections, the preferences a session gets at its start, the instruction for the model, the duplicate check of the waiting list, all settings, and the way records reach other machines. (2) The closed list, the sentence of the agent, the preferences, all other pages, and what the agent itself may read. (3) The signature, the start number, the key generations, the pairing number and the check of the expiry time by the clock.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A stored correction shows your own words | group-corrections-show-your-own-words.md | upgrades/side-effects/corrections-show-your-own-words.eli16.md |
| A correction shows the owner’s own words | group-corrections-show-your-own-words.md | upgrades/side-effects/corrections-show-your-own-words.eli16.md |
| Machines started apart prove their connection | group-corrections-show-your-own-words.md | upgrades/side-effects/corrections-show-your-own-words.eli16.md |

S1836 and S1839 both change src/server/routes.ts, tests/integration/corrections-routes.test.ts, docs/specs/CORRECTION-PREFERENCE-LEARNING-SENTINEL-SPEC.md and docs/specs/CORRECTION-PREFERENCE-LEARNING-SENTINEL-SPEC.eli16.md; S1839 was built on S1836, and the joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the message a correction came from, one shows its exact words after a tap, and one lets two machines prove their connection when they were started at different times, and all but one are independent: S1839 stands on S1836. One test run serves them. S1836 can be undone only together with S1839; every other member can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S1839 shows the words that S1836 gives in the detail answer; otherwise no member reads what another one writes.
- **Which setting removes it?** For the words of a correction a revert does. For the words behind a correction a revert does. For the evidence of a connection a revert does.

## Side-effects questions

1. **Over-block:** One more read when a correction is opened; the rest of the page does not wait for it.
2. **Under-block:** A correction from before this change, or one read late after a restart, has no number; the record then names no source, and never a wrong one. A correction saved without its message says so and cannot show the words. Evidence past its expiry time is refused as before, and nothing is done for clocks that differ by more than the existing check allows.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The change decides only what one answer shows, with proofs that exist already; in doubt it shows less. Reading the words behind a correction joins the acts for which the sign-in from the owner’s phone is enough; the token of the agent alone still opens nothing. The evidence of a connection is checked as before. See docs/signal-vs-authority.md.
5. **Interactions:** S1839 stands on S1836: S1836 stores the number of the message and gives the words in the detail answer, S1839 shows them on the page and lets the sign-in from the phone open them. The number is stored with the record that is written anyway; the text is looked up only when one correction is opened. The sheet uses the detail answer that already exists, which now also accepts the sign-in from the owner’s phone. An updated receiver takes evidence from an older sender, and an updated sender sends what an older receiver already accepts.
6. **External surfaces:** The detail answer of one correction gets the number of the message and the exact words, for two proven readers only, and the ledger one more column; The sheet of a correction gets a section "Your words"; None: the state of the connection is read by the agent and not shown on a page.
7. **Multi-machine posture:** The words are read on the machine that holds the record and the message; an answer for another machine carries neither. The page reads the correction from the machine it is opened on; a record that comes without words says "Not available on this machine." Machines may be updated one after the other, in either order.
8. **Rollback cost:** revert the commit. The extra column is ignored by the version before. The sheet of a correction loses its section again; nothing is stored. The refusals come back; the field was never written to disk.

## Framework generality

The number comes from the message and not from the program that answers. The page of corrections is the same on all frameworks. The evidence passes between two machines and has nothing to do with the framework of a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The words of a correction, joined with main, on 27 December 2026: without the repair 72 of 79 cases of the five test files pass and exactly seven fail, on what they check. With it all 1974 cases of the 97 named files pass, none skipped.
- The sheet of a correction, joined with main, on 27 December 2026: without the change 50 of 54 cases of the three test files pass and exactly four fail, on what they check. With it all 1927 cases of the 73 named files pass, none skipped.
- The evidence of machines started apart, joined with main, on 27 December 2026: without the repair 13 of 16 cases of the test file pass and exactly three fail, on what they check. With it all 18428 cases of the 134 named files pass; 3 more are switched off in main itself.

## 6b. Operator-surface quality

The page for the words of a correction is S1839. The owner’s own words stand beside the sentence of the agent. The evidence has no screen.

## 6c. Delight the user

You can see at once whether your agent understood you.

The pictures come from a real browser with invented content.

The sheet of a correction. Phone:

Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png
After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-390.png

The other answers: without a sign-in upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-390.png, a message that cannot be shown upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-390.png, a correction saved without its message upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-390.png, and a long message upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-390.png.

The sheet of a correction. Computer:

Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png
After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-1280.png

The other answers: without a sign-in upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-1280.png, a message that cannot be shown upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-1280.png, a correction saved without its message upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-1280.png, and a long message upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-1280.png.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One lookup for each time a correction was said, only when it is opened. The sheet of a correction starts nothing. The rounds keep their distance, after a refusal as after a success.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The capture already carried the number of the message; it was dropped on the way into the ledger. No new page or route: the sheet, both kinds of sign-in and the detail answer existed. The second way the evidence travels already left the field out.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the words of a correction; one run for the sheet of a correction; one run for the evidence of a connection), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, five points, all answered in the record of the change; none changed the code, One completed run on 27 December 2026, three possible points, all answered in the record of the change, One completed run on 27 December 2026, two points, both answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-1280.png. Sheet of a correction before: the sentence of the agent, its kind and its dates. After: under "Your words" stand the exact messages, newest first, each with its date. The other answers are one button or one short sentence. A long web address breaks inside the sheet; nothing is cut off or overlaps at either width.

## Member: A stored correction can be checked against your own words

- **Harm:** the agent writes down a correction in short words of a model. The record did not say which message it came from. If the model misread the message, nobody could notice it by looking at the record.
- **Smallest change:** one number per occurrence and one lookup when a record is opened. The words are not copied anywhere.
- **Left out on purpose:** the list of corrections, the preferences that a session gets at its start, the instruction for the model, the duplicate check of the waiting list, all settings, and the way records reach other machines.

### Summary of the change

correction_occurrences gets a nullable message_id, added to existing ledgers like session_id was. CorrectionLedger.messagesOf lists conversation, number and time. The waiting list keeps the number when a capture is written and read back. The detail route reads each message with TopicMemory.getMessageByNumber and passes it through the usual secret scrub.

### Decision-point inventory

One: which message was the correction? By code: the message itself, or the last message of the person in the waiting capture; unknown stays empty. Two: may this reader see the words? By code: an unlocked owner page, or the signed token of a running session that serves nobody else, and then each conversation on its own. Three: are these the owner's own words? By code: the stored author, and the marks for forwarded and imported messages.

### 1. Over-block

A message of the owner without a stored mark that it was not forwarded gives no text. Some messages typed in the app are such.

### 2. Under-block

The same correction said twice while the first one is still waiting stays one entry with the first number. A message that is read later or after a restart is no longer in the short memory; if its learning step also has to wait, the record gets no number.

### 3. Level-of-abstraction fit

Simplest sound route: the number belongs to the ledger, the words to the message store, and the question who is reading to the route that answers.

### Framework generality

the same on all frameworks. The number comes from the message, not from the program that answers.

### 4. Signal and authority

No new authority. The change decides only what one answer shows, with proofs that exist already. In doubt it shows less. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part. The model still writes the short note, as before; the words come from the message store.

### 5. Interactions

The project pages use the same session proof; its lookups now stand in one place and are shared. A detail that is fetched from another machine returns before this step.

### 6. External surfaces

GET /corrections/:id gets the field "said" for the two proven readers, with the header no-store. The ledger gets one nullable column. The list and all settings stay.

### 7. Multi-machine posture

Machine-local by design: the words are read on the machine that holds the record and the message. An answer for another machine carries neither numbers nor words, because that machine cannot check who is reading.

### 8. Rollback cost

Revert the commit and install. The extra column stays empty of meaning for the older version, which ignores it.

### Conclusion

A note of the agent can be compared with what was really said, without a second copy of private words. No measurement is needed for this change. The rule for the words is exact: they come from the message store or they are missing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing runs or waits. The ledger keeps its existing limit per correction.

### Evidence pointers

tests/unit/CorrectionLedger.test.ts, tests/unit/CorrectionCaptureBacklog-drain.test.ts, tests/integration/corrections-routes.test.ts, tests/integration/corrections-signed-pool.test.ts and tests/e2e/correction-learning-lifecycle.test.ts. No measurement is needed for this change. The rule for the words is exact: they come from the message store or they are missing.

### Seen before

- **Searched:** the correction ledger, the capture loop, its waiting list, the message store, the session proof of the project pages, and the rule for shared conversations.
- **Found:** the capture already carries the message number, and the message store can already be asked by conversation and number. The number was dropped on the way into the ledger, and in the waiting list both when it is written and when it is read back.
- **Differs:** no second store and no new proof. The existing lookup, session proof and rule for shared conversations are used as they are.

### Constitution check

One completed run, 113 standards, five possible points, all answered here. None changed the code.

- **Does the order of messages decide what the correction was?** No. The listener judges the meaning of one message, and that message starts the capture. The waiting list keeps the messages up to and including it, so the last message of the person in that list is the one that was judged. A message written later is not in it. A test holds this with a later message.
- **Can a correction lose its source?** In two named cases it has no number: after a late read or a restart when learning also has to wait, and for a record from before. The same words said twice while waiting keep the first number. Then the record says nothing about its source; it never names a wrong one. Before this change no ordinary correction had a source at all. The author is checked at the reading because the words are read only then.
- **Should other machines get at least the numbers?** The machine that holds the record cannot see who is reading on another one, so it gives the answer from before. A number alone would point into a private conversation and could not be opened there. The record itself is unchanged for other machines.
- **Why is nothing measured?** The share of corrections with a number can be counted at any time from the stored column, without a new part. The record does not claim that every correction has one.
- **Why this limit of kept occurrences per correction?** It is the existing limit of the ledger, and this change does not touch it. The newest occurrences are kept.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code.

The reviewer read who may get the words and found each limit in the code: the owner, or a session of the agent with its own signed token; access asked for each conversation on its own; no words through another machine; exact conversation and message number, written by the owner and not forwarded, with secrets removed when it is read; and neither words nor numbers in lists, copies on other machines or summaries. A check that fails gives the answer from before.

The reviewer asked for one correction of the overview, and it was made. The owner of the listener read the meaning separately and agreed: the number belongs to the correcting message, and the words never come from the model.

Tier 1. Runtime file: src/monitoring/CorrectionLedger.ts, src/monitoring/CorrectionCaptureBacklog.ts, src/monitoring/CorrectionCaptureLoop.ts, src/server/routes.ts, src/server/CapabilityIndex.ts. Test file: tests/unit/CorrectionLedger.test.ts, tests/unit/CorrectionCaptureBacklog-drain.test.ts, tests/integration/corrections-routes.test.ts, tests/integration/corrections-signed-pool.test.ts and tests/e2e/correction-learning-lifecycle.test.ts.

- **Harm removed.** The agent writes down a correction in short words of a model. The record did not say which message it came from. If the model misread the message, nobody could notice it by looking at the record.
- **Smallest change.** One number per occurrence and one lookup when a record is opened. The words are not copied anywhere.
- **Left out on purpose.** The list of corrections, the preferences that a session gets at its start, the instruction for the model, the duplicate check of the waiting list, all settings, and the way records reach other machines.
- **Over-block and under-block.** Opening one record costs one lookup in the message store for each time the correction was said, at most as many as the ledger keeps.
- **Failure.** If the message store cannot be read, the number stays and the text is missing. If the proof of a session cannot be checked, the answer is the one from before.
- **Does the server wait?** No. The number is stored with the record that is written anyway, and the lookup happens only when a detail is opened.
- **Layer and authority.** No new authority. The change decides only what one answer shows, with proofs that exist already. In doubt it shows less. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: the words are read on the machine that holds the record and the message. An answer for another machine carries neither numbers nor words, because that machine cannot check who is reading.
- **External surfaces.** GET /corrections/:id gets the field "said" for the two proven readers, with the header no-store. The ledger gets one nullable column. The list and all settings stay.
- **Rollback.** Revert the commit and install. The extra column stays empty of meaning for the older version, which ignores it.
- LIVE: on where the learning from corrections is switched on

### Seen before

- **Searched:** the correction ledger, the capture loop, its waiting list, the message store, the session proof of the project pages, and the rule for shared conversations.
- **Found:** the capture already carries the message number, and the message store can already be asked by conversation and number. The number was dropped on the way into the ledger, and in the waiting list both when it is written and when it is read back.
- **Differs:** no second store and no new proof. The existing lookup, session proof and rule for shared conversations are used as they are.

### Constitution check

One completed run, 113 standards, five possible points, all answered here. None changed the code.

- **Does the order of messages decide what the correction was?** No. The listener judges the meaning of one message, and that message starts the capture. The waiting list keeps the messages up to and including it, so the last message of the person in that list is the one that was judged. A message written later is not in it. A test holds this with a later message.
- **Can a correction lose its source?** In two named cases it has no number: after a late read or a restart when learning also has to wait, and for a record from before. The same words said twice while waiting keep the first number. Then the record says nothing about its source; it never names a wrong one. Before this change no ordinary correction had a source at all. The author is checked at the reading because the words are read only then.
- **Should other machines get at least the numbers?** The machine that holds the record cannot see who is reading on another one, so it gives the answer from before. A number alone would point into a private conversation and could not be opened there. The record itself is unchanged for other machines.
- **Why is nothing measured?** The share of corrections with a number can be counted at any time from the stored column, without a new part. The record does not claim that every correction has one.
- **Why this limit of kept occurrences per correction?** It is the existing limit of the ledger, and this change does not touch it. The newest occurrences are kept.

### Framework generality

the same on all frameworks. The number comes from the message, not from the program that answers.

## Member: Tap a correction to see your own words behind it

- **Harm:** a correction is kept in the short words of the agent. The exact message can be looked up since the change before this one, but no page did it. The owner still could not see whether the agent had understood the message.
- **Smallest change:** the tap that opens a correction already exists. Its sheet now reads that one record and shows the words.
- **Left out on purpose:** the closed list, the sentence of the agent, the preferences, all other pages, and what the agent itself may read.

### Summary of the change

openCorrection reads GET /corrections/:id with the sign-in of the page and shows the field "said". buildOwnWords turns the answer into quotes or one plain sentence. The route asks the shared page gate with the new entry "correction.words" instead of the unlock alone.

### Decision-point inventory

One: may this reader see the words? By code on the server, through the one list of everyday acts. Two: what does an empty answer mean? By code on the page: no numbers, no text for one message, or a sign-in that has ended.

### 1. Over-block

When a sign-in has quietly ended, one more tap is needed.

### 2. Under-block

A record without a number cannot show words, also when the message still exists.

### 3. Level-of-abstraction fit

Simplest sound route: the page shows, the server decides who may read.

### Framework generality

the same on all frameworks. The page does not depend on the program that answers.

### 4. Signal and authority

One reading joins the acts for which the sign-in from the owner's phone is enough. The token of the agent alone still opens nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

The sign-in box is the one of the whole page. The saved copies for a page without a connection never hold corrections.

### 6. External surfaces

The sheet of a correction gets a section "Your words". The detail answer now also accepts the sign-in from the owner's phone.

### 6b. Operator-surface quality

After a tap the sheet of a correction shows the owner's own words under "Your words", each with its date. The sentence of the agent keeps its place and its label. Every other answer is one plain sentence. No message number, id or raw value is shown. At 390 points nothing runs off the side, and a long message scrolls to its end.

### 6c. Delight the user

Somebody who wonders whether the agent understood them sees both sentences together.

1. Clear visual hierarchy: what the agent noticed first, the own words below it with a line in the accent colour.
2. One obvious next action: without a sign-in the one button "Show my words".
3. Calm spacing and type: the sheet and the type of the page, with room between two messages.
4. No internal ids or raw formatting: words and dates only.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show the real page files with made-up data in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone. The sheet looked the same in every situation before the change, so the same picture stands for each.

Two messages. Phone

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png

![Before: Two messages. Phone](shots/tap-a-correction-to-see-your-own-words/before-words-390.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-390.png

![After: Two messages. Phone](shots/tap-a-correction-to-see-your-own-words/after-words-390.png)

Two messages. Computer

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png

![Before: Two messages. Computer](shots/tap-a-correction-to-see-your-own-words/before-words-1280.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-1280.png

![After: Two messages. Computer](shots/tap-a-correction-to-see-your-own-words/after-words-1280.png)

A long message. Phone

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png

![Before: A long message. Phone](shots/tap-a-correction-to-see-your-own-words/before-words-390.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-390.png

![After: A long message. Phone](shots/tap-a-correction-to-see-your-own-words/after-long-390.png)

A long message. Computer

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png

![Before: A long message. Computer](shots/tap-a-correction-to-see-your-own-words/before-words-1280.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-1280.png

![After: A long message. Computer](shots/tap-a-correction-to-see-your-own-words/after-long-1280.png)

Not signed in. Phone

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png

![Before: Not signed in. Phone](shots/tap-a-correction-to-see-your-own-words/before-words-390.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-390.png

![After: Not signed in. Phone](shots/tap-a-correction-to-see-your-own-words/after-signin-390.png)

Not signed in. Computer

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png

![Before: Not signed in. Computer](shots/tap-a-correction-to-see-your-own-words/before-words-1280.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-1280.png

![After: Not signed in. Computer](shots/tap-a-correction-to-see-your-own-words/after-signin-1280.png)

A record without a message number. Phone

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png

![Before: A record without a message number. Phone](shots/tap-a-correction-to-see-your-own-words/before-words-390.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-390.png

![After: A record without a message number. Phone](shots/tap-a-correction-to-see-your-own-words/after-older-390.png)

A record without a message number. Computer

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png

![Before: A record without a message number. Computer](shots/tap-a-correction-to-see-your-own-words/before-words-1280.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-1280.png

![After: A record without a message number. Computer](shots/tap-a-correction-to-see-your-own-words/after-older-1280.png)

A message that cannot be shown. Phone

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png

![Before: A message that cannot be shown. Phone](shots/tap-a-correction-to-see-your-own-words/before-words-390.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-390.png

![After: A message that cannot be shown. Phone](shots/tap-a-correction-to-see-your-own-words/after-missing-390.png)

A message that cannot be shown. Computer

- Before: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png

![Before: A message that cannot be shown. Computer](shots/tap-a-correction-to-see-your-own-words/before-words-1280.png)

- After: upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-1280.png

![After: A message that cannot be shown. Computer](shots/tap-a-correction-to-see-your-own-words/after-missing-1280.png)

### 7. Multi-machine posture

The page reads the record from the machine it is opened on. A record that comes without words after a fresh sign-in says "Not available on this machine."

### 8. Rollback cost

Revert the commit and install. Nothing is stored by this change.

### Conclusion

A misunderstanding of the agent can be seen at a glance. No measurement is needed. The page was looked at in pictures at 390 and 1280 points.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing runs or waits after the sheet is closed.

### Evidence pointers

tests/unit/console-learned.test.ts, tests/unit/everyday-pages.test.ts and tests/integration/corrections-routes.test.ts. No measurement is needed. The page was looked at in pictures at 390 and 1280 points.

### Seen before

- **Searched:** the page and its model, the sheet, the page's sign-in, the list of everyday acts, and the place where answers are saved for a page without a connection.
- **Found:** the sheet, both kinds of sign-in and the detail answer exist. The saved answers do not include corrections.
- **Differs:** no new page, route or setting. One entry joins the list of acts for which the sign-in from the owner's phone is enough, beside looking at conversations and at the message log.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Why is nothing measured?** The change shows something that is already stored. It has no rate or speed that could be good or bad. Whether the display works is seen in its tests and pictures now and on the installed page later.
- **Has a person used it on the live page?** Not yet, and this record does not claim it. The tests drive the real page code with made-up answers, and the pictures come from the real page files in a browser. To be looked at after the installation: the page once on a phone with a real correction. Only the result will be noted, never the words.
- **Is the sign-in from the phone enough to show the words?** It is the sign-in of the owner: it counts only while it runs, only with the key it was given out with, and only while the phone is still an approved phone of the owner. The words that are shown are the owner's own messages; the server checks the stored author of each one. A team member, a session with limited rights and the agent's token alone get no words.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code.

The reviewer read the page and the route: the unlock opens the words as before, now through the one gate; the phone's sign-in counts for this reading only; nothing is read before the tap; the answer is kept neither in the browser's cache nor on the device; a sign-in that has quietly ended is not shown as missing words; and closing the sheet while it loads writes nothing into it.

No Security Stalls read separately that the sign-in from the owner's phone may open the words, and agreed. The owner of the listener read the meaning and agreed, after one sentence was changed so that it is true for old and new records.

**Pictures reviewed (Design Standards, 27 December 2026):** upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/before-words-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-words-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-long-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-signin-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-older-1280.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-390.png, upgrades/side-effects/shots/tap-a-correction-to-see-your-own-words/after-missing-1280.png. All twelve were opened by the reviewer. The dates run newest first, the list and the long address wrap, and the states without words are clear. Nothing is cut off at the side. The reviewer asked for proof that the long sheet can be scrolled to its end: it can, tried in the browser at both widths.

Tier 1. Runtime file: dashboard/console/learned.js, dashboard/console/learned-model.js, dashboard/console/console.css, src/server/everydayPages.ts, src/server/routes.ts. Test file: tests/unit/console-learned.test.ts, tests/unit/everyday-pages.test.ts and tests/integration/corrections-routes.test.ts.

- **Harm removed.** A correction is kept in the short words of the agent. The exact message can be looked up since the change before this one, but no page did it. The owner still could not see whether the agent had understood the message.
- **Smallest change.** The tap that opens a correction already exists. Its sheet now reads that one record and shows the words.
- **Left out on purpose.** The closed list, the sentence of the agent, the preferences, all other pages, and what the agent itself may read.
- **Over-block and under-block.** One more read when a correction is opened. The rest of the page does not wait for it.
- **Failure.** If the words cannot be loaded, the sheet says why in one line and shows everything else as before.
- **Does the server wait?** No. The sheet opens at once and the words follow.
- **Layer and authority.** One reading joins the acts for which the sign-in from the owner's phone is enough. The token of the agent alone still opens nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page reads the record from the machine it is opened on. A record that comes without words after a fresh sign-in says "Not available on this machine."
- **External surfaces.** The sheet of a correction gets a section "Your words". The detail answer now also accepts the sign-in from the owner's phone.
- **Rollback.** Revert the commit and install. Nothing is stored by this change.
- LIVE: on where the learning from corrections is switched on

### Seen before

- **Searched:** the page and its model, the sheet, the page's sign-in, the list of everyday acts, and the place where answers are saved for a page without a connection.
- **Found:** the sheet, both kinds of sign-in and the detail answer exist. The saved answers do not include corrections.
- **Differs:** no new page, route or setting. One entry joins the list of acts for which the sign-in from the owner's phone is enough, beside looking at conversations and at the message log.

### Constitution check

One completed run, 113 standards, three possible points, all answered here. None changed the code.

- **Why is nothing measured?** The change shows something that is already stored. It has no rate or speed that could be good or bad. Whether the display works is seen in its tests and pictures now and on the installed page later.
- **Has a person used it on the live page?** Not yet, and this record does not claim it. The tests drive the real page code with made-up answers, and the pictures come from the real page files in a browser. To be looked at after the installation: the page once on a phone with a real correction. Only the result will be noted, never the words.
- **Is the sign-in from the phone enough to show the words?** It is the sign-in of the owner: it counts only while it runs, only with the key it was given out with, and only while the phone is still an approved phone of the owner. The words that are shown are the owner's own messages; the server checks the stored author of each one. A team member, a session with limited rights and the agent's token alone get no words.

### Framework generality

the same on all frameworks. The page does not depend on the program that answers.

## Member: Two machines prove their connection also when one has been running longer

- **Harm:** on 27 December 2026 a machine that had started later than another had its evidence refused in every round, 15 times out of 15, as “ssh-proof-expired”, although it was seconds old. Machines that had started almost together had no such trouble. The evidence carried a time counted from the start of the sending program, and the receiver compared it with the time since its own start.
- **Smallest change:** the sender leaves its own running time out of what it sends, and the receiver ignores it when an older sender still adds it. The receiver sets its own when it accepts, as it already did.
- **Left out on purpose:** the signature, the start number, the key generations, the pairing number and the check of the expiry time by the clock. The machine that made the evidence keeps its own running time for itself.

### Summary of the change

In MutualSshRuntime the published copy of the evidence leaves out monotonicDeadlineMs, and handleProofInner takes it out of what arrives before any check. proofFresh then judges arriving evidence by its signed expiry time, and stored evidence by the deadline the receiver set itself.

### Decision-point inventory

None is added. One existing check gets the right number to compare.

### 1. Over-block

Evidence is still refused when the two clocks differ so much that it looks expired. That check is wanted and unchanged.

### 2. Under-block

The field could only make evidence be refused, never keep it longer, because the receiver always set its own on accepting. Ignoring it therefore lets in nothing that the signed fields do not allow.

### 3. Level-of-abstraction fit

Simplest sound route: the class that sends and receives the evidence.

### Framework generality

It is about the evidence that two machines of one agent give each other about their direct connection.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The journal way of the same evidence goes through the same function and is not changed by this, because it never carried the field.

### 6. External surfaces

None. The state of the connection is read by the agent, not shown on a page.

### 7. Multi-machine posture

Machines may be updated one after the other. An updated receiver takes evidence from an older sender, and an updated sender sends what an older receiver already accepts.

### 8. Rollback cost

Reverting the commit brings the refusals back. No stored data changes: the field was never written to disk.

### Conclusion

A time that is counted from a program start stays in that program. To be looked at after the installation: that machines which started more than five minutes apart prove each other within a few minutes, and that “ssh-proof-expired” no longer comes every minute.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The rounds keep their existing distance, whether the evidence was taken or refused: one message to each machine in a round, and no quicker repeat after a refusal. The existing breaker for failed probes stays. Evidence without a successor ends after five minutes.

### Evidence pointers

tests/integration/mutual-ssh-pairing-number.test.ts. To be looked at after the installation: that machines which started more than five minutes apart prove each other within a few minutes, and that “ssh-proof-expired” no longer comes every minute.

### Seen before

- **Searched:** every place that reads or writes this field. The second way the evidence travels, the journal, already left it out.
- **Seen:** the field was never part of what is signed, so nothing in the signed text changes.
- **Seen:** evidence without the field is accepted by the code before this change too, so a new sender works with an older receiver. That is read in the code, not tried.
- **Limit:** nothing is done here for machines whose clocks differ by more than the existing check allows.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named 2 points; both are answered here.

- **No Deferrals:** the fault itself is shown and repaired in this change: two whole machines with different running times fail before it and pass after it. The look after the installation has an owner and stands in the work record.
- **Capacity Safety:** no new action of its own is added. The rounds keep their existing distance after a refusal as after a success, with one message to each machine in a round and no quicker repeat. The closure section now says so.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 3faaa7fa9fea8b17548e1e112f18dcdcb65873e1

- The field was never part of the signed text, so leaving it out breaks no signature. The sender keeps its own evidence whole.
- The receiver drops the foreign number before the first check and sets its own from the rest of the clock time, at most five minutes, so no evidence lives longer than before.
- An older receiver accepts evidence without the field. Key, start, generation, pairing number and clock are checked as before.
- **Carried:** the same own lines stand on release 1.3.2828 as 8c81477079ea4101bd7f019e7472054606c21c78.

Tier 1. Runtime file: src/core/MutualSshRuntime.ts. Test file: tests/integration/mutual-ssh-pairing-number.test.ts.

- **Harm removed.** On 27 December 2026 a machine that had started later than another had its evidence refused in every round, 15 times out of 15, as “ssh-proof-expired”, although it was seconds old. Machines that had started almost together had no such trouble. The evidence carried a time counted from the start of the sending program, and the receiver compared it with the time since its own start.
- **Smallest change.** The sender leaves its own running time out of what it sends, and the receiver ignores it when an older sender still adds it. The receiver sets its own when it accepts, as it already did.
- **Left out on purpose.** The signature, the start number, the key generations, the pairing number and the check of the expiry time by the clock. The machine that made the evidence keeps its own running time for itself.
- **Over-block and under-block.** Over-block: fresh evidence is no longer refused because the sender started later. Under-block: evidence past its expiry time is refused as before.
- **Failure.** Evidence that is not valid is refused with the same reasons as before.
- **Does the server wait?** No wait is added.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machines may be updated one after the other. An updated receiver takes evidence from an older sender, and an updated sender sends what an older receiver already accepts.
- **External surfaces.** None. The state of the connection is read by the agent, not shown on a page.
- **Rollback.** Reverting the commit brings the refusals back. No stored data changes: the field was never written to disk.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that reads or writes this field. The second way the evidence travels, the journal, already left it out.
- **Seen:** the field was never part of what is signed, so nothing in the signed text changes.
- **Seen:** evidence without the field is accepted by the code before this change too, so a new sender works with an older receiver. That is read in the code, not tried.
- **Limit:** nothing is done here for machines whose clocks differ by more than the existing check allows.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named 2 points; both are answered here.

- **No Deferrals:** the fault itself is shown and repaired in this change: two whole machines with different running times fail before it and pass after it. The look after the installation has an owner and stands in the work record.
- **Capacity Safety:** no new action of its own is added. The rounds keep their existing distance after a refusal as after a success, with one message to each machine in a round and no quicker repeat. The closure section now says so.

### Framework generality

It is about the evidence that two machines of one agent give each other about their direct connection.
