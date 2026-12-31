- **Harm:** on 31 December 2026 the Needs-you list said that a project “is parked after 3 restarts without progress. Unpark it or close it.” The agent may not start this project again by itself. Unparking would have changed nothing, and the owner had nothing to decide.
- **Smallest change:** one value in the server’s answer and one condition in the list. The server names a project that the agent may not start again. The list asks to unpark only the others. No new setting, address or store.
- **Left out on purpose:** the setting that names the projects, the counting of restarts, the project page, and the question whether a project outside that setting should count its restarts at all.

# Side-Effects Review — Group: you are asked to unpark a project only if your agent may start it again

**Version / slug:** `group-unpark-asked-only-where-we-restart`

**Change class:** correction — corrects: observed: on 31 December 2026 the Needs-you list asked the owner to unpark a project that the agent may not start again — surface: the row about a parked project in the Needs-you list

## Summary of the change

`summarizeProjects` in ChiefOfStaffLoop.ts adds `restartAllowed: false` to a project for which the existing function `mayRestart` says no. `chiefOfStaffNeedRows` in needs-model.js leaves out the two rows about unparking for such a project and goes on to its other rows.

## Composition

The single member is upgrades/side-effects/unpark-asked-only-where-we-restart.md, with its plain record upgrades/side-effects/unpark-asked-only-where-we-restart.eli16.md and its release fragment upgrades/next/unpark-asked-only-where-we-restart.md.

## Decision-point inventory

Whether the list asks the owner to unpark a project — invariant; basis: enumerable-domain; evidence: the one input is the answer of the existing function `mayRestart`, yes or no; a missing or other value shows the row.

## 1. Over-block

A project outside the setting that has stopped is no longer named in the list. The owner sees no question about it there. The tracker’s own answer still says that it is parked.

## 2. Under-block

An older server that does not send the value still brings the row.

## 3. Level-of-abstraction fit

Simplest sound route: the server knows the setting and the list writes the row. The condition is where the row is written, and it is the same for the phone and the web page, because the server builds its list with the same function.

## Framework generality

The answer comes from the agent’s own server and its own setting. It is the same whichever program runs a session.

## 4. Signal and authority

None is added and none is taken away. The agent may start exactly the same projects as before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The pause of the owner still comes first and hides every row of that project. The brakes that read “parked” read the same value as before.

## 6. External surfaces

The rows “is parked after … restarts without progress” and “hit its weekly restart limit” in the Needs-you list, and the number at its top.

## 6b. Operator-surface quality

The list holds only questions whose answer changes something. No words, buttons or raw values are added. At 390 pixels nothing runs off the side.

## 6c. Delight the user

Whoever opens the page sees the one question that is really theirs.

1. Clear visual hierarchy: the number at the top counts only what is on the list, one line per question.
2. One obvious next action: Open details, next to each question.
3. Calm spacing and type: the same card as before with one row less.
4. No internal ids or raw formatting: plain sentences, as before.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show both versions with made-up data in Chrome on 31 December 2026. Whether the row about the project appears comes from the code of each version; the other question is invented. They do not show a live dashboard or a physical phone.

The opened list with one stopped project. Phone

- Before: upgrades/side-effects/shots/unpark-asked-only-where-we-restart/before-390.png

![Before: The opened list with one stopped project. Phone](shots/unpark-asked-only-where-we-restart/before-390.png)

- After: upgrades/side-effects/shots/unpark-asked-only-where-we-restart/after-390.png

![After: The opened list with one stopped project. Phone](shots/unpark-asked-only-where-we-restart/after-390.png)

The opened list with one stopped project. Computer

- Before: upgrades/side-effects/shots/unpark-asked-only-where-we-restart/before-1280.png

![Before: The opened list with one stopped project. Computer](shots/unpark-asked-only-where-we-restart/before-1280.png)

- After: upgrades/side-effects/shots/unpark-asked-only-where-we-restart/after-1280.png

![After: The opened list with one stopped project. Computer](shots/unpark-asked-only-where-we-restart/after-1280.png)

## 7. Multi-machine posture

The computer that answers uses its own setting. The setting is the same kind of value the project tracker reads there today. Nothing is copied between computers.

## 8. Rollback cost

Reverting the commit brings back the row. No stored data changes.

## Conclusion

A question belongs in the list only if the answer changes something. To be looked at after the installation, on the owner’s own list in the browser and in the Mac app: the row about the parked project is gone. Needs You makes this look on the day of the installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts nothing and repeats nothing.

## Evidence pointers

tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/needs-read.test.ts, tests/e2e/chief-of-staff-alive.test.ts. To be looked at after the installation, on the owner’s own list in the browser and in the Mac app: the row about the parked project is gone. Needs You makes this look on the day of the installation.

## Seen before

- **The summary note** of the project tracker already asks to unpark only a project the agent may start again. The list now follows the same rule.
- **A project the agent may start again** is asked about as before, also when the owner has resumed or reopened it.
- **An older server** does not send the new value. Then the list asks as before.
- **A question that waits for the owner** in a stopped project still shows.
- **What the owner has to do:** nothing.

## Constitution check

The check was run on 31 December 2026, against 113 standards, in one completed run. The run named two points; both are answered here.

- **A missing value shows the row.** Kept. An older server does not say whether the agent may start the project again. Leaving the row out on no evidence could hide a question that is really open. It ends when that server is updated.
- **Each computer uses its own setting.** True, and so today: the tracker decides by that same setting whether it starts a project again, and its own note asks by it. If two computers are set differently, their lists can differ in this row. This change does not bring the settings together; it makes the list agree with what the answering computer would really do.

## Second-pass review

**Reviewer:** Project Momentum, a session that did not write the change, read the difference on 31 December 2026.

**Verdict:** PASS for code, meaning and pictures on 31 December 2026 on head e58f057ab41c09552193f9dbbb4ab73a054b20f9.

1. The existing decision `mayRestart` controls both questions, about a parked project and about the weekly limit. Only a clear “no” leaves them out.
2. Questions that really wait for the owner survive, and so do the values the server’s own brakes read.
3. The project page stays unchanged.
4. All four pictures were **opened by the reviewer** on 31 December 2026: `upgrades/side-effects/shots/unpark-asked-only-where-we-restart/before-390.png`, `upgrades/side-effects/shots/unpark-asked-only-where-we-restart/after-390.png`, `upgrades/side-effects/shots/unpark-asked-only-where-we-restart/before-1280.png`, `upgrades/side-effects/shots/unpark-asked-only-where-we-restart/after-1280.png`. At both widths the row about the balcony plants is gone, the question about the garden stays, and the count goes from two to one. No new clipping is visible.
5. The reviewer read the cases for the refresh and for the missing value. The reviewer did not run the tests.
