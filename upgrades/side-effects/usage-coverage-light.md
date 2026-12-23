# The cost page no longer makes the server count every request: side effects

**Change class:** correction — corrects: observed: on 2026-12-23 at 06:28 PT one read of the usage coverage stopped the whole server of one computer for 16.7 seconds, and every opening of the cost page makes the same read — surface: opening the cost page no longer makes the server count every request row

Tier 1. Runtime files: src/monitoring/usageReadModel.ts, src/server/usageRoutes.ts and src/monitoring/UsageLedger.ts. Test files: tests/unit/UsageLedger.slice4.test.ts and tests/e2e/unified-usage-ledger-alive.test.ts.

- **Harm removed.** The read goes through the table of all requests three times and the table of pairs once, on the server's main thread. Counted: one stop of 16.7 seconds, caused by a read by hand. How often the cost page is opened was not counted.
- **Smallest change.** The ordinary answer does not compute the three figures behind the scans of the request table. `?full=1` computes them. The pairs are counted from their index.
- **Which setting removes it.** None, short of switching the whole ledger off.
- **Left out on purpose.** A cache, a new index, a background thread, and any change to the page. The full answer still blocks.
- **Over-block.** Nothing is blocked.
- **Under-block.** `?full=1` stops the server as before. So does `GET /usage/account-mismatches`, which scans the same table; only a person or an agent asks for it.
- **Missing is not zero.** A figure that was not computed is absent, and `leftOut` names it with the way to get it.
- **Who asked for the full figures.** Every caller in the repository was read. The cost page is the only caller outside the tests, and it uses none of the three. No job, script or hook asks. No test reads them from this route.
- **Pairs.** Disputed tokens are written together with the state "disagreement". Later calls can move such a pair to "ambiguous" or "open" without clearing them; only settling sets them back to zero. So the sum over these three states is the whole sum.
- **Written instructions.** The text agents receive does not name the three figures, so it stays. Two design documents name the folder-only share and the mismatch total as part of the coverage. That is still true with `?full=1`; the documents are not changed.
- **Layer and authority.** The read model already decides what an answer holds. No new authority. See docs/signal-vs-authority.md.
- **External surfaces.** The ordinary answer of one route loses three fields and gains one. A script outside this repository that reads one of them finds it missing and has to add `?full=1`.
- **Multi-machine posture.** Proxied on read, as before: a standby passes the question on to the lease holder with its query, so `?full=1` arrives there. If only one of the two has this version, the holder's version decides the answer.
- **What the page still reads.** Its other reads from this ledger took at most 11 milliseconds on the same database. Its reads from two other ledgers were not measured.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the ledger and its read model, open and landed pull requests on the usage ledger, and every use of the route and of the three figures.
- **Found:** two landed repairs took the reading of transcript files off the main thread (#3136, #3999). Both concern writing the ledger.
- **Differs:** this is the reading side, which nobody had measured on a large ledger.

## Constitution check

One run on this record, completed, three possible violations.

- **Rule 77, the user experience.** `?full=1` and the list of account mismatches still stop the server while they count. True, and named above. Nothing asks for them by itself, and before this change every opening of the cost page paid that price.
- **Rule 62, live proof.** The measurement was made outside the server. True. The title and the claims were narrowed after this run to what was measured. After the install the cost page is opened on a live server and its freeze log is read.
- **Rule 123, team posture.** Who may read these routes does not change: they need the agent's own key, as before. The ordinary answer shows less than before, and no figure is added.
