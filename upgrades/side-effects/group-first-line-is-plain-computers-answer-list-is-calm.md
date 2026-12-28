# Side-Effects Review — Group: the first line says what was seen, paired computers answer, a sign-in repair does not flicker

**Version / slug:** `group-first-line-is-plain-computers-answer-list-is-calm`

**Change class:** correction — corrects: observed: the first line to a person who waits sometimes came after our own first words, the safeguards view missed a paired computer with a working address, and an automatic sign-in repair appeared as a question for seconds — surface: the first line while a person waits, the status of paired computers, and the list of things that need the owner

1. **Harm, one per member:** (1) The first line to a person who waits was written by a model from the screen of the session. It took seconds, so it could follow our own first words, and it could say that a message was delivered that still stood unsent. (2) A paired computer could have a working address and still appear unreachable, and an answer to a notice could stay queued. (3) An automatic sign-in repair could appear as a request for help and disappear again seconds later when a computer briefly stopped answering.
2. **Smallest change:** (1) The line is one of three fixed sentences, chosen by the event of the submitted message and by the check of the input line. LIVE: on with the installation. (2) The requests use the address selection that exists and keep the kind of the address when they check where a credential may go. LIVE: on with the installation. (3) For a computer named in such a notice the list remembers when its last complete answer confirmed the automatic repair, for up to thirty minutes. LIVE: on with the installation.
3. **Left out:** (1) The times stay, the honest lines about a used-up limit or a stuck session stay word for word, and the later lines still come from the model. (2) An unanswered request can still leave the result unknown, and a missing address and a failed connection stay two different outcomes. (3) No setting of a sign-in changes, no repair is started by it, no account detail is stored, and other notices keep their rules.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The first line while you wait says plainly whether your message arrived | group-first-line-is-plain-computers-answer-list-is-calm.md | upgrades/side-effects/first-line-is-plain-computers-answer-list-is-calm.eli16.md |
| A paired computer answers at its registered address, also without a tunnel | group-first-line-is-plain-computers-answer-list-is-calm.md | upgrades/side-effects/first-line-is-plain-computers-answer-list-is-calm.eli16.md |
| A sign-in that repairs itself is not shown as a question when a computer is briefly away | group-first-line-is-plain-computers-answer-list-is-calm.md | upgrades/side-effects/first-line-is-plain-computers-answer-list-is-calm.eli16.md |

The first line and the addresses of paired computers each change another place of the start of the server (`src/commands/server.ts`). The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the first line to a person who waits say only what was seen of the message, one reaches paired computers at their registered addresses, and one keeps a sign-in that repairs itself off the list during a short gap, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the first line a revert does. For the addresses of paired computers a revert does. For the gaps of a sign-in a revert does.

## Side-effects questions

1. **Over-block:** A person who wants to know what the session is doing reads that at two minutes, as before. A signed refusal ends the read, and no credential is sent after it. A remembered answer counts for at most thirty minutes, and a failed read never extends that time.
2. **Under-block:** If the input line cannot be read, the third sentence is said, which claims only that the message is here. Only one other kind of connection is tried in one attempt, so a third address that works is found by a later request. Two dashboards can differ during a gap or after a restart, because each server remembers only what it has read itself.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No message is held back and nothing is decided for a person. A job action still needs the approval of the owner, and existing approvals still apply. A notice is hidden only while a complete answer says that no person is needed; every computer named in it must qualify. See docs/signal-vs-authority.md.
5. **Interactions:** The first line and the addresses of paired computers each change another place of the start of the server (`src/commands/server.ts`). The line reads the event that the server already sends when a message was typed and submitted, and the existing check of the input line. The second address shares the time limit of the first, and a write whose delivery is uncertain is never repeated at another address. An answer that asks for the owner is shown at once, also when an older answer said that the repair is automatic.
6. **External surfaces:** The first line in a conversation has other words; Status pages can show a paired computer that has no tunnel address; The list names the computers whose accounts it could not check.
7. **Multi-machine posture:** The watch runs where the conversation is served. The list of active computers names them and the existing resolver chooses the address. Each server remembers only the name of a computer and a time, and does not hand them on.
8. **Rollback cost:** revert the commit, or one member's files. The sentence of the model comes back. Nothing on disk has to be repaired. A computer without a tunnel address is missed again. Nothing on disk has to be repaired. A repair can flicker onto the list again. Nothing on disk has to be repaired.

## Framework generality

The check of the input line knows the layouts of Claude Code and Codex. Where a layout cannot be read, only the sentence is said that claims nothing more. The choice of an address does not depend on the engine. The list reads the same data on every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The first line, joined with main, on 28 December 2026: without the repair but with the new tests 114 of 133 cases of the eight test files pass and exactly the nineteen planned ones fail. With it all 1195 cases of the 97 named files pass, none skipped.
- The addresses of paired computers, joined with main, on 28 December 2026: without the repair but with the new tests 118 of 125 cases of the seven test files pass and exactly the seven planned ones fail. With it all 1252 cases of the 60 named files pass, none skipped.
- The gaps of a sign-in, joined with main, on 28 December 2026: without the repair but with the new tests 64 of 70 cases of the three test files pass and exactly the six planned ones fail. With it all 19275 cases of the 147 named files pass; 3 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes. No page changes its form. No page changes its form.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No new timer: the watch that starts with each message says another sentence. No new timer and no process in the background. No new timer: the answer is remembered when the list is read anyway.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A model described the screen of the session. Only the last known address was asked. A gap in the connection brought the notice back onto the list.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the first line; one run for the addresses of paired computers; one run for the gaps of a sign-in), every run completed; every point is answered in the member's record: One completed run for the first line, five points, all answered in the record of the change, One completed run for the addresses of paired computers, three points, all answered in the record of the change, One completed run for the gaps of a sign-in, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The first line while a person waits says only what was seen of the message

- **Harm:** A person who writes and gets no answer at once hears from us after about twenty seconds. A model wrote that line from the screen of the session. It could take many seconds, and when our own first words went out meanwhile, the line still followed them. It also spoke of terminal output and activity, which tells a person nothing. And it could say that the message was delivered although the text still stood unsent in the input line of the session.
- **Smallest change:** The first line is now one of three fixed sentences, chosen by what the server has really seen of exactly this message. Handed over and gone from the input line: Your message arrived. My answer comes here. Still standing in the input line: the conversation has not picked it up yet, I'm checking. Neither can be seen: Your message is here, I'm checking on it. No model is asked for it. A person who writes again while waiting gets no second first line unless something changed. The check at two minutes looks once more for our own first words before it speaks.
- **Left out on purpose:** The times stay: the first line after about twenty seconds, the check at two minutes, at five and after. The honest lines about a used-up limit, a stuck session, a session that is starting and a message that was refused stay word for word. The later lines still come from the model.

### Summary of the change

A person who waits hears at once what is known about the message, and never after our own answer.

### Decision-point inventory

Did this session take in this message? Only when the server typed and submitted exactly this number into this very session and the text is gone from its input line. An empty input line of a session that replaced it proves nothing. Is a second line of use? Only when it would say something else than the first.

### 1. Over-block

A person who writes again hears nothing new until the two-minute check when nothing has changed. That is wanted: the line they have still holds.

### 2. Under-block

When a session is in the middle of a long step, Claude Code takes the text out of the input line into its own waiting list. That counts as picked up; the session reads it at its next step.

### 3. Level-of-abstraction fit

Simplest sound route: The race came from waiting for a model between the look and the line, so the waiting is taken out and not another look added.

### Framework generality

The check of the input line knows the layouts of Claude Code and Codex. Where a layout is not known or cannot be read, only the third sentence is said.

### 4. Signal and authority

Nothing is decided for a person and no message is held back. An answer always goes out as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The lines about used-up limits and stuck sessions come first, as before. The text for an answer that was stopped is a different one and is not touched.

### 6. External surfaces

No page is changed. The first line in a conversation has other words.

### 7. Multi-machine posture

The watch runs where the conversation is served. After a restart of the server the number of the last message is not known; then the third sentence is said.

### 8. Rollback cost

Reverting brings the model's sentence back. Nothing on disk has to be repaired.

### Conclusion

The first line is quick, plain and true. To be looked at after the installation: over seven days, how many first lines came after our own first words (right is none), and how often each of the three sentences was said.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No leftover: the two instructions for the model and their setting are removed.

### Evidence pointers

tests/unit/presence-proxy-ack-and-baseline.test.ts, tests/unit/presence-proxy-quota.test.ts, tests/unit/usage-limit-notice-regression.test.ts, tests/unit/PresenceProxy-standby-honesty.test.ts, tests/unit/telegram-origin/automation-author.test.ts, tests/e2e/presence-proxy.test.ts, tests/e2e/standby-honesty-flag-default.test.ts. To be looked at after the installation: over seven days, how many first lines came after our own first words (right is none), and how often each of the three sentences was said.

### Seen before

- **Searched:** every place that writes the first line, and every sign by which the server knows that a session took a message in.
- **Who calls it:** the timer that starts with each message of a person.
- **Reused:** the event the server already sends when a message was typed and submitted, with the number of that message; the existing check whether a text still stands in the input line; the history the watch already keeps. No new record on disk, no setting, no timer.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **The state, not its symbol: taken in.** Kept as a limit, and written above. The line says that the message arrived, not that it was read or understood. It needs two signs, that the server typed and submitted this very message into this very session, and that the text is gone from its input line. A sign from inside the session does not exist for every program.
- **Judgment about a second line.** Kept. A person who writes again and for whom nothing changed has the line already, a moment above. The check at two minutes stays, and any change gives a new line at once. After the agent's own first words a new question gets its line again.
- **The state, not its symbol: the race.** Right as a limit. Between the last look and the sending there is no longer a wait for a model, only the sending itself. An answer that leaves in that same instant can still cross with the line. Before, the wait lasted seconds.
- **No deferrals.** Kept. The cases cover the order of events with a clock in the test. The look after the installation counts over seven days how often the first line comes after the agent's own words, reading only; it has an owner and a day outside this record.
- **An agent serves a team.** Written here. The line belongs to the conversation, not to one sender. If a second person writes in the same conversation while the first still waits and nothing changed, they see the line that already stands there. Each conversation is counted by itself.

### Second-pass review

**Reviewer:** Codex Builder One, a session that did not write the change, read the whole code and then the difference after the repairs on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head fd494c979c4f64739269a25131684f0f633bad5d.

1. A message handed to one session, followed by a replacement with an empty input line, would have been called arrived. The sign now belongs to the exact message and the exact session; without both only "it is here" is said. A test covers the replacement and a late sign of an earlier message.
2. A line that could not go out, because another one was just being sent, counted as had, and the next waiting question lost its line. Only a line that left counts now. A test covers it.
3. A send whose outcome is uncertain still counts as sent, so that no line comes twice. Kept as a limit, and named in the record.
4. The fixed sentences, the end at our own first words, the special lines and the times of the later checks were read and are right.

Tier 1. Runtime file: docs/messaging-platform-parity.md, src/commands/server.ts, src/monitoring/PresenceProxy.ts. Test file: tests/unit/presence-proxy-ack-and-baseline.test.ts, tests/unit/presence-proxy-quota.test.ts, tests/unit/usage-limit-notice-regression.test.ts, tests/unit/PresenceProxy-standby-honesty.test.ts, tests/unit/telegram-origin/automation-author.test.ts, tests/e2e/presence-proxy.test.ts, tests/e2e/standby-honesty-flag-default.test.ts.

- **Harm removed.** A person who writes and gets no answer at once hears from us after about twenty seconds. A model wrote that line from the screen of the session. It could take many seconds, and when our own first words went out meanwhile, the line still followed them. It also spoke of terminal output and activity, which tells a person nothing. And it could say that the message was delivered although the text still stood unsent in the input line of the session.
- **Smallest change.** The first line is now one of three fixed sentences, chosen by what the server has really seen of exactly this message. Handed over and gone from the input line: Your message arrived. My answer comes here. Still standing in the input line: the conversation has not picked it up yet, I'm checking. Neither can be seen: Your message is here, I'm checking on it. No model is asked for it. A person who writes again while waiting gets no second first line unless something changed. The check at two minutes looks once more for our own first words before it speaks.
- **Left out on purpose.** The times stay: the first line after about twenty seconds, the check at two minutes, at five and after. The honest lines about a used-up limit, a stuck session, a session that is starting and a message that was refused stay word for word. The later lines still come from the model.
- **Over-block and under-block.** A person who wants to know what the session is doing gets that at two minutes, as before.
- **Failure.** If the input line cannot be read, or the server was restarted between the message and the line, the third sentence is said, which claims nothing beyond it. If sending fails, the later checks follow as before. A line that could not go out, because another one was just being sent, does not count as had; the next one is sent. Where the outcome is uncertain it counts as sent, so that nothing comes twice.
- **Does the server wait?** No. A line that waited for a model now waits for nothing.
- **Layer and authority.** Nothing is decided for a person and no message is held back. An answer always goes out as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The watch runs where the conversation is served. After a restart of the server the number of the last message is not known; then the third sentence is said.
- **External surfaces.** No page is changed. The first line in a conversation has other words.
- **Rollback.** Reverting brings the model's sentence back. Nothing on disk has to be repaired.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes the first line, and every sign by which the server knows that a session took a message in.
- **Who calls it:** the timer that starts with each message of a person.
- **Reused:** the event the server already sends when a message was typed and submitted, with the number of that message; the existing check whether a text still stands in the input line; the history the watch already keeps. No new record on disk, no setting, no timer.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **The state, not its symbol: taken in.** Kept as a limit, and written above. The line says that the message arrived, not that it was read or understood. It needs two signs, that the server typed and submitted this very message into this very session, and that the text is gone from its input line. A sign from inside the session does not exist for every program.
- **Judgment about a second line.** Kept. A person who writes again and for whom nothing changed has the line already, a moment above. The check at two minutes stays, and any change gives a new line at once. After the agent's own first words a new question gets its line again.
- **The state, not its symbol: the race.** Right as a limit. Between the last look and the sending there is no longer a wait for a model, only the sending itself. An answer that leaves in that same instant can still cross with the line. Before, the wait lasted seconds.
- **No deferrals.** Kept. The cases cover the order of events with a clock in the test. The look after the installation counts over seven days how often the first line comes after the agent's own words, reading only; it has an owner and a day outside this record.
- **An agent serves a team.** Written here. The line belongs to the conversation, not to one sender. If a second person writes in the same conversation while the first still waits and nothing changed, they see the line that already stands there. Each conversation is counted by itself.

### Framework generality

The check of the input line knows the layouts of Claude Code and Codex. Where a layout is not known or cannot be read, only the third sentence is said.

## Member: Paired computers are reached at their registered addresses

- **Harm:** A paired computer could have a usable address and still appear unreachable. An answer to a notice could stay queued.
- **Smallest change:** Use the existing address selection for active peers and keep its address kind when checking where a credential may go.
- **Left out on purpose:** An unanswered request can still leave the result unknown. A missing address and a failed connection remain separate outcomes.

### Summary of the change

Use registered endpoints for paired reads and remote actions.

### Decision-point inventory

The primary and alternate address each retain their own kind. The sender checks both before sending credentials.

### 1. Over-block

A connection failure without a clear cause can leave an answer queued even if it never arrived.

### 2. Under-block

The delivery queue can retry later. The change prevents an immediate second send following an uncertain result, without promising exactly-once delivery across restarts.

### 3. Level-of-abstraction fit

Simplest sound route: One shared lookup uses the existing resolver. It neither adds a transport nor writes to the registry.

### Framework generality

A computer can have a working address even if it has never had a tunnel.

### 4. Signal and authority

The dashboard still requires owner access for a job action. Passkey reads cannot enroll or approve a passkey. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The running passkey reader and the on-demand reader both try the signed read first. They classify an unanswered read separately from an empty result.

### 6. External surfaces

Status views can show a paired computer without a tunnel address. Existing approvals still apply to actions.

### 7. Multi-machine posture

The active list supplies the computers. The existing resolver chooses the address. A read can try one other eligible kind of connection within the original deadline.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A computer without an address still appears in the status list. A reachable one can answer. To be looked at after the installation: Machine Stewardship will compare the safeguards view with the active computer list on a computer without a tunnel.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Membership is read again on the next request. Removed peers are no longer returned by the active registry.

### Evidence pointers

tests/unit/pool-addresses.test.ts, tests/integration/guards-route.test.ts, tests/integration/jobs-pool-scope.test.ts, tests/integration/passkeys-pool-read-path-routes.test.ts, tests/e2e/attention-remote-ack-alive.test.ts, tests/integration/pool-views-signed.test.ts and tests/e2e/remote-session-close-lifecycle.test.ts. To be looked at after the installation: Machine Stewardship will compare the safeguards view with the active computer list on a computer without a tunnel.

### Seen before

- **Searched:** the paired computer views, the passkey reader started at boot, the peer address resolver and the delivery queue.
- **Who calls it:** the existing status pages, the scheduled passkey check and the handlers for remote actions.
- **Reused:** the active registry, preferred address selection, credential policy, signed reads and pool transport.
- **Not used:** copying addresses into the registry would leave another stale value.

### Constitution check

One completed run on 28 December 2026 checked 113 standards and raised three points.

- The requested limit is one alternate kind of connection per attempt. A third address may work, but trying it here would exceed that limit. Later requests use the resolver’s current selection.
- An uncertain answer stays queued under the existing policy. Switching addresses immediately could deliver it twice. This change does not deduplicate later queue attempts.
- Machine Stewardship owns the post-installation comparison of the safeguards view with the active roster. The builder recorded that check and the remaining observation of the scheduled passkey reader.

### Second-pass review

**Reviewer:** Ladder Operations, with Identity reviewing credential use and passkey reads.
**Verdict:** PASS on the code.

The reviewers checked the active registry, address kinds, signed reads and job approval. A request that may already have changed state does not switch addresses. Identity compared the scheduled reader with the on-demand path in source. The signed integration case exercises the route reader. It does not start the timer.

Both reviewers checked the updated source assertions for the selected address and the signed request before fallback. The source checks cover both call sites.

Tier 1. Runtime file: src/server/poolAddresses.ts, src/server/routes.ts and src/commands/server.ts. Test file: tests/unit/pool-addresses.test.ts, tests/integration/guards-route.test.ts, tests/integration/jobs-pool-scope.test.ts, tests/integration/passkeys-pool-read-path-routes.test.ts, tests/e2e/attention-remote-ack-alive.test.ts, tests/integration/pool-views-signed.test.ts and tests/e2e/remote-session-close-lifecycle.test.ts.

- **Harm removed.** A paired computer could have a usable address and still appear unreachable. An answer to a notice could stay queued.
- **Smallest change.** Use the existing address selection for active peers and keep its address kind when checking where a credential may go.
- **Left out on purpose.** An unanswered request can still leave the result unknown. A missing address and a failed connection remain separate outcomes.
- **Over-block and under-block.** A connection that failed before sending a request can use one other admitted address.
- **Failure.** An ambiguous failure leaves the original delivery in the queue. A signed refusal ends the read without sending a bearer credential.
- **Does the server wait?** The second address shares the original abort signal. No new timer or background process is added.
- **Layer and authority.** The dashboard still requires owner access for a job action. Passkey reads cannot enroll or approve a passkey. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The active list supplies the computers. The existing resolver chooses the address. A read can try one other eligible kind of connection within the original deadline.
- **External surfaces.** Status views can show a paired computer without a tunnel address. Existing approvals still apply to actions.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: with the next installation

### Seen before

- **Searched:** the paired computer views, the passkey reader started at boot, the peer address resolver and the delivery queue.
- **Who calls it:** the existing status pages, the scheduled passkey check and the handlers for remote actions.
- **Reused:** the active registry, preferred address selection, credential policy, signed reads and pool transport.
- **Not used:** copying addresses into the registry would leave another stale value.

### Constitution check

One completed run on 28 December 2026 checked 113 standards and raised three points.

- The requested limit is one alternate kind of connection per attempt. A third address may work, but trying it here would exceed that limit. Later requests use the resolver’s current selection.
- An uncertain answer stays queued under the existing policy. Switching addresses immediately could deliver it twice. This change does not deduplicate later queue attempts.
- Machine Stewardship owns the post-installation comparison of the safeguards view with the active roster. The builder recorded that check and the remaining observation of the scheduled passkey reader.

### Framework generality

A computer can have a working address even if it has never had a tunnel.

## Member: Automatic sign-in repairs stay off the list during brief connection gaps

- **Harm:** An automatic sign-in repair could appear as a request for help and disappear again seconds later when a computer briefly stopped answering.
- **Smallest change:** For a computer named in a repair notice, the list remembers when its accounts and settings last confirmed automatic repair. The list names computers whose accounts it could not check.
- **Left out on purpose:** The list does not change sign-in settings, attempt a repair or store account details. Other kinds of notices follow their existing rules.

### Summary of the change

For a computer named in a repair notice, the list remembers when its accounts and settings last confirmed automatic repair. The list names computers whose accounts it could not check. The last complete answer counts for up to thirty minutes. A failed read never extends that time. Every computer in a shared notice must qualify. If one needs help or has no confirmed answer, the notice stays visible.

### Decision-point inventory

- For a computer named in a repair notice, the list remembers when its accounts and settings last confirmed automatic repair. The list names computers whose accounts it could not check.
- The last complete answer counts for up to thirty minutes. A failed read never extends that time. Every computer in a shared notice must qualify. If one needs help or has no confirmed answer, the notice stays visible.

### 1. Over-block

The last complete answer counts for up to thirty minutes. A failed read never extends that time. Every computer in a shared notice must qualify. If one needs help or has no confirmed answer, the notice stays visible.

### 2. Under-block

The checks cover fresh answers, repeated gaps, expiry and a request for help that arrives while an older read is still running. They also cover a new confirmation when the attention list cannot be read.

### 3. Level-of-abstraction fit

Simplest sound route: For a computer named in a repair notice, the list remembers when its accounts and settings last confirmed automatic repair. The list names computers whose accounts it could not check.

### Framework generality

Each server keeps only a computer identifier and confirmation time in memory. A restart clears that information. The next complete read can confirm automatic repair again. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The owner sees the result when the list refreshes. The replay reports the age of a remembered answer. The list does not change sign-in settings, attempt a repair or store account details. Other kinds of notices follow their existing rules.

### 6. External surfaces

The owner sees the result when the list refreshes. The replay reports the age of a remembered answer.

### 7. Multi-machine posture

Each server keeps only a computer identifier and confirmation time in memory. A restart clears that information. The next complete read can confirm automatic repair again.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Automatic sign-in repairs stay off the list during brief connection gaps. Six cases check the boundary, the age of the last complete answer and the order of overlapping reads.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/e2e/needs-read-alive.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/needs-read.test.ts. Six cases check the boundary, the age of the last complete answer and the order of overlapping reads.

### Seen before

The earlier behavior at 0762dabf5b51 was checked against the callers in the change record. An automatic sign-in repair could appear as a request for help and disappear again seconds later when a computer briefly stopped answering.

### Constitution check

One run checked 113 standards and all 5,527 characters. Three questions concerned the time limit, separate servers and the live follow-up.

Thirty minutes is a product decision. The replay confirms the boundary but cannot prove an optimal duration. An outage lasting longer can bring a notice back even if the other computer still repairs itself. Showing an uncertain request after that interval limits the time a genuine change could remain hidden. A fresh answer that requests help always takes effect immediately.

Each server observes its own connectivity. Keeping only local confirmation times avoids persisting account information or letting a different server refresh an answer that this server could not verify. Two dashboards may disagree during a connection gap or after a restart.

The Needs You reviewer owns the one-day check after installation. The builder will provide the installed version and the reviewer will count notices that appear and vanish during gaps. The target is zero. The release handoff tracks that check separately from the replay.

### Second-pass review

**Reviewer:** No Security Stalls reviewed the fourth revision independently.

**Verdict:** PASS

A notice must name a machine before its automatic repair can be remembered. Only a complete confirmation renews the time. An incomplete account or repair answer cannot extend it. If the attention queue alone fails, complete account and repair answers can still renew or revoke an existing decision. An older read cannot restore a cleared decision. A disabled feature does not count as an unread account. Test and live results are recorded separately.

The replay used live answers in both formats and simulated a failed attention read at minute 25. Accounts still confirmed automatic repair. At minute 40 the list kept the notice hidden and reported a confirmation 15 minutes old. It stayed hidden at minute 54 and returned at minute 56. When accounts also failed at minute 25, the notice returned at minute 31. A real request appeared immediately. The list continued to identify the unread queue. The live check after installation is still owed.

Tier 1. Runtime file: src/server/needsRoutes.ts. Test file: tests/e2e/needs-read-alive.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/needs-read.test.ts.

- **Harm removed.** An automatic sign-in repair could appear as a request for help and disappear again seconds later when a computer briefly stopped answering.
- **Smallest change.** For a computer named in a repair notice, the list remembers when its accounts and settings last confirmed automatic repair. The list names computers whose accounts it could not check.
- **Left out on purpose.** The list does not change sign-in settings, attempt a repair or store account details. Other kinds of notices follow their existing rules.
- **Over-block and under-block.** The last complete answer counts for up to thirty minutes. A failed read never extends that time. Every computer in a shared notice must qualify. If one needs help or has no confirmed answer, the notice stays visible.
- **Failure.** The last complete answer counts for up to thirty minutes. A failed read never extends that time. Every computer in a shared notice must qualify. If one needs help or has no confirmed answer, the notice stays visible.
- **Does the server wait?** Each server keeps only a computer identifier and confirmation time in memory. A restart clears that information. The next complete read can confirm automatic repair again.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server keeps only a computer identifier and confirmation time in memory. A restart clears that information. The next complete read can confirm automatic repair again.
- **External surfaces.** The owner sees the result when the list refreshes. The replay reports the age of a remembered answer.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 0762dabf5b51 was checked against the callers in the change record. An automatic sign-in repair could appear as a request for help and disappear again seconds later when a computer briefly stopped answering.

### Constitution check

One run checked 113 standards and all 5,527 characters. Three questions concerned the time limit, separate servers and the live follow-up.

Thirty minutes is a product decision. The replay confirms the boundary but cannot prove an optimal duration. An outage lasting longer can bring a notice back even if the other computer still repairs itself. Showing an uncertain request after that interval limits the time a genuine change could remain hidden. A fresh answer that requests help always takes effect immediately.

Each server observes its own connectivity. Keeping only local confirmation times avoids persisting account information or letting a different server refresh an answer that this server could not verify. Two dashboards may disagree during a connection gap or after a restart.

The Needs You reviewer owns the one-day check after installation. The builder will provide the installed version and the reviewer will count notices that appear and vanish during gaps. The target is zero. The release handoff tracks that check separately from the replay.

### Framework generality

Each server keeps only a computer identifier and confirmation time in memory. A restart clears that information. The next complete read can confirm automatic repair again. The behavior follows the data available to each installation.
