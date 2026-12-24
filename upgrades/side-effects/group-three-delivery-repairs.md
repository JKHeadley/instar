# Side-Effects Review — Group: three small repairs of saving and delivering

**Version / slug:** `group-three-delivery-repairs`

**Change class:** correction — corrects: observed: in December 2026 saving the learning archive stopped one server 634 times in five days, 12 messages between sessions of one agent were lost in eight days because the receiver had restarted, and three outgoing Telegram messages arrived up to 71 seconds late because a permit of 250 milliseconds had run out — surface: the notes about visits between machines, the choice of the receiving session, and one fresh permit inside a send

1. **Harm, one per member:** saving the learning archive stopped the Studio's server 634 times from 18 to 23 December 2026, 404 seconds in all. 12 messages between sessions were lost from 16 to 23 December because the receiver had restarted. On 23 December three outgoing messages arrived 8, 38 and 71 seconds late.
2. **Smallest change:** the visit notes get a small file of their own; one exception in the function that finds the receiver; one more request for a permit inside a send.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A visit to another machine that brings no new record does not write the learning archive | group-three-delivery-repairs.md | upgrades/side-effects/three-delivery-repairs.eli16.md |
| The next session of the same Telegram topic may take a message written before it started | group-three-delivery-repairs.md | upgrades/side-effects/three-delivery-repairs.eli16.md |
| A send whose short permit ran out takes one fresh permit before the message is held | group-three-delivery-repairs.md | upgrades/side-effects/three-delivery-repairs.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one full test run serves three changes. Each can be undone alone, because no file is shared.
- **Interactions between the members:** a message between sessions does not use the send permit for Telegram, and neither touches the learning archive.
- **A design text changes:** only for the second member. Its approver allowed the exception on 2026-12-23; the text says so.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** fewer messages are refused or held than before.
2. **Under-block:** a restarted session can get a message it knows less about. It also gets every message sent a second later, so this is not new.
3. **Level of abstraction:** each repair is in the class or function that caused the harm.
4. **Signal vs authority:** no authority is added. The send permit is asked for again and passes every check again.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** none change their form. Fewer messages arrive late or not at all.
7. **Multi-machine posture:** the learning records are replicated as before; visit notes, the choice of a session and the permit belong to one machine by design.
8. **Rollback cost:** revert the commit, or one member's files. The small notes file is then left over and unused.

## Self-action

unbounded-self-action: closure guard. The limit in `evolutionArchiveSyncAttemptDue` is unchanged. A send asks for at most one more permit and never makes a second network call.

## Seen before

- **Searched:** each member's cause in source, tests, designs, pull requests and release notes (2026-12-23).
- **Found:** an earlier repair of the archive's visits (5 December), the design that introduced the rule for young sessions, and the send permit as it was read on 15 December.
- **Differs:** see each member's section.

## Constitution check

One run on the combined text, 111 standards, 1 advisory finding, no code change:

- **Rule 57 (fixed limits without a stated reason):** all but one are older than these changes, which do not touch them: the permit of 250 milliseconds, six failed visits, about five minutes for a message, ten minutes between two clocks, a visit every 15 minutes. The new one is the second permit. Two is the smallest number that is a repeat at all, and it rejects nothing for good: after the second miss the message is held and sent later, as today.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A visit note no longer rewrites the learning archive

1. **Harm:** saving the learning archive stopped the Studio's server 634 times from 18 to 23 December, 404 seconds in all, 5.1 seconds at the longest (logs/sync-calls.jsonl, which lists blocking calls over 0.2 seconds).
2. **Smallest change:** the notes on when each machine may be asked next move from the archive into a small file beside it.
3. **Left out:** saving the archive in the background when records do change; reading it at each visit; the promises file, which stops the server for longer and gets its own change.

### Summary

Tier 1: two source files and two test files. Archive saves per visit without new records: before 2, after 0. In their place come 2 saves of the small file, with the same care: written beside, fsync, renamed, read back.

### Decision points

- **Base:** 003fec91.
- **A damaged small file counts as missing.** The notes last saved inside the archive then apply. Refusing instead would stop the sharing for good over a file that holds no records. A damaged archive still refuses every request.
- **The notes stay in the archive too** when it is next saved for new records. So a missing small file, or an older version after a rollback, finds usable notes.
- **The page for other machines is built from the archive alone.** Otherwise a note could change the stream's identity on an archive that has none yet, and others would start again.
- **Which setting removes it?** None.

### Side-effects questions

1. **Over-block:** none.
2. **Under-block:** a save with new records still stops the server as long as before.
3. **Level of abstraction:** the archive class owns both files; the sync code only says what to note.
4. **Signal vs authority:** the limit of six failed requests is unchanged and still saved before each request.
5. **Interactions:** a save of the small file that fails still means no request is sent. After damage, a machine that never answers can be asked up to six times again before it is given up; one that answers is asked once.
6. **External surfaces:** none. The paged answer to other machines has the same form.
7. **Multi-machine posture:** the records are replicated as before. The notes are machine-local by design: each machine notes its own visits, as it did inside its own archive.
8. **Rollback cost:** revert. The old version reads the notes last saved inside the archive; the small file is left over and unused.

### Self-action

unbounded-self-action: closure guard. The limit in `evolutionArchiveSyncAttemptDue` is unchanged; each attempt is still saved before the request.

### Seen before

- **Searched:** the archive and its save in pull requests, source and tests (2026-12-23).
- **Found:** #4003 (5 December) stopped visits every few seconds and saves for pages without news.
- **Differs:** #4003 left the two notes per visit inside the archive; this moves them out.

### Tests

`tests/unit/evolution-archive.test.ts`: old notes are kept at the first start; five visits without news leave the archive file byte for byte the same; new records are saved; a missing, cut-off, wrong or empty small file costs one visit and no record; an older and a newer form exchange pages both ways. Three existing tests now watch the new save. `tests/unit/timed-sync.test.ts` lists every timed save by name and order, so its line for the archive now also names `EvolutionArchive.writeSyncPeer`.

### Constitution check

One run on the change: 111 standards, 2 findings, both answered here.

- **Rule 39 (two copies of the notes, no check that they agree):** they are not meant to agree. The small file always wins; the copy inside the archive is only the fallback when that file is missing or damaged. If the fallback is old, a machine is asked once more than needed, and records it already sent are recognised by their content. A test pins this.
- **Rule 57 (the fixed limit of six failures):** true, and older than this change, which does not touch it. The limit stops requests to a machine that never answers; a new address or a reset starts them again.

### Second-pass review

**Reviewer:** Echo's session for small failures, not the author. Its verdict was given on the member alone.

## Member: A message reaches a Telegram topic that restarts just after it was sent

- **Harm:** 12 messages between sessions of one agent were lost in eight days because the receiver restarted after they were written; 3 of them on the last morning.
- **Smallest change:** the next session of the same Telegram topic may take a message that was written before it started. One exception in one function, and the design text says so. No setting removes this harm.
- **Left out on purpose:** app conversations, sessions without a topic, waking a closed session, a longer wait.

### Summary of the change

A message to a session's name may be given to the next session of the same Telegram topic. Tier 1, one runtime file.

### Decision-point inventory

One existing decision, who holds a name now. It stays a fixed rule: typed text cannot be taken back, and the answer follows from the session records alone.

### 1. Over-block

App conversations and topics whose earlier session record is gone are still refused after a restart.

### 2. Under-block

A restarted session that begins a fresh engine conversation may know less about the message. Messages sent a second later reach it today already.

### 3. Level-of-abstraction fit

The function that decides who holds a name is the one place for it. Simplest sound route: one exception to its start-time rule.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The retry lane asks the same function again, so a message that waits is delivered when the topic is back. Pinning before typing and the retry window are unchanged.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine judges its own sessions. A conversation standing down here is never a receiver. Messages bound to one exact session are not affected.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The three messages lost on the last morning would have arrived. The proof on a live server follows after the install.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No self-triggered action is added or changed. No registered class names a message refused after a restart.

### Evidence pointers

tests/unit/sessionAddressResolver.test.ts and tests/unit/messages-reach-renamed-sessions.test.ts.

### Seen before

- **Searched:** the history of the resolver and of the retry lane, the two designs that describe them, and the record of refusals since 2026-12-16.
- **Found:** the design that introduced the rule, and a later one that lets a refused message wait for a receiver and stops young sessions from being refused by mistake.
- **Differs:** the wait helps only when a session that is old enough appears. After a restart it never does, so these messages waited five minutes for nothing. A third design binds messages from other machines to one exact session; that is not changed.

### Constitution check

One run on this record, completed, one possible violation.

- **Judgment Within Floors, the retry window of about five minutes.** The window is older than this change and is not touched by it. It decides only how long a message waits for a receiver; after it the sender is told. A receiver that needs longer to come back still misses the message, as before.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

**Verdict:** PASS on the diff, two notes on the wording, no hold. The tests had not run when it was read.

1. "A message cannot reach another conversation. The later session is taken only when it is the single match of a rule, has no job, and carries the same Telegram topic that the target named when the message was written; a session of that topic without a job must also have started before the message. A name that belongs to another topic by then is refused."
2. "Still refused: job runs, sessions without a topic, app conversations, a conversation standing down here, and two later sessions when the rule finds both."
3. "No second typing by this change: the router records the exact session id before it types, a recorded message is never resolved again, and the exception applies only to messages not yet recorded for a session. The retry window is unchanged."
4. "The texts are true as I read them."

Both notes are worked into the member record: what happens when one of two later sessions bears the exact name, and the ten minutes for messages from another machine. Code, tests and the other texts are unchanged since that review. The design document then got its related-work section, which the same reviewer read before the seal.

Tier 1. Runtime file: src/messaging/sessionAddressResolver.ts. Text for agents: src/data/awareness/messages-reach-renamed-sessions.md. Document: docs/specs/messages-reach-renamed-sessions.md with its plain overview. Test files: tests/unit/sessionAddressResolver.test.ts and tests/unit/messages-reach-renamed-sessions.test.ts.

- **Harm removed.** Counted from the record of refusals: 12 messages in eight days, 3 on the last morning, two of those about a planned test run. How many were sent again by hand was not counted.
- **Smallest change.** One exception inside the existing rule. No new setting, no new time limit, no new state.
- **Which setting removes it.** None.
- **Left out on purpose.** App conversations, sessions without a topic, waking a closed session, a longer wait.
- **A deliberate rule is changed.** The approved design refused every session younger than the message and named the lost message as its accepted cost. The approver of that design allowed this one exception on 2026-12-23, and the design text says so in the same change.
- **Over-block.** Still refused although one might want it: an app conversation that restarts, and a topic whose earlier session record is gone.
- **Under-block.** A restarted session that begins a fresh engine conversation gets a message it may know less about. It also gets every message sent one second later, so this is not new. The earlier session may have ended before the message was written; it is enough that the topic had one.
- **Which topic is meant.** It is read from the newest record under the target's name that had started when the message was written, or from the topic number in the name. A name that moved to another topic is refused.
- **Two later sessions.** Refused when neither bears the target's exact name. If one of them does, the first rule finds it alone and it takes the message; both belong to the same topic. An older holder that is still running wins as before.
- **Twice or late.** The message is pinned to one session before it is typed, as before. The retry window of about five minutes is unchanged, so nothing old arrives hours later.
- **Messages from other machines.** One bound to an exact session is not affected. One without that binding follows the same rule as a local one, so it gets the same exception. Its reference time lies ten minutes earlier, so the exception also helps a session that was already running for up to ten minutes when the message was written.
- **Layer and authority.** The rule stays in the one function that decides who holds a name. No new authority. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine judges its own sessions, as before. A conversation that is standing down here is never a receiver.
- **External surfaces.** None. The record of refusals gets fewer lines.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the history of the resolver and of the retry lane, the two designs that describe them, and the record of refusals since 2026-12-16.
- **Found:** the design that introduced the rule, and a later one that lets a refused message wait for a receiver and stops young sessions from being refused by mistake.
- **Differs:** the wait helps only when a session that is old enough appears. After a restart it never does, so these messages waited five minutes for nothing. A third design binds messages from other machines to one exact session; that is not changed.

### Constitution check

One run on this record, completed, one possible violation.

- **Judgment Within Floors, the retry window of about five minutes.** The window is older than this change and is not touched by it. It decides only how long a message waits for a receiver; after it the sender is told. A receiver that needs longer to come back still misses the message, as before.

## Member: A reply is not held because the server stood still for a moment

### Three questions

1. **Harm removed, and how often:** on 23 December 2026 between 10:43 and 12:14 Pacific three outgoing messages of one server were refused a send permit seven times. All three arrived, 8, 38 and 71 seconds late. The first refusal of each was one of the two kinds this change answers: the permit had run out, or it was no longer accepted. The session was told "held". On 15 December two replies to the owner were held the same way.
2. **Smallest change:** when a permit has run out or is not accepted, the send asks once for a new one. A new permit passes every check again. No setting does this; a longer permit would weaken the check for every send.
3. **Left out on purpose:** a longer permit, a third try, any retry after another kind of refusal, and any change to how held messages are sent later.

### What is known and what is inferred

- Known: the count of today, read by Safe Build Updates in the server's log and compared with what arrived. The permit lasts 250 milliseconds, and the same server had 165 standstills of a second or more in 68 minutes of that time.
- Inferred: that the standstills are why the permits ran out. It fits the lengths; the log does not join the two.
- Known limit: one of the three messages was refused four times in 15 seconds, so a second permit straight away may miss too during a long standstill. Then the message is held as before. The change makes the delay rarer; it has not been shown to end it.

### What changes

Inside one send, a permit that ran out or was refused at its use is followed by one new permit. The old one stays counted. The network call still starts only on a permit that is valid and used up.

### 1. Over-block

Fewer messages are held.

### 2. Under-block

None. A refusal because of the lease, the owner, the account or a full window ends the send at once, as before. A permit can also be refused because the lead changed; then the new request runs all checks and refuses on it.

### 3. Level-of-abstraction fit

The repeat is at the one place where a permit is taken.

### 4. Signal vs authority compliance

The authority is unchanged and is asked again. Nothing goes around it.

### 4b. Judgment-point check

No judgment: a fixed count of two for two named reasons.

### 5. Interactions

A miss now costs two of the ten permits in a window of 1.25 seconds. Of two sends at once with the same request only one goes on, as before. The rules for held messages and their notices are unchanged.

### 6. External surfaces

Fewer messages arrive late, and fewer notices about a delay.

### 6b. Operator-surface quality

No new surface. The owner sees fewer late replies.

### 6c. Delight the user

Replies arrive when they are written.

### Self-action
unbounded-self-action: bounded; one more request for a permit inside one send, never a second network call.

### Simplest robust route
simplestRobustRoute: this is it. The standstills are repaired elsewhere, one by one; until then a reply should not wait for them.

### 7. Multi-machine posture
machine-local BY DESIGN: the permit belongs to the machine that holds the credential.

### Team posture
No content is stored or shown.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the send path, its refusal reasons, and work that was read but never landed
- **Found:** this change, read and agreed on 15 December 2026 in a group that was forgotten; and the rule that a permit is never given back or extended
- **Differs:** the source is the same as it was read then; one test helper moves the clock again for a second permit, because the test file had changed since.

### Second-pass review

**Reviewer:** Safe Build Updates (non-author). Asked for on 2026-12-23; the answer was given on the member alone. On 15 December 2026 Identity and Security Levels read the same source and agreed.
