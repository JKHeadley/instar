# Side-Effects Review — Group: letters between sessions wait, find a sleeping session and get a second try

**Version / slug:** `group-letters-to-sleeping-sessions`

**Change class:** correction — corrects: observed: on 26 December 2026 sixteen reports between sessions of one agent were given up after five minutes because the receiving conversation was not running; on 26 December 2026 four reports between sessions of one agent were refused at once as sent to nobody although the conversations exist; on 26 December 2026 a letter was typed into a conversation that was just starting and stopped two seconds later, and its second try was given up at once — surface: a report to a conversation that is not running and the lookup of a conversation whose last session record was cleaned away and the second try of a letter that had to wait for its receiver

1. **Harm, one per member:** (1) A report to a conversation that was not running was tried for five minutes and then given up. Seen on 26 December 2026: sixteen reports in one day, some with a rule or an instruction for the receiver. (2) Finished session records are kept for a day at most. After that, a letter to a sleeping conversation was refused at once, like a name with a typing mistake. Seen on 26 December 2026 with four reports. (3) A letter that waited for its receiver, was typed and was not read, was given up at the moment of its second try. Seen on 26 December 2026 with a letter that asked for work.
2. **Smallest change:** (1) A report still starts nobody. It gets the existing mark for a waiting letter, is typed when the conversation runs again, and its own time limit ends it. LIVE: on with the installation. (2) Only when no session record has the name, the topic list is asked, which the server keeps anyway. Exactly one topic with exactly this name counts. LIVE: on with the installation. (3) One line: at the second try the minutes the letter spent waiting are forgotten. LIVE: on with the installation.
3. **Left out:** (1) A report that was typed but not read follows the existing rule for read letters. (2) An ordinary letter to such a conversation still starts nobody. Conversations in Slack and in the app are not in this list. (3) A letter whose second try is itself refused ten times still ends without a word to its sender.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A report waits until the conversation runs again | group-letters-to-sleeping-sessions.md | upgrades/side-effects/letters-to-sleeping-sessions.eli16.md |
| A sleeping conversation is known without its session record | group-letters-to-sleeping-sessions.md | upgrades/side-effects/letters-to-sleeping-sessions.eli16.md |
| A letter that waited is typed once more when it was not read | group-letters-to-sleeping-sessions.md | upgrades/side-effects/letters-to-sleeping-sessions.eli16.md |

The second change already contains the first one, so the files both of them change stand here as the second one has them. The third change adds one line in another function. `src/messaging/DeliveryRetryManager.ts` is changed in two places: the notice when the time of a report ends, and the second try. `src/messaging/MessageRouter.ts` has one change, the answer to the sender of a waiting report. `src/messaging/types.ts` has one changed comment. `src/messaging/wakeForMessage.ts` holds the version of the second change, which builds on the first one. `tests/integration/message-starts-closed-conversation.test.ts` holds the cases of the first and the second change. `tests/unit/report-wake-notice.test.ts` is the same in both. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a report wait for a sleeping conversation, one finds that conversation by the topic list, and one gives a letter that waited its second try, and all three are about the same letters. One test run serves them. The third can be undone alone; the second contains the first, so these two are undone together.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the second change uses the waiting mark of the first one for a conversation that only the topic list knows.
- **Which setting removes it?** For the waiting report a revert does; the time limits are the existing ones. For the lookup a revert does. For the second try a revert does; no setting removes the harm.

## Side-effects questions

1. **Over-block:** A report that arrives late may be out of date; its date stands in the letter.
2. **Under-block:** A report whose time ends before the conversation runs again is not delivered; its sender is told, unless the sender has no running session at that minute. A conversation that never had a topic stays unknown when its record is gone. If the second try cannot be typed at all, the sender is not told, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A report still starts no conversation. The lookup gets no new power and starts nobody. The second try decides nothing new. See docs/signal-vs-authority.md.
5. **Interactions:** the second change contains the first one and asks the topic list where the first one asks only the session records; the third one adds its line in another function of the same file. The waiting mark is cleared at every new look, so a report waits only as long as the conversation sleeps. A session record always comes before the list. A session of another topic under the same name does not get the letter. The second try happens only when the record of the receiver was written after the delivery and does not hold the letter. In two rare cases a receiver can read the same text twice.
6. **External surfaces:** The sender of a report reads that it waits and is delivered when the conversation runs again; The sender reads that the conversation is known but not running, instead of a refusal; A letter that was lost while a session started appears once more.
7. **Multi-machine posture:** A report waits on the machine that owns the conversation, where the letter lies already. Each machine asks its own topic list, as it asks its own session records. The second try happens on the machine that owns the receiving conversation.
8. **Rollback cost:** revert the commit. A waiting report is then given up after five minutes again; nothing stored has to be changed. Without the list such a letter is refused at once again. A letter that waited loses its second try again.

## Framework generality

The letters belong to the server and are the same for claude-code, codex-cli, gemini-cli or another framework. The topic list knows no framework. The second try follows the record of the receiver, whatever its framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Waiting reports: joined with main, all 56 cases of the changed test files pass, and 1180 of 1181 in 64 test files; the other one is switched off in the repository. Without the change exactly the two planned cases fail.
- The topic list: joined with main, all 88 cases of the changed test files pass, and 3744 of 3748 in 201 test files; three others need a speech program and one is switched off in the repository. Without the change exactly the four planned cases fail.
- The second try: joined with main, all 45 cases of the changed test file pass, and 504 of 505 in 21 test files; the other one is switched off in the repository. Without the change exactly the one planned case fails.

## 6b. Operator-surface quality

No page changes with the waiting report. No page changes with the lookup. No page changes with the second try.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The existing check of waiting letters finds the report; its time limit is the one every letter already has. The list is read once for each lookup without a record. A letter is typed at most twice, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The waiting mark existed for letters that find no free place, and reports never got it. Other parts of the server asked the topic list already, and the lookup of a name did not. The second try worked for letters that were typed at once, and letters that had waited carried an old start time with them.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the waiting report; one run for the topic list; one run for the second try), every run completed; every point is answered in the member's record: five possible points for the waiting report, all answered in the record, four possible points for the topic list, all answered in the record, four possible points for the second try, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A report waits for a sleeping conversation

- **Harm:** on 2026-12-26 sixteen reports between sessions of one agent were given up, because the receiving conversation was not running in the five minutes after they were sent. All five letters lost since that evening were reports as well. Some carried a rule or an instruction for the receiver.
- **Smallest change:** a report still starts nobody. When the conversation it names is known and has no running session, the report is marked as waiting, like a letter for which there is no room. It is typed when the conversation runs again, and its own time limit ends it. One helper of five lines, no new store and no setting. No existing setting removes the harm: the five minutes are fixed in the code and hold for every kind of letter.
- **Left out on purpose:** a conversation that has no session record at all is found by the second change of this group. A report that was typed but not read follows the existing rule for read letters.

### Summary of the change

A report to a conversation that was not running was given up after five minutes. It now waits until the conversation runs again, at most for its own time limit, and still starts nobody. Tier 1.

### Decision-point inventory

`how long a report waits` — invariant; basis: external-constraint; evidence: the sender's own time limit on the letter, which exists already and follows its kind: a handoff 8 hours, a request 2 hours, an info or a query 30 minutes, a response 15 minutes; this change adds no number.
`a report starts nobody` — invariant; basis: enumerable-domain; evidence: the sender marks a letter as a report or not, and the meaning of that mark is unchanged.
`which conversation sleeps` — invariant; basis: enumerable-domain; evidence: every session record of the conversation says running or not; one running session is enough to deliver at once.

### What happens in both cases

Before: a report to a conversation that was not running was given up after five minutes. After: it waits until the conversation runs again, at most for the time limit of its kind (a handoff 8 hours, a request 2 hours, an info or a query 30 minutes, a response 15 minutes). After that the sender hears why.

### 1. Over-block

A report that arrives late may be out of date. Its date stands in the letter, and a sender who wants it to end sooner can give it a shorter time.

### 2. Under-block

A report whose time ends before the conversation runs again is not delivered; its sender is told, unless the sender has no running session at that minute.

### 3. Level-of-abstraction fit

The part that decides whether a letter starts a conversation also knows whether the conversation sleeps, so it sets the mark that the delivery part already understands.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The mark is cleared at every new look, so a letter waits only as long as the reason holds. If the conversation starts for another reason, the report is typed with the next check, within about 15 seconds. A conversation that was closed on purpose is treated the same: its report waits and then comes back with the reason. Several waiting reports arrive one after the other.

### 6. External surfaces

The sender of such a report reads that it waits and is delivered when the conversation runs again.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a report between sessions waits for its receiver

### 7. Multi-machine posture

A report waits on the machine that owns the conversation, where the letter lies already. Nothing is copied to other machines. A report that is sent to a machine whose conversation has moved away waits there as well and then comes back with the reason; before this change it came back after five minutes. The sender names the machine when it writes, so this needs a move between two letters.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, five possible violations.

- **Judgment Within Floors** (the four time limits). They are the limits every letter already has, and the sender can set another one for a single letter. This change picks no number; it lets a report use its limit instead of losing it after five minutes. No change to the code.
- **Intelligence Infers, Keywords Only Guard** (a report never wakes a conversation). The mark is set by the session that writes the letter, which knows whether it asks for something. The rule is older and unchanged. If a report did carry an instruction, it now arrives late instead of never.
- **Nothing that mattered is silently lost** (a sender that sleeps too). Right, and named above. It was so before this change, and it becomes rarer with it, because far fewer reports are given up. The notice that waits for a sleeping sender is ordered as its own change and recorded as a commitment with a date.
- **Always a Multi-Machine Entity** (the report waits on one machine). Every letter lies on the machine that owns the receiving conversation; that is where it is typed. A report for a conversation that has moved away in the meantime comes back to its sender, now at its own time limit instead of after five minutes; this is named above. No change was made.
- **No Deferrals.** Both remaining cases existed before, are named in these records and are recorded as commitments with a date. The change is complete without them.

### Conclusion

A report to a sleeping conversation is no longer thrown away after five minutes. The count of given-up letters per day is read again after the installation, for seven days.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no new repetition: the letter uses the checks that already run every 15 seconds, and its own time limit ends it. No registered class names this fault.

### Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts and tests/unit/report-wake-notice.test.ts.

### Seen before

- **Searched:** the delivery and wake parts, the store of waiting letters, and the open pull requests.
- **Found:** the waiting mark for letters that find no free place. It already keeps a letter until its own time ends.
- **Differs:** reports never got that mark, because they start nobody. This change uses the same mark for them.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). Who uses the new mark was followed: the router asks on every try, and the retry manager reads it. A report starts nobody; the part that starts sessions is not touched. It waits only when this machine knows the conversation and none of its sessions runs. A role without a conversation is given up after a few minutes, as before. When a session runs again, the mark goes and the ordinary few minutes begin. How long a report waits follows its type, and a conversation closed on purpose is treated the same.

Tier 1. Runtime files: src/messaging/wakeForMessage.ts, src/messaging/MessageRouter.ts, src/messaging/DeliveryRetryManager.ts and a comment in src/messaging/types.ts. Test file: tests/integration/message-starts-closed-conversation.test.ts and tests/unit/report-wake-notice.test.ts.

- **Harm removed.** On 2026-12-26 sixteen reports between sessions of one agent were given up, because the receiving conversation was not running in the five minutes after they were sent. All five letters lost since that evening were reports as well. Some carried a rule or an instruction for the receiver.
- **Smallest change.** A report still starts nobody. When the conversation it names is known and has no running session, the report is marked as waiting, like a letter for which there is no room. It is typed when the conversation runs again, and its own time limit ends it. One helper of five lines, no new store and no setting. No existing setting removes the harm: the five minutes are fixed in the code and hold for every kind of letter.
- **Left out on purpose.** A conversation that has no session record at all is still refused; that is the next change. A report that was typed but not read follows the existing rule for read letters.
- **In both cases.** Before: a report to a conversation that was not running was given up after five minutes. After: it waits until the conversation runs again, at most for the time limit of its kind (a handoff 8 hours, a request 2 hours, an info or a query 30 minutes, a response 15 minutes). After that the sender hears why.
- **Over-block.** A report that arrives late may be out of date. Its date stands in the letter, and a sender who wants it to end sooner can give it a shorter time.
- **Under-block.** A report whose time ends before the conversation runs again is not delivered; its sender is told, unless the sender has no running session at that minute.
- **Layer and authority.** The part that decides whether a letter starts a conversation also knows whether the conversation sleeps, so it sets the mark that the delivery part already understands. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The mark is cleared at every new look, so a letter waits only as long as the reason holds. If the conversation starts for another reason, the report is typed with the next check, within about 15 seconds. A conversation that was closed on purpose is treated the same: its report waits and then comes back with the reason. Several waiting reports arrive one after the other.
- **Multi-machine posture.** A report waits on the machine that owns the conversation, where the letter lies already. Nothing is copied to other machines. A report that is sent to a machine whose conversation has moved away waits there as well and then comes back with the reason; before this change it came back after five minutes. The sender names the machine when it writes, so this needs a move between two letters.
- **External surfaces.** The sender of such a report reads that it waits and is delivered when the conversation runs again.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, five possible violations.

- **Judgment Within Floors** (the four time limits). They are the limits every letter already has, and the sender can set another one for a single letter. This change picks no number; it lets a report use its limit instead of losing it after five minutes. No change to the code.
- **Intelligence Infers, Keywords Only Guard** (a report never wakes a conversation). The mark is set by the session that writes the letter, which knows whether it asks for something. The rule is older and unchanged. If a report did carry an instruction, it now arrives late instead of never.
- **Nothing that mattered is silently lost** (a sender that sleeps too). Right, and named above. It was so before this change, and it becomes rarer with it, because far fewer reports are given up. The notice that waits for a sleeping sender is ordered as its own change and recorded as a commitment with a date.
- **Always a Multi-Machine Entity** (the report waits on one machine). Every letter lies on the machine that owns the receiving conversation; that is where it is typed. A report for a conversation that has moved away in the meantime comes back to its sender, now at its own time limit instead of after five minutes; this is named above. No change was made.
- **No Deferrals.** Both remaining cases existed before, are named in these records and are recorded as commitments with a date. The change is complete without them.

### Seen before

- **Searched:** the delivery and wake parts, the store of waiting letters, and the open pull requests.
- **Found:** the waiting mark for letters that find no free place. It already keeps a letter until its own time ends.
- **Differs:** reports never got that mark, because they start nobody. This change uses the same mark for them.

## Member: A conversation is known by the topic list too

- **Harm:** on 2026-12-26 four reports to two conversations that exist were refused at once as "no session holds" this name, and two more on 2026-12-24. The server keeps finished session records for a day at most and only the newest fifty. When the record of a sleeping conversation is cleaned away, its name reads like a typing mistake.
- **Smallest change:** only when there is no session record for the name, the topic list is asked, which the server keeps anyway. Exactly one topic with exactly this name makes the conversation known. No new store and no setting; keeping more finished records would only move the moment.
- **Left out on purpose:** an ordinary letter to such a conversation still starts nobody, because without a record nobody can tell whether the last session was ended on purpose. So an order to it is still not carried out: its sender first hears that it is saved and not delivered, then that it was given up. Whoever needs work done there starts the conversation. Conversations in Slack and in the app are not in this list and stay as today.

### Summary of the change

A letter to a sleeping conversation was refused as unknown when its last session record had been cleaned away. The topic list is now asked as well, and exactly one topic with exactly this name counts. Tier 1.

### Decision-point inventory

`is the conversation known` — invariant; basis: enumerable-domain; evidence: the topic list names exactly one session for a topic, and the name must be equal and stand there once.
`who may receive the waiting letter` — invariant; basis: enumerable-domain; evidence: a session carries the number of its topic; it must be the topic that the list names for this address.

### What happens in both cases

Before: a letter to a sleeping conversation whose last session record was gone was refused at once as unknown. After: a report waits until the conversation runs again, within its own time limit; an ordinary letter is tried for the usual few minutes, and then its sender is told.

### 1. Over-block

None found. A name that stands in the list twice, or not at all, is refused at once as before.

### 2. Under-block

A conversation that never had a topic stays unknown when its record is gone.

### 3. Level-of-abstraction fit

The part that answers who holds a name also answers whether the name is known, so the list is asked there, and the part that decides about waiting asks the same question.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

A session record always comes before the list. A new session of that same topic may receive the waiting letter; a session of another topic under the same name may not. A conversation that was closed on purpose is not opened: a report waits and then comes back with the reason, an ordinary letter comes back after a few minutes.

### 6. External surfaces

The sender reads that the conversation is known but not running, instead of "no session holds" this name.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a sleeping conversation keeps its address

### 7. Multi-machine posture

Each machine asks its own topic list, as it asks its own session records today. A conversation that has moved to another machine but still stands in the list here is treated like one that sleeps here: the letter comes back with the reason after its time.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, four possible violations.

- **Cross-Machine Coherence Under Degraded Conditions** (a conversation that has moved away). Right as a limit, and named above. The sender names the machine when it writes. For a conversation whose record is still here, a letter that names the wrong machine is treated the same today. Nothing is lost silently: the letter comes back with the reason. No change was made.
- **Verify the State, Not Its Symbol** (known here, not running). The sentence speaks of this machine only: "is known here but no session holds it right now". That is what the session records of this machine prove. No change was made.
- **Judgment Within Floors** (the few minutes for an ordinary letter). It is the existing limit for every letter whose receiver is not running. This change picks no number. No change was made.
- **Least revelation** (the sender learns that a conversation exists). These are letters between sessions of one and the same agent, on its own machine, behind its own key. The same answer is given today for a conversation whose record is still there. No change was made.

### Conclusion

A sleeping conversation keeps its address, however old its last session is.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no new repetition: the letter uses the checks that already run every 15 seconds, and its own time limit ends it. No registered class names this fault.

### Evidence pointers

tests/integration/message-starts-closed-conversation.test.ts and tests/unit/sessionAddressResolver.test.ts.

### Seen before

- **Searched:** the address lookup, the clean-up of finished session records, the topic list, and the open pull requests.
- **Found:** the list of topics and their session names, which survives restarts and clean-ups. Other parts of the server ask it already.
- **Differs:** the address lookup never asked it.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). A session record that was there when the letter was written decides; the topic list is asked only without one. One topic under exactly this name counts, two or none are refused as before. A session of another topic under the same name does not get the letter. A conversation held on another machine is still sent there first. A report starts nobody and waits, and an order starts nobody either.

Tier 1. Runtime files: src/messaging/sessionAddressResolver.ts, src/messaging/wakeForMessage.ts and src/commands/server.ts. Test file: tests/integration/message-starts-closed-conversation.test.ts and tests/unit/sessionAddressResolver.test.ts.

- **Harm removed.** On 2026-12-26 four reports to two conversations that exist were refused at once as "no session holds" this name, and two more on 2026-12-24. The server keeps finished session records for a day at most and only the newest fifty. When the record of a sleeping conversation is cleaned away, its name reads like a typing mistake.
- **Smallest change.** Only when there is no session record for the name, the topic list is asked, which the server keeps anyway. Exactly one topic with exactly this name makes the conversation known. No new store and no setting; keeping more finished records would only move the moment.
- **Left out on purpose.** An ordinary letter to such a conversation still starts nobody, because without a record nobody can tell whether the last session was ended on purpose. So an order to it is still not carried out: its sender first hears that it is saved and not delivered, then that it was given up. Whoever needs work done there starts the conversation. Conversations in Slack and in the app are not in this list and stay as today.
- **In both cases.** Before: a letter to a sleeping conversation whose last session record was gone was refused at once as unknown. After: a report waits until the conversation runs again, within its own time limit; an ordinary letter is tried for the usual few minutes, and then its sender is told.
- **Over-block.** None found. A name that stands in the list twice, or not at all, is refused at once as before.
- **Under-block.** A conversation that never had a topic stays unknown when its record is gone.
- **Layer and authority.** The part that answers who holds a name also answers whether the name is known, so the list is asked there, and the part that decides about waiting asks the same question. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** A session record always comes before the list. A new session of that same topic may receive the waiting letter; a session of another topic under the same name may not. A conversation that was closed on purpose is not opened: a report waits and then comes back with the reason, an ordinary letter comes back after a few minutes.
- **Multi-machine posture.** Each machine asks its own topic list, as it asks its own session records today. A conversation that has moved to another machine but still stands in the list here is treated like one that sleeps here: the letter comes back with the reason after its time.
- **External surfaces.** The sender reads that the conversation is known but not running, instead of "no session holds" this name.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, four possible violations.

- **Cross-Machine Coherence Under Degraded Conditions** (a conversation that has moved away). Right as a limit, and named above. The sender names the machine when it writes. For a conversation whose record is still here, a letter that names the wrong machine is treated the same today. Nothing is lost silently: the letter comes back with the reason. No change was made.
- **Verify the State, Not Its Symbol** (known here, not running). The sentence speaks of this machine only: "is known here but no session holds it right now". That is what the session records of this machine prove. No change was made.
- **Judgment Within Floors** (the few minutes for an ordinary letter). It is the existing limit for every letter whose receiver is not running. This change picks no number. No change was made.
- **Least revelation** (the sender learns that a conversation exists). These are letters between sessions of one and the same agent, on its own machine, behind its own key. The same answer is given today for a conversation whose record is still there. No change was made.

### Seen before

- **Searched:** the address lookup, the clean-up of finished session records, the topic list, and the open pull requests.
- **Found:** the list of topics and their session names, which survives restarts and clean-ups. Other parts of the server ask it already.
- **Differs:** the address lookup never asked it.

## Member: A letter that waited gets its second try

- **Harm:** on 2026-12-26 a letter that asked for work was typed into a conversation that had just been started for it. That session stopped two seconds later and a new one took its place without the letter. Five minutes later the letter was marked for its second try, and in the same quarter of a minute it was given up. Nobody was told. The receiver found the task only because the letter also stood in its list of open orders, and it looked the letter up itself.
- **Smallest change:** one line. When a letter is marked for its second try, the minutes it spent waiting for its receiver are forgotten, so that the second try gets its usual few minutes. No setting removes the harm.
- **Left out on purpose:** a letter whose second try is itself refused ten times still ends without a word to its sender. This was not seen in the last seven days.

### Summary of the change

A letter that had waited for its receiver was given up at once when it was not read, because the waiting minutes counted against its second try. The second try now gets its own time. Tier 1.

### Decision-point inventory

`when a letter is typed a second time` — invariant; basis: enumerable-domain; evidence: the receiver's own record holds the number of the letter or it does not; "cannot tell" never leads to a second try. This rule is unchanged.
`how long the second try may take` — invariant; basis: external-constraint; evidence: the same few minutes that every other letter has; this change adds no number and only starts that time at the second try instead of at the first wait.

### What happens in both cases

Before: a letter that had waited for its receiver, was typed and was not read, was given up at once. After: the letter is now typed once more; if it is not read after that, the sender is told.

### 1. Over-block

None found. The number of tries does not change: a letter is typed at most twice, as before.

### 2. Under-block

A letter that is typed a second time and still not read ends, and its sender is told. If the second try cannot be typed at all, the sender is not told, as before.

### 3. Level-of-abstraction fit

The place that decides on the second try also starts its time.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The second try happens only when the receiver's own record was written after the delivery and does not hold the number of the letter. So a receiver who was given the letter does not get it twice, except in the seconds between the check and the second try. If the session that was given the letter has ended, its own record counts; a new session that found the letter by itself in the meantime can then see it once more. That is a repeated text, and nothing is lost.

### 6. External surfaces

None besides the second try itself.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; a letter between sessions is typed once more

### 7. Multi-machine posture

The letter lies on the machine that owns the receiving conversation, and the second try happens there. Nothing changes between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, four possible violations.

- **Judgment Within Floors** (five minutes, two deliveries, ten tries). All of these are the existing limits of every letter. This change picks none of them; it only starts the time of the second try when the second try begins. No change to the code.
- **Nothing that mattered is silently lost** (a second try that cannot be typed). Right, and named above. It existed before and was not seen in the last seven days. A notice for every such end is ordered as its own change and recorded as a commitment with a date.
- **No Deferrals.** The same case; it is recorded as a commitment with a date. The change is complete without it.
- **Verify the State, Not Its Symbol** (the receiver's record). The record is the text the receiver works from, so a number that stands in it was read. "Cannot tell" never leads to a second try. The seconds between check and second try stay open, as for every letter today; the records do not promise more.

### Conclusion

A letter that woke its receiver gets the same second try as every other letter.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no new repetition: the letter uses the checks that already run every 15 seconds, and its own time limit ends it. No registered class names this fault.

### Evidence pointers

tests/unit/delivered-means-read.test.ts.

### Seen before

- **Searched:** the retry part, the check whether a letter was read, and the open pull requests.
- **Found:** the second try for unread letters. It works for letters that were typed at once.
- **Differs:** letters that had waited carried an old start time with them. This change removes it.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). Asked: can somebody who read the letter get it twice? The second try goes out only when the receiver's own transcript was written after the delivery and does not hold the number of the letter. A letter typed in the middle of a turn is written into that transcript at once; this was checked on a real one.

Tier 1. Runtime files: src/messaging/DeliveryRetryManager.ts. Test file: tests/unit/delivered-means-read.test.ts.

- **Harm removed.** On 2026-12-26 a letter that asked for work was typed into a conversation that had just been started for it. That session stopped two seconds later and a new one took its place without the letter. Five minutes later the letter was marked for its second try, and in the same quarter of a minute it was given up. Nobody was told. The receiver found the task only because the letter also stood in its list of open orders, and it looked the letter up itself.
- **Smallest change.** One line. When a letter is marked for its second try, the minutes it spent waiting for its receiver are forgotten, so that the second try gets its usual few minutes. No setting removes the harm.
- **Left out on purpose.** A letter whose second try is itself refused ten times still ends without a word to its sender. This was not seen in the last seven days.
- **In both cases.** Before: a letter that had waited for its receiver, was typed and was not read, was given up at once. After: the letter is now typed once more; if it is not read after that, the sender is told.
- **Over-block.** None found. The number of tries does not change: a letter is typed at most twice, as before.
- **Under-block.** A letter that is typed a second time and still not read ends, and its sender is told. If the second try cannot be typed at all, the sender is not told, as before.
- **Layer and authority.** The place that decides on the second try also starts its time. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The second try happens only when the receiver's own record was written after the delivery and does not hold the number of the letter. So a receiver who was given the letter does not get it twice, except in the seconds between the check and the second try. If the session that was given the letter has ended, its own record counts; a new session that found the letter by itself in the meantime can then see it once more. That is a repeated text, and nothing is lost.
- **Multi-machine posture.** The letter lies on the machine that owns the receiving conversation, and the second try happens there. Nothing changes between machines.
- **External surfaces.** None besides the second try itself.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, four possible violations.

- **Judgment Within Floors** (five minutes, two deliveries, ten tries). All of these are the existing limits of every letter. This change picks none of them; it only starts the time of the second try when the second try begins. No change to the code.
- **Nothing that mattered is silently lost** (a second try that cannot be typed). Right, and named above. It existed before and was not seen in the last seven days. A notice for every such end is ordered as its own change and recorded as a commitment with a date.
- **No Deferrals.** The same case; it is recorded as a commitment with a date. The change is complete without it.
- **Verify the State, Not Its Symbol** (the receiver's record). The record is the text the receiver works from, so a number that stands in it was read. "Cannot tell" never leads to a second try. The seconds between check and second try stay open, as for every letter today; the records do not promise more.

### Seen before

- **Searched:** the retry part, the check whether a letter was read, and the open pull requests.
- **Found:** the second try for unread letters. It works for letters that were typed at once.
- **Differs:** letters that had waited carried an old start time with them. This change removes it.
