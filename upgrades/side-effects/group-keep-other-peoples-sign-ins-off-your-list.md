- **Harm:** The list could ask you to sign in to an account that someone else looks after.
- **Smallest change:** Use the current hands-off marks when building the list. Match the account on the sign-in request or missing login. Check the marks again before reusing a page.
- **Left out on purpose:** The team view, the agent’s own notification, account placement and automatic repair rules stay as they are. Turning off the existing owner filter also turns off this list rule.

# Side-Effects Review — Group: needs You leaves sign-ins for someone else off your list

**Version / slug:** `group-keep-other-peoples-sign-ins-off-your-list`

**Change class:** correction — corrects: observed: the list included a sign-in that only someone else could complete — surface: Needs You

## Summary of the change

Pass the existing account record reader to the owner list. Use the current set of marked accounts for both list formats, page reuse and the comparison of the two formats.

## Composition

The single member is upgrades/side-effects/keep-other-peoples-sign-ins-off-your-list.md, with its plain record upgrades/side-effects/keep-other-peoples-sign-ins-off-your-list.eli16.md and its release fragment upgrades/next/keep-other-peoples-sign-ins-off-your-list.md.

## Decision-point inventory

The mark identifies an account regardless of its status. Each copy of a combined notice must name that account and match its computer. A missing login uses the account identifier supplied by the accounts page.

## 1. Over-block

An unreadable end date leaves the mark active until the entry is repaired. The existing reader records badExpiry.

## 2. Under-block

An unnamed or mixed notice gets no exemption from this rule. An answering computer without the mark can still show the request.

## 3. Level-of-abstraction fit

Simplest sound route: The server already reads the account record and builds both list formats. It can apply the rule there without another reader or a saved list of hidden requests.

## Framework generality

The server applies the same account check to both filtered formats, including requests from mobile clients.

## 4. Signal and authority

This changes what appears on the list. It gives no permission to sign in, approve a repair or move work. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment by a model is made. No model call is added.

## 5. Interactions

A change in the set of marks prevents reuse of a page or a pending result for a different set. The separate record of automatic repairs keeps computer identifiers or account and computer keys with confirmation times.

## 6. External surfaces

The owner list omits matching rows and its comparison report explains why. The team list stays unchanged.

## 7. Multi-machine posture

The mark covers the account on every computer. The record of marks already exists once on each computer, because each computer decides with it which accounts it may use and repair. This change only reads it. After a takeover the answering computer’s own record counts. If the mark is missing there, the list shows one request too many; it never hides one without a mark.

## 8. Rollback cost

Reverting the commit shows the rows again. Nothing was stored.

## Conclusion

The list can omit a sign-in for someone else while keeping a separate request for you on the same computer. Without the change, a newly marked sign-in stays on the list. Combined notices for the same marked account also remain visible across account states. A missing local login stays visible while its mark is in force.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each read uses the current record. Removing the mark ends its effect on the next read without a background task.

## Evidence pointers

two changed test files: tests/integration/needs-owner-admission-replay-fidelity.test.ts (two new cases) and tests/e2e/needs-read-alive.test.ts (one extended case). Without the change, a newly marked sign-in stays on the list. Combined notices for the same marked account also remain visible across account states. A missing local login stays visible while its mark is in force.

## Seen before

- **Searched:** The account record reader, the sign-in notices and the missing-login rows.
- **Found:** The repair process can use an earlier copy of the record.
- **Difference:** The list uses marks only from a successful current read.

## Constitution check

One completed run on 1 January 2027, two points. Nothing in the program changed after it; the two answers were added to the text.

- **Always a Multi-Machine Entity:** the mark is read from the record of the computer that answers. Kept: that record already exists on each computer and decides there which accounts may be used. This change adds no record. A missing mark shows a request, it never hides one. Now in the text.
- **Judgment Within Floors:** an entry whose end date cannot be read stays in force. Kept, decided by the reader of the code: the same entry also holds the repair, so there is no step for the owner to take. The fault is reported as badExpiry. Now in the text.

## Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on 1 January 2027; read on ad2ad9d86093e677615e54672e95469a11a2e83b, and the difference to the final head 70e9d85641d9fc6e92b09382c342f60439210d82 (message 0943ff2d).

- The mark covers exactly the named account, on every computer. A combined notice is hidden only if every copy names that account.
- An entry whose end date cannot be read stands, as the existing reader does it. The diagnostic badExpiry stays.
- A record that cannot be read hides nothing, also not through the last good copy.
- After a takeover the record of the computer that answers counts. Without an entry there the row is shown.
- The reused page compares the current set of marks. Repair, placement and the agent’s own notification are unchanged.
- The reviewer did not run the tests.
- After this reading the change was placed on a newer main. Source and tests are the same line by line; two guide texts were added.
