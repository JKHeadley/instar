- **Harm:** a session that hits its usage limit in the middle of its work stops and waits. When the limit is over, nobody tells it. It stands still until somebody writes to it. Seen: one session stood still for hours after its limit had ended.
- **Smallest change:** the server looks once a minute anyway whether a limit is over. It now also looks at the running sessions, and types one line into those that this limit stopped. Whether a session stands still is read from its own log, so no new store and no setting is needed.
- **Left out on purpose:** Only Antigravity sessions that belong to a conversation are reached. A scheduled job has no such log on record and is not reached. Codex does nothing by itself after a limit either; a trial showed that, and it gets its own small change. A person gets no message about it.

# Side-Effects Review — Group: a session stopped by its usage limit goes on when the limit is over

**Version / slug:** `group-limit-wake`

**Change class:** correction — corrects: observed: a running Antigravity session was stopped by its usage limit in the middle of its work and stood still for hours after the limit was over — surface: work that a usage limit stopped goes on by itself when the limit is over

## Composition

The single member is upgrades/side-effects/limit-wake.md, with its plain record upgrades/side-effects/limit-wake.eli16.md and its release fragment upgrades/next/limit-wake.md.

## Summary of the change

A running Antigravity session that its usage limit stopped stood still until somebody wrote to it. It now gets one typed line when the limit is over. An old limit read again after a restart no longer blocks anew. Tier 1.

## Decision-point inventory

- wake a stopped session — invariant; basis: enumerable-domain; evidence: four facts are read, and all must hold: the limit is over, the last limit in the log is newer than the last turn, the owner has not paused the conversation, no menu is open.
- pause between two lines — invariant; basis: external-constraint; evidence: the provider can still refuse while a reading says there is room, so the pause starts at ten minutes and doubles. It ends at five hours, the length the program already assumes for a limit that names no end.

## A limit in the middle of the work

A session is halfway through a long task when its usage limit is reached. The limit ends in the night. The session gets the line "The usage limit is over, please go on." and goes on. It gets that line once for this limit.

## 1. Over-block

A session that is paused by its owner, has an open menu, or has worked since its limit gets nothing. If the pause cannot be read, it gets nothing either, and is looked at again a minute later.

## 2. Under-block

If the log of a session cannot be read, it is not woken, and the server log says so. After a restart of the server the length of the pause between two lines is forgotten, so one line can come earlier than planned. A session that had finished its task and met the limit with a last small request gets the line too; that costs one short turn.

## 3. Level-of-abstraction fit

In the place that already acts when a limit is over. It uses the same reading of the limit, the same way to type a line for a session, and the same question whether the owner has paused the conversation.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

After a restart the server reads the whole log again. An old line that says "resets in 44 minutes" used to block the account anew, counted from the restart. The end is now counted from the time in that line, so an old limit no longer comes back.

## 6. External surfaces

One line typed into a session of our own. It states a fact and asks to go on; it gives no new task and no permission, and the server notes it as its own line and not as the line of a person. Nothing goes to a person or to another agent.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; one line is typed into a session

## 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. A running session and its log live on one computer, and the server of that computer wakes it.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-31, on the whole text without the numbers of the test runs: 8 findings. Four made the text more exact, none changed a line of the program.

- Framework-Agnostic, Codex stands still after a limit too: true. The two programs write different logs, so Codex gets its own small change behind this one. The text now says so.
- Verify the State, a finished session can look like a stopped one: true in one rare case. It then gets one line and answers with one short turn. The text now names it.
- Session Input Is a Principal, who speaks in the typed line: the line states a fact and asks to go on. It gives no task and no permission, and the server notes it as its own. The text now says so.
- Judgment Within Floors, where the five hours come from: the reason in the text was wrong, because longer limits exist. Five hours is what the program already assumes when a limit names no end. Corrected.
- Ownership-Gated Side Effects, a conversation that has moved to another computer: only a session that still runs on this computer can get the line. After a move the old one is closed, and until then its tools are refused.
- No Unbounded Loops, no last try: chosen on purpose. After a day of refusals the work still waits. The pause grows to five hours, and a session that is ended or paused gets nothing.
- Simplest Robust Route, not yet seen live: the limits say exactly what was seen and what was not.
- No Deferrals, the look at the first real case: it is recorded as an open promise with an owner, and it is no missing part of the change.

## Conclusion

A usage limit is a pause and no longer the end of the work.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds one repetition with a brake. A session gets one line for each limit in its log, and only when the reading says that the limit is over. If the provider refuses again at once, ten minutes pass before the next line, and the pause doubles up to five hours. It has no last try, because the work is still waiting; once the pause has grown to five hours, that is about five lines a day. A session that is ended or paused gets nothing more.

## Evidence pointers

tests/integration/agy-wall-wakes-stopped-session.test.ts.

## Seen before

- **Searched:** what happens today when a limit is over, and earlier changes to usage limits of Claude, Codex and Antigravity.
- **Found:** a message that was held back during a limit is delivered afterwards already. A session that was running when the limit came was left out.
- **Reused:** the same look once a minute and the same reading of the limit. New is only the question whether a running session stands still.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code on 2026-12-30 by a session that did not write it. On the newer release only an outdated comment was taken out; every other line of the change is the same.
