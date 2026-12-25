# A start opens the message store once: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 every start of the server read all 153,000 stored messages four times to look for unfinished ones, 17.4 seconds of computing and 440 MB of memory for one pass, and found none — surface: the start steps of messages between sessions

Tier 1. Runtime files: src/messaging/MessageStore.ts, src/messaging/MessageRouter.ts, src/messaging/types.ts and one line in src/commands/server.ts. Test file: tests/unit/message-store-start-pass.test.ts.

- **Harm removed.** At every start the server looks for messages between sessions that a stop left unfinished. Three steps do this, and each reads all stored messages, 153,000 on one server on 24 December 2026. The first round of the message check then opens them a fourth time. One such pass took 17.4 seconds of computing, 32 seconds of waiting and 440 MB of memory, and it found no unfinished message at all. This falls into the first minutes after a start, when the server answers worst.
- **Smallest change.** The pass of the message check notes for each message whether something is left to finish. The three steps take their messages from it, share a pass that is running, and read only the messages they need.
- **Left out on purpose.** The one pass that remains at a start; moving old messages out of the folder; and what the three steps do with the messages they find.
- **Over-block.** Nothing is blocked.
- **Under-block.** A message that arrives while a pass runs can be missing from its answer. The server that is running delivers it itself, and the next message check comes 15 seconds later.
- **Read messages.** They are left out. The step that finishes deliveries passed over them already, and a notice that a read message was not delivered would be wrong.
- **A warning that comes less often.** The full reading at a start counted files it could not read and said so once in the log. The shared pass passes over them silently, as the message check always did; a full look at the inbox still counts them.
- **A store of another kind.** A store without the new method is read as before.
- **Layer and authority.** A shorter look. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: each server finishes what its own stop left open in its own message folder. Messages on their way to another machine are found and handed to the same queue as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the three steps and of the message store, open changes that touch them, and the notes of earlier repairs of slow starts.
- **Found:** #3978 of 27 November gave the message check a pass that keeps only a small record for each message, because reading whole messages held the server. The three steps at the start still read whole messages. #4702 of 14 December made a limited look at the inbox stop early; these steps have no limit.
- **Differs:** this change lets the steps at the start use the pass that already exists.

## Constitution check

One run, completed, one possible finding.

- **Always a Multi-Machine Entity.** Messages do travel between machines, and nothing changes there. What is kept to one machine is the list of files that this server's own stop left unfinished on its own disk. Another machine cannot type a message into a session that runs here, and a message on its way to another machine is handed to the same queue as before.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: it concerns the stored messages, not the program that reads them.
