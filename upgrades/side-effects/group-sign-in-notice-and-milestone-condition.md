# Side-Effects Review — Group: a sign-in notice opens its account, and a milestone shows its condition

**Version / slug:** `group-sign-in-notice-and-milestone-condition`

**Change class:** correction — corrects: observed: a sign-in request could show a long dashboard address and leave someone to find the right account again; an opened milestone showed its dates but left out its linked completion condition — surface: the sign-in notice in the Needs you list and the open milestone on the project page

1. **Harm, one per member:** (1) When a computer needs a new sign-in, the notice in the Needs you list showed a long dashboard address. Whoever opened it had to look for the right account and the right computer again. (2) An opened project showed when a milestone is due, but not what has to be true for it. The matching check stood further down without any sign that the two belong together.
2. **Smallest change:** (1) The notice says what to choose in Accounts. Its link opens the matching account on the matching computer when the request names exactly one. LIVE: on with the installation. (2) The page shows the linked check under the dates of the milestone. LIVE: on with the installation.
3. **Left out:** (1) The message in the chat stays as it is. Opening the notice starts no repair and changes no sign-in. (2) The page never marks a milestone as finished. It adds no button and changes no project data.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Sign-in notices open the matching account | group-sign-in-notice-and-milestone-condition.md | upgrades/side-effects/sign-in-notice-and-milestone-condition.eli16.md |
| An open milestone shows its condition | group-sign-in-notice-and-milestone-condition.md | upgrades/side-effects/sign-in-notice-and-milestone-condition.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one leads a sign-in notice to its account and one shows the condition of a milestone, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the sign-in notice a revert does. For the milestone line a revert does.

## Side-effects questions

1. **Over-block:** A notice that covers several computers opens the list of sign-in repairs, not one account; there each repair has its own button. When the link is missing, double or read from an incomplete answer, the line stays away and the dates stand alone.
2. **Under-block:** A notice that names no account keeps the general way to Accounts. A passed check does not say that the milestone is finished; the line says only that the check passed.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The Accounts page still asks for what it asked before a fresh sign-in; the link authorizes nothing. The project decides whether a check has passed; the page only shows it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The Accounts page marks the matching row and scrolls to it; the repair button there is the same as before. The list of checks below keeps its own buttons, and the new line disappears with the forecast when the page is locked.
6. **External surfaces:** A link from the Needs you list to one account on the Accounts page; One more line in an opened project.
7. **Multi-machine posture:** The link names the computer from the request; it is not guessed from a nickname. An answer that misses a machine shows no line, because that machine may hold a newer check.
8. **Rollback cost:** revert the commit, or one member's files. The long address comes back; no record is written. The line disappears; project data stay as they are.

## Framework generality

The notice follows the account data and is the same for every framework. The project page is the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The sign-in notice, joined with main, on 27 December 2026: without the repair but with the new tests 30 of 33 cases of the three test files pass and exactly three fail. With it all 20068 cases of the 189 named files pass; 3 more are switched off in main itself.
- The milestone line, joined with main, on 27 December 2026: without the repair but with the new tests 37 of 40 cases of the four test files pass and exactly three fail. With it all 205 cases of the 13 named files pass, none skipped.

## 6b. Operator-surface quality

One sentence of the sign-in notice, and a mark on the matching account. One line under the dates of a milestone.

## 6c. Delight the user

The page brings you to the thing it talks about.

The pictures come from a real browser with invented content.

The sign-in notice. Phone:

Before: upgrades/side-effects/shots/accounts-repair/before-390.png
After: upgrades/side-effects/shots/accounts-repair/after-390.png

The sign-in notice. Computer:

Before: upgrades/side-effects/shots/accounts-repair/before-1280.png
After: upgrades/side-effects/shots/accounts-repair/after-1280.png

A milestone with its condition. Phone:

Before: upgrades/side-effects/shots/milestone-completion-condition/before-390.png
After: upgrades/side-effects/shots/milestone-completion-condition/after-390.png

A milestone with its condition. Computer:

Before: upgrades/side-effects/shots/milestone-completion-condition/before-1280.png
After: upgrades/side-effects/shots/milestone-completion-condition/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; the link is built when the list is read. The line is worked out each time the page is drawn; no request and no timer is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The notice showed an address; now it opens the account it is about. The condition stood apart from its milestone; now it stands under it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (three runs for the sign-in notice; one run for the milestone line), every run completed; every point is answered in the member's record: Three completed runs on 27 December 2026 with one, two and one possible points, all answered in the review record, One completed run on 27 December 2026, two possible points, both answered in the review record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/accounts-repair/before-390.png, upgrades/side-effects/shots/accounts-repair/after-390.png, upgrades/side-effects/shots/accounts-repair/before-1280.png, upgrades/side-effects/shots/accounts-repair/after-1280.png, upgrades/side-effects/shots/milestone-completion-condition/before-390.png, upgrades/side-effects/shots/milestone-completion-condition/after-390.png, upgrades/side-effects/shots/milestone-completion-condition/before-1280.png, upgrades/side-effects/shots/milestone-completion-condition/after-1280.png. The sign-in notice before: "Then open Subscriptions and tap Try repair again:" and a long address, four lines on the phone. After: "Then choose Try repair again in Accounts.", two lines on the phone and one on the computer. Nothing is cut off. The project "Boat Restoration" before: two milestones with target and forecast only. After: under "Paint the hull" stands "Done when · The second coat is dry and the hull is ready to go back in the water.", under "Check the sails" stands "Check passed · All three sails have passed inspection." On the phone the lines wrap; nothing is cut off.

## Member: Sign-in notices open the matching account

- **Harm:** A sign-in request could show a long dashboard address and leave someone to find the right account again.
- **Smallest change:** The notice explains what to choose in Accounts. Its button opens the matching account and machine when the request identifies both.
- **Left out on purpose:** The original chat message stays intact. Opening the notice does not start a repair or change any sign-in.

### Summary of the change

The notice explains what to choose in Accounts. Its button opens the matching account and machine when the request identifies both. If a grouped notice has no single verified target, the button opens the sign-in repairs section of Accounts. Each outstanding repair there has its own action. Selecting one account for the whole group could send the person to the wrong machine.

### Decision-point inventory

- The notice explains what to choose in Accounts. Its button opens the matching account and machine when the request identifies both.
- If a grouped notice has no single verified target, the button opens the sign-in repairs section of Accounts. Each outstanding repair there has its own action. Selecting one account for the whole group could send the person to the wrong machine.

### 1. Over-block

If a grouped notice has no single verified target, the button opens the sign-in repairs section of Accounts. Each outstanding repair there has its own action. Selecting one account for the whole group could send the person to the wrong machine.

### 2. Under-block

The cases cover an exact destination, preserving the original message and matching both identifiers on the Accounts page.

### 3. Level-of-abstraction fit

Simplest sound route: The notice explains what to choose in Accounts. Its button opens the matching account and machine when the request identifies both.

### Framework generality

The dashboard uses the machine named in the request. It does not guess from a nickname or rely on the order of accounts. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The Needs you list links to Accounts. The original chat message stays intact. Opening the notice does not start a repair or change any sign-in.

### 6. External surfaces

The Needs you list links to Accounts.

#### Team posture

Sign-in requests belong to the owner. The Needs you service omits this source for teammates by default. This change adds no sharing option and grants no access. The button opens a page and cannot authorize a repair. Accounts still checks permission and requires the owner's PIN for a fresh sign-in.

The existing service handles automatic repairs without a tap. When the account requires the owner's choice or fresh authorization, the notice opens that account on that machine. Where one notice covers several machines, the button takes the owner to the section with the individual repair actions. The system carries out the chosen repair.

### 6b. Operator-surface quality

The address is gone and the sentence fits on a phone. Operations checked all four pictures with sample data.

### 6c. Delight the user

Suppose two computers share an account and only one needs a new sign-in. Open the request and you can see which computer needs your attention before choosing whether to try the repair again.

At 390 pixels wide

- Before: upgrades/side-effects/shots/accounts-repair/before-390.png

![Before at 390 pixels](upgrades/side-effects/shots/accounts-repair/before-390.png)

- After: upgrades/side-effects/shots/accounts-repair/after-390.png

![After at 390 pixels](upgrades/side-effects/shots/accounts-repair/after-390.png)

At 1280 pixels wide

- Before: upgrades/side-effects/shots/accounts-repair/before-1280.png

![Before at 1280 pixels](upgrades/side-effects/shots/accounts-repair/before-1280.png)

- After: upgrades/side-effects/shots/accounts-repair/after-1280.png

![After at 1280 pixels](upgrades/side-effects/shots/accounts-repair/after-1280.png)

### 7. Multi-machine posture

The dashboard uses the machine named in the request. It does not guess from a nickname or rely on the order of accounts.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Sign-in notices open the matching account. The verification plan has 3 named failures on the old code, 189 files in list-G1.txt and 0 additional files in joined-owed.txt.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/e2e/needs-read-alive.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/console-accounts-lifecycle.test.ts. The verification plan has 3 named failures on the old code, 189 files in list-G1.txt and 0 additional files in joined-owed.txt.

### Seen before

The earlier behavior at 034273c2c027 was checked against the callers in the change record. A sign-in request could show a long dashboard address and leave someone to find the right account again.

### Constitution check

Three runs checked 113 standards each on 27 December 2026 at 18:45, 18:46 and 18:47 Pacific. They raised one, two and one possible violations respectively. The first raised the path for grouped requests. A group with no single verified destination opens the repairs section, which gives each request its own action. The second raised delegation and team visibility. The revised description explains automatic repairs, owner decisions and the existing owner-only boundary. The last check read all 5,715 characters and raised the PIN for a fresh sign-in. That requirement belongs to the existing account action. This change only opens the page, adds no prompt and leaves authorization unchanged.

### Second-pass review

**Reviewer:** Operations, independent of the author, read the code and tests and checked the updated test fixture and four pictures.

**Verdict:** PASS

The display copy removes the address while the original chat text stays intact. The account opens directly only when the request identifies one account and machine. When that is uncertain the button opens the repairs section. The corrected replay uses a fresh answer for its second read.

Operations opened and accepted before-390.png, after-390.png, before-1280.png and after-1280.png in review 2cdac667-f3d0-4bc5-83c7-43c3e9f958a7. The address is gone at both widths and the sentence fits on two lines on the phone. Operations confirmed the revised replay case in review e8c4fc5f-7e76-4554-8fba-e537f694e8ed.

Tier 1. Runtime file: dashboard/console/accounts.js, dashboard/console/home-model.js, dashboard/console/needs-model.js, src/server/needsRoutes.ts. Test file: tests/e2e/needs-read-alive.test.ts, tests/integration/needs-owner-admission-replay-fidelity.test.ts, tests/unit/console-accounts-lifecycle.test.ts.

- **Harm removed.** A sign-in request could show a long dashboard address and leave someone to find the right account again.
- **Smallest change.** The notice explains what to choose in Accounts. Its button opens the matching account and machine when the request identifies both.
- **Left out on purpose.** The original chat message stays intact. Opening the notice does not start a repair or change any sign-in.
- **Over-block and under-block.** If a grouped notice has no single verified target, the button opens the sign-in repairs section of Accounts. Each outstanding repair there has its own action. Selecting one account for the whole group could send the person to the wrong machine.
- **Failure.** If a grouped notice has no single verified target, the button opens the sign-in repairs section of Accounts. Each outstanding repair there has its own action. Selecting one account for the whole group could send the person to the wrong machine.
- **Does the server wait?** The dashboard uses the machine named in the request. It does not guess from a nickname or rely on the order of accounts.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The dashboard uses the machine named in the request. It does not guess from a nickname or rely on the order of accounts.
- **External surfaces.** The Needs you list links to Accounts.

#### Team posture

Sign-in requests belong to the owner. The Needs you service omits this source for teammates by default. This change adds no sharing option and grants no access. The button opens a page and cannot authorize a repair. Accounts still checks permission and requires the owner's PIN for a fresh sign-in.

The existing service handles automatic repairs without a tap. When the account requires the owner's choice or fresh authorization, the notice opens that account on that machine. Where one notice covers several machines, the button takes the owner to the section with the individual repair actions. The system carries out the chosen repair.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 034273c2c027 was checked against the callers in the change record. A sign-in request could show a long dashboard address and leave someone to find the right account again.

### Constitution check

Three runs checked 113 standards each on 27 December 2026 at 18:45, 18:46 and 18:47 Pacific. They raised one, two and one possible violations respectively. The first raised the path for grouped requests. A group with no single verified destination opens the repairs section, which gives each request its own action. The second raised delegation and team visibility. The revised description explains automatic repairs, owner decisions and the existing owner-only boundary. The last check read all 5,715 characters and raised the PIN for a fresh sign-in. That requirement belongs to the existing account action. This change only opens the page, adds no prompt and leaves authorization unchanged.

### Framework generality

The dashboard uses the machine named in the request. It does not guess from a nickname or rely on the order of accounts. The behavior follows the data available to each installation.

## Member: An open milestone shows the condition it needs to meet

- **Harm:** People could see the date for a milestone without being able to tell which project check it needed.
- **Smallest change:** Read the existing link when drawing the open milestone. Show the matching project check below the dates.
- **Left out on purpose:** The display never marks a milestone complete. It adds no new control and changes no project data.

### Summary of the change

Show an existing completion condition beside the milestone it belongs to.

### Decision-point inventory

Only an exact, unique match in a complete owner view qualifies.

### 1. Over-block

The separate project check list remains available when a link cannot be resolved.

### 2. Under-block

A lock clears the milestone view. Plain text prevents a check from adding markup.

### 3. Level-of-abstraction fit

Simplest sound route: Resolve the link on each draw so a stored milestone cannot keep an outdated check.

### Framework generality

The browser uses the project data regardless of the assistant.

### 4. Signal and authority

The project determines the check result. No new judgment runs in the page. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The original check list still offers its controls. The forecast and the new line share the same unlock.

### 6. External surfaces

The new text appears inside an opened project.

### 6b. Operator-surface quality

The owner opens the same project and sees the line under the dates. The phone wraps long text.

### 6c. Delight the user

The expected result stands beside its target. No extra tap is needed.

- Before: upgrades/side-effects/shots/milestone-completion-condition/before-390.png

- After: upgrades/side-effects/shots/milestone-completion-condition/after-390.png

- Before: upgrades/side-effects/shots/milestone-completion-condition/before-1280.png

- After: upgrades/side-effects/shots/milestone-completion-condition/after-1280.png

### 7. Multi-machine posture

Nothing is stored or copied. A partial project or milestone reading omits the link.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

This change makes the existing relationship visible and leaves the project untouched. To be looked at after the installation: compare the line on an enrolled project with its existing completion check. Lock the view and verify that the line disappears.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The work ends with the current draw. No timer or extra request is needed.

### Evidence pointers

tests/e2e/project-momentum-alive.test.ts, tests/integration/console-project-list-first-screen.test.ts, tests/integration/project-momentum-routes.test.ts, tests/unit/console-project-milestones.test.ts. To be looked at after the installation: compare the line on an enrolled project with its existing completion check. Lock the view and verify that the line disappears.

### Seen before

- **Searched:** milestone revisions, the full and neutral project responses, and the project list.
- **Who calls it:** an expanded project on the Work page.
- **Reused:** the existing owner view, check list, and forecast unlock.
- **Not used:** a title or position cannot stand in for an exact link.

### Constitution check

One completed run on 27 december 2026 at 16:50 Pacific covered 113 standards and raised two questions. both are answered in the review record.

The review checked 113 standards and raised two questions.

- **Team access.** The browser uses the view selected by the server. The neutral response has no linked check key. This change adds no role check. Anyone given the same full view receives the same display. The page cannot reconstruct a link the server did not send.
- **Partial readings.** The order requires leaving incomplete views alone. A missing machine may have a newer revision or a different completion check. The page has no separate proof of completeness for that link. It leaves the original dates and the check list intact until both readings are complete.

### Second-pass review

**Reviewer:** No Security Stalls read the code. Dashboard Makeover opened all four pictures and reviewed the wording before and after the change. Neither wrote the change.
**Verdict:** PASS on the code and pictures. The updated phrase “Check passed” makes clear that a check can pass while its milestone remains open. The read requires an exact match, a complete view and the same unlock as the forecast. The list below keeps its own controls.

**Pictures reviewed (Dashboard Makeover, which did not write the change):** before-390.png, after-390.png, before-1280.png and after-1280.png. Both sizes show the same invented project. The revised condition wraps on the phone and fits on one line on the wide screen.

Tier 1. Runtime file: dashboard/console/projects-model.js and dashboard/console/projects.js. Test file: tests/e2e/project-momentum-alive.test.ts, tests/integration/console-project-list-first-screen.test.ts, tests/integration/project-momentum-routes.test.ts, tests/unit/console-project-milestones.test.ts.

- **Harm removed.** People could see the date for a milestone without being able to tell which project check it needed.
- **Smallest change.** Read the existing link when drawing the open milestone. Show the matching project check below the dates.
- **Left out on purpose.** The display never marks a milestone complete. It adds no new control and changes no project data.
- **Over-block and under-block.** An uncertain link leaves the dates alone.
- **Failure.** No match, duplicate matches and incomplete answers leave the line out.
- **Does the server wait?** There is no extra request. The page already has the list of checks.
- **Layer and authority.** The project determines the check result. No new judgment runs in the page. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored or copied. A partial project or milestone reading omits the link.
- **External surfaces.** The new text appears inside an opened project.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** milestone revisions, the full and neutral project responses, and the project list.
- **Who calls it:** an expanded project on the Work page.
- **Reused:** the existing owner view, check list, and forecast unlock.
- **Not used:** a title or position cannot stand in for an exact link.

### Constitution check

One completed run on 27 december 2026 at 16:50 Pacific covered 113 standards and raised two questions. both are answered in the review record.

The review checked 113 standards and raised two questions.

- **Team access.** The browser uses the view selected by the server. The neutral response has no linked check key. This change adds no role check. Anyone given the same full view receives the same display. The page cannot reconstruct a link the server did not send.
- **Partial readings.** The order requires leaving incomplete views alone. A missing machine may have a newer revision or a different completion check. The page has no separate proof of completeness for that link. It leaves the original dates and the check list intact until both readings are complete.

### Framework generality

The browser uses the project data regardless of the assistant.
