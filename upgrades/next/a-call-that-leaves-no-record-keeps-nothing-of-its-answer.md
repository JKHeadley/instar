# A call that must leave no record keeps nothing of its answer either

## What Changed

When an AI reads a feedback report that can be taken back, the local record of its decisions no longer keeps the beginning of the answer. It still notes that the call ran, with which model, how long it took and what it cost.

## What to Tell Your User

Nothing to announce. If somebody asks: a report that is taken back does not remain in the record of what the AI answered.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change exactly the five new cases of the 18 in the test file fail: each finds an invented word of the answer in the stored file. With the change all 18 pass. The cases use the real router, the real recorder and a real file in a folder of its own, and read the file afterwards. Four ways in which an answer could get in are tried: an answer nobody can name, a check that fails while naming it, a check that keeps its whole input and answer, and a reference taken out of the answer. In each of them the same call without the mark still stores the answer. The fifth case sorts an invented report through the real sorting.
