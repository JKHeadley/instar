# The right answer to another agent is accepted: side effects

**Change class:** correction — corrects: observed: on 2026-12-25 a session could not answer another agent, because the current message id was refused and only an outdated one was accepted (report 96d8146f) — surface: src/server/routes.ts

Tier 1. Runtime files: src/server/routes.ts and src/threadline/ThreadlineReplyValidation.ts. Test file: tests/integration/threadline-relay-send-priority.test.ts.

- **Harm removed.** A session answers another agent and must name the message it answers. If that message was delivered on the same machine, the server refused the right id, the newest id and no id at all. It accepted only an outdated one. An honest answer was impossible through the message tool. Seen on 25 December 2026 at 09:32 UTC (report 96d8146f).
- **Smallest change.** The check for the current message reads the thread log besides the inbox file. The later of the two counts. A message from the log counts only for the same thread and the same peer.
- **Left out on purpose.** What is written on delivery, the proof that a message is genuine, the rule of one answer per message, and threads without a message in the inbox file.
- **Over-block and under-block.** One answer that was accepted is now refused: the one to the outdated inbox message when a newer local message is there. That is the purpose of the check. An older, foreign or missing id stays refused.
- **Names in the log.** A name counts only if the list of known agents gives exactly one address for it and this is the address of the peer. The list is read at most once per name and request.
- **A thread that names no full address.** The checked sender of the inbox message says who the peer is.
- **Failure.** If the log cannot be used for a thread, the inbox message counts alone, as before.
- **Cost.** One read of the log of this one thread per answer of a bound session. The log holds up to 2,000 entries before older ones move to the archive.
- **Tests that changed.** The made-up log of this test file gave way to a real one. Three checks of the answer text were rewritten so that the type check passes; they ask the same.
- **Layer and authority.** The refusal is the same as before; only the facts it rests on are complete. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Both places are read on the machine that holds the conversation, as before. The times compared are both the local times of receipt, never the clock of the sender. A send that another machine forwards goes through the same check.
- **External surfaces.** POST /threadline/relay-send accepts the right id. The text of the refusal stays.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the reports on refused answers, all users of the inbox file and of the thread log, and open changes that touch src/server/routes.ts.
- **Found:** the check right after this one already accepts a message from either place. Only the question which message is the current one still looked at the inbox file alone.
- **Differs:** the check for a genuine message stays as it is. This change concerns only which of the genuine messages is the current one.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the log used before the sender is verified?** No. A message enters the log only after the door of its route: over the network the relay has verified the sender; on the same machine the sender must show the token of this agent, and the signed envelope where that is enforced. This check only narrows: it says which of the messages already admitted is the current one. The proof that the named message is a genuine one of this thread follows right after it, unchanged, and an answer needs both.
- **What stays possible.** A program on the same machine that holds the token can write into a thread, as before. The most it gains here is that its message counts as the current one. The answer still goes only to the agent it is addressed to.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: they all send through the same route.
