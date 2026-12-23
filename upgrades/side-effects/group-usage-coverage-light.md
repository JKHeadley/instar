- **Harm:** opening the console's cost page, or any read of the usage coverage, stopped the whole server while it went through every request row; measured once at 16.7 seconds, on a ledger of 1.7 GB.
- **Smallest change:** the ordinary answer leaves out the three figures that need those rows and that the page never showed; `?full=1` still gives them, and the pairs are counted from their index. No setting removes this harm short of switching the ledger off.
- **Left out on purpose:** a cache, a new index, a background thread, any change to the page; the full answer still blocks.

# Side-Effects Review — Group: the cost page no longer makes the server count every request

**Version / slug:** `group-usage-coverage-light`

**Change class:** correction — corrects: observed: on 2026-12-23 at 06:28 PT one read of the usage coverage stopped the whole server of one computer for 16.7 seconds, and every opening of the cost page makes the same read — surface: opening the cost page no longer makes the server count every request row

## Summary of the change

The ordinary answer of `GET /usage/coverage` no longer reads every request row. Tier 1, three runtime files.

## Composition

The single member is upgrades/side-effects/usage-coverage-light.md, with its plain record upgrades/side-effects/usage-coverage-light.eli16.md and its release fragment upgrades/next/usage-coverage-light.md.

## Decision-point inventory

*(none)* The change gates nothing. What an answer holds follows from one query parameter.

## 1. Over-block

Nothing is blocked.

## 2. Under-block

`?full=1` and `GET /usage/account-mismatches` still scan the table. No page, job or script asks for them by itself.

## 3. Level-of-abstraction fit

The read model already builds this answer. Simplest sound route: do not compute there what nobody reads.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The cost page is the only caller in the repository outside the tests, and it uses none of the three figures. A figure left out is absent, never zero, and the answer names it.

## 6. External surfaces

The ordinary answer of one route loses three fields and gains one, `leftOut`. A script elsewhere that reads one of the three has to add `?full=1`.

## 7. Multi-machine posture

Proxied on read, as before: a standby passes the question with its query to the lease holder, and a test shows it for `?full=1`.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

On the same database the answer took 1.6 to 2.5 seconds before and 10 to 13 milliseconds after. The proof on a live server follows after the install.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No self-triggered action is added or changed. No registered class names a read that blocks the server.

## Evidence pointers

tests/unit/UsageLedger.slice4.test.ts and tests/e2e/unified-usage-ledger-alive.test.ts.

## Seen before

- **Searched:** the history of the ledger and its read model, open and landed pull requests on the usage ledger, and every use of the route and of the three figures.
- **Found:** two landed repairs took the reading of transcript files off the main thread (#3136, #3999). Both concern writing the ledger.
- **Differs:** this is the reading side, which nobody had measured on a large ledger.

## Constitution check

One run on this record, completed, three possible violations.

- **Rule 77, the user experience.** `?full=1` and the list of account mismatches still stop the server while they count. True, and named above. Nothing asks for them by itself, and before this change every opening of the cost page paid that price.
- **Rule 62, live proof.** The measurement was made outside the server. True. The title and the claims were narrowed after this run to what was measured. After the install the cost page is opened on a live server and its freeze log is read.
- **Rule 123, team posture.** Who may read these routes does not change: they need the agent's own key, as before. The ordinary answer shows less than before, and no figure is added.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS on the source, with one correction, which is taken.

The first form summed the disputed tokens of pairs in the state "disagreement" only. A later call can move such a pair to "ambiguous" or "open" without clearing them, and the cost page would then have shown too few uncertain tokens. The sum now covers these three states and equals the old one; only a settled pair is always zero.

Read: the whole patch, the three records, every use of the four changed or called functions, and what the cost page reads. Figures that were not computed are absent and named, never zero. Types passed with the first form of the patch applied to the base.

The reviewer ran no tests and did not repeat the timings.
