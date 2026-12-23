# Side-Effects Review — Group: Start times in the account test

**Version / slug:** `group-account-memory-order`

**Change class:** correction — corrects: observed: one screen failed because two sessions in the account test started in the same millisecond — surface: the test helper gives each ended session its own start time

## Summary of the change

Harm. One screen failed by chance and had to be repeated, although the change under test was sound. In a full run the same failure would discard the whole run.
Smallest change. No setting orders two records with one start time. The test helper that ends a session writes its own start time, one second after the previous one.
Left out. The rule that picks the newest record. In 66 saved session records of one agent no two with one name share a start time.

## Composition

One helper in tests/integration/subscription-pin-sessions.test.ts. See upgrades/side-effects/account-memory-order.eli16.md.

## Decision-point inventory

None added or changed. The test follows the existing choice of the previous account.

## 1. Over-block

The test no longer fails when two sessions start in the same millisecond. It asserts the same accounts in the same order as before.

## 1b. Simplest robust route

Write a distinct start time in the helper that already saves the ended record. Keep.
Wait until the clock shows a later millisecond. Cut, such a loop has no limit when the clock stands still or is set back.
Add a second sorting rule to the product. Cut, no real tie was found.

## 2. Under-block

A tie between two real sessions of one name would still be decided by file order. None was found in the saved records.

## 3. Level-of-abstraction fit

The defect is in how the test builds its records, so the correction is there.

## 4. Signal and authority

Under docs/signal-vs-authority.md this is a test signal. It gives no permission to act.

## 4b. Judgment-point check

No judgment is involved. The start times are fixed values.

## 5. Interactions

A running record still wins over any ended one, so the older start time affects ended records only. The other test that ends several sessions of one name, tests/unit/interactive-session-pin.test.ts, gives all of them the same account and conversation, so a tie changes nothing there.

## 6. External surfaces

No user interface, service, API or notification changes.

## 7. Multi-machine posture

The test uses its own temporary directory. No other machine is involved.

## 8. Rollback cost

Revert the test change. No data or installation changes are needed.

## Conclusion

Tier 1. The test checks the same behavior without depending on the clock.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change writes a fixed time in a test record and starts no action or retry.

## Evidence pointers

The failed screen reported account A where account B was expected, right after the session was recreated. The product's own selection function was run on 10,000 pairs of ended records in random file order. With one start time for both it picked the older account 4,885 times. With one millisecond between them it never did.

## Related work

Change #4872 added this test together with the rule that a recreated session keeps its last account. Change #2765 added the rule that the newest ended record counts.

## Seen before

- **Searched:** the saved screen receipts for this test file, and the tests that end several sessions of one name.
- **Found:** one failed screen, on this test.
- **Differs:** no earlier change touches the start times in this test.

## Second-pass review

**Reviewer:** Independent reviewer (separate review agent, not an author of the change)

I concur. At commit 003fec91 I read `pickSessionByTmux`, `StateManager` list and save, `previousSessionAccount`, interactive spawn and `selectAccountKeeping`. The cause is possible. Finished records with equal start times keep directory order, and their file names are random UUIDs. If A's record comes first, A at 85% is not under the 80% line, so A is picked instead of B. Only the first recreation is sensitive to this; the other steps give the same account either way. The change removes the tie: ended records get strictly increasing starts, and a running record always wins regardless of start. The test is not weakened. If the preference for the previous account were dropped, or the oldest record chosen, it would still get A and fail. The older start has no other effect here: monitoring is never started, no initial message is sent, and the start is rewritten only as the record becomes completed. Sleeping, or a product tie-break, would not be simpler. I ran no tests.
