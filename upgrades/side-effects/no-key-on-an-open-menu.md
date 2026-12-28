# The helper for stuck messages presses no key while a menu is open: side effects

**Change class:** correction — corrects: observed: the helper that sends a message left in the input line also pressed Enter on open questions of the program, seen on 28 December in its own log — surface: running sessions and the log of that helper.

Tier 1. Runtime file: src/core/openMenu.ts (new), src/core/StuckInputSentinel.ts, src/core/SessionManager.ts. Test file: tests/unit/StuckInputSentinel-open-menu.test.ts (new) and two cases in tests/unit/session-inject-async-submit.test.ts. Two neighbour tests that only name SessionManager, route-command-framework-resolution and session-manager-stage-b-framework-scope, are green in the run of this change and run again in the joined run.

- **Harm removed.** The first row of an open menu looks like a message that was never sent. The helper pressed Enter on it, and so gave an answer that nobody had given, also to questions about a removal.
- **Smallest change.** The helper looks for an open menu when it finds text, and again right before every key. On a menu, or on a screen that cannot be read, it presses nothing.
- **Left out on purpose.** Two nudges for sessions that stopped answering, and the typing of a new message, get the same look in the next change. A draft that itself holds a drawn line and a quoted menu row stays unsent. All three are recorded as CMT-11934, due on 29 December.
- **Over-block and under-block.** A session can stand at a menu that is not known, for example an offer whose first row is "Not now", where the helper used to press the first row. The part that watches menus writes it to its log. The switch of the model for special work types a command and then stood before such a question, which this helper answered. That switch is off by default; whoever turns it on needs an answer for that question first.
- **Failure.** If the screen cannot be read, no key is pressed and the helper looks again at its next round. That uses up none of its attempts and raises no alarm.
- **Does the server wait?** No new wait. A held key is tried again at the next round, a few seconds later.
- **Layer and authority.** The helper loses authority: it may no longer press a key on a menu, except on two menus known word for word. It blocks nothing else. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine looks at the screens of its own sessions. Nothing is stored or shared.
- **External surfaces.** Running sessions, and the log of the helper, which no longer has rows of a menu.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation; no setting is needed.

## Seen before

- **Searched:** every place that presses Enter in a running session.
- **Found:** the helper and the check after sending a message use the same ladder of keys, so one look in that ladder covers both. Two nudges elsewhere are still blind.
- **Differs:** the part that answers known questions on purpose keeps doing so. It chooses its answer and does not press blindly.
- **Same line of work:** the reader of menus of that part is used here too. It does not see rows without numbers, so a small function adds those.

## Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named five points.

- **The look for a menu decides alone, and it can take a draft for a menu.** Right for one rare draft. The look can only withhold a key; it cannot press one. A wrong no leaves a message unsent for a while, a wrong yes can remove files. The look has to happen in the milliseconds before a key, so no model is asked. The rare draft is part of CMT-11934.
- **Rows are answered by their words.** Right, and changed after the run. Only two menus are answered now. The whole row must match, and so must the title above it or the other row below it. A question about a permission with the same row gets no key, and neither does a row with new words. Both menus only wait or go on.
- **A held key writes no event.** The log of this helper lists faults of sending, and a held key is none. The method itself returns the reason, menu open or screen not readable, so the two are not mixed up there. The part that watches menus already writes an open menu that nobody answers to its own log.
- **Work is left for later without a record.** It is recorded now as CMT-11934, with a date, and named in the paper.
- **The conclusion promised too much.** Right. It now names the two menus and speaks only of menus that are recognised; the short moment between look and key stands under "Under-block".

**Simplest route.** Both callers press through one method, so one look there covers them. The reader of menus existed already and is used as it is. The other way, to switch the helper off, would leave real messages unsent.

## Framework generality

Menus of claude-code and codex-cli are recognised by the same function. For gemini-cli nothing was tried; a menu that marks its row in the same way is recognised, and any other screen is handled as before.
