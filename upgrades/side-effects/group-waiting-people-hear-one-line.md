# Side-Effects Review — Group: whoever waits for an answer hears it: after five minutes, and after a mere receipt

**Version / slug:** `group-waiting-people-hear-one-line`

**Change class:** correction — corrects: observed: in December 2026 a person who waited longer than five minutes for an answer saw no line at all, because the look at the session hung or the one try to send had failed; and in December 2026 conversations stayed without a result after the agent had only confirmed the message, and nothing was said about it — surface: the notices of the watch over unanswered messages in Telegram and Slack, and the watch over unanswered messages in Telegram and Slack

1. **Harm, one per member:** (1) A watch looks after messages that nobody has answered. Before it says anything, it looks at the session. When that look hung, the person heard nothing, and people in other conversations waited behind it too. A line that could not be posted came long after it was of use. (2) The watch counted every reply as an answer. A session that wrote Got it, looking into this and then fell silent was off the list. The person waited for a result, and nobody was looking any more.
2. **Smallest change:** (1) A check of its own, before any look at the session, sends one line at five minutes when the person has seen nothing. A line that could not be posted is tried about every minute for an hour, and after that at growing distances as before. LIVE: on with the installation. (2) A short reply that only confirms or announces keeps the message under watch. When the session then shows no work for ten minutes, the person gets one line, once. LIVE: on with the installation.
3. **Left out:** (1) What counts as an answer, the standby line, quiet hours, protected sessions, the setting that switches the watch off, and the words of all other notices stay as they are. (2) Any other reply ends the watch as before, short ones like Yes. and Done. too. No session is restarted.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Whoever waits five minutes for an answer gets one line | group-waiting-people-hear-one-line.md | upgrades/side-effects/waiting-people-hear-one-line.eli16.md |
| A mere receipt does not end the watch over a message | group-waiting-people-hear-one-line.md | upgrades/side-effects/waiting-people-hear-one-line.eli16.md |

In `docs/specs/never-silent-conversation.md` the first describes the line at five minutes, and the second takes out the sentence that accepted a receipt as an answer. In `docs/specs/never-silent-conversation.eli16.md` both say the same in plain words. In `src/monitoring/neverSilent/NeverSilentPolicy.ts` each adds its own line and its own time. In `src/monitoring/neverSilent/NeverSilentStore.ts` the first stores the number of each try, and the second the mark of a receipt. In `src/monitoring/neverSilent/NeverSilentWatcher.ts` the first adds the check at five minutes, and the second the look at messages that were only confirmed. In `src/monitoring/neverSilent/neverSilentWiring.ts` the first connects the outcome of a send, and the second the test for a receipt. In `tests/e2e/never-silent-alive.test.ts` and `tests/unit/neverSilent-notice-delivery.test.ts` each adds its own cases. The second is built on the first, and the joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both close a gap in the same watch, and the second is built on the first, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Both write one line for one wait, over the same way of sending. A receipt that was delivered ends the wait of five minutes; from then on only the ten quiet minutes count.
- **Which setting removes it?** For the line at five minutes the setting that switches the watch off works as before. For the receipt the same setting switches it off.

## Side-effects questions

1. **Over-block:** A long quiet piece of work brings the line once, although the session is still at it. Ten quiet minutes of real work bring one line, once.
2. **Under-block:** If the outcome of the last try cannot be read, or stays open for ten minutes, the line is not sent again and the phone is told. When the picture of the terminal changes, the watch assumes work and stays quiet.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is new. The line restarts nothing and asks for nothing. None is new. The line stops nothing. See docs/signal-vs-authority.md.
5. **Interactions:** Both write one line for one wait, over the same way of sending. A receipt that was delivered ends the wait of five minutes; from then on only the ten quiet minutes count. If the store of waiting messages cannot be written, nothing is sent, because the number of a send must be stored before it. In Slack a restart during a hanging send could repeat a line, as before. If the picture of the terminal cannot be read, nothing is sent and the log says so once. The watch over a receipt ends by itself after six hours.
6. **External surfaces:** One line in the conversation of a person who has waited five minutes and seen nothing; One line in the conversation of a person whose message was only confirmed.
7. **Multi-machine posture:** Only the machine that leads a conversation says something in it. After a restart the stored number of the last try is read first. Only the machine that leads the conversation watches and speaks. The record of the receipt is stored and survives a restart.
8. **Rollback cost:** revert the commit, or one member's files. Reverting brings back the look at the session before every line; stored numbers of open tries are then ignored. Reverting makes every reply an answer again; stored marks are then ignored.

## Framework generality

The line at five minutes is written before anybody looks at the session, so it does not depend on which program runs there. The sign of work is that the picture of the terminal changes, whatever program runs in it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The line at five minutes, joined with main, on 28 December 2026: without the repair but with the new tests exactly the fourteen planned cases of 101 fail. With it all 1626 cases of the 115 named files pass, none skipped.
- The receipt, joined with main, on 28 December 2026: without the repair but with the new tests exactly the two planned cases of 66 fail. With it all 1994 cases of the 145 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. About sixty tries in the first hour, then tries at growing distances, and an end as soon as the person has an answer. Each try first reads what became of the last one. The watch over a receipt lasts until the result, the one line, or six hours.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The store of waiting messages and the numbered send were there; the line waited for the look at the session. The test for a receipt is the one the standby line uses, without its rule that every very short reply is one.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the line at five minutes; one run for the receipt), every run completed; every point is answered in the member's record: One completed run for the line at five minutes on 28 December 2026 with five points; one was corrected in the text, all are answered in its record, One completed run for the receipt on 28 December 2026 with seven points; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Whoever waits five minutes for an answer gets one line

- **Harm:** A watch looks after messages that nobody has answered. Before it says anything, it looks at the session and may ask a model what is going on. When that look hung, the person heard nothing, and people in other conversations waited behind it too. When the line was ready but could not be posted, the next tries came at growing distances, so the line could arrive long after it was of use.
- **Smallest change:** A check of its own, before any look at the session, sends one line at five minutes when the person has seen nothing. A line that could not be posted is tried about every minute for an hour, and after that at the growing distances as before. Before each try the fate of the last one is read.
- **Left out on purpose:** What counts as an answer, the standby line, quiet hours, protected sessions, the setting that switches the watch off, the restart of sessions, and the words of all other notices stay as they are.

### Summary of the change

waitingPass in NeverSilentWatcher runs on its own timer, before any judgment, and begins the line at five minutes. nextTry reads the outcome of the stored send number through readNeverSilentNoticeOutcome and sends a new number only when the last one provably did not go out.

### Decision-point inventory

Who gets the line? A person who has waited five minutes and seen no answer, no standby line and no notice. When is a line tried again? About every minute for an hour, only after the last try is known not to have gone out. When is it not sent again? When it was delivered, is under way, or its fate is unknown.

### 1. Over-block

When the outcome of a try is unknown, the line is held back although it may not have arrived. The phone is told instead.

### 2. Under-block

Slack keeps no record of a send. If the server restarts while a send there hangs, the line may come twice, as before. If the slower look at the session is still asking its model at minute five, a second line with a different, true statement can follow.

### 3. Level-of-abstraction fit

Simplest sound route: The watch over unanswered messages, which already owns these lines. The sending layer only reports what became of a numbered send.

### Framework generality

The same for every framework. The line at five minutes is written before anybody looks at the session, so it does not depend on which program runs there.

### 4. Signal and authority

No decision is new. The line claims nothing about the session, restarts nothing and asks for nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A standby line and a mere receipt both count as something seen, so the line stays away. It counts as the waiting notice, so the note after ten minutes does not follow it. The general recovery of caught messages leaves these lines alone on the machine that sends them.

### 6. External surfaces

One line in the conversation of a person who has waited five minutes and seen nothing. No page and no setting is new.

### 7. Multi-machine posture

Only the machine that leads a conversation says something in it. The others stay silent, as before. After a restart the stored number of the last try is read first.

### 8. Rollback cost

Reverting brings back the look at the session before every line and the growing distances between tries. Stored numbers of open tries are then ignored.

### Conclusion

A stuck look at a session no longer keeps back the line for a waiting person, and a line that may have arrived is not sent again in Telegram. To be looked at one day after the installation: how many people waited longer than five minutes without any line, before and after; and whether anybody got the same line twice.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The number and the state of each try are stored with the incident and end with it.

### Evidence pointers

tests/unit/neverSilent-notice-delivery.test.ts, tests/e2e/never-silent-alive.test.ts, tests/e2e/telegram-origin-runtime-lifecycle.test.ts. To be looked at one day after the installation: how many people waited longer than five minutes without any line, before and after; and whether anybody got the same line twice.

### Seen before

- **Searched:** every place that sends a line of this watch, and every place that sends caught messages again after a restart.
- **Reused:** the store of waiting messages, the numbered send with its record, the phone push for lines that cannot be posted, and the test helpers of the watch.
- **The general recovery of caught messages:** it leaves the numbered lines of this watch alone on the machine that sends them, so that each line has one carrier. Lines sent through another machine stay with it.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors.** The five minutes are the floor under the judgment, not a replacement for it. The slower look at the session still judges each case and may speak earlier. This line exists for the time when that judgment does not come. A line that is still open after the hour keeps being tried, at growing distances; the record now says so.
- **No unbounded loops.** Bounded: about sixty tries in the first hour, then tries at growing distances, and an end as soon as the person has an answer. Each try first reads what became of the last one, so a failure that may have delivered ends the series and the phone is told.
- **An irreversible act follows its cause.** Kept in Telegram: the number of a send is stored before it. In Slack nothing changes with this record: a restart during a hanging send could repeat a line before, too.
- **State, not symbol.** Right about the closing sentence, and it is corrected: it no longer says that nobody waits without a word, because a line that cannot be posted does not arrive. A receipt or a standby line counts only when it was really delivered into the conversation.
- **No deferrals.** Kept. Nothing of the change is put off. The look one day after the installation has an owner and stands on their list outside this record.

### Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head e8c43a4f7f7b30db0b0aa6d4d6edf6b782cc248d.

1. The look for a line that still waits and the entry of the new one happen without a pause between them, in both checks, so two checks cannot begin the same line. Checked.
2. The number of a send is stored before it, and only an answer that proves nothing was sent allows a new try. Checked.
3. A numbered line sent from this machine is carried only by the check that wrote it; one sent through another machine stays with the general recovery. Checked.
4. Five minutes also count for a session that is seen working, because a line only comes when neither an answer nor a standby line was there. Accepted.
5. Slack keeps no record of a send, so a restart during a hanging send may repeat the line there, as before this change. Accepted.
6. If the slow check is still asking its model when minute five passes, a second line with a different and true statement may follow. Accepted.
7. After that reading the change was carried onto the present base as b416d053777cc6e037bf052963bf4263935d4e03. Compared by program, only two comments are new; they say why two errors are only logged.

Tier 1. Runtime file: src/monitoring/neverSilent/NeverSilentWatcher.ts, src/monitoring/neverSilent/NeverSilentStore.ts, src/monitoring/neverSilent/NeverSilentPolicy.ts, src/monitoring/neverSilent/neverSilentWiring.ts, src/messaging/telegram-origin/OriginDeterministicSend.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts, src/messaging/telegram-origin/TelegramOriginService.ts, src/commands/server.ts, docs/specs/never-silent-conversation.md, docs/specs/never-silent-conversation.eli16.md, docs/specs/never-silent-notice-delivery.md, docs/specs/never-silent-notice-delivery.eli16.md. Test file: tests/unit/neverSilent-notice-delivery.test.ts, tests/e2e/never-silent-alive.test.ts, tests/e2e/telegram-origin-runtime-lifecycle.test.ts.

- **Harm removed.** A watch looks after messages that nobody has answered. Before it says anything, it looks at the session and may ask a model what is going on. When that look hung, the person heard nothing, and people in other conversations waited behind it too. When the line was ready but could not be posted, the next tries came at growing distances, so the line could arrive long after it was of use.
- **Smallest change.** A check of its own, before any look at the session, sends one line at five minutes when the person has seen nothing. A line that could not be posted is tried about every minute for an hour, and after that at the growing distances as before. Before each try the fate of the last one is read.
- **Left out on purpose.** What counts as an answer, the standby line, quiet hours, protected sessions, the setting that switches the watch off, the restart of sessions, and the words of all other notices stay as they are.
- **Over-block and under-block.** When a waiting person is told that there is no answer yet, and when a failed line is tried again.
- **Failure.** If the outcome of the last try cannot be read, or stays open for ten minutes, the line is not sent again and the phone is told. If the store of waiting messages cannot be written, nothing is sent, because the number of a send must be stored before it.
- **Does the server wait?** None is added for anybody. The new check has its own timer and waits for no other.
- **Layer and authority.** No decision is new. The line claims nothing about the session, restarts nothing and asks for nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads a conversation says something in it. The others stay silent, as before. After a restart the stored number of the last try is read first.
- **External surfaces.** One line in the conversation of a person who has waited five minutes and seen nothing. No page and no setting is new.
- **Rollback.** Reverting brings back the look at the session before every line and the growing distances between tries. Stored numbers of open tries are then ignored.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that sends a line of this watch, and every place that sends caught messages again after a restart.
- **Reused:** the store of waiting messages, the numbered send with its record, the phone push for lines that cannot be posted, and the test helpers of the watch.
- **The general recovery of caught messages:** it leaves the numbered lines of this watch alone on the machine that sends them, so that each line has one carrier. Lines sent through another machine stay with it.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors.** The five minutes are the floor under the judgment, not a replacement for it. The slower look at the session still judges each case and may speak earlier. This line exists for the time when that judgment does not come. A line that is still open after the hour keeps being tried, at growing distances; the record now says so.
- **No unbounded loops.** Bounded: about sixty tries in the first hour, then tries at growing distances, and an end as soon as the person has an answer. Each try first reads what became of the last one, so a failure that may have delivered ends the series and the phone is told.
- **An irreversible act follows its cause.** Kept in Telegram: the number of a send is stored before it. In Slack nothing changes with this record: a restart during a hanging send could repeat a line before, too.
- **State, not symbol.** Right about the closing sentence, and it is corrected: it no longer says that nobody waits without a word, because a line that cannot be posted does not arrive. A receipt or a standby line counts only when it was really delivered into the conversation.
- **No deferrals.** Kept. Nothing of the change is put off. The look one day after the installation has an owner and stands on their list outside this record.

### Framework generality

The same for every framework. The line at five minutes is written before anybody looks at the session, so it does not depend on which program runs there.

## Member: A mere receipt does not end the watch over a message

- **Harm:** The watch over unanswered messages counted every reply as an answer. A session that wrote Got it, looking into this and then fell silent was off the list. The person waited for a result, and nobody was looking any more.
- **Smallest change:** A short reply that only confirms or announces keeps the message under watch. When the session then shows no work for ten minutes, the person gets one line, once.
- **Left out on purpose:** Any other reply ends the watch as before, short ones like Yes. and Done. too. The line at five minutes, the standby line, quiet hours and the setting that switches the watch off stay as they are. No session is restarted.

### Summary of the change

opensAsReceipt in PresenceProxy recognises a receipt. NeverSilentStore keeps the message marked as confirmed only, and watchReceipts in NeverSilentWatcher compares the picture of the terminal and sends the line after ten minutes without a change.

### Decision-point inventory

What is a receipt? A short reply whose opening only confirms or announces. When is a line sent? When no result followed and the picture of the session did not change for ten minutes. How often? Once.

### 1. Over-block

A clock that runs in the picture of the terminal counts as work and holds the line back.

### 2. Under-block

A short reply that really waits for the person can be taken for a receipt; the line then speaks of a missing result although it is the person's turn. That is rare, and the first real lines are read for it.

### 3. Level-of-abstraction fit

Simplest sound route: The watch over unanswered messages, which already decides what counts as an answer.

### Framework generality

The same for every framework: the sign of work is that the picture of the session's terminal changes, whatever program runs in it.

### 4. Signal and authority

No decision is new. The line restarts nothing and asks for nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change that gives one line after five minutes and uses its way of sending, so a line is never sent twice. A later result, or a further message of the person, takes over at once.

### 6. External surfaces

One line in the conversation of a person whose message was only confirmed. No page and no setting is new.

### 7. Multi-machine posture

Only the machine that leads the conversation watches and speaks. The record of the receipt is stored and survives a restart.

### 8. Rollback cost

Reverting makes every reply an answer again. Stored marks are then ignored.

### Conclusion

A person who was only told Got it is no longer forgotten. To be looked at after the installation: the first ten real lines of this kind, and whether each was right to be sent; reading only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The mark of a receipt ends with the result, with the one line, or after six hours.

### Evidence pointers

tests/unit/neverSilent-notice-delivery.test.ts, tests/e2e/never-silent-alive.test.ts. To be looked at after the installation: the first ten real lines of this kind, and whether each was right to be sent; reading only.

### Seen before

- **Searched:** the design of the watch names this gap and accepted it so far; that sentence is changed with the code.
- **Reused:** the test that the standby line already uses to recognise a receipt, without its rule that every very short reply is one. The way a line is stored, sent and tried again is the one of the watch.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Intelligence infers, keywords only guard.** The words decide only whether somebody keeps looking, and nothing is said because of them alone: a line needs ten quiet minutes as well. It is the test that the standby line already uses, so both parts agree on what a receipt is. A longer reply ends the watch as before this change. No model is asked, because this watch must also work when no model answers.
- **State, not symbol.** The line says only what was seen: that no work was seen for ten minutes, not that there was none. When the picture changes, the watch assumes work and stays quiet, which is the harmless side of an error.
- **Judgment within floors.** Ten minutes is the time after which the watch already speaks about a session that is still running. A long quiet piece of work can bring one true line, once, and it stops nothing.
- **Close the loop.** The watch over a receipt did not exist before; now it lasts until the result, the one line, or six hours. A promise that is recorded as one has its own follow-up, which is not touched.
- **Self-heal before notify.** The repairs of a stuck session run beside this and keep their own rules. This line restarts nothing, and it does not wait for a repair, because the person has already waited.
- **Observability.** Every line that is sent is written to the log of the watch, and so is a screen that cannot be read. All sent lines can be counted there, not only the first ten. Conversations that stay without a result are counted by the look at the change before this one.
- **No deferrals.** Kept. Nothing of the change is put off. The look at the first real lines has an owner and stands on their list outside this record.

### Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 430bc985d1bd281b771920b8bcc34f132055645f.

1. A mere receipt keeps the case open; a result closes it, and there is at most one line. Checked.
2. A sign of work is a change in the picture of the terminal. A clock in that picture counts as work and holds the line back; that is the right way round. Accepted.
3. A picture that cannot be read gives no line and one note in the log. Checked.
4. A short reply that waits for the person can be taken for a receipt, and the line would then say that a result is missing. Rare; the first real lines are read after the installation. Accepted.
5. After that reading the change was carried onto the present base as 2c262610dc313d27c580c55f192f62c2e225e229. Compared by program, its own lines are the same.

Tier 1. Runtime file: src/monitoring/PresenceProxy.ts, src/monitoring/neverSilent/NeverSilentPolicy.ts, src/monitoring/neverSilent/NeverSilentStore.ts, src/monitoring/neverSilent/NeverSilentWatcher.ts, src/monitoring/neverSilent/neverSilentWiring.ts, docs/specs/never-silent-conversation.md, docs/specs/never-silent-conversation.eli16.md. Test file: tests/unit/neverSilent-notice-delivery.test.ts, tests/e2e/never-silent-alive.test.ts.

- **Harm removed.** The watch over unanswered messages counted every reply as an answer. A session that wrote Got it, looking into this and then fell silent was off the list. The person waited for a result, and nobody was looking any more.
- **Smallest change.** A short reply that only confirms or announces keeps the message under watch. When the session then shows no work for ten minutes, the person gets one line, once.
- **Left out on purpose.** Any other reply ends the watch as before, short ones like Yes. and Done. too. The line at five minutes, the standby line, quiet hours and the setting that switches the watch off stay as they are. No session is restarted.
- **Over-block and under-block.** Whether a reply ends the watch, and when a person is told that nothing followed.
- **Failure.** If the picture of the terminal cannot be read, nothing is sent and the log says so once. The watch over a receipt ends by itself after six hours.
- **Does the server wait?** None is added. The person is told ten minutes after the last sign of work, never earlier.
- **Layer and authority.** No decision is new. The line restarts nothing and asks for nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the conversation watches and speaks. The record of the receipt is stored and survives a restart.
- **External surfaces.** One line in the conversation of a person whose message was only confirmed. No page and no setting is new.
- **Rollback.** Reverting makes every reply an answer again. Stored marks are then ignored.
- LIVE: on with the installation

### Seen before

- **Searched:** the design of the watch names this gap and accepted it so far; that sentence is changed with the code.
- **Reused:** the test that the standby line already uses to recognise a receipt, without its rule that every very short reply is one. The way a line is stored, sent and tried again is the one of the watch.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Intelligence infers, keywords only guard.** The words decide only whether somebody keeps looking, and nothing is said because of them alone: a line needs ten quiet minutes as well. It is the test that the standby line already uses, so both parts agree on what a receipt is. A longer reply ends the watch as before this change. No model is asked, because this watch must also work when no model answers.
- **State, not symbol.** The line says only what was seen: that no work was seen for ten minutes, not that there was none. When the picture changes, the watch assumes work and stays quiet, which is the harmless side of an error.
- **Judgment within floors.** Ten minutes is the time after which the watch already speaks about a session that is still running. A long quiet piece of work can bring one true line, once, and it stops nothing.
- **Close the loop.** The watch over a receipt did not exist before; now it lasts until the result, the one line, or six hours. A promise that is recorded as one has its own follow-up, which is not touched.
- **Self-heal before notify.** The repairs of a stuck session run beside this and keep their own rules. This line restarts nothing, and it does not wait for a repair, because the person has already waited.
- **Observability.** Every line that is sent is written to the log of the watch, and so is a screen that cannot be read. All sent lines can be counted there, not only the first ten. Conversations that stay without a result are counted by the look at the change before this one.
- **No deferrals.** Kept. Nothing of the change is put off. The look at the first real lines has an owner and stands on their list outside this record.

### Framework generality

The same for every framework: the sign of work is that the picture of the session's terminal changes, whatever program runs in it.
