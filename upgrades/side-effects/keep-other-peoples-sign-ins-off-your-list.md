# Needs You leaves sign-ins for someone else off your list: side effects

**Change class:** correction — corrects: observed: the list included a sign-in that only someone else could complete — surface: Needs You

Tier 1. Runtime file: src/commands/server.ts, src/server/AgentServer.ts, src/server/needsRoutes.ts, src/server/routes.ts. Test file: two changed test files: tests/integration/needs-owner-admission-replay-fidelity.test.ts (two new cases) and tests/e2e/needs-read-alive.test.ts (one extended case).

- **Harm removed.** The list could ask you to sign in to an account that someone else looks after.
- **Smallest change.** Use the current hands-off marks when building the list. Match the account on the sign-in request or missing login. Check the marks again before reusing a page.
- **Left out on purpose.** The team view, the agent’s own notification, account placement and automatic repair rules stay as they are. Turning off the existing owner filter also turns off this list rule.
- **Over-block and under-block.** An entry with an unreadable end date stands, as in the existing reader. While it stands, repair and placement leave the account alone too, so a shown request would ask for a step nobody may carry out. The row stays hidden until the entry is repaired, and badExpiry reports the entry.
- **Failure.** An absent or unreadable record supplies no marks to the list, even when automatic repair still has a good earlier copy. Expired entries and entries without a source supply no mark either. The usual list rules still apply.
- **Does the server wait?** Each request checks the local record before reusing a page. No new timer runs.
- **Layer and authority.** This changes what appears on the list. It gives no permission to sign in, approve a repair or move work. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The mark covers the account on every computer. The record of marks already exists once on each computer, because each computer decides with it which accounts it may use and repair. This change only reads it. After a takeover the answering computer’s own record counts. If the mark is missing there, the list shows one request too many; it never hides one without a mark.
- **External surfaces.** The owner list omits matching rows and its comparison report explains why. The team list stays unchanged.
- **Rollback.** Reverting the commit shows the rows again. Nothing was stored.
- LIVE: on with the installation; the existing owner list filter is on unless it was switched off

## Seen before

- **Searched:** The account record reader, the sign-in notices and the missing-login rows.
- **Found:** The repair process can use an earlier copy of the record.
- **Difference:** The list uses marks only from a successful current read.

## Constitution check

One completed run on 1 January 2027, two points. Nothing in the program changed after it; the two answers were added to the text.

- **Always a Multi-Machine Entity:** the mark is read from the record of the computer that answers. Kept: that record already exists on each computer and decides there which accounts may be used. This change adds no record. A missing mark shows a request, it never hides one. Now in the text.
- **Judgment Within Floors:** an entry whose end date cannot be read stays in force. Kept, decided by the reader of the code: the same entry also holds the repair, so there is no step for the owner to take. The fault is reported as badExpiry. Now in the text.

## Framework generality

The server applies the same account check to both filtered formats, including requests from mobile clients.
