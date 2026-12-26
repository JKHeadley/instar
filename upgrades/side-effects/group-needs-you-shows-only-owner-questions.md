- **Harm:** the list "Needs you" is meant for what only the owner can do. On an ordinary agent it also held things the agent settles itself, so the few real questions stood among many rows that needed nobody. The filter for this existed, but it worked only where somebody had written a setting for it.
- **Smallest change:** the filter counts as on when nothing is set. One line decides that. And because an ordinary agent does not repair a sign-in by itself, a sign-in is left out only where that machine really does.
- **Left out on purpose:** what the filter lets through apart from sign-ins, the old list format for older apps, the rows about copies of repositories, which stay out because an agent can make the copy itself, and a sign-in that was lost without a record of it, which is work of its own.

# Side-Effects Review — Group: "Needs you" shows only real questions to the owner, on every agent

**Version / slug:** `group-needs-you-shows-only-owner-questions`

**Change class:** correction — corrects: observed: found by a check of older owner requests, 26 December 2026: the list "Needs you" was limited to real questions only on agents that had switched it on, and every other agent still listed work that an agent does itself — surface: the list "Needs you" in the console and in the app

## Summary of the change

needsYou.ownerAdmission.enabled counts as on when it is missing; only an explicit false turns it off. The console hides a sign-in only when the repair on its machine is set to unattended. The entry in the feature list says that it is on for everybody. Tier 1.

## Composition

The single member is upgrades/side-effects/needs-you-shows-only-owner-questions.md, with its plain record upgrades/side-effects/needs-you-shows-only-owner-questions.eli16.md and its release fragment upgrades/next/needs-you-shows-only-owner-questions.md.

## Decision-point inventory

Two: whether the filter applies, and whether a sign-in is the agent's work. The second is now read from the setting of the machine, not assumed.

## 1. Over-block

A row that a source does not mark as the owner's stays out. The cases compare the filtered with the full list and find every real question in both.

## 2. Under-block

A machine that repairs by itself and stops at a step only a person can do tells them in Telegram only. Without Telegram nobody is told. That was so before and is not changed here.

## 3. Level-of-abstraction fit

Simplest sound route: the one line in the route that decides whether the list is filtered, and the one source in the console that turns sign-ins into rows.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the list is the same for each.

## 4. Signal and authority

The list shows and grants nothing. Every approval in it is checked where it was before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The app and the console read the same list. An agent that had switched the filter on sees no difference except for sign-ins on machines that do not repair them.

## 6. External surfaces

The list "Needs you" gets shorter on agents that never set anything. No new route, field or button.

## 6b. Operator-surface quality

The list holds only what the owner has to do. What was left out is counted in one sentence below it. A sign-in stays unless its machine repairs it by itself. No raw values or ids are added. At 390 pixels nothing runs off the side.

## 6c. Delight the user

Whoever opens the list sees two real questions instead of four rows of which two need nobody.

1. Clear visual hierarchy: the number at the top, one line per question, the sentence on what was left out at the end.
2. One obvious next action: Open details, next to each question.
3. Calm spacing and type: the same card as before with fewer rows, and no group headings where there are only two.
4. No internal ids or raw formatting: plain sentences.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show both versions with made-up data in Chrome on 26 December 2026. The sign-in row comes from the code of each version; the two rows on repositories and the approval are written by hand in the form the server gives them. They do not show a live dashboard or a physical phone.

The opened list on an agent that has set nothing. Phone

- Before: upgrades/side-effects/shots/needs-you-shows-only-owner-questions/before-ordinary-agent-390.png

![Before: The opened list on an agent that has set nothing. Phone](shots/needs-you-shows-only-owner-questions/before-ordinary-agent-390.png)

- After: upgrades/side-effects/shots/needs-you-shows-only-owner-questions/after-ordinary-agent-390.png

![After: The opened list on an agent that has set nothing. Phone](shots/needs-you-shows-only-owner-questions/after-ordinary-agent-390.png)

The opened list on an agent that has set nothing. Computer

- Before: upgrades/side-effects/shots/needs-you-shows-only-owner-questions/before-ordinary-agent-1280.png

![Before: The opened list on an agent that has set nothing. Computer](shots/needs-you-shows-only-owner-questions/before-ordinary-agent-1280.png)

- After: upgrades/side-effects/shots/needs-you-shows-only-owner-questions/after-ordinary-agent-1280.png

![After: The opened list on an agent that has set nothing. Computer](shots/needs-you-shows-only-owner-questions/after-ordinary-agent-1280.png)

## 7. Multi-machine posture

Each machine reports its own setting for the repair of sign-ins, and the row follows the machine it belongs to. When that setting cannot be read at the moment, a sign-in waiting there may show for the owner until it is read again. A machine with an older version keeps its fuller list until it is updated.

## 8. Rollback cost

Set needsYou.ownerAdmission.enabled to false and restart the server, or revert the commit. Nothing is stored.

## Conclusion

The list leaves out what the agent does itself. The cases show that real questions stay; the replay on a real list held none at that moment, so it cannot show that. A read-only replay on one agent's real list on 26 December 2026: no row left out without a reason. That list held no question to the owner at that moment, so the cases in the tests are the proof that real ones stay. How many rows an ordinary agent loses was not counted.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. The list is read when somebody opens it, as before.

## Evidence pointers

tests/unit/needs-adapter-c.test.ts, tests/unit/needs-owner-source-adapters.test.ts, tests/unit/needs-read.test.ts, tests/e2e/needs-read-alive.test.ts, tests/e2e/app-approval-disclosure-alive.test.ts. A read-only replay on one agent's real list on 26 December 2026: no row left out without a reason. That list held no question to the owner at that moment, so the cases in the tests are the proof that real ones stay. How many rows an ordinary agent loses was not counted.

## Seen before

- **Searched:** every place that reads the setting, every source of the list, the console's own rules for its rows, the tests, what has landed on these files, and open changes.
- **Found:** the setting was never written into anybody's settings, so no update step is needed. The console marked every sign-in as work of the agent, whatever the machine was set to do. With the filter on for everybody, a sign-in would have vanished on every machine that does not repair it, and nobody would have done it.
- **Differs:** #3887 took every sign-in out of the list. This change takes that back for machines that do not repair sign-ins by themselves, and two of its cases now name a machine that does.

## Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Is the setting for repair taken as proof that nobody is needed?** It is taken as the answer to who repairs. A repair that stops at a step only a person can do sends its own notice. The record says so under what is not covered.
- **Is that notice only in Telegram?** Yes, and without Telegram nobody is told. That was so before this change, and the record says it openly. This change makes it no wider: with the repair off, watching only, asking first or not reported, the sign-in now stays in the list.
- **Can a copy of a repository need the owner?** Yes, if the agent has no access. The record now says that such a row is left out too, as it was with the filter before, and that the agent has to ask for the access with a question of its own.
- **Does the conclusion promise too much?** It did, and it was changed. The cases show that real questions stay in the list. The replay on a real list held none at that moment, and the record says that it cannot show it.

## Second-pass review

**Reviewer:** No Security Stalls, which did not build the change and read the code and the four pages of the specifications. Ladder Operations read the code as well, because the routes file is in it.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only the routes file reads the setting. A missing value is on, an explicit false is off.
2. A sign-in is left out only where the setting of its own machine says that it repairs by itself. The new cases cover every other setting.
3. The two older cases that now name a machine which repairs by itself still prove what they were written for.
4. The test helper that now writes an explicit false keeps its cases on the full list, as they were meant.
5. When the setting of a machine cannot be read, its sign-in may show for the owner until it is read again. That is the safe side.
6. The replay on one agent's real list shows that nothing is left out without a reason. That list held no question to the owner at that moment, so only the cases show that real ones stay.
7. The pages of the specifications say what the code does: on for every agent, no step in the update, back with an explicit false and a restart.
8. The part "Related work" in owner-needs-card-rules.md was read whole: nothing private in it, and the one source that was searched in part says so.

**Pictures reviewed (No Security Stalls):** before-ordinary-agent-390.png, after-ordinary-agent-390.png, before-ordinary-agent-1280.png and after-ordinary-agent-1280.png. All four were opened by the reviewer. Before: four rows in three groups, two of them work without a second copy, with a red frame. After: two rows, a plan to approve and a sign-in, with a yellow frame, and below them the line "2 items were left out because they are the agent's own work, not requests for you." On the phone the list before was so long that its last row was cut by the inner scroll area; after, everything fits. Nothing overlaps or runs off the side. The names are invented.
