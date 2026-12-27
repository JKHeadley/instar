# Side-Effects Review — Group: approved report texts can be received and read, switched off for now, the list of learned skills says how much was read, and a health notice names only what does not work

**Version / slug:** `group-report-texts-reading-count-and-honest-notice`

**Change class:** capability — ladder: not applicable: approved report texts can be received and read by a person, no development gate, one plain setting that is off by default turns receiving on, the list of learned skills has one more number and a health notice a second wording

1. **Harm, one per member:** (1) A report leaves an agent only as a few fixed facts. That protects what people write. But an owner who wants one report sent with its words cannot have it, because no way exists on either side. This was read in the code on 26 December 2026. (2) The receiving half keeps approved report texts in a private folder, and no person could read them there. A text that its owner sent on purpose would be deleted after 90 days without having been read. This was read in the code on 26 December 2026. (3) On 26 December 2026 the list of learned skills showed "requests: 0" although requests had been read. The number counts only requests that belong to something repeatable, and there was none. Two readers took it for a reading that does not run, and looked for a fault that was not there. (4) On 26 December 2026 the health page said that nothing could be read from a second computer and that its credentials needed repair. Somebody was sent to look for a fault at once. Nothing was broken: only one older kind of call was refused, the newer signed reads all worked. The notice came back after every restart.
2. **Smallest change:** (1) Only the receiving side, off unless one setting is on. Three kinds of sealed control message: a text, a withdrawal and a receipt. An approved text is kept in a private folder and answered with a signed receipt; a withdrawal names the same approval, deletes the text and is remembered. (2) One button on the page of the other agents. It asks for the PIN, lists the titles, and opens one text at a tap. No new page, no new menu entry, no mark for "done". (3) One more number, taken from what is already saved. No number changes its meaning. (4) A successful signed read is remembered until a signed read is refused, and for ten minutes at most. While it counts, the notice says that a call by the older sign-in method was refused, so that actions which rely on it may fail there, and that reading by signed call works.
3. **Left out:** (1) What leaves an agent today, the fixed facts, pairing, trust levels and every ordinary message. No page, no question and no sending of texts. Nobody is asked, and nothing is switched on. (2) Receiving and sending, what leaves an agent, and every other part of the page. No AI and no session gets a way to the texts. Nothing is switched on. (3) The number "requests" and all others, what is read and when, how a request is judged, and the page. (4) The actions, and some reads, that still use the older call and are refused too; the choice of a computer for new work; and any retry, key or permission.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The receiving half of a way to hand over the words of one report on purpose, switched off | group-report-texts-reading-count-and-honest-notice.md | upgrades/side-effects/report-texts-reading-count-and-honest-notice.eli16.md |
| A person can read what other owners sent on purpose, on the page of the other agents | group-report-texts-reading-count-and-honest-notice.md | upgrades/side-effects/report-texts-reading-count-and-honest-notice.eli16.md |
| A list that has learned nothing can be told from one that has read nothing | group-report-texts-reading-count-and-honest-notice.md | upgrades/side-effects/report-texts-reading-count-and-honest-notice.eli16.md |
| The health page says what a refused call really stops, and what still works | group-report-texts-reading-count-and-honest-notice.md | upgrades/side-effects/report-texts-reading-count-and-honest-notice.eli16.md |

Two members stand on each other: the page that shows the texts was sealed on the half that receives them. They share src/threadline/ReportTextInbox.ts and tests/unit/report-text-inbox.test.ts. The other two members share no file with anybody. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two of them are the receiving half and the reading page of one way to hand over the words of a report, and the other two correct a count and a notice that were misread on 26 December 2026. One test run serves them. The count and the notice can be undone alone; of the two about the texts the page goes first.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the page reads the folder that the receiving half writes, through the list of that half, and writes nothing.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A text is refused when its words do not fit the approved checksum, when its end has passed or lies more than eight days ahead, when it is too long, or when the sender or the store has reached its limit; the sender hears the reason. A person without the PIN cannot read the texts, also when signed in; too many wrong tries close the PIN for a while, as everywhere. The full notice comes back when a call is refused and the last signed read is older than ten minutes, even if the next one would work; the next signed read narrows it again.
2. **Under-block:** An agent this one has never met may hand in a text; that is the purpose. It gets no trust and no other right by it, and no session and no model reads the text. Whoever has the PIN sees all texts of this machine. Whether there is a list needs only the ordinary sign-in and names no number and no sender. A signed read that times out says nothing, so the narrower notice can stay until a read is refused or ten minutes have passed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** a stranger may hand in a text, and gets no trust and no other right by it. The key that travels with a message must fit the address the relay has checked, and the signature must fit the key. Only the PIN of a person opens the words; the own key of the agent does not. No model and no session reads them. See docs/signal-vs-authority.md.
5. **Interactions:** the page part only reads the list of the receiving half. The three kinds are taken out before pairing, trust and routing. The folder lies in the part of the state folder that backup, sync and file pages already refuse. The page reads the folder of the receiving half and writes nothing; it uses the PIN check with its limit on wrong tries. The new number shows what the reading job has read; whether the job runs now is told by the time of its last round, which the list has already. A signed success opens nothing and never takes a refusal back; it only changes what the notice says.
6. **External surfaces:** with the setting on, a sender gets a signed receipt; without it such a message is dropped and not answered; the page of the other agents has one button, a PIN question, a list and one text at a time, only where reports are received; the list of learned skills has one field more, which agents read and no page shows; the notice in the health page has a second wording.
7. **Multi-machine posture:** each machine has its own folder of texts, and receiving is switched on at one machine of an agent only; the page shows the texts of the machine it is opened on, and says so. Each machine counts the requests it can see, as for the other numbers, and words the notice about its own calls.
8. **Rollback cost:** revert the commit, or one member's files. No migration. Texts that were kept stay in their folder until it is deleted by hand; nothing else reads them. No other record changes its form.

## Framework generality

The messages between agents, the page and the count are handled by the server, and so is the notice: the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: one look a day ends each kept text after 90 days; no job is added.

## Tests

- The receiving half: without the change exactly the twelve planned cases fail. With it, joined with the main branch of 26 December, 1,266 unit, 173 integration and 208 end-to-end cases pass; 4 more are switched off in the main branch itself.
- Reading the texts: without the change exactly the five planned cases of 16 fail. With it, joined with the main branch of 26 December, 1,091 unit, 126 integration and 71 end-to-end cases pass; 2 more are switched off in the main branch itself.
- The list of learned skills: without the change exactly the two planned cases of 39 fail. With it, joined with the main branch of 26 December, 715 unit, 64 integration and 30 end-to-end cases pass, none skipped.
- The notice: without the change exactly the six planned cases fail, 14 of 19 unit and 6 of 7 end-to-end cases pass. With it, joined with the main branch of 26 December, 17,272 unit, 225 integration and 23 end-to-end cases pass; 3 more need a speech tool the test machine does not have.

## 6b. Operator-surface quality

The words on the page say what will be shown before the PIN is asked for. The list shows the title, the name of the sender and the day; no route, setting or number of a record is on the first view. The number of a record and the version of its sender are not shown at all. The button is there only where reports are received.

## 6c. Delight the user

A person reads what another person sent on purpose, in the words they chose, and sees at once what they agreed to.

The pictures show invented reports and an invented agent, no live dashboard and no physical phone.

The page of the other agents, phone:

Before: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/before-page-390.png
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-page-390.png

The page of the other agents, computer:

Before: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/before-page-1280.png
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-page-1280.png

The PIN question, phone:

Before: none — new screen: until now no page showed these texts
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-pin-390.png

The PIN question, computer:

Before: none — new screen: until now no page showed these texts
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-pin-1280.png

The list, phone:

Before: none — new screen: until now no page showed these texts
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-list-390.png

The list, computer:

Before: none — new screen: until now no page showed these texts
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-list-1280.png

One text, phone:

Before: none — new screen: until now no page showed these texts
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-one-390.png

One text, computer:

Before: none — new screen: until now no page showed these texts
After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-one-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or retry. One look a day, and one at every start, ends each kept text after 90 days, also when receiving is off. A second copy never starts the 90 days again.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the receiving half, 113 standards, nine points, all answered; three changed its text, one run for reading the texts, 113 standards, seven points, all answered in the text, one run for the list of learned skills, 113 standards, one possible point, answered; the text was corrected, one run for the notice, completed, four possible findings; one changed the code, three are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/before-page-390.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-page-390.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/before-page-1280.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-page-1280.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-pin-390.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-pin-1280.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-list-390.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-list-1280.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-one-390.png, upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-one-1280.png. The words are as the record says, and nothing is cut at the side.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Nothing is proposed and nothing is approved here. The page asks for no decision; the person opens a text and reads it.
2. **Is the authority text authored by the server from structured data?** There is none. The PIN of the person opens the texts; the own key of the agent does not.

## Member: An agent can collect the words of a report that its owner approved

- **Harm:** a report leaves an agent only as a few fixed facts. That protects what people write. But an owner who says "send this report with its words" cannot have it, because no way exists on either side. This was read in the code on 26 December 2026.
- **Smallest change:** only the receiving side, off unless one setting is on. Three kinds of sealed control message: a text, a withdrawal and a receipt. An approved text is kept in a private folder and answered with a signed receipt; a withdrawal names the same approval, deletes the text and is remembered.
- **Left out on purpose:** what leaves an agent today, the fixed facts, pairing, trust levels, and every ordinary message. No page, no question to anybody and no sending of texts is part of this change. Nobody is asked, and nothing is switched on.

### Summary of the change

reportTextWire.ts seals and opens the three kinds of message. ReportTextInbox.ts keeps and deletes. The gate and the listener process take the messages out before any inbox. ThreadlineBootstrap.ts connects them when the setting is on.

### Decision-point inventory

Who sent it: the key that travels with the message must fit the address the relay has checked, and the signature must fit the key. What was approved: the checksum over title, words, use and the sentence about AI must fit. Whether it is kept: limits, end and earlier records decide.

### 1. Over-block

A text is refused when its words do not fit the approved checksum, when its end has passed or lies more than eight days ahead, when it is too long, when another text with the same number is kept, or when the sender or the store has reached its limit. The sender hears the reason; it tells nothing about other senders.

### 2. Under-block

An agent this one has never met may hand in a text; that is the purpose. It gets no trust and no other right by it. The text is stored as unread foreign text; no session and no model reads it.

### 3. Level-of-abstraction fit

Simplest sound route: the message gate, where the pairing messages are already taken out, and one store of its own.

### Framework generality

It is the receiving half of a way to hand over the words of a report on purpose. Nothing sends such a text yet, and the receiving half is off.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The kinds are taken out in the gate before pairing, trust and routing. The folder lies in the part of the state folder that backup, sync and file pages already refuse. The switches of pairing are neither read nor changed.

### 6. External surfaces

None. No page, button, message or question is added.

### 7. Multi-machine posture

The folder belongs to one machine and is not copied to another. Collecting is switched on at one machine of the agent only; the others stay silent, and a sender without a receipt tries again. The setting says so where it is defined.

### 8. Rollback cost

Turning the setting off stops collecting at once. Reverting the commit removes the code; the folder can then be deleted by hand, nothing else reads it.

### Conclusion

An agent can receive an approved report text safely, once and only once, and give it up again. Nothing sends one yet. After the installation nothing changes by itself. When the sending half exists, one invented report is sent to the installed receiver: its kept words are compared, a second copy gets the same receipt, after the withdrawal the words are gone, and a late copy is refused. If the sending half has not landed by 30 December 2026, it is decided then whether this half stays.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every record ends after 90 days, looked at once a day and at every start, also when collecting is off. A second copy never starts the 90 days again.

### Evidence pointers

tests/unit/report-text-inbox.test.ts, tests/e2e/threadline/report-texts-alive.test.ts, tests/unit/ThreadlineClient-no-plaintext-chat-to-pinned.test.ts. After the installation nothing changes by itself. When the sending half exists, one invented report is sent to the installed receiver: its kept words are compared, a second copy gets the same receipt, after the withdrawal the words are gone, and a late copy is refused. If the sending half has not landed by 30 December 2026, it is decided then whether this half stays.

### Seen before

- **Tried by hand before the tests:** over a relay on the same machine with invented words: a text was kept and answered, its withdrawal emptied the record, an agent that does not collect said nothing, and no part of it reached the ordinary messages.
- **Limit:** nothing sends a text yet. The sending half and the question to the owner are changes of their own.
- **Limit:** many strangers together can fill the places of the store. Then new texts are refused; what is kept stays.
- **Limit:** a sealed message larger than the relay gate accepts gets no receipt. The sending half has to check the size first.
- **Limit:** the checksum binds title, words and use together, so nothing can be changed on the way. It does not prove to the receiver that a person tapped; that is the duty of the sending half.
- **Limit:** that only one machine collects is an assumption about the setup, not something the code checks. Keep the setting off on the others. If the job moves to another machine, the folder moves first, before that machine confirms a withdrawal.
- **Limit:** while the separate listener process holds the relay on the collecting machine, every text and withdrawal is dropped there. Before switching on, it is read who holds the relay.
- **Limit:** a withdrawal of a text that never arrived gets no receipt while the sender or the store has reached its limit. It is tried again.
- **Limit:** deleted means deleted in this folder. Before switching on, it is checked whether a copy of the whole disk takes the folder along.
- **Limit:** a missing receipt does not prove that the text was not kept.
- **Limit:** a sealed copy can wait at the relay for a while and cannot be recalled there. The relay cannot read it. A fixed signed end keeps a late copy from being accepted after it.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named nine points; all are answered here.

- **A checksum is no proof of an owner's yes.** Right, and the record now says so. It shows that nothing was changed on the way. The question to the owner belongs to the sending half.
- **Why eight days.** The sender may try for seven days; one more covers clocks that differ. Without an upper end a late copy could arrive after our record of its withdrawal is gone.
- **Why limits for length and number.** Anybody can write to the relay, so the store needs a ceiling. A text of 10,000 characters is several pages; more than the limit is refused with a reason, never cut.
- **Why 90 days also for a withdrawal.** A text ends at most eight days after it was sent, so a record of 90 days outlives every late copy.
- **One machine, no backup.** Meant so: a withdrawn text must not live on in a backup or on a second machine. The sender keeps its own report, so losing the folder loses a copy, not the report.
- **Loss of the folder has no alarm.** True. A receipt says that the text was kept at that moment, not that it will be there for ever.
- **What a refusal tells a stranger.** Only about its own reports, and that no place is free. No other sender is named or countable.
- **Off, with no date.** The date is now in the record: 30 December 2026.
- **The proof read only a number of files.** Changed: with an invented report the words, the second copy, the withdrawal and the late copy are checked.

### Second-pass review

**Reviewer:** echo-no-security-stalls and echo-identity-and-security-levels, not the author
**Verdict:** CODE PASS on 26 December 2026, head c61b8b952aa0317db075859c8f53b48c2b8e371a (1cc8c61e and 1f435ec2: the head they read, on the newer base; since then one line of a test names its socket path through the shared helper, the program files are the same)

- Both read the whole difference. No kind of these messages reaches a session, an inbox or a history; a stranger's name cannot leave the folder; no untrue receipt was found.
- Identity's first reading named three gaps: a changed record was confirmed again, a withdrawal did not name its approval, and a write that stopped short was confirmed. All three are repaired, each with a case.
- Asked for and in the paper: one collector is an assumption, the checksum does not prove a tap, and three things to read before switching on.

Tier 1. Runtime file: src/threadline/reportTextWire.ts, src/threadline/ReportTextInbox.ts, src/threadline/InboundMessageGate.ts, src/threadline/ThreadlineBootstrap.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/listener-daemon.ts, src/core/types.ts, src/commands/server.ts. Test file: tests/unit/report-text-inbox.test.ts, tests/e2e/threadline/report-texts-alive.test.ts, tests/unit/ThreadlineClient-no-plaintext-chat-to-pinned.test.ts.

- **Harm removed.** A report leaves an agent only as a few fixed facts. That protects what people write. But an owner who says "send this report with its words" cannot have it, because no way exists on either side. This was read in the code on 26 December 2026.
- **Smallest change.** Only the receiving side, off unless one setting is on. Three kinds of sealed control message: a text, a withdrawal and a receipt. An approved text is kept in a private folder and answered with a signed receipt; a withdrawal names the same approval, deletes the text and is remembered.
- **Left out on purpose.** What leaves an agent today, the fixed facts, pairing, trust levels, and every ordinary message. No page, no question to anybody and no sending of texts is part of this change. Nobody is asked, and nothing is switched on.
- **Over-block and under-block.** Over-block and under-block: what the receiving side refuses and what it takes.
- **Failure.** If the record cannot be written, no receipt goes out, and the sender offers the text again. Every record is read back in full before a receipt goes out, and what an interrupted write left behind is removed. A record whose words no longer fit their checksum is not confirmed again; its withdrawal still works.
- **Does the server wait?** No wait is added. A text is written to disk once when it arrives, and old ones are looked through at a start and once a day.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The folder belongs to one machine and is not copied to another. Collecting is switched on at one machine of the agent only; the others stay silent, and a sender without a receipt tries again. The setting says so where it is defined.
- **External surfaces.** None. No page, button, message or question is added.
- **Rollback.** Turning the setting off stops collecting at once. Reverting the commit removes the code; the folder can then be deleted by hand, nothing else reads it.
- LIVE: practice until 30 December 2026, Feedback Reports, because receiving stores what people wrote; it is switched on at the one collecting machine together with the question to the owner

### Seen before

- **Tried by hand before the tests:** over a relay on the same machine with invented words: a text was kept and answered, its withdrawal emptied the record, an agent that does not collect said nothing, and no part of it reached the ordinary messages.
- **Limit:** nothing sends a text yet. The sending half and the question to the owner are changes of their own.
- **Limit:** many strangers together can fill the places of the store. Then new texts are refused; what is kept stays.
- **Limit:** a sealed message larger than the relay gate accepts gets no receipt. The sending half has to check the size first.
- **Limit:** the checksum binds title, words and use together, so nothing can be changed on the way. It does not prove to the receiver that a person tapped; that is the duty of the sending half.
- **Limit:** that only one machine collects is an assumption about the setup, not something the code checks. Keep the setting off on the others. If the job moves to another machine, the folder moves first, before that machine confirms a withdrawal.
- **Limit:** while the separate listener process holds the relay on the collecting machine, every text and withdrawal is dropped there. Before switching on, it is read who holds the relay.
- **Limit:** a withdrawal of a text that never arrived gets no receipt while the sender or the store has reached its limit. It is tried again.
- **Limit:** deleted means deleted in this folder. Before switching on, it is checked whether a copy of the whole disk takes the folder along.
- **Limit:** a missing receipt does not prove that the text was not kept.
- **Limit:** a sealed copy can wait at the relay for a while and cannot be recalled there. The relay cannot read it. A fixed signed end keeps a late copy from being accepted after it.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named nine points; all are answered here.

- **A checksum is no proof of an owner's yes.** Right, and the record now says so. It shows that nothing was changed on the way. The question to the owner belongs to the sending half.
- **Why eight days.** The sender may try for seven days; one more covers clocks that differ. Without an upper end a late copy could arrive after our record of its withdrawal is gone.
- **Why limits for length and number.** Anybody can write to the relay, so the store needs a ceiling. A text of 10,000 characters is several pages; more than the limit is refused with a reason, never cut.
- **Why 90 days also for a withdrawal.** A text ends at most eight days after it was sent, so a record of 90 days outlives every late copy.
- **One machine, no backup.** Meant so: a withdrawn text must not live on in a backup or on a second machine. The sender keeps its own report, so losing the folder loses a copy, not the report.
- **Loss of the folder has no alarm.** True. A receipt says that the text was kept at that moment, not that it will be there for ever.
- **What a refusal tells a stranger.** Only about its own reports, and that no place is free. No other sender is named or countable.
- **Off, with no date.** The date is now in the record: 30 December 2026.
- **The proof read only a number of files.** Changed: with an invented report the words, the second copy, the withdrawal and the late copy are checked.

### Framework generality

It is the receiving half of a way to hand over the words of a report on purpose. Nothing sends such a text yet, and the receiving half is off.

## Member: Approved report texts can be read with the PIN

- **Harm:** the receiving half keeps approved report texts in a private folder, and no person can read them there. A text that its owner sent on purpose would be deleted after 90 days without having been read. This was read in the code on 26 December 2026.
- **Smallest change:** one button on the existing page of the other agents. It asks for the PIN, lists the titles, and opens one text at a tap. No new page, no new menu entry, no mark for "done".
- **Left out on purpose:** receiving and sending, what leaves an agent, and every other part of the page. No AI and no session gets a way to the texts. Nothing is switched on.

### Summary of the change

ReportTextInbox.ts gets a list of what it holds. routes.ts gets two routes, the second behind the PIN. agents.js shows the button, the list and one text.

### Decision-point inventory

Whether the button appears: receiving is on, or a record is still there. Whether the words are given: only the PIN decides.

### 1. Over-block

A person without the PIN cannot read the texts, also when signed in. Too many wrong tries close the PIN for a while, as everywhere.

### 2. Under-block

Whoever has the PIN sees all texts of this machine. The first question, whether there is a list, needs only the ordinary sign-in and names no number and no sender.

### 3. Level-of-abstraction fit

Simplest sound route: the existing page of the other agents and the existing PIN check.

### Framework generality

It is the second small part of handing over the words of a report on purpose: the place where a person reads what arrived. Nothing sends such a text yet, and receiving is off.

### 4. Signal and authority

Agent proposes, operator approves: nothing is proposed or approved here. The PIN of the person opens the texts; the agent’s own key does not. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It uses the PIN check with its limit on wrong tries. It reads the folder of the receiving half and writes nothing.

### 6. External surfaces

One button on the page of the other agents, a PIN question, a list and one text at a time. Only where reports are received.

### 6b. Operator-surface quality

The words on the page say what will be shown before the PIN is asked for. The list shows the title, the sender’s name and the day. No route, setting or number of a record is on the first view; the number of the record and the version of its sender are not shown at all. Agent proposes, operator approves: the page proposes nothing and asks for no decision.

### 6c. Delight the user

A person reads what another person sent on purpose, in the words they chose, and sees at once what they agreed to.

1. Clear visual hierarchy: the title, then the words, then four short facts.
2. One obvious next action: on the page the main button stays Connect another agent; in the list a tap opens a text.
3. Calm spacing and type: the existing list, the existing sheet and the existing PIN question; one line of style keeps the paragraphs of a text.
4. No internal ids or raw formatting: a known agent has its name. An unknown one has the short form the page already uses for it.
5. Polish matched across surfaces: phone and computer show the same words.

The pictures show invented reports and an invented agent.

The page of the other agents. Phone

- Before: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/before-page-390.png

![Before: The page of the other agents. Phone](shots/approved-report-texts-can-be-read-with-the-pin/before-page-390.png)

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-page-390.png

![After: The page of the other agents. Phone](shots/approved-report-texts-can-be-read-with-the-pin/after-page-390.png)

The page of the other agents. Computer

- Before: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/before-page-1280.png

![Before: The page of the other agents. Computer](shots/approved-report-texts-can-be-read-with-the-pin/before-page-1280.png)

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-page-1280.png

![After: The page of the other agents. Computer](shots/approved-report-texts-can-be-read-with-the-pin/after-page-1280.png)

The PIN question. Phone

- Before: none — new screen: until now no page showed these texts

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-pin-390.png

![After: The PIN question. Phone](shots/approved-report-texts-can-be-read-with-the-pin/after-pin-390.png)

The PIN question. Computer

- Before: none — new screen: until now no page showed these texts

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-pin-1280.png

![After: The PIN question. Computer](shots/approved-report-texts-can-be-read-with-the-pin/after-pin-1280.png)

The list. Phone

- Before: none — new screen: until now no page showed these texts

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-list-390.png

![After: The list. Phone](shots/approved-report-texts-can-be-read-with-the-pin/after-list-390.png)

The list. Computer

- Before: none — new screen: until now no page showed these texts

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-list-1280.png

![After: The list. Computer](shots/approved-report-texts-can-be-read-with-the-pin/after-list-1280.png)

One text. Phone

- Before: none — new screen: until now no page showed these texts

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-one-390.png

![After: One text. Phone](shots/approved-report-texts-can-be-read-with-the-pin/after-one-390.png)

One text. Computer

- Before: none — new screen: until now no page showed these texts

- After: upgrades/side-effects/shots/approved-report-texts-can-be-read-with-the-pin/after-one-1280.png

![After: One text. Computer](shots/approved-report-texts-can-be-read-with-the-pin/after-one-1280.png)

### 7. Multi-machine posture

Each machine shows its own folder. Only the collecting machine has texts, and only there the button appears.

### 8. Rollback cost

Reverting the commit removes the button and the routes. The texts stay where they are until they end.

### Conclusion

What an owner sent on purpose can be read by a person, and by nobody else over the server. After the installation nothing is to be seen, because receiving is off. When the sending half exists, one invented report is sent to the installed receiver and read on the page once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is left open: the texts end after 90 days, as before.

### Evidence pointers

tests/unit/report-text-inbox.test.ts, tests/unit/console-reports-sent-here.test.ts, tests/e2e/report-texts-page-alive.test.ts. After the installation nothing is to be seen, because receiving is off. When the sending half exists, one invented report is sent to the installed receiver and read on the page once.

### Seen before

- **Tried by hand before the tests:** the page with invented reports on a phone and a computer width, with a right and a wrong PIN; the list with a report taken back and with a damaged record.
- **Limit:** the texts lie on the one machine that receives. The page shows those of the machine it is opened on, and says so.
- **Limit:** the newest 200 are listed. The page says when there are more.
- **Limit:** the PIN protects against a session that only uses the server. A program with full rights on the same machine could read the folder itself; that is so for every file of an agent.
- **Limit:** nothing sends a text yet, so the list stays empty until the sending half exists.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Everybody with the PIN can read.** True. On the collecting machine the PIN is the owner's key, and the same key already opens the settings there. A finer right per person is not added here.
- **The sign-in shows that something is there.** It shows only that this machine collects or has collected. Number, sender and words come after the PIN.
- **One machine only.** The texts are kept at one place so that a withdrawal empties them everywhere at once.
- **Only the newest 200.** The page says how many more there are. Every text needs a person's own approval at the sender, so the number stays small; paging is worth building when the page first says "more".
- **Deleted after 90 days, also unread.** This is what the sender is told before the approval. Keeping longer would break that word.
- **A PIN instead of face or finger.** This is the way every protected page of the dashboard opens today; the page adds no second way.
- **Reachable only where receiving is on.** Right. The day for it is in the record of the receiving half: 30 December 2026. The page itself needs no switch.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, head e0b7eccf076a54a204eb85fa2806454aac0a56b3 (560e2ddb: carried with the same lines on the newer base)

- **Pictures reviewed (Design Standards):** before-page-390.png, before-page-1280.png, after-page-390.png, after-page-1280.png, after-pin-390.png, after-pin-1280.png, after-list-390.png, after-list-1280.png, after-one-390.png, after-one-1280.png, on 26 December 2026. First look: two wordings and the explanation of the PIN changed. Second look at after-page, after-pin and after-list: good.

Tier 1. Runtime file: src/threadline/ReportTextInbox.ts, src/server/routes.ts, src/core/WriteDomainRegistry.ts, dashboard/console/agents.js, dashboard/console/console.css. Test file: tests/unit/report-text-inbox.test.ts, tests/unit/console-reports-sent-here.test.ts, tests/e2e/report-texts-page-alive.test.ts.

- **Harm removed.** The receiving half keeps approved report texts in a private folder, and no person can read them there. A text that its owner sent on purpose would be deleted after 90 days without having been read. This was read in the code on 26 December 2026.
- **Smallest change.** One button on the existing page of the other agents. It asks for the PIN, lists the titles, and opens one text at a tap. No new page, no new menu entry, no mark for "done".
- **Left out on purpose.** Receiving and sending, what leaves an agent, and every other part of the page. No AI and no session gets a way to the texts. Nothing is switched on.
- **Over-block and under-block.** Over-block and under-block: who can open the list.
- **Failure.** A record that cannot be read is counted and named on the page; the others are shown. If the server does not answer, no button appears.
- **Does the server wait?** No wait is added. One short question is asked together with the others when the page opens. The texts are read only after the PIN.
- **Layer and authority.** Agent proposes, operator approves: nothing is proposed or approved here. The PIN of the person opens the texts; the agent’s own key does not. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine shows its own folder. Only the collecting machine has texts, and only there the button appears.
- **External surfaces.** One button on the page of the other agents, a PIN question, a list and one text at a time. Only where reports are received.
- **Rollback.** Reverting the commit removes the button and the routes. The texts stay where they are until they end.
- LIVE: on with the installation; the button appears where receiving is on

### Seen before

- **Tried by hand before the tests:** the page with invented reports on a phone and a computer width, with a right and a wrong PIN; the list with a report taken back and with a damaged record.
- **Limit:** the texts lie on the one machine that receives. The page shows those of the machine it is opened on, and says so.
- **Limit:** the newest 200 are listed. The page says when there are more.
- **Limit:** the PIN protects against a session that only uses the server. A program with full rights on the same machine could read the folder itself; that is so for every file of an agent.
- **Limit:** nothing sends a text yet, so the list stays empty until the sending half exists.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Everybody with the PIN can read.** True. On the collecting machine the PIN is the owner's key, and the same key already opens the settings there. A finer right per person is not added here.
- **The sign-in shows that something is there.** It shows only that this machine collects or has collected. Number, sender and words come after the PIN.
- **One machine only.** The texts are kept at one place so that a withdrawal empties them everywhere at once.
- **Only the newest 200.** The page says how many more there are. Every text needs a person's own approval at the sender, so the number stays small; paging is worth building when the page first says "more".
- **Deleted after 90 days, also unread.** This is what the sender is told before the approval. Keeping longer would break that word.
- **A PIN instead of face or finger.** This is the way every protected page of the dashboard opens today; the page adds no second way.
- **Reachable only where receiving is on.** Right. The day for it is in the record of the receiving half: 30 December 2026. The page itself needs no switch.

### Framework generality

It is the second small part of handing over the words of a report on purpose: the place where a person reads what arrived. Nothing sends such a text yet, and receiving is off.

## Member: The list of learned skills says how many requests were really read

- **Harm:** seen on 26 December 2026: the list of learned skills showed "requests: 0" although requests had been read. The number counts only requests that belong to something repeatable, and there was none. Two readers took it for a reading that does not run, and looked for a fault that was not there.
- **Smallest change:** one more number, taken from what is already saved. No number changes its meaning.
- **Left out on purpose:** the number "requests" and all others, what is read and when, how a request is judged, and the page.

### Summary of the change

One more number in one answer. Tier 1, the lightest of the review levels: it only reads, and going back removes it.

### Decision-point inventory

None. It counts rows and decides nothing.

### 1. Over-block

Nothing is held back.

### 2. Under-block

Nothing is let through that was held before.

### 3. Level-of-abstraction fit

Simplest sound route: the ledger owns the rows, so it counts them; the status only passes the number on.

### Framework generality

The number comes from the ledger of requests and is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change that lets the reading job start by itself, and shows what that job has read. Whether the job runs right now is told by the time of its last round, which the list has already.

### 6. External surfaces

One more field in an answer that agents read. No page shows it.

### 7. Multi-machine posture

Each machine counts the rows it can see in the shared ledger, as for the other numbers. Nothing new is sent.

### 8. Rollback cost

Go back to the earlier version. Nothing is stored.

### Conclusion

A list that has learned nothing can now be told from one that has read nothing. In the new test five requests are read and none is repeatable: the list says read 5 and requests 0, before and after the ledger is opened anew.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or action is added.

### Evidence pointers

tests/unit/skill-learning-sentinel.test.ts, tests/integration/skill-learning-classifier.test.ts. In the new test five requests are read and none is repeatable: the list says read 5 and requests 0, before and after the ledger is opened anew.

### Seen before

- **Searched:** where the numbers come from, which saved rows are counted, where a request gets its judged mark, and who else reads these numbers.
- **Found:** only the judge gives a row that mark, so counting the marked rows counts what was really judged.
- **Reused:** the saved rows of the existing ledger. No new store and no counter in memory, so the number is right after a restart too.
- **Honest limit:** the ledger drops old parts after some time and keeps at most 200 requests for each repeatable thing. The number says how much of what is kept was read, not of all time and not whether the reading runs at this moment.

### Constitution check

One completed run, 113 standards, one possible point, answered.

- **Does the number prove that the reading job works?** No. It says what was read of the requests that are still kept. It stays when the job stops, and it can fall when old requests are dropped. The paper said more than that and is corrected. Whether the job runs is told by the time of its last round and by the number of waiting requests, which the same answer has already.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code on 26 December 2026.

**Verdict:** PASS on the code, after one round of repairs

**Found in reading and repaired:** a ledger that is not open answered 0, which is the same false "nothing is read" this change ends; now the field is left out. The comment promised every request ever judged; now it says those the ledger still holds.

Tier 1. Runtime file: src/monitoring/skillLearning/Ledger.ts, src/monitoring/skillLearning/types.ts, src/monitoring/SkillLearningSentinel.ts. Test file: tests/unit/skill-learning-sentinel.test.ts, tests/integration/skill-learning-classifier.test.ts.

- **Harm removed.** Seen on 26 December 2026: the list of learned skills showed "requests: 0" although requests had been read. The number counts only requests that belong to something repeatable, and there was none. Two readers took it for a reading that does not run, and looked for a fault that was not there.
- **Smallest change.** One more number, taken from what is already saved. No number changes its meaning.
- **Left out on purpose.** The number "requests" and all others, what is read and when, how a request is judged, and the page.
- **Over-block and under-block.** Over-block and under-block: none. Nothing is refused or held back; one number is added.
- **Failure.** If the ledger is not open, shortly after a start or because it cannot be opened, the field is left out. It never says 0 for "not known".
- **Does the server wait?** Nobody waits. It is one count in a small local table.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine counts the rows it can see in the shared ledger, as for the other numbers. Nothing new is sent.
- **External surfaces.** One more field in an answer that agents read. No page shows it.
- **Rollback.** Go back to the earlier version. Nothing is stored.
- LIVE: on with the installation.

### Seen before

- **Searched:** where the numbers come from, which saved rows are counted, where a request gets its judged mark, and who else reads these numbers.
- **Found:** only the judge gives a row that mark, so counting the marked rows counts what was really judged.
- **Reused:** the saved rows of the existing ledger. No new store and no counter in memory, so the number is right after a restart too.
- **Honest limit:** the ledger drops old parts after some time and keeps at most 200 requests for each repeatable thing. The number says how much of what is kept was read, not of all time and not whether the reading runs at this moment.

### Constitution check

One completed run, 113 standards, one possible point, answered.

- **Does the number prove that the reading job works?** No. It says what was read of the requests that are still kept. It stays when the job stops, and it can fall when old requests are dropped. The paper said more than that and is corrected. Whether the job runs is told by the time of its last round and by the number of waiting requests, which the same answer has already.

### Framework generality

The number comes from the ledger of requests and is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.

## Member: The health notice about a computer that refuses calls names only what does not work

- **Harm removed.** On 26 December 2026 the health page said that nothing could be read from a second computer and that its credentials needed repair. Somebody was sent to look for a fault at once. Nothing was broken: only one older kind of call was refused, the newer signed reads all worked. The notice came back after every restart.
- **Smallest change.** A successful signed read is remembered until a signed read is refused, and for ten minutes at most. While it counts, the notice says that a call by the older sign-in method was refused, so that actions which rely on it may fail there, and that reading its state by signed call works.
- **Left out on purpose.** The actions, and some reads such as the live list of sessions, that still use the older call and are refused too; the choice of a computer for new work, which keeps skipping one that refuses; and any retry, key or permission.

### Over-block and under-block

The full notice comes back when a call is refused and the last signed read is older than ten minutes, even if the next one would work. The next signed read narrows it again. A signed read that times out says nothing, so the narrower notice stays until a read is refused or ten minutes have passed and an older call is refused. A computer that is switched off is shown as such elsewhere. As before, the refusal is only taken back by an accepted call of the older kind or by a restart, so after a repair the notice can stay until then; this has not been observed, and would be a change of its own.

### Failure modes

If the notice cannot be written, the refusal is still remembered and new work still skips that computer, as before. A restart forgets both; the next refused call brings the notice again.

### Class-Closure Declaration

`claim-vs-evidence`: closure guard, the notice claims only what the last calls showed, held by tests in tests/unit/placement-skip-refused-peer.test.ts.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

The notice is about the calls of one computer to another and is kept on the computer that made them. Nothing is stored or sent. Each computer gets the change with its own update.

### Team posture

There is no new permission, no key and no new call. A signed success opens nothing; it only changes a sentence. The notice stays where it was, in the part of the health page that only a signed-in caller gets, and names no more than before.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the notice itself, every place that reads the remembered refusal, the signed reads between computers, and the older notes about this notice.
- **Found:** the notice was built in December 2026 after new work was sent to a computer that refused it. The signed reads came later and were never told to it. A move of the remaining older reads to signed ones is under way.
- **Differs:** that move ends the refusals one read at a time. This change makes the notice true until then, and also afterwards.

### Constitutional review

One run on this record on 26 December 2026, completed, four possible findings.

- **Verify the State, Not Its Symbol.** Right, and it changed the code. A success within the last ten minutes counted even when a signed read had been refused since. Now a refused signed read ends it at once and the full notice is back; a test shows both, and that a read which only timed out changes nothing.
- **An Instar Agent Always Serves a Team.** Nothing changes in who sees the notice: it stands in the part of the health page that only a signed-in caller gets, as before, and it names the same computer and nothing more.
- **116, Simplest Robust Route.** Two separate notices, one for each kind of call, were considered. A person would then read two lines about one computer and have to work out what they mean together. One notice that says what does not work is shorter, and needs one remembered time per computer.
- **Purpose, The boundary is checkable.** There is no question for the operator. The change opens nothing, spends nothing and is undone by a revert.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change, with Identity for the refused sign-ins, 26 December 2026.

Read: the three changed parts of the code and both test files, against the list of refusals of the signed calls. The first version said nothing at all where new work is started by signed command; the reviewer found that other actions still use the older call and would have failed in silence. The notice now stands in both cases, and one more file could be left untouched. Identity found that three more ways to refuse a signed read did not end an earlier success; all four are now covered by a test, and its wording was taken over: the notice claims only the refused call.

### Framework generality

The change is framework-agnostic: it is about calls between servers and is the same for claude-code, codex-cli and gemini-cli.
