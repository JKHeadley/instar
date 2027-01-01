# A letter that waited behind a menu is no longer lost when its session is replaced: side effects

**Change class:** correction — corrects: observed: on 28 December 2026 a letter between two sessions waited behind an open menu, its session was replaced, and the letter was never typed, while its sender was told nothing — surface: src/messaging/DeliveryRetryManager.ts, the check whether a delivered letter was read.

Tier 1. Runtime file: src/messaging/DeliveryRetryManager.ts, src/core/SessionManager.ts, src/commands/server.ts. Test file: tests/unit/delivered-means-read.test.ts, tests/unit/messages-wait-for-menus.test.ts, tests/unit/codex-person-before-letters.test.ts, tests/e2e/messages-reach-renamed-sessions-wiring.test.ts.

- **Harm removed.** A session writes to another one, and the letter counts as delivered although nobody ever got it. The work it asked for does not begin, and neither side knows.
- **Smallest change.** One question before the check gives up on such a letter: does the server still hold something for this session? Only then does the letter go on waiting.
- **Left out on purpose.** A letter that is still held waits as long as before and is never doubled. A letter that was typed is judged as before. The way a menu holds a text, the wait of five minutes, the single repeat and the notice to the sender are the same. A message of a person takes another way and is not touched.
- **Over-block and under-block.** After a wait ends, five more minutes pass before anything happens. Without them a letter that was typed a moment ago would be typed twice.
- **Failure.** If the question cannot be answered, the letter counts as still waiting. So a fault here can never type a letter twice.
- **Does the server wait?** No. One look into memory for each letter that carries the mark, in the round that runs anyway.
- **Layer and authority.** No authority changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only letters to sessions of this machine are judged here, as before. For a team nothing changes: nobody reads or receives anything new.
- **External surfaces.** Letters between sessions. A person sees nothing of it.
- **Rollback.** Revert the commit. Nothing is stored in a new form.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that accepts a letter for a session, everything that drops a held text, and every reader of the mark "accepted, not typed yet".
- **Found:** the check "delivered means read" leaves out a letter with that mark for good. That was right while the mark could only end by typing. Since a text also waits behind an open menu, the wait can end in another way: the session is replaced, and the held text is dropped on purpose, because it must not be typed into another session. The mark stays, so nobody looks again.
- **Another way that was looked at:** to write a new mark into the letter when the held text is dropped. The part that holds the texts knows no letters, only texts, and a letter whose text is cut or joined would be missed.

## Constitution check

One run on 31 December 2026, completed on this record against 113 standards, six possible points. Each is answered here.

- **Any text that waits for the session counts as if this letter still waited.** True, and named under what the change stops too much. The part that holds the texts knows texts, not letters. Before this change such a letter was left alone for good; now only as long as something waits there.
- **A letter can wait without end if the question stays unanswered or the queue never empties.** Not without end: every letter has a time after which it is closed. If that comes while something still waits, its sender is not told. That is so today, this change does not repair it, and the paper now says it. The server always passes the question; the missing answer is the case of a manager built without it.
- **The five minutes have no measured basis.** They are the existing time of the same check for every typed letter, taken over and not chosen anew. A shorter time could type a letter twice whose transcript is a little late.
- **Only one repeat.** That is the existing rule. After it the sender is told and can decide to write again, which a program cannot judge.
- **The ten minutes after which an ended wait is forgotten.** An entry is acted on after five minutes and then removed, so only an entry of a letter that ended in another way gets that old. Nothing about the letter itself is forgotten: its record stays in the store.
- **The list of ended waits is lost at a stop.** The letter is not. After a start the check asks again, and the five minutes begin anew. The cost is a few minutes more.

**Simplest route.** One question at the single place that skipped such a letter for good. To mark the letter when its held text is dropped would need the holder of the texts to know letters, and would miss a text that was cut or joined.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli for the question itself. Whether a letter was read is found out as before, in the way each program allows; where it cannot be found out, nothing is sent again.
