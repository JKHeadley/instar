# Needs You never hides a card that waits on you

<!-- bump: patch -->

## What Changed

The owner-admission filter for Needs You no longer hides a "looks done and needs your OK" project wait. Neither the Chief of Staff's row nor its Work Board card is hidden. A Work Board card the board marks as waiting on the person (`with-person`) is never hidden on any client contract (no header, `in-place-v1`, `in-place-v2`), even if its row also says `ownerAction: false`. Schema 1 still combines each project wait with its card, exactly as today. Schema 2 still shows it once, through the card, when both name the same wait episode. Schema 2 also folds rows of one source that have the same words, the same detail and the same link into one row with its count, the same way schema 1 does. The feedback page's two model approvals are two different asks, so on Needs You each now has its own title ("Feedback: approve the model that sorts incoming reports" and "Feedback: approve the model that picks reports to fix"); no fold on any contract or client merges them.

The read-only replay (`GET /needs/owner-admission/replay`) adds `summary.withPersonHiddenV1` and `summary.withPersonHiddenV2`, plus a `boardWithPerson` fact on each Work Board row. Both counts must be 0 before the filter is switched on.

The filter stays off by default. No setting changes.

## What to Tell Your User

None until the Needs You filter is switched on. After that, the list will still show every project that waits on your sign-off.

## Summary of New Capabilities

None.

## Evidence

On 20 December an independent review of the off-state list found that both projections hid four of the owner's own project decisions: topic management, feature maturation, the Instar App and the virtual machine. They also hid two other project waits. The read-only replay counted none of these as lost, because the hide was deliberate.

This change was replayed read-only against the Studio's live reads. Today's list had 18 rows at the last replay. Schema 1 now shows 13 and schema 2 shows 13, against 6 and 7 before. All six project waits are present once in each projection. The two feedback approvals are two rows in every projection. `withPersonHidden` is 0 on both contracts. The only rows still removed are the five agent-owned repository inventory rows. Unit tests cover the provider, the composer floor, the schema 2 fold and a replay of the six live project shapes.
