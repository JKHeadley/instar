# Count an investigation when someone starts looking at the case

**Change class:** correction — corrects: observed: a queued failure investigation spent its limited attempts without a started session — surface: scheduled investigation reservations and the holder's case-opening transaction

When you point out a failure, a scheduled worker can investigate that occurrence three times. The limit keeps it from spending all day repeating the same work. Previously, it spent an attempt just by taking a place in the queue. A busy machine could use all three chances before a worker opened the case.

The scheduler now holds a place for thirty minutes. A worker opens one case at a time. The machine keeping that case checks the receipt, counts one attempt and returns the case in the same request. Repeating a receipt cannot count a second time. If nobody opens the case, the receipt expires without using an attempt. Three unused holds leave room for other cases for a day. The case stays visible.

This does not certify that an investigation found a fix. That still requires a saved result and evidence that the repair worked. Machines that only understand the old request must update before they can take part in the new reservation process. Previously spent attempts remain on the record.

## Seen before

Searched: I checked the latest 1,000 commit subjects through aa22e308 for failure investigations and investigation attempts and reviewed the case ledger.
Found: On 2026-12-20 ten cases had reached the attempt limit while still at initial capture.
Differs: A scheduled worker now spends an attempt when it opens a case. An unused reservation expires without charging the case.
