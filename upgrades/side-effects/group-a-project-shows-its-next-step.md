- **Harm:** The project list tells how a project stands and when it is looked at again. What happens next was missing. Whoever wanted to know had to open the project, read its last report and guess, and a decision that waited for them was one more tap away.
- **Smallest change:** each project under way gets one line with its next step: a decision that waits for the person, otherwise the nearest step of the plan that the progress page already shows.
- **Left out on purpose:** The step is not guessed from a report, and no session has to write anything new. The phone apps receive the step in the same answer but do not draw it yet. That is a separate piece with its own order, and the request behind this change stays open until the line is seen there too. A step from the plan is plain words, because a plan has no card to open. A paused or finished project says nothing about a next step.

# Side-Effects Review — Group: the project list says what comes next in each project

**Version / slug:** `group-a-project-shows-its-next-step`

**Change class:** correction — corrects: observed: on 31 December 2026 the project list gave the last report of a project and the time of its next check, but nowhere the step that comes next — surface: the project list on the web dashboard and its answer to the phone apps

## Summary of the change

workProjectsRoutes.ts chooses the step and the shown cards together, after the last reading, and asks again who may see them. projectMomentumWatch.ts says whether the plan could be read. workProjectActions.ts and routes.ts pass the plan and the fresh row on. In the page, projects-model.js and projects.js draw the line, project-step.js holds the one rule for the day, and console.css gives the link its size.

## Composition

The single member is upgrades/side-effects/a-project-shows-its-next-step.md, with its plain record upgrades/side-effects/a-project-shows-its-next-step.eli16.md and its release fragment upgrades/next/a-project-shows-its-next-step.md.

## Decision-point inventory

What comes next? A decision of the person if one waits, else the nearest step of the plan. Neither is taken from a report, and what is unknown is not called none.

## 1. Over-block

If the board is cut short or the plan cannot be read, a project shows no step although it may have one. The rest of its row is as before.

## 2. Under-block

A plan that nobody keeps up to date gives an old step until its day has passed; after that day it is no longer named.

## 3. Level-of-abstraction fit

Simplest sound route: The list is the place where the question comes up, and the server already holds both answers. Simplest robust route: it starts with the board and the plan that the list and the progress page read anyway, and it ends with one line in the row. Limits: one reading of the plan for a list, no new store, timer, setting or model call, and no line when a source is incomplete.

## Framework generality

The step comes from the server’s own records, so it is the same whichever program runs the agent’s sessions.

## 4. Signal and authority

No new authority. A project or a topic the reader may not see gives no step, and this is asked again for every answer. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call.

## 5. Interactions

The project list is changed by other work too. Whoever lands second reads the joined lines around the choice of the step and the row. The progress page uses the same rule for the day and shows the same words as before.

## 6. External surfaces

The project list on the web dashboard: one line in each project under way.

## 6b. Operator-surface quality

Every project that is under way gets one line that begins with Next. No internal value is shown. At 390 pixels nothing runs off the side.

## 6c. Delight the user

Whoever looks at the list knows what comes next in each project without opening it.

1. Clear visual hierarchy: the name and the state stay on top, the next step stands under them in the quieter text of the row.
2. One obvious next action: if the next step is the person’s own decision, the line is an underlined link of its own that opens exactly that card.
3. Calm spacing and type: the usual small text of the row; the link is 44 pixels high, so a thumb finds it.
4. No internal ids or raw formatting: the step is told in the words of its card or of its plan, with its day.
5. Polish matched across surfaces: phone and computer width show the same.

The pictures show both versions with made-up data in Chrome on 31 December 2026. They do not show a live dashboard or a physical phone.

The project list. Phone width

- Before: upgrades/side-effects/shots/a-project-shows-its-next-step/before-390.png

![Before: The project list. Phone width](shots/a-project-shows-its-next-step/before-390.png)

- After: upgrades/side-effects/shots/a-project-shows-its-next-step/after-390.png

![After: The project list. Phone width](shots/a-project-shows-its-next-step/after-390.png)

A project opened. Phone width: upgrades/side-effects/shots/a-project-shows-its-next-step/opened-390.png

![A project opened. Phone width](shots/a-project-shows-its-next-step/opened-390.png)

The card after a tap on the next step. Phone width: upgrades/side-effects/shots/a-project-shows-its-next-step/card-390.png

![The card after a tap on the next step. Phone width](shots/a-project-shows-its-next-step/card-390.png)

The project list. Computer width

- Before: upgrades/side-effects/shots/a-project-shows-its-next-step/before-1280.png

![Before: The project list. Computer width](shots/a-project-shows-its-next-step/before-1280.png)

- After: upgrades/side-effects/shots/a-project-shows-its-next-step/after-1280.png

![After: The project list. Computer width](shots/a-project-shows-its-next-step/after-1280.png)

A project opened. Computer width: upgrades/side-effects/shots/a-project-shows-its-next-step/opened-1280.png

![A project opened. Computer width](shots/a-project-shows-its-next-step/opened-1280.png)

The card after a tap on the next step. Computer width: upgrades/side-effects/shots/a-project-shows-its-next-step/card-1280.png

![The card after a tap on the next step. Computer width](shots/a-project-shows-its-next-step/card-1280.png)

## 7. Multi-machine posture

The board and the plan are the ones the list and the progress page already read. If the board cannot be read completely, the list leaves the step out instead of naming a wrong one.

## 8. Rollback cost

Revert the commit. The line is gone; no stored data changes.

## Conclusion

The list answers what comes next, and leads to the decision that is waiting. The nine listed cases show this before the merge. After the installation the session that ordered it opens the running list, compares the steps of three projects with their cards and plans, and opens one card from its line.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A step whose day has passed is never named as next, and a decision disappears from the line when it has been answered.

## Evidence pointers

tests/unit/work-projects-read.test.ts, tests/unit/console-project-rows.test.ts, tests/integration/work-door-project-actions.test.ts and tests/e2e/work-projects-alive.test.ts. The nine listed cases show this before the merge. After the installation the session that ordered it opens the running list, compares the steps of three projects with their cards and plans, and opens one card from its line.

## Seen before

- **Searched:** the project list, its answer to the phone, the work board, the progress page and its plan, and the page that opens a card.
- **Found:** the progress page already chooses the nearest step of a plan and says its day. The work board already knows which cards wait for the person.
- **Used again:** that choice, the rule for the day in one shared place instead of two copies, the board as the person sees it, and the existing address of a card.

## Constitution check

One completed run on 31 December 2026 at 14:30 Pacific, 113 standards, 3 possible points. Two changed the text, one is kept:

- **A step whose day has passed (Judgment Within Floors):** kept. The page that watches the plans already calls such a step overdue, and that is unchanged. This line answers what comes next and uses the same choice as the progress page, so both show the same step. Nothing is closed or forgotten because a day has passed.
- **The phone apps (No Deferrals):** changed. The paper now says that the apps' part is a separate piece with its own order, and that the request behind this change stays open until the line is seen there too.
- **The simplest robust route (Occam's Razor):** changed. The text now names the start, the end and the limits.

## Second-pass review

**Reviewer:** echo-identity-and-security-levels, a session that did not write the code, on 31 December 2026. Two more sessions read it: echo-instar-dashboard-makeover (code, page and pictures) and echo-jobs-projects-and-one-source-of-truth (meaning; it also wrote these papers).

**Verdict:** PASS on the code

The reviewer read the code before its last three lines: one entry in the design list of page files and the two lines of style named in point 6. No line of the server and no script changed after the reading.

1. A first version was returned by all three. It passed over ordinary waiting cards, could keep a promoted card after the right to see it had ended, and could call an incomplete board empty. Each is closed and has a case of its own.
2. The step and the shown cards are chosen together after the last reading, and the right to see them is asked again for every answer.
3. An unreadable board or plan leaves the line out. Only a complete reading without a step says that there is none.
4. The link stands beside the folding row and not inside it, with 44 pixels of height.
5. All eight pictures were **opened by the reviewer** of the page on 31 December 2026: `upgrades/side-effects/shots/a-project-shows-its-next-step/before-390.png`, `upgrades/side-effects/shots/a-project-shows-its-next-step/after-390.png`, `upgrades/side-effects/shots/a-project-shows-its-next-step/opened-390.png`, `upgrades/side-effects/shots/a-project-shows-its-next-step/card-390.png`, `upgrades/side-effects/shots/a-project-shows-its-next-step/before-1280.png`, `upgrades/side-effects/shots/a-project-shows-its-next-step/after-1280.png`, `upgrades/side-effects/shots/a-project-shows-its-next-step/opened-1280.png`, `upgrades/side-effects/shots/a-project-shows-its-next-step/card-1280.png`. At both widths exactly one link for the waiting card is visible in each state, and the long step is whole when the project is open. This reviewer saw still pictures only.
6. The session that wrote these papers took the pictures. In the same browser it opened the link with a tap and with the Enter key; the row stayed closed, and folding still worked. After that it added two lines to the style file, so that an open project does not show the same link twice. The page’s reviewer read those two lines and opened the new pictures.
7. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.
