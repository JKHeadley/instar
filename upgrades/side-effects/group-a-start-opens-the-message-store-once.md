- **Harm:** at every start the server looks for messages between sessions that a stop left unfinished. Three steps do this, and each reads all stored messages, 153,000 on one server on 24 December 2026. The first round of the message check then opens them a fourth time. One such pass took 17.4 seconds of computing, 32 seconds of waiting and 440 MB of memory, and it found no unfinished message at all. This falls into the first minutes after a start, when the server answers worst.
- **Smallest change:** the pass of the message check notes for each message whether something is left to finish. The three steps take their messages from it, share a pass that is running, and read only the messages they need.
- **Left out on purpose:** the one pass that remains at a start; moving old messages out of the folder; and what the three steps do with the messages they find.

# Side-Effects Review — Group: a start opens the message store once

**Version / slug:** `group-a-start-opens-the-message-store-once`

**Change class:** correction — corrects: observed: on 2026-12-24 every start of the server read all 153,000 stored messages four times to look for unfinished ones, 17.4 seconds of computing and 440 MB of memory for one pass, and found none — surface: the start steps of messages between sessions

## Summary of the change

The three steps that finish messages after a start use the pass of the message check. Tier 1, about 35 lines in four runtime files.

## Composition

The single member is upgrades/side-effects/a-start-opens-the-message-store-once.md, with its plain record upgrades/side-effects/a-start-opens-the-message-store-once.eli16.md and its release fragment upgrades/next/a-start-opens-the-message-store-once.md.

## Decision-point inventory

None changed. What happens to an unfinished message is decided by the same code from the same message, read afresh.

## 1. Over-block

Nothing is blocked.

## 2. Under-block

A message that arrives while a pass runs can be missing from its answer. The running server delivers it itself.

## 3. Level-of-abstraction fit

Simplest sound route: the pass that already exists learns one more fact about each message. A separate index of unfinished messages would have to be kept true through every stop, which is the very moment it is needed for.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: it concerns the stored messages, not the program that reads them.

## 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The message check, the relay queue and the notices to senders use the same pass. Their order at the start is unchanged. The change that leaves out read messages touches the same pass; both together were measured and join without a conflict.

## 6. External surfaces

None.

## 7. Multi-machine posture

Machine-local by design: each server finishes what its own stop left open in its own message folder. Messages on their way to another machine are found and handed to the same queue as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The same messages are found with one pass instead of four. Measured on 24 December 2026 on the real folder of one server, in a process of its own: one pass took 17.4 seconds of computing and 440 MB before, and a start makes three of them and the first message check. Afterwards the three steps together took 18.2 seconds and 51 MB, measured together with the change that leaves out read messages. The first minutes after the next start are to be compared.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; a shared pass is forgotten when it ends.

## Evidence pointers

tests/unit/message-store-start-pass.test.ts, and the times measured on the real folder.

## Seen before

- **Searched:** the history of the three steps and of the message store, open changes that touch them, and the notes of earlier repairs of slow starts.
- **Found:** #3978 of 27 November gave the message check a pass that keeps only a small record for each message, because reading whole messages held the server. The three steps at the start still read whole messages. #4702 of 14 December made a limited look at the inbox stop early; these steps have no limit.
- **Differs:** this change lets the steps at the start use the pass that already exists.

## Constitution check

One run, completed, one possible finding.

- **Always a Multi-Machine Entity.** Messages do travel between machines, and nothing changes there. What is kept to one machine is the list of files that this server's own stop left unfinished on its own disk. Another machine cannot type a message into a session that runs here, and a message on its way to another machine is handed to the same queue as before.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026, by reading. It ran nothing.

1. It looked for a message that falls between a pass and a caller that joins it later, and found none. What was open before the stop is in the folder before the pass begins; what arrives afterwards belongs to the running server.
2. Leaving out read messages is right: nothing is left to deliver, and a notice that they were not delivered would be false.
3. A failed pass is not kept. The callers get the error as before and handle it as before.
4. It asked for a test on the text joined with the change that leaves out read messages. That run is named under Verification.
