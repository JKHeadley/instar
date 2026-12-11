<!-- bump: patch -->
## What Changed
A manual account move made through `POST /subscription-pool/swap` now writes one row to the swap ledger (`state/swap-ledger.jsonl`), the same file the automatic moves already write to. The row has kind `manual` and says whether the move happened (`swapped`), was turned down before any session was touched (`refused`), or went wrong (`failed`). It names the session, the account it left, the account it went to, the machine, and the reason the swap returned. A swap that throws records only the error's class name. The row is written through the existing `SwapLedger` writer. The brake logic (dwell, reversal, failure streaks) ignores `manual` rows when it reloads the ledger, so it behaves exactly as before.

## Why
On 11 December a manual move of `echo-disk-steward` on the Studio stopped the session and left no ledger row. A manual move on the M5 on 8 December left none either. Without these rows, an audit of sessions stopped by account moves can only give a lower bound, and nobody can see manual moves after the fact.

## What Stays the Same
The swap route answers exactly as before. If the ledger cannot be written, the move still goes ahead and the route's answer is unchanged. Automatic moves (proactive, reactive and refresh) write the same rows as before. When the route is called with no target account, the scheduler treats the move as a reactive rescue and may also write its usual `reactive` row; the `manual` row sits next to it and shows that someone asked for the move. No token, credential or message text is ever written.

## What to Tell Your User
Nothing needs telling unless they ask. If they ask why a session restarted, I can now see whether someone moved it to another account by hand, as well as the automatic moves I could already see.

## Summary of New Capabilities
Manual account moves now appear in the swap ledger as rows with kind `manual`.

## Evidence
`tests/unit/manual-swap-ledger-row.test.ts`: a completed move is one `swapped` row; a reason returned before any stop is `refused`; any other reason, including ones added later, is `failed`; a thrown swap keeps only the class name; no row has a field outside the audit set. `tests/integration/subscription-pool-swap-manual-ledger.test.ts`: the real route writes exactly one row for a completed, a refused, a failed and a thrown move, and none for a malformed request. `tests/unit/swap-antithrash-engine.test.ts`: `manual` rows reloaded from the ledger start no dwell, while the same row as `reactive` does.
