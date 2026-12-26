# A message you had stopped is not taken up again after a restart: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the pass that puts unfinished messages in again after a server start asked no record of stops, so a message covered by a stop could start the conversation again. — surface: the recovery of Telegram messages that were left in processing.

Tier 1. Runtime file: src/messaging/stuckMessageRecovery.ts, src/commands/server.ts. Test file: tests/unit/stuck-message-recovery.test.ts.

- **Harm removed.** A message a session is working on is noted as being in processing. If the person stops the conversation, the session ends, but that note stays. After the next start of the server, and later on a timer, a pass finds the note, sees no answer, and puts the old message in again. That can start the stopped conversation. Read on 26 December 2026 in the code, not seen in use. A neighbouring check did start a stopped conversation again on the same day, in both tries.
- **Smallest change.** Before the pass does anything with such a message, it asks the saved record of stops. If the conversation, or everything, was stopped at or after the moment the message came in, the note is closed once: no replay, no notice, no invented answer, and one line in the log.
- **Left out on purpose.** A message that came after the stop is put in again as before, and so is one in a conversation nobody stopped. The way a stop is recorded, the number of tries, the age limit and the notice for a message that was really lost do not change. No setting and no new stored form.
- **Over-block and under-block.** It covers messages from Telegram in the ledger of this computer. A message that another computer takes over in the same moment can carry the time of a later line, and then the older lines beside it are taken along.
- **Failure.** If the record of stops cannot be read, the message is held until the next pass, no try is used up, and a line stands in the log. It is neither closed nor started.
- **Does the server wait?** Nobody waits. It is one read of a small file, and only while an unfinished message exists.
- **Layer and authority.** It lets the pass do less: after a stop it closes an older message instead of putting it in again. It gives no part of the program a new power. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer asks its own record of stops, for the notes in its own ledger. A stop given on another computer is not known here; that is as before.
- **External surfaces.** Nothing on a page. A stopped conversation stays quiet after a restart. The log names a message closed because of a stop, by its key and never by its text.
- **Rollback.** Revert the commit. The ledger keeps its form; a note that was closed stays closed, and its message stands in the history.

## Seen before

- **Searched:** what a stop does with a message that is still being worked on, and every step of the pass that puts messages in again.
- **Found:** the stop leaves the note as it is, and its receipt does not count as an answer. The record of stops is saved and survives a restart. The ledger already has a way to close a note for good.
- **Changed:** the pass asks that record first and uses that way.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays.

- **A stop no person gave, or one that grew:** the record of stops is the program's one answer to the question whether work was stopped, and the other starts already follow it. Two rare entries are wider than one word of a person: a run ended because its time was used up, which is only noted when somebody turns that watchdog on, and a stop that could not be written, which on purpose counts for everything once writing works again. Both are named in this paper. The message stays in the history and one log line names it, so a wrongly closed one can be found. Asking a model at this place would add a doubt where the record is exact.
- **The same moment:** a stop is saved only after its own message has been logged, so in practice the message that shares its time is one from before the stop. A message written after it arrives later and is put in again; a test shows it.
- **Several computers:** each computer asks its own record, for the notes in its own ledger, as before this change. A shared record of stops would be a change of its own, and the paper names the limit.
- **Proof in the running system:** the tests use the real ledger and the real record, closed and opened anew as in a restart. After the installation the same is done once in a test conversation: a message, a stop, a restart, and the log line is read.

## Framework generality

A stop also covers the message that was being worked on. Only something new from a person starts the work again.
