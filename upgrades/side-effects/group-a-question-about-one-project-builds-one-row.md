# Side-Effects Review — A question about one project builds one row, not the whole list

**Version / slug:** `group-a-question-about-one-project-builds-one-row`

**Change class:** correction — corrects: observed: on 28 December 2026 the server stood still for about 1.6 seconds every three minutes, whenever the round over the followed projects ran — surface: every page and every message that waited behind it

## Three questions

1. **Harm removed, and how often:** every three minutes the server does nothing else for about 1.6 seconds. Seen 105 times between 19:15 and 23:40 on 28 December 2026, a quarter of all the time it stood still in those hours. Every page and every message waits behind it.
2. **Smallest change:** the round asks for each followed project whether it is parked. Each answer built the list of all projects and kept one row, and every row reads the whole journal of the projects. The question now names its project, and only that row is built.
3. **Left out on purpose:** the full list still reads the journal once for each row; the round and its three minutes stay as they are. Nothing is remembered from one question to the next: a memory of two seconds was tried on paper and refused, because the round could then have acted on a record older than its own last one.

## What is known and what is inferred

- Known: the work page and the register of priorities build the full list, and that still reads the journal once for each row.
- Known: each question still reads the records of the Chief of Staff once, so a round grows with the number of followed projects, no longer with followed projects times all projects.
- Known: if the records of the Chief of Staff cannot be read, a parked project counts as not parked in that round. That was so before and is not touched here.

## What changes

- `src/core/ChiefOfStaffLoop.ts`: `projectsSummary` takes the key of one project and then builds that row alone.
- `src/server/projectMomentumRuntime.ts`: the three places that ask whether a project is parked, and the one that looks up its title, name the project.
- `tests/unit/chief-of-staff-fold-once.test.ts`: the single row equals the row in the list, only that project is asked about, and what changed since the last question counts at once.
- `tests/e2e/momentum-absent-machine-rollback.test.ts`: a real round over three followed projects out of twenty reads the journal fewer than twenty times.

## 1. Over-block

A project that is not in the list gets no row, as before, and counts as not parked, as before.

## 2. Under-block

When the list cannot be read at all, the answer is empty and the project counts as not parked, as before; when the Chief of Staff is missing, the question still fails and the project counts as parked.

## 3. Level-of-abstraction fit

In the function that builds the rows. The callers keep their own rule for reading the answer, so nothing about what counts as parked is repeated elsewhere.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None. Whether a project is parked is decided by the same function from the same records.

## 5. Interactions

Two open changes touch the same files: one adds a line right behind the question, the other a view of the projects. Both were laid together with this one and read as one text.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set.

## 6c. Delight the user

Pages wait much less at the regular look at the projects.

## Self-action
no new action. The round wakes, asks and writes under the same conditions as before.

## Simplest robust route
simplestRobustRoute: Required outcome: a round over the followed projects does not build the list of all projects for each of them. Failure prevented: a pause of the whole server that grows with the number of projects and with the journal. Guard: a real round is run against a journal that counts its readings, and a second case changes a record between two questions.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine reads its own copy of the shared records, and only the machine that leads runs the round. Nothing is written or sent between machines by this change.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every caller of the project list, the round's own questions, and the open and recent changes to the same two files
- **Found:** a repair of the same kind for the Projects page, which reads the journal once while it builds its list; two open changes in the same area
- **Differs:** the page needs all rows and shares one reading among them; the round needs one row and no longer builds the others

## Constitution check

The constitution check has run once, on 29 December 2026 at 01:05: 113 rules, two remarks. Neither changed the code.
- An unreadable record counts as "not parked": true, and so before this change. It is named under what is known; the answer for one project comes from the same function as the list, so the two cannot differ.
- Proof that the pause itself ends: the tests count readings of the journal, not seconds. The papers first said the pause is gone; they now say it gets much shorter, and the live pauses are counted over the hour before and the hour after the installation.

## Second-pass review

**Reviewer:** Codex Builder One (non-author) read the code before the seal. The first draft kept a reading for two seconds; it was refused, because the round could then act on a record older than its own last one. VERDICT: PASS on d6906fef, 29 December 2026: the key is applied before a row is built, full lists and every reading before an action stay fresh, both tests are the same on the repaired and the unrepaired head; laid together with the two open changes in the same files and read as one text.
