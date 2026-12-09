<!-- bump: patch -->

## What Changed

The request ledger (what the owner asked for, and whether it is really done) is folded on the server's main thread. An earlier repair made that fold fast. The server now times each fold, and when one takes longer than 50 milliseconds it counts it, keeps its duration, and writes one line to the server log: "slow request-tracking fold: N ms over M records". The ledger status now shows `slowFolds` and `lastSlowFoldMs` with the store's other counts. A fold that reuses its cached answer is not timed. The note never throws and never delays the fold.

## What to Tell Your User

Nothing changes for you. If the request ledger ever starts slowing the agent down again, it now says so on its own.

## Summary of New Capabilities

The request ledger records any single fold over 50 ms (a counter, the last duration, and one log line).

## Evidence

`tests/unit/intent-alignment-fold-cost.test.ts`, "IntentStore slow-fold warning": a fold at 10 ms and one at exactly 50 ms record nothing; a 75.4 ms fold records once (count 1, 75 ms, one log line) and three cached repeats add nothing; a throwing log writer does not break the fold.
