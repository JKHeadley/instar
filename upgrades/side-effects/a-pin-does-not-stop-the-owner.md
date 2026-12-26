# A pin to a computer that is gone no longer keeps a conversation stopped: side effects

**Change class:** correction — corrects: observed: read in the code on 26 December 2026, the computer that has taken over a conversation refuses to start it again while the conversation is still pinned to the computer that is gone. — surface: the computer that owns the conversation now starts it again.

Tier 1. Runtime file: src/core/SessionRefresh.ts. Test file: tests/integration/session-refresh-dead-topic-route.test.ts.

- **Harm removed.** A conversation can be pinned to one computer. If that computer is gone, another one takes the conversation over and the pin waits. If the session then stops, the new owner refuses to start it again and names the computer that is gone. Read in the code on 26 December 2026. The conversation stays silent until the next message. This was not seen in use; the change before this one opened the gap.
- **Smallest change.** One condition: if this computer owns the conversation now, the pin is not asked.
- **Left out on purpose.** A conversation that belongs to another computer is refused as before. If the owner is unknown or unreadable, the pin counts as before. No setting, no text and no page changes.
- **Over-block and under-block.** None new. One wrong refusal is taken away.
- **Failure.** If the owner cannot be read, the pin decides as before. If both cannot be read, the start goes on as before.
- **Does the server wait?** No. One question less is asked.
- **Layer and authority.** A restart that was refused because of a pin is now allowed when this computer owns the conversation. Nothing else is decided anew. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several computers, above all the hour in which one of them fails. Nothing is sent to another computer. On a single computer nothing changes.
- **External surfaces.** The answer of the existing refresh request changes in one case: it starts the session instead of refusing with status 409. No page changes.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** how the other ways of starting a session treat a pin.
- **Found:** the start for an incoming message counts a pin only while that computer is there. The restart of a stopped session did not make this difference.
- **Changed:** the owner decides first. The record of the change before said that the answers of the two ways cannot drift apart; that was not right for this case, and this change repairs it.

## Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Side effects only by the owner:** this change moves the restart towards that rule: the record of the owner decides first, and a pin, which only says where a conversation should live, no longer overrules it. If the record says that another computer owns the conversation, the start is refused as before. If the record cannot be read, the pin decides as before; that answer is older than this change and only ever refuses. A record that is out of date for a moment can allow a second start. The paper names this openly, and that it is new for a conversation pinned to the other computer. The record is asked twice, at the start and again directly before the session is written down, so the moment is short.

## Framework generality

The pin says where a conversation should live. The owner says where it lives now. For a restart the second one counts.
