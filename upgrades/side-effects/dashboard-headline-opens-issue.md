# Open the issue named in the dashboard headline: side effects

**Change class:** correction — corrects: observed: A failure headline on Home did nothing when tapped. On Work, the same tap only expanded the list even when the request already had a link. — surface: Home and the collapsed Needs you list on Work.

Tier 1. Runtime file: dashboard/console/console.css, dashboard/console/console.js, dashboard/console/needs-strip.js. Test file: tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-dom.test.ts, tests/unit/console-needs-pages.test.ts.

- **Harm removed.** A failure headline on Home did nothing when tapped. On Work, the same tap only expanded the list even when the request already had a link.
- **Smallest change.** Use the first visible request and its own link for the headline. Keep a separate button for opening the list.
- **Left out on purpose.** Opening a link leaves the decision to you. The page keeps the existing permissions and actions on each request.
- **Over-block and under-block.** Opening a link leaves the decision to you. The page keeps the existing permissions and actions on each request.
- **Failure.** When a request has no destination, its title remains plain text. Open the list to see the available actions.
- **Does the server wait?** The existing timing rules stay in effect.
- **Layer and authority.** The title uses only the visible request and its existing target. It gives no new access and performs no decision. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each browser uses the requests its computer supplies. If a computer is missing, its latest requests may be missing too.
- **External surfaces.** Home and the collapsed Needs you list on Work.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: The links become active with installation. Open a sample failure from Home and Work. Check that both links reach the card named in the list and that a refresh cannot redirect a focused link to another request.

## Seen before

- **Searched:** dashboard/console/console.css, dashboard/console/console.js, dashboard/console/needs-strip.js and the tests in tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-dom.test.ts, tests/unit/console-needs-pages.test.ts.
- **Found:** A failure headline on Home did nothing when tapped. On Work, the same tap only expanded the list even when the request already had a link.
- **Reused:** Use the first visible request and its own link for the headline. Keep a separate button for opening the list.

## Constitution check

The review checked 113 standards on December 29 at 18:38 Pacific and raised one question about continuity between computers.

An Instar Agent Is Always a Multi-Machine Entity. A computer that does not answer can leave the list incomplete. The existing request reader still reports missing checks and the dashboard preserves the partial or unknown state. This change uses the same visible request for the title and the destination. It never substitutes an action from another row, clears a request, or marks an absent computer as checked. Opening the list still gives access to the coverage details. A request available only on an offline computer may remain unavailable until that computer answers.

## Framework generality

All engines use the same dashboard code.
