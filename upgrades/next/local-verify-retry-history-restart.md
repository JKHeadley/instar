<!-- bump: patch -->
## What Changed
Local Verify now keeps its retry history across a restart even when the latest green main check retried a file or finished after main had moved on. The history (which test files needed a second try, and when) is saved with its own proof: the clean main check it started from, the machine, verifier, policy and Node version that wrote it, its write time, and the lease holding. A restart restores it when that proof still matches, both saved holdings are present and the live lease keeps them, and no write is outstanding. Before, the history was saved as unknown whenever the latest green lacked a full-evidence anchor, so after a restart every later main check that retried a file was refused as a baseline, and landings stacked on it were refused too.

Restoring the history never grants credit by itself. A startup receipt for a main check that retried a file now needs the full pair check on its own: the saved history, the full-evidence anchor and the local green must name the same run of that head. A persistence failure now writes an explicit retry-history invalidation into the trust record, which a restart honours until a fresh clean main check has been saved as new history; it also rewrites the history as not known, or leaves a pending marker when that write fails too.

## What to Tell Your User
Nothing to do. After a restart, the merge line should refuse fewer main checks, so landings wait less. Credit rules are unchanged.

## Summary of New Capabilities
None. A fix to how retry history is saved and restored in src/localVerify/LocalVerifyService.ts. Restore refusals keep the `failed` field, with new values for the retry-evidence checks (history-no-holding, history-proof-missing, history-age, history-time-invalid, history-machine and the other identity fields).

## Evidence
tests/unit/localVerify/LocalVerifyService.test.ts: identical retry files on a different head or time of the local green get neither direct credit (startup observation) nor stacked credit (signed-import baseline anchor), while the same run still does; stale, mismatched (machine, verifier, policy, Node, lease), invalidated (persistence failure, pending write) and incomplete evidence is refused with its cause and gives no credit; a genuine later run that repeats a retried file still reads as a repeat after a restart and gives no credit, and a first retry of another file is accepted as the baseline; a persistence failure leaves the history not known on disk or a pending marker. Written without running tests here; expected benefit up to 213 minutes a week, unmeasured.
