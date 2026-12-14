<!-- bump: patch -->
## What Changed

When the Local Verify service starts and refuses to reload its saved retry history, the `equal-tree-retry-history-restore-refused` line in its log now names the first check that failed, in a new `failed` field: for example `receipt-verifier-version` (the saved history came from another verifier version) or `receipt-age` (the saved local main receipt is 2.5 hours old or older, with `receiptAgeMs`). The `reason` value is unchanged, and so is the decision to restore or refuse.

## What to Tell Your User

Nothing changes in how the test line runs. After each restart the log now says why the saved retry history could not be reused, so the cause of the extra waits after an update can be fixed.

## Summary of New Capabilities

The cause of a refused retry-history restore can be read from the Local Verify log.

## Evidence

Unit tests restart the service in three ways: past the receipt age cap (names `receipt-age`), on a new verifier version (names `receipt-verifier-version`), and inside the cap on the same version (still restores, no refusal line). On 12 and 13 Dec every one of six restarts refused the restore with only `receipt-or-identity-mismatch`.
