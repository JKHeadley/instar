- **Harm:** The feature review plans a date for each feature on its way to being switched on. When the date comes and the work is not done, the next review writes a later one, and the page shows only that one. Every feature looks as if it were on time, and nobody sees that a plan has slipped again and again. On 26 December 2026 the review files showed this for nearly every feature that needs attention.
- **Smallest change:** The board already reads all review files. It now also keeps the first date planned for the feature's present step and counts the reviews that moved it later. The card shows that date, and the sentence under the headline says how many features needing attention were moved three times or more.
- **Left out on purpose:** No new route, setting, store, job or notice. No chart. Nothing is judged or stopped because of a moved date, and the review itself is not changed.

# Side-Effects Review — Group: the feature page shows when a feature was first planned and how often its date moved

**Version / slug:** `group-feature-page-shows-first-planned-date`

**Change class:** correction — corrects: observed: on 26 December 2026 the feature page showed only the newest planned date, so a plan put off again and again looked like a new one — surface: an opened feature says when it was first planned and how often the date moved later, and the text under the headline counts the features needing attention that were put off three times or more.

## Summary of the change

buildMaturationBoard keeps schedule while it walks the reviews of a feature: the first planned day of the present step and the number of reviews that moved it later. The answer between computers carries the day and the step of older entries. The page model adds one line to the card and one sentence under the headline.

## Composition

The single member is upgrades/side-effects/feature-page-shows-first-planned-date.md, with its plain record upgrades/side-effects/feature-page-shows-first-planned-date.eli16.md and its release fragment upgrades/next/feature-page-shows-first-planned-date.md.

## Decision-point inventory

When a date counts as moved: only when it is later than the one before. When the count starts again: when the review names another step. Which features the sentence counts: the ones the page already calls needing attention.

## 1. Over-block

Only a date that is later than the one before counts. A repeated date, an earlier date and a review without a date do not. A feature that reaches another step starts again. The board reads at most 52 reviews, so "first planned" means the first date within those; after that the first date moves on and the count can fall.

## 2. Under-block

A date is what the review wrote. If a review gives a date for its own next look and not for the work, it counts like any other date. The review itself is not changed here.

## 3. Level-of-abstraction fit

Simplest sound route: The board is the only reader of all reviews. It counts there, and the page only shows it.

## Framework generality

The page reads review files that any agent can write. It reads no session and works the same for every agent framework.

## 4. Signal and authority

The page only shows it. No feature is stopped, promoted or judged because its date moved. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment and no model call. Comparing two days is a plain fact.

## 5. Interactions

A review file that cannot be read is named as before and does not count. A computer that has not updated yet sends no older dates; the page then starts with the newest one and shows no line, never a wrong one. The due date, its overdue mark, the groups and the order of the features are as before.

## 6. External surfaces

The feature page of the dashboard shows one more line on an opened feature and one more sentence at the top. The read GET /maturation/board returns the field schedule for each feature.

## 6b. Operator-surface quality

1. Leads with the primary action: yes. The headline and the groups stand where they stood; one sentence joins the text under the headline.
2. Zero raw internals: yes. A day and a number of times, in words.
3. Destructive actions: there are none here, and none is added.
4. Plain language and phone width: yes. The line has the form of the other lines on the card, and at 390 pixels nothing runs off the side.

## 6c. Delight the user

A person sees at a glance how honest the dates are, without opening old reviews.

1. Clear visual hierarchy: the first planned day stands directly under the due date.
2. One obvious next action: a tap opens the feature, as before.
3. Calm spacing and type: the same type and distances as the lines around it.
4. No internal ids or raw formatting: words, days and one number.
5. Polish matched across surfaces: phone and computer show the same line; the apps show this page.

The pictures show made-up features.

The page as it opens. Phone

- Before: upgrades/side-effects/shots/feature-page-shows-first-planned-date/before-390-first.png

![Before: The page as it opens. Phone](shots/feature-page-shows-first-planned-date/before-390-first.png)

- After: upgrades/side-effects/shots/feature-page-shows-first-planned-date/after-390-first.png

![After: The page as it opens. Phone](shots/feature-page-shows-first-planned-date/after-390-first.png)

A feature opened. Phone

- Before: upgrades/side-effects/shots/feature-page-shows-first-planned-date/before-390-open.png

![Before: A feature opened. Phone](shots/feature-page-shows-first-planned-date/before-390-open.png)

- After: upgrades/side-effects/shots/feature-page-shows-first-planned-date/after-390-open.png

![After: A feature opened. Phone](shots/feature-page-shows-first-planned-date/after-390-open.png)

The page as it opens. Computer

- Before: upgrades/side-effects/shots/feature-page-shows-first-planned-date/before-1280-first.png

![Before: The page as it opens. Computer](shots/feature-page-shows-first-planned-date/before-1280-first.png)

- After: upgrades/side-effects/shots/feature-page-shows-first-planned-date/after-1280-first.png

![After: The page as it opens. Computer](shots/feature-page-shows-first-planned-date/after-1280-first.png)

A feature opened. Computer

- Before: upgrades/side-effects/shots/feature-page-shows-first-planned-date/before-1280-open.png

![Before: A feature opened. Computer](shots/feature-page-shows-first-planned-date/before-1280-open.png)

- After: upgrades/side-effects/shots/feature-page-shows-first-planned-date/after-1280-open.png

![After: A feature opened. Computer](shots/feature-page-shows-first-planned-date/after-1280-open.png)

## 7. Multi-machine posture

The reviews lie on one computer and the others ask it, as before. Its answer carries two more optional fields for each older entry, the planned day and the step; both are checked again on arrival. The limit for the size of that answer is unchanged.

## 8. Rollback cost

Revert the commit. No migration or state repair; nothing is stored.

## Conclusion

A plan that slips is visible. How it reads on the running page is looked at after the installation. Tests with invented features: the first date stays while later reviews repeat it, bring it forward or leave it out, and only a later date counts; another step starts the count again; the card shows the line only once the date moved; the sentence at the top counts three or more and leaves out features that need no attention; the dates come along from another computer, and one that has not updated yet is read without a fault.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry.

## Evidence pointers

tests/unit/maturation-board.test.ts, tests/unit/console-maturation-board.test.ts, tests/integration/maturation-board-route.test.ts, tests/e2e/maturation-board-alive.test.ts. Tests with invented features: the first date stays while later reviews repeat it, bring it forward or leave it out, and only a later date counts; another step starts the count again; the card shows the line only once the date moved; the sentence at the top counts three or more and leaves out features that need no attention; the dates come along from another computer, and one that has not updated yet is read without a fault.

## Seen before

- **Searched:** every reader of the review files and every place that shows a planned date.
- **Found:** the board reads all reviews already, but kept only the verdict of the older ones; the date of the newest review was the only one shown.
- **Changed:** the same loop over the same files keeps two more facts. No second reader was built.

## Constitution check

One completed run, five possible points, each answered here; the code stays.

- **Verify the state, not its symbol (the date):** right that a review sometimes gives the day of its own next look. The page therefore says "First planned" and "date moved", never that a delivery slipped. The sentence at the top counts only features that need attention; features on their way, where such a date is ordinary, are left out.
- **Never silently cut data, and judgment within floors (52 reviews):** the limit is the one the board already had for reading reviews; it is not new and not changed. With three reviews a week it covers four months, and only a feature that needs attention and stays on one step for longer would show a later first day. It is written down in the side effects.
- **Verify the state, not its symbol (another computer on an older version):** right for the short time in which the computers run different versions. The count is then too low, never too high, and is complete as soon as the computer with the reviews has updated.
- **At a glance:** the page leads with its headline, the coloured squares and the groups, as before. One short sentence joins the text that was there. How often a single feature moved waits for a tap.

## Second-pass review

**Reviewer:** No Security Stalls for the code; a separate Claude agent that did not write the change for the pictures

Read by a session that did not write it (No Security Stalls), on the code of head 81c473b2: PASS. The answer between computers is right: both new fields are optional and are checked again on arrival, and a computer without them gives the present date with no moves, which the page does not show. The newest review comes twice in that answer with the same date and is not counted double. Only later dates count, and a new step starts again. One limit was to be written down and is: "first planned" means the first date within the 52 reviews the board reads.

The pictures were looked at by a separate Claude agent that did not write the change, on 26 December 2026: PASS.

- before-390-first.png and after-390-first.png: one more sentence in the text under the headline; it wraps cleanly to four lines.
- before-390-open.png and after-390-open.png: one more row under the due date, in the same form as the rows around it.
- before-1280-first.png and after-1280-first.png: the same sentence; the text wraps to two lines.
- before-1280-open.png and after-1280-open.png: the same row, aligned in the columns.

Two remarks, neither holds the change: "First due" would be clearer than "First planned", and on a phone the first group of features starts about 48 pixels lower. Both are kept for the next change of this page.
