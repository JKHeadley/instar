- **Harm:** A failure headline on Home did nothing when tapped. On Work, the same tap only expanded the list even when the request already had a link.
- **Smallest change:** Use the first visible request and its own link for the headline. Keep a separate button for opening the list.
- **Left out on purpose:** Opening a link leaves the decision to you. The page keeps the existing permissions and actions on each request.

# Side-Effects Review — Group: open the issue named in the dashboard headline

**Version / slug:** `group-dashboard-headline-opens-issue`

**Change class:** correction — corrects: observed: A failure headline on Home did nothing when tapped. On Work, the same tap only expanded the list even when the request already had a link. — surface: Home and the collapsed Needs you list on Work.

## Summary of the change

A failure headline on Home did nothing when tapped. On Work, the same tap only expanded the list even when the request already had a link. Use the first visible request and its own link for the headline. Keep a separate button for opening the list.

## Composition

The single member is upgrades/side-effects/dashboard-headline-opens-issue.md, with its plain record upgrades/side-effects/dashboard-headline-opens-issue.eli16.md and its release fragment upgrades/next/dashboard-headline-opens-issue.md.

## Decision-point inventory

Use the first visible request and its own link for the headline. Keep a separate button for opening the list. Each browser uses the requests its computer supplies. If a computer is missing, its latest requests may be missing too.

## 1. Over-block

When a request has no destination, its title remains plain text. Open the list to see the available actions.

## 2. Under-block

Opening a link leaves the decision to you. The page keeps the existing permissions and actions on each request.

## 3. Level-of-abstraction fit

Simplest sound route: Derive the title and link together from the first visible request. Reusing the row destination avoids a second rule that could send a reader to the wrong card.

## Framework generality

All engines use the same dashboard code.

## 4. Signal and authority

The title uses only the visible request and its existing target. It gives no new access and performs no decision. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Both places use the current request list and the same existing destination. No additional service or app release is required.

## 6. External surfaces

Home and the collapsed Needs you list on Work.

## 6b. Operator-surface quality

Select the linked headline on Home or Work to review the named request. The count on Work still opens the list.

## 6c. Delight the user

In the example, Garden backup failed is the second card on the board. Before the change, the reader had to find its row. After the change, the Home headline offers a direct link and a prompt to review the request. The underlined Work title opens the same card separately from the count.

The Mini browser reached Garden backup failed in all four headline trials with invented requests. No action was submitted. When an answer arrived late, the closed row stayed 44 pixels high with both short and long titles at 390 and 1280 pixels. On the previous revision it grew by 11 pixels. Long titles end with an ellipsis.

All eight pictures were **opened by the reviewer**. Codex Builder Two confirmed the pictures and the browser log on December 29, 2026 at 18:29 Pacific.

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-390.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-390.png

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-1280.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-1280.png

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-home-390.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-home-390.png

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-home-1280.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-home-1280.png

## 7. Multi-machine posture

Each browser uses the requests its computer supplies. If a computer is missing, its latest requests may be missing too.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Use the first visible request and its own link for the headline. Keep a separate button for opening the list. The closed row stayed 44 pixels high when a late answer arrived at 390 and 1280 pixels, with short and long titles. The content below stayed in place. The headline opened the named request from Home and Work at both widths.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Open a sample failure from Home and Work. Check that both links reach the card named in the list and that a refresh cannot redirect a focused link to another request.

## Evidence pointers

tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-dom.test.ts, tests/unit/console-needs-pages.test.ts. The closed row stayed 44 pixels high when a late answer arrived at 390 and 1280 pixels, with short and long titles. The content below stayed in place. The headline opened the named request from Home and Work at both widths.

## Seen before

- **Searched:** dashboard/console/console.css, dashboard/console/console.js, dashboard/console/needs-strip.js and the tests in tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-dom.test.ts, tests/unit/console-needs-pages.test.ts.
- **Found:** A failure headline on Home did nothing when tapped. On Work, the same tap only expanded the list even when the request already had a link.
- **Reused:** Use the first visible request and its own link for the headline. Keep a separate button for opening the list.

## Constitution check

The review checked 113 standards on December 29 at 18:38 Pacific and raised one question about continuity between computers.

An Instar Agent Is Always a Multi-Machine Entity. A computer that does not answer can leave the list incomplete. The existing request reader still reports missing checks and the dashboard preserves the partial or unknown state. This change uses the same visible request for the title and the destination. It never substitutes an action from another row, clears a request, or marks an absent computer as checked. Opening the list still gives access to the coverage details. A request available only on an offline computer may remain unavailable until that computer answers.

## Second-pass review

**Reviewer:** Codex Builder Two

**Verdict:** PASS on the code and pictures on December 29, 2026 at 18:29 Pacific.

The reviewer checked request order and keyboard focus, then the test for finding the title independently of the list button. In revision 5 the shared padding and border no longer apply to the split row. The original layout assertions remain unchanged.

All eight pictures below were **opened by the reviewer**. The reviewer also opened both long-title examples and checked the Mini log. The count and focused link stay visible. The long title ends with an ellipsis. All four direct links opened Garden backup failed without errors.

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-390.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-390.png

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-1280.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-1280.png

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-home-390.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-home-390.png

Before: upgrades/side-effects/shots/dashboard-headline-opens-issue/before-home-1280.png

After: upgrades/side-effects/shots/dashboard-headline-opens-issue/after-home-1280.png
