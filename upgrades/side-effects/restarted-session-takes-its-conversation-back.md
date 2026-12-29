# A session that is started again takes its conversation back: side effects

**Change class:** correction — corrects: observed: on 28 December 2026 several running conversations stood without an owner after their session had been started again, and a regular check passed them over — surface: the record of which machine looks after a conversation, read by the checks and reminders of a project

Tier 1. Runtime file: src/commands/server.ts, src/server/routes.ts. Test file: tests/unit/spawn-session-silent-start.test.ts, tests/integration/dashboard-door-model-routes.test.ts, tests/integration/sessions-spawn-claims-ownership.test.ts, tests/e2e/ownership-follows-live-work-lifecycle.test.ts, tests/integration/secret-drop-store-first.test.ts, tests/unit/telegram-autospawn-history.test.ts.

- **Harm removed.** When a session ends, its machine gives the conversation back. When a new session was started for the same conversation, nobody took it again. The session worked, but the record said that no machine looks after this conversation. Checks and reminders that only look at their own conversations passed it over, again and again, and nobody noticed.
- **Smallest change.** Every start of a session for a conversation goes through one function. At its end, when the session is really running, it now makes the claim that a direct start has made for weeks already. The route that creates a session does the same for a conversation that exists already, and its answer says how the claim ended. Two starts that go past that function make the claim as well: the one after a handed-over secret, and the direct way of a forwarded message.
- **Left out on purpose.** The claim itself is unchanged: it never takes a conversation that another machine holds or that is on its way to another machine. A new conversation is placed and confirmed as before. The end of a session still gives the conversation back. A conversation that stands without an owner today gets one at its next start, not by the installation itself. A failed start of an existing conversation releases nothing. Whether a session may start here at all is decided where it was decided before; this change adds no start and allows none.
- **Over-block and under-block.** Who owns a conversation after its session has been started again.
- **Failure.** If the claim is refused or breaks, the session runs on and the outcome stands in the log or in the answer. The conversation then has no owner here, which is the same as today.
- **Does the server wait?** None. The claim is one short write to a local record.
- **Layer and authority.** None is added. The machine that runs the session writes its own name into a record that it may already write. A record with another machine's name is never overwritten. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several machines. With one machine the claim does nothing, as before. With several, the machine on which the session really runs becomes the owner, unless another machine holds the conversation; then the record stays as it is and the start is written to the log.
- **External surfaces.** The answer of the route that creates a session has one new field, the outcome of the claim, and only for a conversation that existed already. No page changes.
- **Rollback.** Reverting brings back the old behaviour at the next start of a session. Records written meanwhile are ordinary ones and need no cleaning up.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that starts or restarts a session for a conversation, every place that claims or releases one, and their tests.
- **Reused:** the existing claim with its record in the journal, and the common start function that all restarts already use.
- **Not built:** a regular sweep that looks for conversations without an owner. When the start itself claims, there is nothing to sweep up.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named two points; both are answered here.

- **Ownership-gated side effects.** This change adds no start and permits none that was refused before. A message reaches a start only after the router has placed the conversation here, and a restart replaces a session that was already running here. The claim comes after the start on purpose: a session that never came up must not write its machine into the record. When another machine holds the conversation, the claim is withheld and the start is written to the log, as a direct start has done until now.
- **Verify the state, not its symbol.** Right, and the look after the installation is changed for it: it now counts not only conversations without an owner but also those whose record names another machine than the one their session runs on.

## Framework generality

It holds for every session program alike: the claim comes after the start, whichever program runs in the session.
