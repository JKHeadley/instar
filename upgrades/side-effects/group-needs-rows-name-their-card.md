# Side-Effects Review — Group: Needs-you rows name the card they are about

**Version / slug:** `group-needs-rows-name-their-card`

**Change class:** correction — corrects: observed: with the owner-admission filter on, every Work Board approval on the Needs-you list read "Approve a card before the agent starts", so four different approvals looked the same — surface: approval and question rows on the console Needs-you list, its closed line and Home name the card or change they are about

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| dashboard/console/needs-actions.js, dashboard/console/needs-strip.js, their test and one line in the design document | this record | one screen of this commit; receipt named in the description |

## Cause

In list format 2 the server gives each presentation one fixed title (docs/specs/needs-you-owner-source-adapters.md, Frontloaded Decision 9) and sends the card's own title in the typed `detail`, as quoted data. The console drew the title and the grey line only. The sign-in row was the one row that showed its detail.

## Decision points

- **Where:** in the console, not on the server. The fixed copy, the row ids, the title hash and both list formats stay as they are.
- **What is shown:** fixed words and the name in quotation marks: Approve “…” for `work-card-approval` and `code-owner-approval`, Answer a question about “…” for `work-card-question`. The quotation marks keep the split of the design: the words are our copy, the name is data. The design document now records this format in one line.
- **The name, the action and the card must agree.** A name is shown only when the action acts on the thing the detail names. A Work Board approval or question whose detail and action point at different cards, or whose action is of another kind, is not drawn at all, also on a device that could sign it, and the list says that some requests cannot be completed here. Before, a device that can sign accepted such a row. A code-owner row whose pull request does not match only loses its name; its general review action stays as it was. The server builds both from one card, so no real row is known to be affected.
- **One place:** `stripModel` names the rows once, so the open list, the closed line and Home agree.
- **An old promise in the design document is corrected.** Section 6 still announced a signed machine-to-machine forward for 11 December 2026. It was not built. The December 8 triage of its commitment (CMT-2655) found no current harm, and the tracker recorded the withdrawal on December 9, 2026. The document now says that, and that the limit stands: a project whose session runs on another machine cannot put its question on its card. No code changes with it; the tests that refuse such a call are unchanged.
- **When there is no usable name** (missing, blank or not text), the fixed title stays.
- **Rows kept as today** (`legacy`) and list format 1 are not touched; their titles already name the item.
- **Long names** are shown in full in the open list and wrap; the closed line shortens them as before. Checked at 390 px with an unbroken title of 2,000 characters: the page does not scroll sideways. The name is not cut there, because the owner must see what they approve.

## Side effects

The name is written as text, never as markup; a test draws a name that contains an image tag. What an approval signs comes from the action and its request id, which this change does not read or alter; a test checks that the second of two rows signs the second card, and another that a mismatched row is neither named, linked nor signable. A long name makes a row taller.

## Self-action
unbounded-self-action: none; the change draws text and starts nothing.

## Signal vs authority
No authority added. The only row that is no longer drawn is a mismatched one, and the list says so; the count stays the server's.

## Multi-machine posture
No state. Each machine's console draws the list it is served.

## 6b. Operator-surface quality

1. **Leads with the primary action?** Yes. The row starts with the verb and names the one thing to decide.
2. **Zero raw internals as primary content?** Yes. The name is the card's own title; ids stay out of the row.
3. **Destructive actions de-emphasized?** Not applicable: no destructive action is added.
4. **Plain language + phone width?** Yes. Checked at 390 px on the pictures below; names wrap and nothing scrolls sideways.

## 6c. Delight the user

Before, two approvals looked identical and a question had a general headline, so each had to be opened to learn what it was. After, the list alone says what each one is.

1. **Clear visual hierarchy:** the headline is the ask; the grey line under it is the reason.
2. **One obvious next action:** each row opens or signs its own card, as before.
3. **Calm spacing and type:** the console's own row styles, unchanged.
4. **No internal ids or raw formatting:** none.
5. **Polish matched across surfaces:** the open list, the closed line and Home use the same title.

- Before: upgrades/side-effects/screenshots/needs-rows-name-their-card/approvals-before.png
- After: upgrades/side-effects/screenshots/needs-rows-name-their-card/approvals-after.png

Both are local fixtures at 390 px with made-up card names, drawn by the real console code before and after this change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of the fixed headlines in src/core/OwnerNeedsCardAdmission.ts and of the console strip
- **Found:** #4178 added the fixed headlines and the detail with the card's name, but only the sign-in row shows its detail
- **Differs:** this shows the name for approvals and questions too

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 2026-12-21.

Pictures and words: concurs. The reviewer opened approvals-before.png and approvals-after.png at 390 px. Before, the two approvals are identical and the question is general. After, each approval names its work, the question names its card, each row has one Open details link, and nothing is clipped, crowded or an internal id.

Wording review: Design Standards, which the design document names for this copy, had no running session. The Chief of Staff ruled on 2026-12-21 that this non-author review covers it, for Design Standards to read when it runs again.

Code, round 1: did not concur. A device that can sign accepted a row that named card A and acted on card B. Round 2: that is refused, but a question whose detail held a second, different card id was still named and linked. Both are now refused, each with its own case. Round 3: concurs. The reviewer ran 16 cases of its own, approvals and questions, with and without signing: a conflicting card id or card address is never named, linked or passed on, and matching rows keep their name and target. It did not run the full suite or sign a live request.
