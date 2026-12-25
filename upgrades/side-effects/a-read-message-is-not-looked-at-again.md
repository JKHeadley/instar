# A read message is not looked at again: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 the round that looks for messages to send again looked at all 153,900 stored messages every 15 seconds, 147,900 of them read long ago, and took 4.2 to 6.3 seconds of computing each time — surface: MessageStore.queryRetryInbox

Tier 1. Runtime file: src/messaging/MessageStore.ts, and one comment in src/messaging/types.ts. Test file: tests/unit/message-store.test.ts.

- **Harm removed.** Every 15 seconds the server looks for messages between sessions that must be sent again. For that it asks the time of every message file it ever stored: 153,900 on one server on 24 December 2026, of which 147,900 had been read long ago. One round took 4.2 to 6.3 seconds of computing, about two seconds of it on the only thread that answers requests. The folder grows by about 15,000 messages a day, and the cost grows with it.
- **Smallest change.** A message that was read is final, no step leads out of that state. So the names of these files are kept, and the round leaves them out. All other messages are looked at as before.
- **Left out on purpose.** The first round after a start, which still opens every file once; moving old messages out of the folder; and the rhythm of 15 seconds.
- **Over-block.** Nothing is blocked.
- **Under-block.** If a program other than the server put another state over a read message, this server would see it only after its next start. No such writer exists on purpose. By chance, a writer that saw the message as delivered a moment earlier can write that back over a fresh read; the round then leaves it alone, which is right, because it was read.
- **What the caller sees.** The answer no longer holds read messages. Its only caller, the round itself, passed over them at once.
- **Memory.** Less than before: a name instead of a small record for each read message.
- **Layer and authority.** A shorter look. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each server looks at the message folder on its own disk. What is sent between machines is not touched.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the round and of the message store, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** #3978 of 27 November already met the same round. It opened every file each time then, and since that change it only asks for the time of each file and keeps what it read. With 153,900 files the asking alone is now the cost.
- **Differs:** this change leaves out the files whose message can no longer change, so the cost follows the open messages and not the whole history.

## Constitution check

One run, completed, two possible findings.

- **Rule 57, Judgment Within Floors, the rhythm of 15 seconds.** The rhythm was there before and is not changed. This change only makes each round cheaper.
- **Rule 32, Always a Multi-Machine Entity.** The kept names describe files on the disk of one machine, and each server looks through its own folder. Names of files on another disk would be of no use here. How messages travel between machines is not touched.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: it concerns the stored messages, not the program that reads them.
