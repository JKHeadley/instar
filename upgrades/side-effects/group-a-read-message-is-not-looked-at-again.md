- **Harm:** every 15 seconds the server looks for messages between sessions that must be sent again. For that it asks the time of every message file it ever stored: 153,900 on one server on 24 December 2026, of which 147,900 had been read long ago. One round took 4.2 to 6.3 seconds of computing, about two seconds of it on the only thread that answers requests. The folder grows by about 15,000 messages a day, and the cost grows with it.
- **Smallest change:** a message that was read is final, no step leads out of that state. So the names of these files are kept, and the round leaves them out. All other messages are looked at as before.
- **Left out on purpose:** the first round after a start, which still opens every file once; moving old messages out of the folder; and the rhythm of 15 seconds.

# Side-Effects Review — Group: a read message is not looked at again

**Version / slug:** `group-a-read-message-is-not-looked-at-again`

**Change class:** correction — corrects: observed: on 2026-12-24 the round that looks for messages to send again looked at all 153,900 stored messages every 15 seconds, 147,900 of them read long ago, and took 4.2 to 6.3 seconds of computing each time — surface: MessageStore.queryRetryInbox

## Summary of the change

The round that looks for messages to send again leaves out the files of read messages. Tier 1, about 14 lines in one runtime file and one comment in another.

## Composition

The single member is upgrades/side-effects/a-read-message-is-not-looked-at-again.md, with its plain record upgrades/side-effects/a-read-message-is-not-looked-at-again.eli16.md and its release fragment upgrades/next/a-read-message-is-not-looked-at-again.md.

## Decision-point inventory

None changed. Whether a message is sent again, expires or fails is decided by the same code from the same facts.

## 1. Over-block

Nothing is blocked.

## 2. Under-block

A read message that another program changed on the disk would be seen only after the next start. No such writer exists.

## 3. Level-of-abstraction fit

Simplest sound route: the store already keeps what it knows about each file; it now also knows which ones are final. A second folder for read messages would need a move of 148,000 files and every reader of the folder to look in two places.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: it concerns the stored messages, not the program that reads them.

## 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

DeliveryRetryManager is the only caller. Listing the inbox, searching messages and archiving use other methods and are not changed.

## 6. External surfaces

None.

## 7. Multi-machine posture

Machine-local by design: each server looks at the message folder on its own disk. What is sent between machines is not touched.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The same messages are found with a small part of the work. Measured on 24 December 2026 on the real folder of one server, in a process of its own: a round took 4.2 to 6.3 seconds of computing before and 0.3 to 0.6 after, on the main thread about two seconds before and 0.1 after. Of 40,000 stored messages looked at, none had ever left the state of being read. The use of the processor by the server is to be compared after the next installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the kept names are only those of files that exist.

## Evidence pointers

tests/unit/message-store.test.ts, and the times measured on the real folder.

## Seen before

- **Searched:** the history of the round and of the message store, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** #3978 of 27 November already met the same round. It opened every file each time then, and since that change it only asks for the time of each file and keeps what it read. With 153,900 files the asking alone is now the cost.
- **Differs:** this change leaves out the files whose message can no longer change, so the cost follows the open messages and not the whole history.

## Constitution check

One run, completed, two possible findings.

- **Rule 57, Judgment Within Floors, the rhythm of 15 seconds.** The rhythm was there before and is not changed. This change only makes each round cheaper.
- **Rule 32, Always a Multi-Machine Entity.** The kept names describe files on the disk of one machine, and each server looks through its own folder. Names of files on another disk would be of no use here. How messages travel between machines is not touched.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 24 December 2026, by reading. It ran nothing.

1. No writer puts another state over a read message on purpose. The table of steps has no way out of that state.
2. One way by chance remains: a writer that saw the message as delivered a moment earlier can write that back over a fresh read. If the round saw it as read in between, the message is now left alone. That is right, because it was read; the old code would have asked or sent it again.
3. The only caller skips read messages first of all. A file that is gone leaves the kept names in the same pass, and message ids are not used twice.
