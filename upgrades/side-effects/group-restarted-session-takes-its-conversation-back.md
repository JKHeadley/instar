- **Harm:** When a session ends, its machine gives the conversation back. When a new session was started for the same conversation, nobody took it again. The session worked, but the record said that no machine looks after this conversation. Checks and reminders that only look at their own conversations passed it over, again and again, and nobody noticed.
- **Smallest change:** Every start of a session for a conversation goes through one function. At its end, when the session is really running, it now makes the claim that a direct start has made for weeks already. The route that creates a session does the same for a conversation that exists already, and its answer says how the claim ended. Two starts that go past that function make the claim as well: the one after a handed-over secret, and the direct way of a forwarded message.
- **Left out on purpose:** The claim itself is unchanged: it never takes a conversation that another machine holds or that is on its way to another machine. A new conversation is placed and confirmed as before. The end of a session still gives the conversation back. A conversation that stands without an owner today gets one at its next start, not by the installation itself. A failed start of an existing conversation releases nothing. Whether a session may start here at all is decided where it was decided before; this change adds no start and allows none.

# Side-Effects Review — Group: a session that is started again takes its conversation back

**Version / slug:** `group-restarted-session-takes-its-conversation-back`

**Change class:** correction — corrects: observed: on 28 December 2026 several running conversations stood without an owner after their session had been started again, and a regular check passed them over — surface: the record of which machine looks after a conversation, read by the checks and reminders of a project

## Summary of the change

spawnSessionForTopic ends with topicSessionStart.claim, which the server sets to the existing claim-on-spawn closure once ownership is wired. A silent start is left to POST /sessions/create, which claims for a reused topic through claimStartedTopic and reports it. POST /sessions/spawn uses the same helper with unchanged behaviour, and so do the start after a secret drop and the direct forward.

## Composition

The single member is upgrades/side-effects/restarted-session-takes-its-conversation-back.md, with its plain record upgrades/side-effects/restarted-session-takes-its-conversation-back.eli16.md and its release fragment upgrades/next/restarted-session-takes-its-conversation-back.md.

## Decision-point inventory

Can a message that starts a session claim twice? No: the router has already placed the conversation here, the claim sees that and leaves it alone, and the router confirms as before. Can the end of the old session take the conversation away again? No: that release already compares the ended session with the running one. What about sessions that start before ownership is wired? They claim nothing, as today.

## 1. Over-block

None. The claim cannot stop a start.

## 2. Under-block

A session that starts in the first moments of the server, before the record of owners is ready, still takes nothing back. The look after the installation counts these too.

## 3. Level-of-abstraction fit

Simplest sound route: The one function through which every session for a conversation starts, and the one route that starts one silently.

## Framework generality

It holds for every session program alike: the claim comes after the start, whichever program runs in the session.

## 4. Signal and authority

None is added. The machine that runs the session writes its own name into a record that it may already write. A record with another machine's name is never overwritten. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Other parts that already claim after their own restart now find the conversation claimed and do nothing. The release at the end of a session stays the counterpart of this claim.

## 6. External surfaces

The answer of the route that creates a session has one new field, the outcome of the claim, and only for a conversation that existed already. No page changes.

## 7. Multi-machine posture

This is about several machines. With one machine the claim does nothing, as before. With several, the machine on which the session really runs becomes the owner, unless another machine holds the conversation; then the record stays as it is and the start is written to the log.

## 8. Rollback cost

Reverting brings back the old behaviour at the next start of a session. Records written meanwhile are ordinary ones and need no cleaning up.

## Conclusion

Whoever starts the session for a conversation looks after it. To be looked at two days after the installation, reading only: how many running conversations have no owner, and for how many does the record name another machine than the one their session runs on? The aim is none of the first kind among those whose session was started again since; each of the second kind is looked at on its own.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The claim is made once per start. Nothing repeats.

## Evidence pointers

tests/unit/spawn-session-silent-start.test.ts, tests/integration/dashboard-door-model-routes.test.ts, tests/integration/sessions-spawn-claims-ownership.test.ts, tests/e2e/ownership-follows-live-work-lifecycle.test.ts, tests/integration/secret-drop-store-first.test.ts, tests/unit/telegram-autospawn-history.test.ts. To be looked at two days after the installation, reading only: how many running conversations have no owner, and for how many does the record name another machine than the one their session runs on? The aim is none of the first kind among those whose session was started again since; each of the second kind is looked at on its own.

## Seen before

- **Searched:** every place that starts or restarts a session for a conversation, every place that claims or releases one, and their tests.
- **Reused:** the existing claim with its record in the journal, and the common start function that all restarts already use.
- **Not built:** a regular sweep that looks for conversations without an owner. When the start itself claims, there is nothing to sweep up.

## Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named two points; both are answered here.

- **Ownership-gated side effects.** This change adds no start and permits none that was refused before. A message reaches a start only after the router has placed the conversation here, and a restart replaces a session that was already running here. The claim comes after the start on purpose: a session that never came up must not write its machine into the record. When another machine holds the conversation, the claim is withheld and the start is written to the log, as a direct start has done until now.
- **Verify the state, not its symbol.** Right, and the look after the installation is changed for it: it now counts not only conversations without an owner but also those whose record names another machine than the one their session runs on.

## Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change, read the code and the tests on 28 December 2026, and the repaired test on 31 December 2026.

**Verdict:** CODE PASS on 31 December 2026 on head c109c4347488af5e60278c9358c6d590abb35bb9.

1. A conversation that another machine holds, or that is on its way there or here, is left alone. Checked.
2. A claim that is refused or breaks stops nothing; a start that failed claims nothing and releases nothing. Checked.
3. First reading: two starts went past both places, the one after a handed-over secret and the direct way of a forwarded message. Both make the claim now, each behind the finished start. Checked.
4. The late end of the old session cannot take the new claim away. Checked.
5. A conversation without an owner today gets one at its next start, not by the installation. Named in the record. Accepted.
6. Carried to a newer base: 125 changed lines before and after, equal; besides them only one test file differs. In it, two starts at the same moment wrote an instruction file into the checkout, because the second start got past the test's stand-in. The file now loads the server with a temporary project folder, so no start in it reaches the checkout, and the case checks that the folder was used. Checked.
