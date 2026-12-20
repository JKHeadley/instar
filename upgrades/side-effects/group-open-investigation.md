# Count scheduled investigations on case opening

**Change class:** correction — corrects: observed: a queued failure investigation spent its limited attempts without a started session — surface: scheduled investigation reservations and the holder's case-opening transaction

This group carries the change described in open-investigation.md.

unbounded-self-action: none

## Decision points

The existing authenticated claim route accepts a reservation or the opening of one held case. Only the holder can authorize an opening. Each receipt is bound to a case, occurrence and expiry. A start rotates the receipt. A pending reservation prevents a competing diagnosis for up to thirty minutes. Context edits remain available. The current version check protects writes after opening.

## Effects and limits

The queue omits incompatible holders before selection. An older scheduler sending an empty claim still consumes an attempt immediately. Upgrading both ends is necessary. A timed out pooled read allows one local read. No uncertain mutation is retried. The existing installer refreshes the shipped job and script. An additive launch journal preserves streak and expiry without storing receipt secrets. A third unopened reservation means a day of cooldown even though the receipt still expires in thirty minutes. It cannot reopen an exhausted investigation. No backfill changes historical counts.

## Signal and authority

A timeout is a sign of incomplete coverage. It never implies that there are no failures. Neither a claim nor an opened case proves resolution. Verification evidence and the prior three-attempt brake still apply. The timer limits entry to three cases twice an hour. The third spent attempt still generates the existing attention item. Rollback leaves additive history unused and retains spent counts and outstanding queue deadlines.

## Second-pass review

**Reviewer:** timer_review, independent Codex reviewer. The reviewer requested a mandatory opening, separate launch protection and compatible holder selection, then approved the corrections. The local routing clarification and coverage for pool timeout and mixed versions were added in response to the review.

## Seen before

Searched: I checked the latest 1,000 commit subjects through aa22e308 for failure investigations and investigation attempts and reviewed the case ledger.
Found: On 2026-12-20 ten cases had reached the attempt limit while still at initial capture.
Differs: A scheduled worker now spends an attempt when it opens a case. An unused reservation expires without charging the case.
