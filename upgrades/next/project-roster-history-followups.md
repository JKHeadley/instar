# Roster daily record: steadier pool and file reads

<!-- bump: patch -->

## What Changed

Four follow-ups to the roster daily record, which stays off by default.

- The pool history read now says why a machine is missing. A machine that did not answer, or has no address, and also shows no recent heartbeat is named with the reason `offline` (or `offline-no-address`). The answer stays `complete: false`, and a new `completeExceptOffline` is true when every gap is such a machine, so a retired machine's gap can be told apart from a live one that failed. Every machine with an address is still asked, because a live machine can show no heartbeat right after a restart. A machine that answered with an error is up, so its reason names the answer (for example `http-404` or `starting`) and is never excused as offline. A Cloudflare tunnel's own 520-530 error page is not the machine answering, so it counts as unreachable. The master key is sent only to addresses the credential guard allows; a refused address is named `url-refused`.
- The local history read takes the current file and its archives as one snapshot. A rotation during the read is retried once, so no run is shown twice or missed. A second rotation marks the answer `rotating` and `complete: false`; the local answer now carries `complete`.
- Each caller of the cached roster read now gets its own deep copy of the rows, so one caller can never change what the next one reads.
- `scripts/project-roster-compare.mjs` now applies the same line-shape checks as the server reader, so the two never count a different set of runs.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

- `completeExceptOffline` and the `offline` / `offline-no-address` reasons in `GET /projects/roster-inventory/history`.
- `complete` and `rotating` on each machine's local history answer.

## Evidence

- Unit: `tests/unit/project-roster-journal.test.ts` covers the snapshot read (quiet, one rotation mid-read, repeated rotation) and the script's line-shape check.
- E2E: `tests/e2e/project-roster-inventory-alive.test.ts` checks that a caller's change to its copy never reaches the cache.
- Integration: `tests/integration/project-roster-history-route.test.ts` covers a machine with no recent heartbeat (still asked, named offline), a retired machine with no address, an online machine with no address, a peer that answers 404 (named `http-404`, never offline), a peer that answers 200 with a body that is not JSON (`malformed`), a Cloudflare tunnel's 530 page for a machine with no heartbeat (`offline`), and an address the credential guard refuses (`url-refused`, no key sent).
