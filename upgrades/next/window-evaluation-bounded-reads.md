# A window check stops reading its files again for every duty

<!-- bump: patch -->

## What Changed

One evaluation of a work window's duties read every driver file again for each duty, and the whole ledger and message store again for each evidence record. Each checker now reads them one time and shares the result within that evaluation. The next evaluation reads everything again. The checks themselves do not change.

## What to Tell Your User

Nothing changes that you will see. While a long work window is open, the agent's server spends less time on its regular check.

## Summary of New Capabilities

None. Window checks behave as before.

## Evidence

Profile of window-lifecycle-production-wiring.test.ts (Studio, 2026-12-20, its first 144 busy seconds): 68% went into taking the executor snapshot again for every duty, nearly all of it reading driver files, and 19% into loading the ledger again for every evidence record. With the change the test took 6.17 s on the M5, against 140.64 s without it, one run each.
