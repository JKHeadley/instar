# Side-Effects Review — Group: practice records second answers it would hold back, and that check gets its own switch

**Version / slug:** `group-second-answers-after-a-move-recorded-and-one-check-of-its-own`

**Change class:** capability — ladder: entry: monitoring.standDown

1. **Harm, one per member:** (1) The check for a session left behind on another machine ended at once in practice mode. It read nothing and wrote nothing, so the time of practice gave no figures for the decision about real use. (2) The check could only be switched on together with a larger function that also blocks the tools of a session and closes it. In real use a held reply left a row only the first time and then every 25th time.
2. **Smallest change:** (1) The readings that real use has are shared with practice mode. One row in the log that exists says whether the reply would have been held back, and why not. LIVE: on with the installation; nothing is held back. (2) One setting, `monitoring.standDown.holdLeftoverReplies`, read at each reply. Each held reply leaves one row. LIVE: delivered off, on purpose; no update writes a value.
3. **Left out:** (1) Real use, the letter to the other machine, server notices, and replies without a session credential. (2) The older stand-down with its settings and rows, and who may switch the check on.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Practice mode writes down which second answers it would have held back | group-second-answers-after-a-move-recorded-and-one-check-of-its-own.md | upgrades/side-effects/second-answers-after-a-move-recorded-and-one-check-of-its-own.eli16.md |
| The check that holds back a second answer has its own switch and is delivered off | group-second-answers-after-a-move-recorded-and-one-check-of-its-own.md | upgrades/side-effects/second-answers-after-a-move-recorded-and-one-check-of-its-own.eli16.md |

Both change the same check, the second built on the first and tested with it (`docs/specs/duplicate-session-standdown.eli16.md`, `docs/specs/duplicate-session-standdown.md`, `src/commands/server.ts`, `src/core/StandDownRegistry.ts`, `src/server/routes.ts`, `tests/integration/standdown-leftover-reply.test.ts`). The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets practice mode write down which second answers of a left-behind session it would have held back, and one gives this check a switch of its own that is delivered off, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the record a revert does. The switch to false ends it at once.

## Side-effects questions

1. **Over-block:** None, because practice mode holds nothing back. With the switch on, an answer that says more than the first one is held back; its text goes to the session that answered.
2. **Under-block:** A reply is not recorded when nobody can read who owns the conversation. When something is not known, a second answer goes out.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody gets a new right; the row is a record and nothing acts on it. The check can hold a reply back on more agents than before, but only where an owner or a reviewed decision writes the switch. See docs/signal-vs-authority.md.
5. **Interactions:** Both change the same check, the second built on the first and tested with it (`docs/specs/duplicate-session-standdown.eli16.md`, `docs/specs/duplicate-session-standdown.md`, `src/commands/server.ts`, `src/core/StandDownRegistry.ts`, `src/server/routes.ts`, `tests/integration/standdown-leftover-reply.test.ts`). The rows of the older stand-down stay as they are; the new kind of row stands beside them. Where the setting is not written, the check follows the older settings as before.
6. **External surfaces:** One more kind of row in the log of the stand-down, with numbers and fixed words only; One setting and one kind of row in the log of the stand-down.
7. **Multi-machine posture:** The machine that sends the reply reads its own record of who owns the conversation and asks the others only when it does not pass on all answers itself. Each machine reads its own setting. A machine without it behaves as today, so a difference can lead to a second answer and never to a lost one.
8. **Rollback cost:** revert the commit, or one member's files. Practice mode writes nothing for such replies again. Rows that exist harm nothing. Set the switch to false and the next reply goes out, or revert; nothing stored has to be undone.

## Framework generality

The server makes the reading, the same for every engine whose reply carries the credential of its session. The switch does not depend on the engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The record in practice mode, on 28 December 2026: without the change exactly the eight planned cases of one test file fail. With it that file and the list of the change pass.
- The switch, on top of the record, on 28 December 2026: without the change exactly the 21 planned cases of one test file fail. With it that file and the list of the change pass.

## 6b. Operator-surface quality

No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop; at most one reading for each such reply, ended after three seconds for the messages. No loop and no repeat; a reply of a left-behind session waits up to 15 seconds for the proof, only with the switch on.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Practice mode ended before it had looked at anything. The check hung on the larger function.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the record in practice mode; one run for the switch), every run completed; every point is answered in the member's record: One completed run for the record in practice mode, three points, all answered in the record of the change, One completed run for the switch, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Practice mode records what it would have held back

- **Harm:** on 28 December 2026 (UTC), in release 1.3.2887, the check for a session left behind on another machine ended at once in practice mode. It read nothing and wrote nothing. So the time of practice gave the owner no figures, and the decision about real use would have rested on nothing.
- **Smallest change:** the readings exist already and are now shared by practice and real use, and the row goes into the log that the stand-down has. No setting, no route, no file and no stored state is new.
- **Left out on purpose:** what happens when the owner has switched practice off, the letter to the other machine, the log rows of the older stand-down, server notices, and replies without a session credential.

### Summary of the change

leftBehindOwner holds the question that practice and real use share. noteLeftoverInPractice asks it beside the reply, then asks whether the owner has answered, and writes one row when the reply went out. Real use takes the same reading and goes on as before.

### Decision-point inventory

One, by fixed rules: did the owner of the conversation answer the last message. No text is interpreted beyond the existing test for a mere receipt.

### 1. Over-block

None. The change holds nothing back and refuses nothing.

### 2. Under-block

A row can be missing when the ownership record cannot be read or when the server stops within the seconds after the reply. A missing row holds nothing back.

### 3. Level-of-abstraction fit

Simplest sound route: the reply route, beside the check for real use, because both must read the same facts.

### Framework generality

The server makes the reading. It is the same for sessions on claude-code, codex-cli, gemini-cli and any other framework, when the reply carries the credential of its session.

### 4. Signal and authority

None. The row is a record; nothing acts on it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The row runs only when real use is off, so one reply never meets both. An agent without the development mark gets the row but not the stand-down: no session is registered and no tool call is held.

### 6. External surfaces

One more kind of row, leftover-practice, in the log of the stand-down. No route, setting or page is new.

### 7. Multi-machine posture

The machine that sends the reply reads its own record of who owns the conversation. Only when it does not pass on all answers itself does it ask the other machines, by the read that real use has.

### 8. Rollback cost

Revert the commit. Practice mode writes nothing for such replies again; rows that exist stay in the log and harm nothing.

### Conclusion

Practice mode now gives the figures it was made for, and no reply is slower, held back or handed over because of it. A reply does not wait for the reading. A session that was not left behind costs no request. No model is asked.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One reading and one row per reply. The log has its size limit already.

### Evidence pointers

tests/integration/standdown-leftover-reply.test.ts. A reply does not wait for the reading. A session that was not left behind costs no request. No model is asked.

### Seen before

- **Searched:** who calls the check, where practice mode ends it, which log the stand-down writes, and what is switched on for an agent without the development mark.
- **Found:** one caller, the reply route. Practice mode returned before the ownership of the conversation was read.
- **Not a repeat:** the older stand-down writes rows for sessions it has registered. A session that was just left behind is not registered yet, and for that one nothing was written.
- **Honest limit:** the row does not say whether the text would have reached the other session, because trying that is the delivery itself.

### Constitution check

One completed run on 28 December 2026 at 02:37 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **Practice lets a reply go out although another machine owns the conversation (Ownership-Gated Side Effects)?** Yes, as before this change. Practice is the step before real use, and the approved design leaves the change to real use to the operator. This change gives the figures for that decision and holds nothing back itself.
- **Some replies are missing in the figures (Observability)?** True, and named in the record. When it cannot be read who owns the conversation, it is not known that the session was left behind, so a row would claim more than was seen. The rows are therefore a lower limit and never a full count. A reading that fails after that point is visible: its row says not-known.
- **No upper limit for readings at the same moment (Bounded Blast Radius)?** Each reply starts at most one reading, only for a session that was left behind, and the reading of the messages ends after three seconds. It is the same reading that real use makes for each such reply. A limit would drop rows in exactly the busy minutes that matter for the figures.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code in full on 28 December 2026.

**Verdict:** PASS on the code

1. Real use decides as before. An owner machine without a known name was a "no" already; now the question about the messages is saved in that case.
2. Without the registry and the message router the way out of the check is the same as before.
3. The paper has to say that "yes" does not include the arrival of the text at the other session. It does.
4. The record is one bounded file with numbers and fixed words, and nothing waits for it.

Tier 1. Runtime file: src/server/routes.ts, src/core/StandDownRegistry.ts, src/commands/server.ts, src/server/AgentServer.ts, docs/specs/duplicate-session-standdown.md, docs/specs/duplicate-session-standdown.eli16.md. Test file: tests/integration/standdown-leftover-reply.test.ts.

- **Harm removed.** On 28 December 2026 (UTC), in release 1.3.2887, the check for a session left behind on another machine ended at once in practice mode. It read nothing and wrote nothing. So the time of practice gave the owner no figures, and the decision about real use would have rested on nothing.
- **Smallest change.** The readings exist already and are now shared by practice and real use, and the row goes into the log that the stand-down has. No setting, no route, no file and no stored state is new.
- **Left out on purpose.** What happens when the owner has switched practice off, the letter to the other machine, the log rows of the older stand-down, server notices, and replies without a session credential.
- **Over-block and under-block.** Over-block: none, because nothing is held back in practice. Under-block: a reply is not recorded when it cannot be read who owns the conversation, because then it is not known that the session was left behind.
- **Failure.** If the reading fails or takes too long, the row says not-known and the reply is out already. If the log cannot be written, only the row is missing.
- **Does the server wait?** The reply waits for nothing. The reading beside it ends after 3 seconds for the messages and is not repeated.
- **Layer and authority.** None. The row is a record; nothing acts on it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that sends the reply reads its own record of who owns the conversation. Only when it does not pass on all answers itself does it ask the other machines, by the read that real use has.
- **External surfaces.** One more kind of row, leftover-practice, in the log of the stand-down. No route, setting or page is new.
- **Rollback.** Revert the commit. Practice mode writes nothing for such replies again; rows that exist stay in the log and harm nothing.
- LIVE: on with the installation.

### Seen before

- **Searched:** who calls the check, where practice mode ends it, which log the stand-down writes, and what is switched on for an agent without the development mark.
- **Found:** one caller, the reply route. Practice mode returned before the ownership of the conversation was read.
- **Not a repeat:** the older stand-down writes rows for sessions it has registered. A session that was just left behind is not registered yet, and for that one nothing was written.
- **Honest limit:** the row does not say whether the text would have reached the other session, because trying that is the delivery itself.

### Constitution check

One completed run on 28 December 2026 at 02:37 Pacific, 113 standards, three possible points, all answered. No repair followed.

- **Practice lets a reply go out although another machine owns the conversation (Ownership-Gated Side Effects)?** Yes, as before this change. Practice is the step before real use, and the approved design leaves the change to real use to the operator. This change gives the figures for that decision and holds nothing back itself.
- **Some replies are missing in the figures (Observability)?** True, and named in the record. When it cannot be read who owns the conversation, it is not known that the session was left behind, so a row would claim more than was seen. The rows are therefore a lower limit and never a full count. A reading that fails after that point is visible: its row says not-known.
- **No upper limit for readings at the same moment (Bounded Blast Radius)?** Each reply starts at most one reading, only for a session that was left behind, and the reading of the messages ends after three seconds. It is the same reading that real use makes for each such reply. A limit would drop rows in exactly the busy minutes that matter for the figures.

### Framework generality

The server makes the reading. It is the same for sessions on claude-code, codex-cli, gemini-cli and any other framework, when the reply carries the credential of its session.

## Member: The check for second answers has its own switch

- **Harm:** on 28 December 2026 (UTC), in release 1.3.2887, the check that stops a second answer from a session left behind on another machine could only be switched on together with the whole stand-down, which also blocks the tools of a session and closes it. An agent without the development mark could not use it at all. And in real use a held reply left a log row only the first time and then every 25th time.
- **Smallest change:** one setting that is read where the check reads its other settings. The check no longer asks the registry of the older stand-down, so a method and a dependency are removed. No route, no file and no stored state is new.
- **Left out on purpose:** the older stand-down, its settings and its rows; who may switch the check on; and every agent where nothing is written, because the check then follows the older settings as before.

### Summary of the change

readStandDownConfig gives the check one of three modes: hold, practice or off. leftoverReplyRefusal reads the mode at each reply and uses the shared question for the owner, without the registry. A held reply writes one row that is never merged with others. The method leftoverOwnerOf is removed.

### Decision-point inventory

The same as before: did the owner of the conversation answer, and did the text arrive. Fixed rules.

### 1. Over-block

Only with the switch on: a second answer that says more than the first one is held back. The other session has its text and can pass on what was missing.

### 2. Under-block

When the owner, its session, its answer or the arrival of the text cannot be proven, the second answer goes out.

### 3. Level-of-abstraction fit

Simplest sound route: the reply route, where the check stands already, and the reader of the stand-down settings.

### Framework generality

The server makes the reading. It is the same for sessions on claude-code, codex-cli, gemini-cli and any other framework, when the reply carries the credential of its session.

### 4. Signal and authority

The check can hold a reply back on more agents than before, but only where an owner or a reviewed decision writes the switch. It is delivered off. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An entry of the older stand-down that really muzzles refuses first. The new switch also works where the owner has written enabled: false for the stand-down, because it counts by itself. An owner may not expect that; the design page says it, and nobody but a person who decides it writes the switch. An entry that only practices no longer ends this check. With the older one in practice and this switch on, only this check holds something back.

### 6. External surfaces

One setting, monitoring.standDown.holdLeftoverReplies, and one kind of row, leftover-held, in the log of the stand-down.

### 7. Multi-machine posture

Each machine reads its own setting. The machine that sends the reply decides, and the text goes to the machine that owns the conversation.

### 8. Rollback cost

Set the switch to false: the next reply goes out. Or revert the commit; nothing stored has to be undone.

### Conclusion

One narrow check can be used alone, is off until it is wanted, and lets a reply out whenever something is not known. No request more than before. The setting is read from the settings file at each reply. No model is asked.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One question, one message and one row per held reply. Nothing is repeated and nothing stays open.

### Evidence pointers

tests/integration/standdown-leftover-reply.test.ts, tests/e2e/standdown-lifecycle.test.ts. No request more than before. The setting is read from the settings file at each reply. No model is asked.

### Seen before

- **Searched:** where the check reads its settings, what needs the registry, which rows a held reply leaves, and who else reads those settings.
- **Found:** one place decides. The registry is missing on agents without the development mark. An entry of the older stand-down in practice ended the check early.
- **Not a repeat:** the older settings switch a larger thing. The new one covers this check only.
- **Honest limit:** whether the other session passes on what was missing is its own work. The server proves only that the text was typed in there.

### Constitution check

One completed run on 28 December 2026 at 03:29 Pacific, 113 standards, four possible points, all answered. No repair followed.

- **A left-behind session still answers by itself when something cannot be proven (Ownership-Gated Side Effects)?** Yes, as before this change, and the approved design asks for it. When the server cannot show that the other session has answered and has the text, holding the reply back could leave the person with no answer at all. A second answer is the smaller harm. With the switch on, fewer such replies go out than today, never more.
- **A useful addition can be held back after one answer (Judgment Within Floors)?** It is held back in the conversation, not thrown away. The text is typed in at the session that answered, with one line that says to use what is still missing. That session has the whole conversation and judges what the person still needs. The server only proves two facts and does not judge the content.
- **Each machine reads its own switch (Always a Multi-Machine Entity)?** True, and a limit to know. It is so for every setting of the stand-down, and this change keeps the same way of reading. An agent on several machines is only covered fully when the switch is written on each. A machine where it is missing behaves as today, so a difference between machines can lead to a second answer, never to a lost one.
- **Off until somebody switches it on, without a way forward (Maturation Path)?** The way is the one of the stand-down entry in the approved design: practice, a record of what would have been held back, a trial on a test agent, then one decision of the operator on that evidence. The record is on for every agent with the change beside this one. No update changes the switch by itself.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code in full on 28 December 2026.

**Verdict:** PASS on the code

1. An entry of the older stand-down that really muzzles still refuses first, in the route, before this check is asked.
2. With the switch not written, the check has the same three states as before. Settings that cannot be read count as off, and an exception lets the reply out.
3. Each held reply leaves a row of its own that the log does not merge with others. It holds numbers and ids only.
4. The paper has to say in words that the switch also works where the owner has written that the stand-down is off, because an owner would not expect it. It does.

Tier 1. Runtime file: src/server/routes.ts, src/core/StandDownRegistry.ts, src/core/types.ts, src/commands/server.ts, docs/specs/duplicate-session-standdown.md, docs/specs/duplicate-session-standdown.eli16.md. Test file: tests/integration/standdown-leftover-reply.test.ts, tests/e2e/standdown-lifecycle.test.ts.

- **Harm removed.** On 28 December 2026 (UTC), in release 1.3.2887, the check that stops a second answer from a session left behind on another machine could only be switched on together with the whole stand-down, which also blocks the tools of a session and closes it. An agent without the development mark could not use it at all. And in real use a held reply left a log row only the first time and then every 25th time.
- **Smallest change.** One setting that is read where the check reads its other settings. The check no longer asks the registry of the older stand-down, so a method and a dependency are removed. No route, no file and no stored state is new.
- **Left out on purpose.** The older stand-down, its settings and its rows; who may switch the check on; and every agent where nothing is written, because the check then follows the older settings as before.
- **Over-block and under-block.** Over-block: with the switch on, an answer that says more than the first one is held back; its text is with the session that answered. Under-block: when something is not known, a second answer goes out.
- **Failure.** Every error and every delay beyond 15 seconds lets the reply out. Settings that cannot be read count as off.
- **Does the server wait?** With the switch on, a reply of a left-behind session waits up to 15 seconds for the proof, as real use did before. All other replies wait for nothing.
- **Layer and authority.** The check can hold a reply back on more agents than before, but only where an owner or a reviewed decision writes the switch. It is delivered off. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own setting. The machine that sends the reply decides, and the text goes to the machine that owns the conversation.
- **External surfaces.** One setting, monitoring.standDown.holdLeftoverReplies, and one kind of row, leftover-held, in the log of the stand-down.
- **Rollback.** Set the switch to false: the next reply goes out. Or revert the commit; nothing stored has to be undone.
- LIVE: delivered off, on purpose: the approved design leaves the step from practice to holding back to the operator. The practice record is on with the installation.

### Seen before

- **Searched:** where the check reads its settings, what needs the registry, which rows a held reply leaves, and who else reads those settings.
- **Found:** one place decides. The registry is missing on agents without the development mark. An entry of the older stand-down in practice ended the check early.
- **Not a repeat:** the older settings switch a larger thing. The new one covers this check only.
- **Honest limit:** whether the other session passes on what was missing is its own work. The server proves only that the text was typed in there.

### Constitution check

One completed run on 28 December 2026 at 03:29 Pacific, 113 standards, four possible points, all answered. No repair followed.

- **A left-behind session still answers by itself when something cannot be proven (Ownership-Gated Side Effects)?** Yes, as before this change, and the approved design asks for it. When the server cannot show that the other session has answered and has the text, holding the reply back could leave the person with no answer at all. A second answer is the smaller harm. With the switch on, fewer such replies go out than today, never more.
- **A useful addition can be held back after one answer (Judgment Within Floors)?** It is held back in the conversation, not thrown away. The text is typed in at the session that answered, with one line that says to use what is still missing. That session has the whole conversation and judges what the person still needs. The server only proves two facts and does not judge the content.
- **Each machine reads its own switch (Always a Multi-Machine Entity)?** True, and a limit to know. It is so for every setting of the stand-down, and this change keeps the same way of reading. An agent on several machines is only covered fully when the switch is written on each. A machine where it is missing behaves as today, so a difference between machines can lead to a second answer, never to a lost one.
- **Off until somebody switches it on, without a way forward (Maturation Path)?** The way is the one of the stand-down entry in the approved design: practice, a record of what would have been held back, a trial on a test agent, then one decision of the operator on that evidence. The record is on for every agent with the change beside this one. No update changes the switch by itself.

### Framework generality

The server makes the reading. It is the same for sessions on claude-code, codex-cli, gemini-cli and any other framework, when the reply carries the credential of its session.
