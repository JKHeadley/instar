# Side-Effects Review — The question before a letter is typed no longer stops the server

**Version / slug:** `group-the-question-before-a-letter-is-typed-no-longer-stops-the-server`

**Change class:** correction — corrects: observed: on 28 December 2026 the server stood still for about ten milliseconds each time it asked tmux which program runs in a session, before every letter it typed there — surface: letters to a session, and every page that waited behind them

## Three questions

1. **Harm removed, and how often:** before a letter is typed into a session, the server asks tmux which program runs there, and does nothing else until the answer is in. Measured on 28 December 2026: 10.5 milliseconds for one such call. Every page and every message waits behind it, and in busy minutes these waits add up.
2. **Smallest change:** the same question is asked with the call that lets the server go on working. Letters to one session are delivered one after the other, so none overtakes another while the answer is awaited.
3. **Left out on purpose:** typing the text and pressing Enter still hold the server, as before: between the last look at the screen and the typing nothing may slip in. The other questions to tmux in the server are not touched.

## What is known and what is inferred

- Known: a letter that names no fixed session is not checked again for a session that was replaced in the meantime. That was so before. The gap in which it can happen grows from almost nothing to the time tmux takes for its answer, a few milliseconds as a rule and a second at most. For these letters the look whether the first message of a session is still under way also lies before that gap.
- Known: when the server ends during the question, the letter is already marked as begun. Its sender then hears "outcome unknown", although nothing was typed.
- Known: an answer that took longer than a second counts as too old. The question is then asked once more in the old way, which holds the server for that moment.

## What changes

- `src/messaging/messageDeliveryTmuxOps.ts`: the question goes out without holding the server; an answer older than a second is asked for again directly.
- `src/messaging/MessageDelivery.ts`: it waits for the answer, and delivers letters to one session in their order.
- `tests/unit/message-delivery-tmux-ops-wiring.test.ts`: the new cases, next to those for the same file.

## 1. Over-block

A letter waits until the one before it for the same session is through. That is the order in which they were typed before; letters to other sessions do not wait.

## 2. Under-block

An answer that comes late or not at all is read as "unknown", and then nothing is typed, as today.

## 3. Level-of-abstraction fit

In the one place that asks tmux before a delivery. The checks that follow the answer stay where they are, in the same order and in the same uninterrupted step as the typing: is it still the same session, does a menu stand open.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None. The name of the running program decides, as before.

## 5. Interactions

The look for an open menu and the check for a replaced session run after the answer and directly before the first key, so a menu that opens while the answer is awaited still stops the letter. A question that hangs is ended after five seconds, as before.

## 6. External surfaces

None.

## Framework generality

The question goes to tmux and asks only which program runs in the session. It is the same for Claude Code, Codex and every other engine, and what follows from the name is unchanged: each engine is recognised as before.

## 6b. Operator-surface quality

Nothing to do and nothing to set.

## 6c. Delight the user

Pages answer without waiting for letters between sessions.

## Self-action
no new action. A letter is typed once, under the same conditions as before.

## Simplest robust route
simplestRobustRoute: Required outcome: asking tmux before a letter does not hold the server. Failure prevented: a letter typed into an open menu or into the wrong session because something changed during the question. Guard: a case opens a menu while the answer is awaited, and nothing is typed; another sends two letters to one session, and they arrive in their order.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine asks its own tmux about its own sessions. Reason: machine-local, since a session lives on one machine.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every call to tmux on the way of a letter into a session, the server's own way of asking without waiting, and the changes of the last days to the same two files
- **Found:** the question for the running program, the typing and the Enter key; the session list already asks without holding the server
- **Differs:** the recent changes made sure that nothing is typed into a menu; none changed how the question is asked

## Constitution check

The constitution check has run once, on 28 December 2026 at 17:42: 113 rules, seven remarks. None changed the code.
- One second as the oldest answer that counts: a session can change at any moment, so no age is proof. That is why the checks for the same session and for an open menu stand after the answer, directly before the first key. The second only keeps a very late answer from being used where no fixed session is named.
- Five seconds until the question is ended: the bound of the old call, not touched.
- A letter without a fixed session: named under what is known. It was not checked for a replaced session before either.
- Many questions at once: at most one for each session, since letters to one session wait for each other. Before, each question held the whole server.
- Proof with the real program: a private tmux was asked both ways by hand, and the server's own record of blocking calls is compared over the same hours before and after the installation.
- Asking directly after a late answer: a second waiting question could come late as well, and nobody would know how often. The direct question ends that, and it is rare.
- Roles: nothing about who may read or write a message is touched.

## Second-pass review

**Reviewer:** No Security Stalls (non-author) read the whole difference on 28 December 2026 before the seal. CODE PASS. It asked for three limits to be named plainly in this paper; they stand under what is known.
