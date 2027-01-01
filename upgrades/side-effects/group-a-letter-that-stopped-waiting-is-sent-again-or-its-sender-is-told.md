- **Harm:** a session writes to another one, and the letter counts as delivered although nobody ever got it. The work it asked for does not begin, and neither side knows.
- **Smallest change:** one question before the check gives up on such a letter: does the server still hold something for this session? Only then does the letter go on waiting.
- **Left out on purpose:** a letter that is still held waits as long as before and is never doubled. A letter that was typed is judged as before. The way a menu holds a text, the wait of five minutes, the single repeat and the notice to the sender are the same. A message of a person takes another way and is not touched.

# Side-Effects Review — Group: a letter that waited behind a menu is no longer lost when its session is replaced

**Version / slug:** `group-a-letter-that-stopped-waiting-is-sent-again-or-its-sender-is-told`

**Change class:** correction — corrects: observed: on 28 December 2026 a letter between two sessions waited behind an open menu, its session was replaced, and the letter was never typed, while its sender was told nothing — surface: src/messaging/DeliveryRetryManager.ts, the check whether a delivered letter was read.

## Summary of the change

DeliveryRetryManager gets an optional question stillHeld(envelope). checkRead skips a letter accepted but not typed only while the answer is yes, unknown or missing; five minutes after the first no, the letter goes the ordinary way. SessionManager.holdsTextFor answers from the three places that hold texts: behind a menu, in the queue of the session, and in the store of waiting letters for a Codex session. server.ts connects the two.

## Composition

The single member is upgrades/side-effects/a-letter-that-stopped-waiting-is-sent-again-or-its-sender-is-told.md, with its plain record upgrades/side-effects/a-letter-that-stopped-waiting-is-sent-again-or-its-sender-is-told.eli16.md and its release fragment upgrades/next/a-letter-that-stopped-waiting-is-sent-again-or-its-sender-is-told.md.

## Decision-point inventory

None is added. No model decides anything new.

## 1. Over-block

If other texts keep waiting for the same session without a break, a lost letter is noticed only when that queue is empty. If the time of the letter runs out before that, it ends without a notice to its sender, as it does today.

## 2. Under-block

The question is asked for the session, not for the single letter. Where the server cannot tell whether a letter was read, it is not sent again, as before.

## 3. Level-of-abstraction fit

Simplest sound route: the check that already decides whether a letter counts as read. The part that holds the texts only answers a question and keeps no list of letters.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli for the question itself. Whether a letter was read is found out as before, in the way each program allows; where it cannot be found out, nothing is sent again.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Tapping, typing and the menu check are not touched. The repeat uses the existing mark, so a letter is sent again once at most, whichever way it got there. The list of ended waits lives in memory, is cleared at a stop and forgets an entry after ten minutes.

## 6. External surfaces

Letters between sessions. A person sees nothing of it.

## 7. Multi-machine posture

Only letters to sessions of this machine are judged here, as before. For a team nothing changes: nobody reads or receives anything new.

## 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

## Conclusion

A letter whose wait has ended is judged like every other letter; one that still waits is left alone. Without the change exactly four new cases of the 106 in the four test files that need it fail: the letter is not sent again, the question does not exist (two cases), and the server does not ask it. The other new cases pass with and without the change; they hold that nothing is ever typed twice. With the change all 106 pass.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer or loop. The repeat is the existing one: once, then the sender is told, and the letter is at an end.

## Evidence pointers

tests/unit/delivered-means-read.test.ts, tests/unit/messages-wait-for-menus.test.ts, tests/unit/codex-person-before-letters.test.ts, tests/e2e/messages-reach-renamed-sessions-wiring.test.ts. Without the change exactly four new cases of the 106 in the four test files that need it fail: the letter is not sent again, the question does not exist (two cases), and the server does not ask it. The other new cases pass with and without the change; they hold that nothing is ever typed twice. With the change all 106 pass.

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

## Second-pass review

**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me, not the author
**Verdict:** PASS on the code after one change that the reviewer asked for

- The reviewer found a third place where a letter can wait: the store of letters for a Codex session. The first draft did not ask it, so such a letter could have been typed twice after a restart. The change now asks that place too, and one case on the real store holds it, a restart of the server included.
- Asked whether a letter can be typed twice in any other order of events, the reviewer found no way. What remains is the case every typed letter has today: its entry in the conversation comes later than five minutes.
- To ask for the session instead of the single letter is right in the reviewer's view: it errs to the safe side, a letter waits longer and is not typed twice.
- The reviewer read the code and ran nothing. The pass was given on the condition that the new case is green on this head; it is, and the runs stand below as evidence of their own.
