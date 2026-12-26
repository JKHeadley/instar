# The feature page shows when a feature was first planned and how often its date moved: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the feature page showed only the newest planned date, so a plan put off again and again looked like a new one — surface: an opened feature says when it was first planned and how often the date moved later, and the text under the headline counts the features needing attention that were put off three times or more.

Tier 1. Runtime file: dashboard/console/maturation-board-model.js, src/monitoring/MaturationBoard.ts, src/server/maturationBoardRoutes.ts. Test file: tests/unit/maturation-board.test.ts, tests/unit/console-maturation-board.test.ts, tests/integration/maturation-board-route.test.ts, tests/e2e/maturation-board-alive.test.ts. docs/specs/maturation-board.md and its overview describe the new field.

- **Harm removed.** The feature review plans a date for each feature on its way to being switched on. When the date comes and the work is not done, the next review writes a later one, and the page shows only that one. Every feature looks as if it were on time, and nobody sees that a plan has slipped again and again. On 26 December 2026 the review files showed this for nearly every feature that needs attention.
- **Smallest change.** The board already reads all review files. It now also keeps the first date planned for the feature's present step and counts the reviews that moved it later. The card shows that date, and the sentence under the headline says how many features needing attention were moved three times or more.
- **Left out on purpose.** No new route, setting, store, job or notice. No chart. Nothing is judged or stopped because of a moved date, and the review itself is not changed.
- **Over-block and under-block.** Only a date that is later than the one before counts. A repeated date, an earlier date and a review without a date do not. A feature that reaches another step starts again. The board reads at most 52 reviews, so "first planned" means the first date within those; after that the first date moves on and the count can fall.
- **Failure.** A review file that cannot be read is named as before and does not count. A computer that has not updated yet sends no older dates; the page then starts with the newest one and shows no line, never a wrong one.
- **Does the server wait?** No. The loop over the reviews is the one that ran before; it keeps two more facts and reads no file more.
- **Layer and authority.** The page only shows it. No feature is stopped, promoted or judged because its date moved. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The reviews lie on one computer and the others ask it, as before. Its answer carries two more optional fields for each older entry, the planned day and the step; both are checked again on arrival. The limit for the size of that answer is unchanged.
- **External surfaces.** The feature page of the dashboard shows one more line on an opened feature and one more sentence at the top. The read GET /maturation/board returns the field schedule for each feature.
- **Rollback.** Revert the commit. Nothing is stored.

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

## Framework generality

The page reads review files that any agent can write. It reads no session and works the same for every agent framework.
