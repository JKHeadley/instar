# Side-Effects Review — Group: a reply shows which message it answers, and the log names the machine a document waits for

**Version / slug:** `group-a-reply-shows-what-it-answers`

**Change class:** correction — corrects: observed: a person replied to an earlier message, but the agent received only the new words and could not tell which message they answered; when a document audience could not be confirmed, the local log gave no machine or waiting time — surface: replies to earlier messages of the agent in Telegram and the local server log while a document cannot be shown

1. **Harm, one per member:** (1) On 3 December 2026 a person answered an earlier message of the agent. The agent received the answer without the earlier text and could not tell what the person was referring to. (2) On 25 December 2026, for about two hours, two documents could not be read or changed by the agent because the answer who may read them was unknown. The log named no machine, and which one was waited for could not be found afterwards.
2. **Smallest change:** (1) The rule for direct replies now also serves forwarded ones: up to 300 characters of the earlier message, only if the same bot sent it. (2) One log line for each unanswered machine that causes an unknown document audience, and one when the wait ends.
3. **Left out:** (1) The reply itself, the rules for approving actions, and messages that wait in the queue. (2) The rules for access, trust and document answers. No document text, title, conversation, address or credential is written to the log.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A Telegram reply that comes through the forwarding service carries a short quote of the message it answers | group-a-reply-shows-what-it-answers.md | upgrades/side-effects/a-reply-shows-what-it-answers.eli16.md |
| The local log names the unanswered machine behind an unknown document audience | group-a-reply-shows-what-it-answers.md | upgrades/side-effects/a-reply-shows-what-it-answers.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** An older forwarding service, or a reply that waited in the queue, still arrives without a quote. The open waits are kept in memory: after a restart of the server the same wait can be named once more.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The server takes the quote only from the verified forwarding service and only beside a valid message number. It is context, never an approval. A fault while writing the log cannot change the answer who may read a document.
6. **External surfaces:** The agent sees one short quote above the reply. No page changes.; Two new kinds of line in the local log..
7. **Multi-machine posture:** machine-local by design, as in each record.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Telegram messages and the local log do not depend on the program that runs a session; claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The quote: without the repair exactly the two planned of the 47 cases of the two test files fail; with it, joined with main, all 1313 cases of the 88 named files pass (845 unit, 405 integration, 63 end to end), none skipped.
- The log line: without the repair exactly the five planned of the 124 cases of the two test files fail; with it, joined with main, all 833 cases of the 58 named files pass (504 unit, 277 integration, 52 end to end), none skipped.

## 6b. Operator-surface quality

No new button. The agent sees a short quote above a reply.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all two runs completed; every point is answered in the member's record: one for the quote, 112 standards, three possible points that are answered in its record, one for the log line, 112 standards, one possible point that is answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A reply shows the agent which message it answers

- **Harm:** On 3 December 2026 a person answered an earlier message from the agent. The agent received the answer without the earlier text and could not tell what the person was referring to.
- **Smallest change:** Use the same rule for direct and forwarded replies. Include up to 300 characters from the earlier message only when the same bot sent it.
- **Left out on purpose:** The reply itself, the rules for approving actions and the handling of messages that wait in the queue stay the same.

### Summary of the change

TelegramLifeline uses the exported ownMessageReplyQuote from TelegramAdapter. The verified non-mobile branch of the internal Telegram forward route copies nonempty replyToText only with a trusted sender and a positive safe integer replyToMessageId. It caps the text at REPLY_QUOTE_MAX_CHARS. The existing session formatter displays it.

### Decision-point inventory

The earlier message must come from the same bot. The server must also receive a verified reply with a valid message number.

### 1. Over-block

A reply that waited in the queue loses both the earlier message number and the quote. An older forwarding service omits the quote.

### 2. Under-block

The quoted words are kept separate from the answer used to check commands and approvals.

### 3. Level-of-abstraction fit

Simplest sound route: The forwarding service can check the original sender while it still has the earlier message. The receiving server can then limit what reaches the agent.

### Framework generality

The quote is added to the text the agent sees before the program handling the conversation receives it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing display for direct replies also handles forwarded quotes. The service never adds another person’s words to that display.

### 6. External surfaces

The agent sees a short quote above the reply when the forwarding service can pass it along immediately.

### 7. Multi-machine posture

The receiving server checks that the message came through the verified forwarding service. An older forwarding service sends no quote.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The agent gets the earlier words when they are available and verified. The report of 3 December described a reply that reached the conversation without the earlier words needed to understand it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No extra message is sent and no new retry is scheduled.

### Evidence pointers

tests/integration/telegram-internal-routes-lifeline-secret.test.ts, tests/unit/topic-names-through-lifeline.test.ts. The report of 3 December described a reply that reached the conversation without the earlier words needed to understand it.

### Seen before

- **Searched:** I followed direct and forwarded Telegram replies from receipt to the text shown to the agent. I also checked what is saved when a message has to wait.
- **Found:** The forwarding service sent the earlier message number alone. The receiver also needed to keep the quote when preparing the reply for the agent.
- **Differs:** Direct replies already used a short quote. Messages restored from the forwarding queue still lack both the earlier message number and the quote.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is the length of 300 characters a border without a reason?** This change does not set it. The same length has been in use for a message that the server receives itself; the change gives the second way the same quote. The quote shows which message is meant. It is not meant to replace that message, which stays readable in the conversation.
- **Is a shortened quote hidden from the agent?** No. A quote that was cut ends with "…", so the agent sees that there was more. The server does not cut a second time: a text longer than this function can make is left out.
- **Is a reply that had to wait in the queue still without its quote?** Yes, and the record names it as a limit. The queue does not keep the number of the answered message today either. Changing what the queue stores is a change of stored data and stands for itself. The person's own words arrive in every case.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at 0638f926. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The quote is made by the same function in both ways a message can arrive, so it holds only the agent's own earlier message.
2. The server copies the text only for a sender it has checked, under the same condition as the number of the message, and only up to the same length. A longer text cannot come from this function; it is left out and never cut unseen.
3. Nothing else reads the quote. It gives nobody a right and approves nothing.
4. Known limit: a message that had to wait in the queue still arrives without the quote, as it arrives without the number today.

After this reading one program line changed: the server no longer cuts a longer quote to size, it leaves it out. A rule of the project found the silent cut at the first seal. The reviewer is asked to read this line again.

Tier 1. Runtime file: src/lifeline/TelegramLifeline.ts, src/messaging/TelegramAdapter.ts, src/server/routes.ts. Test file: tests/integration/telegram-internal-routes-lifeline-secret.test.ts, tests/unit/topic-names-through-lifeline.test.ts.

- **Harm removed.** On 3 December 2026 a person answered an earlier message from the agent. The agent received the answer without the earlier text and could not tell what the person was referring to.
- **Smallest change.** Use the same rule for direct and forwarded replies. Include up to 300 characters from the earlier message only when the same bot sent it.
- **Left out on purpose.** The reply itself, the rules for approving actions and the handling of messages that wait in the queue stay the same.
- **Over-block and under-block.** If the sender of the earlier message cannot be verified, the agent receives no quote.
- **Failure.** A missing quote does not prevent delivery of the reply itself.
- **Does the server wait?** The service uses the earlier message supplied with the reply. It does not wait for a second request to Telegram.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The receiving server checks that the message came through the verified forwarding service. An older forwarding service sends no quote.
- **External surfaces.** The agent sees a short quote above the reply when the forwarding service can pass it along immediately.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I followed direct and forwarded Telegram replies from receipt to the text shown to the agent. I also checked what is saved when a message has to wait.
- **Found:** The forwarding service sent the earlier message number alone. The receiver also needed to keep the quote when preparing the reply for the agent.
- **Differs:** Direct replies already used a short quote. Messages restored from the forwarding queue still lack both the earlier message number and the quote.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is the length of 300 characters a border without a reason?** This change does not set it. The same length has been in use for a message that the server receives itself; the change gives the second way the same quote. The quote shows which message is meant. It is not meant to replace that message, which stays readable in the conversation.
- **Is a shortened quote hidden from the agent?** No. A quote that was cut ends with "…", so the agent sees that there was more. The server does not cut a second time: a text longer than this function can make is left out.
- **Is a reply that had to wait in the queue still without its quote?** Yes, and the record names it as a limit. The queue does not keep the number of the answered message today either. Changing what the queue stores is a change of stored data and stands for itself. The person's own words arrive in every case.

### Framework generality

The quote is added to the text the agent sees before the program handling the conversation receives it.

## Member: The log names the machine a document waits for

- **Harm:** On 25 December 2026, for about two hours in the afternoon, two documents could not be read or changed by the agent because the answer who may read this was unknown. It came back by itself. The log named no machine, and which one was waited for could not be found afterwards.
- **Smallest change:** Write one local log line for each awake, unanswered machine interval that causes an unknown document audience, and one line when that interval ends.
- **Left out on purpose:** The rules for access, trust, staleness and document answers stay the same. No document text, title, conversation, address or credential is written to the log.

### Summary of the change

TeamAccessPuller records one local line when an awake unanswered peer causes an unknown document audience, keyed by machine and firstUnansweredAt, and one recovery line when that interval ends. AgentServer invokes it only for the unknown audience result. Logging errors are swallowed without changing the answer.

### Decision-point inventory

The service reports existing waiting evidence without changing who may read a document.

### 1. Over-block

No machine is named when the evidence does not show an awake unanswered peer.

### 2. Under-block

The same interval is not logged again for every document question or a brief evidence lapse.

### 3. Level-of-abstraction fit

Simplest sound route: The puller already owns the liveness evidence and its first unanswered times, so no second source of access truth is needed.

### Framework generality

The local server log gives an operator a short explanation when a document audience cannot be confirmed.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The document resolver keeps its existing unknown, shared and owner-only outcomes. The new line is an observation beside that decision.

### 6. External surfaces

The operator reading the local log can see the waiting machine and the start of its interval.

### 7. Multi-machine posture

Only the local machine writes this line. It names a peer machine identifier and an ISO time, without copying any document or conversation detail.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An operator can identify the machine and start time behind an unknown document audience without changing access behavior. The report on 25 December 2026 described about two hours in which two documents had an unknown audience. The cases use a made-up clock and machines.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. When a peer answers or goes to sleep, one recovery line closes the previously logged interval.

### Evidence pointers

tests/unit/team-access-sync.test.ts, tests/unit/documents-audience-unknown.test.ts. The report on 25 December 2026 described about two hours in which two documents had an unknown audience. The cases use a made-up clock and machines.

### Seen before

- **Searched:** I followed the document audience facts through TeamAccessPuller and the AgentServer document dependency wiring.
- **Found:** The puller already knew which peers were awake and unanswered, but the document caller recorded only a refusal boolean.
- **Differs:** The puller now remembers its own open audience intervals and the server asks it to record them only for an unknown answer.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Can a failed line hide the very thing it should show?** Yes, in one case: when the server cannot write to its own log at all. Then the other lines are missing too, and that is visible in itself. The alternative would be worse: an error while writing a line would become an error of the answer, and a document that may be read could no longer be opened. The line is an addition to the answer, never a part of it. The waiting machine also stays visible in the existing view of the people who have access, which this change does not touch.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 3fbbf673. Increasing Throughput gave the order, added the guard at the call and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The reviewer ran no tests.

1. The times that decide about access are only read. The rule for a machine that was asleep is unchanged.
2. The line holds the identifier of a machine and a time, nothing else: no text, no title, no person.
3. When no machine is overdue, nothing is written and nothing is guessed.
4. The answer is worked out before the line is written. An error of the line is caught at the call and again where it is written.

The reviewer asked for two corrections in the tests, and both were made: the machine that slept for an hour now stays silent after waking, which guards the rule that the 15 minutes begin again; and the short gap is now really asked about in between. No program line changed. New head 544499d4 instead of 3fbbf673.

Tier 1. Runtime file: src/core/TeamAccessSync.ts, src/server/AgentServer.ts. Test file: tests/unit/team-access-sync.test.ts, tests/unit/documents-audience-unknown.test.ts.

- **Harm removed.** On 25 December 2026, for about two hours in the afternoon, two documents could not be read or changed by the agent because the answer who may read this was unknown. It came back by itself. The log named no machine, and which one was waited for could not be found afterwards.
- **Smallest change.** Write one local log line for each awake, unanswered machine interval that causes an unknown document audience, and one line when that interval ends.
- **Left out on purpose.** The rules for access, trust, staleness and document answers stay the same. No document text, title, conversation, address or credential is written to the log.
- **Over-block and under-block.** If the unanswered interval stays open, the local log does not repeat the same line for every document question.
- **Failure.** If the local log cannot be written, the document audience remains unknown and the existing access decision is returned.
- **Does the server wait?** The server does not wait for a machine before answering a document request. It records the evidence it already has.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the local machine writes this line. It names a peer machine identifier and an ISO time, without copying any document or conversation detail.
- **External surfaces.** The operator reading the local log can see the waiting machine and the start of its interval.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I followed the document audience facts through TeamAccessPuller and the AgentServer document dependency wiring.
- **Found:** The puller already knew which peers were awake and unanswered, but the document caller recorded only a refusal boolean.
- **Differs:** The puller now remembers its own open audience intervals and the server asks it to record them only for an unknown answer.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Can a failed line hide the very thing it should show?** Yes, in one case: when the server cannot write to its own log at all. Then the other lines are missing too, and that is visible in itself. The alternative would be worse: an error while writing a line would become an error of the answer, and a document that may be read could no longer be opened. The line is an addition to the answer, never a part of it. The waiting machine also stays visible in the existing view of the people who have access, which this change does not touch.

### Framework generality

The local server log gives an operator a short explanation when a document audience cannot be confirmed.
