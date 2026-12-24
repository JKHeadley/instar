# Side-Effects Review — Group: three small repairs

**Version / slug:** `group-three-quiet-repairs`

**Change class:** correction — corrects: observed: on 22 and 23 December 2026 five tool calls opened approval requests on one agent and one messaged its owner, 626 rankings of the memory list failed on one computer since 21 December, and 102 of 181 Telegram messages without an answer in seven days ended at our own 10 second limit and were not sent again — surface: tool calls that need approval, the notes added at session start, and opening a connection to Telegram

1. **Harm, one per member:** on 22 and 23 December 2026 five tool calls opened an approval request on one agent, and one of them sent the owner a sentence to copy back. On one computer 626 rankings of the memory list failed in a row since 21 December. From 16 to 23 December 102 messages to Telegram ended at our own limit of 10 seconds, were noted as "may have arrived" and were not sent again.
2. **Smallest change:** one condition before a request is saved; the same questions in smaller batches; one time limit for opening a connection.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A tool call that needs approval in a chat the owner has not accepted is refused to its session; nothing is saved or sent | group-three-quiet-repairs.md | upgrades/side-effects/three-quiet-repairs.eli16.md |
| The memory picker sends its questions in batches of at most 150 notes | group-three-quiet-repairs.md | upgrades/side-effects/three-quiet-repairs.eli16.md |
| Opening a connection to Telegram gives up after 8 seconds, before the send limit of 10 seconds | group-three-quiet-repairs.md | upgrades/side-effects/three-quiet-repairs.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one full test run serves three changes. Each can be undone alone, because no file is shared.
- **What was screened:** 3 test files on this head (the two that changed and the route walk every package runs), 195 on the earlier commit a9880fd5; no product file differs between the two commits.
- **Interactions between the members:** a refused tool call now sends nothing, so it opens no connection to Telegram. The memory picker talks to another service and uses neither of the two.
- **A design text changes:** only for the second member. Its text says that a long list goes out in batches; purpose and limits are unchanged.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** a tool call that needs an approval in a chat without an acceptance is refused at once. It could not run before either. A connection that needs 8 to 10 seconds to open is given up and tried again.
2. **Under-block:** no call gains access. One failing batch still drops a whole ranking.
3. **Level of abstraction:** each repair is in the class or module that caused the harm.
4. **Signal vs authority:** the owner's acceptance stays the authority. No member adds one.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** the owner gets fewer messages without context and fewer lost ones. The service that ranks the notes gets the same data in more requests.
7. **Multi-machine posture:** each of the three works on one machine by design; a machine keeps the older behaviour until it updates.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored needs repair.

## Self-action

unbounded-self-action: n/a. No new loop, timer or retry. The existing rule that sends a message again when it surely never left is unchanged; it only sees more such cases.

## Seen before

- **Searched:** each member's cause in source, tests, designs, pull requests and release notes (2026-12-23).
- **Found:** two earlier changes that let single tool calls pass, the design of the memory picker, and the rule that a connection timeout proves that nothing was sent.
- **Differs:** see each member's section.

## Constitution check

One run on the combined text, 111 standards, 2 advisory findings, both on the memory picker, no code change. After it only two test rows changed (one example call replaced), so it was not run again:

- **Rule 60 (all batches at once):** the number of requests follows from the length of the list: three for the 449 notes of today. The file is read only up to 256 KB, so it cannot grow without end. If the vendor's rate limit is met, the ranking falls back and the log shows it.
- **Rule 57 (the fixed 150):** larger batches would often fit. The number is a margin: 150 notes take about 30,000 of about 64,000 tokens at today's length, and still fit when most notes have the longest allowed length.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A tool call no longer starts an approval message

On 22 and 23 December five tool calls opened an approval request on one agent. One sent the owner a sentence to copy back. Three were plain lookups.
Refuse such a call to its session before anything is saved or sent.
Left out: the first tap as acceptance, any list of single tool names, and any change to calls once approvals are on.

### Summary of the change

Tier 1. One condition in AccountPathService.prepareProposal. A tool call that needs approval returns the existing no-approver answer when its request would go to a chat the current owner has not accepted. The return comes before the request is written. Six test files follow the new order: accept first, then ask.

### Decision-point inventory

Admission still decides whether a call needs approval, and its rules are unchanged. The new condition decides only whether that need becomes a saved request and a message. It reads the acceptance record that every card already depends on.

### 1. Over-block

A call that would earlier have led to the acceptance message is now refused at once. It could not run before either, because no card can be sent without the acceptance. The owner keeps a way in: a request raised for them still asks for the acceptance.

### 1b. Simplest robust route

No setting covers this. Turning approvals off would also stop the wanted cards. A list of harmless tool names would grow with every new connector and was left out.

### 2. Under-block

No call gains access. The answer is a refusal in every case the condition covers. A request that is already open keeps its earlier answer and is not sent again.

### 3. Level-of-abstraction fit

The condition sits beside the existing refusal for app setup without an owner chat. It uses the same answer and the same delivery read.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the owner's acceptance stays the authority. The change removes one automatic prompt for it and grants nothing.

### 4b. Judgment-point check

No new judgment. The condition compares the recorded acceptance with the current owner account.

### 5. Interactions

A long pull request description edit takes the same path and is refused the same way without an acceptance. Edits the server keeps for a later try end through their existing limited retries. Accepted devices and accepted chats behave as before.

### 6. External surfaces

The owner's private chat receives fewer messages. The session sees one plain reason. The existing refusal trace gets a row with the reason no-approver.

### 6b. Operator-surface quality

The owner no longer receives a request without context. The session's reason says that no request was saved and the owner was not contacted.

### 6c. Delight the user

A lookup by an agent no longer costs the owner a message.

### 7. Multi-machine posture

Only the machine that holds the serving lease decides proposals, as before. A machine still on the older version keeps the older behaviour until it updates. No stored format changes.

### 8. Rollback cost

A revert restores the automatic message. No record needs repair.

### Self-action

The change schedules no work and sends nothing.

### Related work

#4968 and #4969 let two single calls pass. This change covers the calls no entry names.

### Seen before

Five times: the trust list and a schedule creation on 22 December, then a schedule lookup, a label and a job list.

### Evidence pointers

The trust journal of the affected agent holds the five requests and the one acceptance message. Focused tests had not run when this was written; the combined screen is their first run.

### Class-Closure Declaration

unbounded-self-action: n/a. The change removes a message and starts no work.

### Second-pass review

**Reviewer:** Echo's session for identity and security levels, not the author. It read the source and the test changes and passed them for the screen; it then passed the sealed text on the condition that the combined tests are green.

## Member: The memory picker ranks long memory lists again

- **Harm:** no ranking of the memory list has succeeded on one computer since 2026-12-21T06:29Z; 626 attempts failed after it, counted on 2026-12-23 (450 with an HTTP error, 176 by timeout).
- **Smallest change:** send the notes in batches of at most 150 instead of one request, and log the HTTP status.
- **Left out on purpose:** a new setting, a retry, a ranking from part of the batches, any change to questions, scoring, number of notes or time limit.

### Summary of the change

The memory picker splits its questions into requests that fit the vendor's limit of about 64k tokens. Tier 1, one runtime file.

### Decision-point inventory

*(none)* The picker offers saved notes to a session. It gates nothing.

### 1. Over-block

Nothing is blocked.

### 1b. Simplest robust route

This is that route. No piece goes beyond it.

### 2. Under-block

One failing batch drops the whole ranking. Whether the smaller requests also end the timeouts is not known yet.

### 3. Level-of-abstraction fit

The picker already builds the request, so the split belongs there.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The batch size follows from the vendor's documented limit.

### 5. Interactions

The daily cap and the in-flight bound still count picks, not requests. A list of 449 notes now sends three requests at once; the vendor answers 429 above its rate limit, and the log would show it.

### 6. External surfaces

The same data goes to the same vendor; the conversation's opening is sent once per batch. The local log gains one optional field, httpStatus. No operator-facing action.

### 7. Multi-machine posture

Machine-local by design, as before: each computer ranks its own list.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The unit file passed with 35 tests; its two new cases fail on the old code. The integration and e2e files run in the combined screen. The proof on a live server follows after the install.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No self-triggered action is added or changed; one ranking per session start, as before.

### Evidence pointers

tests/unit/JevMemoryPicker.test.ts, tests/integration/jev-memory-picker-route.test.ts and tests/e2e/jev-memory-picker-lifecycle.test.ts.

### Constitution check

One run, completed, 111 standards, three possible findings.

- **Judgment Within Floors, the fixed 150.** Larger batches would often fit. The number is a margin, not the exact limit: 150 notes take about 30,000 of about 64,000 tokens at today's length, and still fit when most notes have the longest allowed length.
- **Bounded Blast Radius, all batches at once.** The number of requests follows from the length of the list: three for today's 449 notes. The file is read only up to 256 KB. If the vendor's rate limit is met, the ranking falls back and the log shows 429.
- **Decision Provenance, no note text in the log.** This is older than the change and on purpose: the log must not hold memory or message text. It holds line ids, scores and now the HTTP status.

### Second-pass review

**Reviewer:** a non-author reviewer, who did not write the change

PASS on the source. The reviewer read the whole patch, the tests and the records, ran nothing, and held nothing. Taken from its notes: the texts now name the 176 timeouts, say "about 64k", and say that the first failed batch in order decides the logged reason.

Tier 1. Runtime file: src/core/JevMemoryPicker.ts. Test file: tests/unit/JevMemoryPicker.test.ts. One passage in docs/specs/jev-memory-picker.md.

- **Harm removed.** No ranking has succeeded on one computer since 2026-12-21T06:29Z; 626 attempts failed after it, counted on 2026-12-23: 450 with an HTTP error, 176 by timeout.
- **Cause.** One request holds at most 64k tokens (vendor documentation). The largest successful request used 65,567 tokens; 330 notes passed and 332 did not. The HTTP status was not logged, so the documented 400 is inferred, not seen. The new log field will show it.
- **Smallest change.** Split the notes into batches of at most 150 and merge the answers; log the HTTP status.
- **Left out on purpose.** No new setting, no retry, no ranking from part of the batches, no change to questions, scoring, number of notes or time limit.
- **Simplest robust route.** This is that route; no piece goes beyond it.
- **Over-block.** Nothing is blocked.
- **Under-block.** One failing batch drops the whole ranking. A timeout still does so too; timeouts were also up on 21 and 22 December and this change does not claim to remove them. Notes in a script that needs far more tokens per character could still exceed the limit in a batch of 150.
- **Vendor's rate limit.** Up to three requests now leave at once for a list of 449 notes. The vendor limits requests and tokens per second and answers 429 above that; the log would now show it. When several batches fail, the row holds the first failure in batch order, so a timeout in an earlier batch hides a status in a later one.
- **Daily cap and in-flight bound.** Both still count picks, not requests.
- **Metering.** One row per pick, with the tokens of all batches that answered.
- **Layer and authority.** The picker only offers saved notes; no authority. See docs/signal-vs-authority.md.
- **External surfaces.** The same data goes to the same vendor. The conversation's opening is now sent once per batch. One optional field, httpStatus, is new in a local log.
- **Multi-machine posture.** Machine-local by design, as before: each computer ranks its own list.
- **Rollback.** Revert the commit. No migration or state repair.

## Member: A Telegram message that never left is sent again

Tier 1. Files: src/messaging/telegram-egress.ts (one value), tests/unit/telegram-connect-attempt-window.test.ts (one test), its release note.

- **Harm removed.** 181 messages in seven days have no answer from Telegram, 66 of them replies written by a session. 102 ended at the 10 second limit, 24 of them such replies. 82 messages had first failed with a proven failed connection, were rightly tried again, and were lost on a later try. Of the 22 others that failed to connect, 21 arrived.
- **Smallest change.** The connection gets its own limit of 8 seconds. The library's default is 10 seconds and it acts up to one second late, so our send limit of 10 seconds always ended first and hid the proof that nothing was sent. The rule that turns this proof into a new try exists and is unchanged.
- **Left out on purpose.** Longer send limits, any new try after a lost answer, asking Telegram afterwards whether a message arrived, and the messages already lost.

### What is known and what is inferred

- Known: against an address that never answers, with the installed code and a send limit of 10 seconds, the old value gave "unknown" after 10.00 seconds in 4 of 4 tries and the new value "not sent" after 8.52 seconds in 4 of 4.
- Inferred: that the 102 were such connections. The store keeps the duration and not the network error, and the logs of those days are gone. Their durations and the 82 with an earlier failed connection fit it.
- Not repaired: about 79 of the 181 ended at another time, for example after a reset connection or at the 15 second limit. Whether those arrived stays unknown.

### Review

- **Over-block.** A connection that needs between 8 and 10 seconds to open is now given up and tried again. Nothing was sent, so nothing arrives twice.
- **Under-block.** If the server stands still for more than a second at exactly that moment, the send limit can still end first.
- **Layer and authority.** The value sits where the Telegram connection is set up. It decides nothing about content. See docs/signal-vs-authority.md.
- **Interactions.** All Telegram calls of the server share this connection setup. Its two addresses get up to 5 seconds and then the rest. The spare path with Node's own connection setup, used only when ours is rejected, keeps the old limit.
- **External surfaces.** Fewer lost messages after a network outage. No route, setting or text changes.
- **Multi-machine posture.** Machine-local by design, because a network connection exists only on the machine that opens it; there is nothing to copy or read elsewhere. The new limit reaches every machine with the program. A send handed over from another machine uses the receiving machine's connection and is one of the paths this repairs.
- **Migration.** None. The value is in the program.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the Telegram connection setup, the rule for "proven not sent", the three places with a 10 second limit, and pull requests about this limit.
- **Found:** the rule already accepts a connection timeout as proof; it is tested with a made-up error, not against the send limit.
- **Differs:** the order of the two limits is now fixed and tested.

### Constitution check

One run on this change, completed, 111 standards, three possible violations.

- **Judgment Within Floors.** Why 8 seconds? The library's timer can be one second late, and one second is left as room before the 10 second limit. A lower value would leave the second address less than 3 seconds.
- **Bug-Fix Evidence Bar.** The added test reads the limit that is really wired in and compares it with the send limit; it does not wait for a dead connection. That was done by hand with the installed code, 4 of 4 before and 4 of 4 after. Repeating it in the suite would cost 8.5 seconds in every run. That a connection timeout is recorded as not sent and queued again is already tested in tests/unit/telegram-origin/transport-deadlines.test.ts.
- **Multi-Machine Entity.** The reason is now named above.
