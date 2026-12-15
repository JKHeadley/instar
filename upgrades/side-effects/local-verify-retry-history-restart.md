# Side-Effects Review — Retry history survives a restart from its own evidence

**Version / slug:** `local-verify-retry-history-restart`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** Identity and security levels (design and code reads)
**Change class:** correction — corrects: observed: on 12 Dec 2026, 12 of 18 green local main checks were refused as a baseline with retry-history-unknown and the restore was refused 10 times, because a late or retried green replaced the retry anchor without full evidence and the history was then saved as not known — surface: Local Verify retry-history persistence and restore, and the startup receipt retry arm

## Summary of the change

`persistEqualTreeRetryHistory` wrote `known: true` only while the trust anchor had `fullEvidence`. Every local green that covers its start replaces the anchor, and only a current, retry-free (or first-retry with known history), fully matching run gets full evidence back. So a late green, or a repeat retry, made the saved history unknown, and the next restart refused it. With the history unknown, later main checks that retried a file were refused as a baseline, and landings stacked on them were refused (`landing-parent-not-last-green`).

The change, all in `src/localVerify/LocalVerifyService.ts`:
- The saved history gains an optional `proof` (machine, verifier, policy, Node at write time). `known` is saved whenever the process knows the history from a clean origin (`equalTreeCleanMain`), with or without a full anchor. The anchor is still saved beside it.
- `restoreEqualTreeRetryHistory` makes the history known from that evidence: clean origin present, both stored holdings present and `holdingDecision === 'keep'` against the live held lease, proof present and equal to this process, write time valid and inside the existing 2.5 h cap (`PEER_TRUST_LIMITS.refreshCapMs`), clean origin not after the write, every not-clean file of the local green in the saved rows, no pending marker, no future or malformed row. Files written before the field existed read the identity from a full-evidence anchor.
- The latest green and the anchor stay paired as before (`saveGreenMain` unchanged). The old anchor is not frozen.
- `startupAnchorHistoryValid` (used at the startup observation and at the signed-import baseline anchor of a restored credit) no longer accepts retry file membership alone on its retry arm. It also needs `fullRetryReceiptPaired`: the old full restore condition (saved anchor, trust anchor and local green name the same run of that head; identity; both holdings kept; receipt age; clean origin; rows cover the not-clean files).
- `failEqualTreeRetryHistoryPersistence` now writes an explicit invalidation, `retryHistoryInvalidatedAt`, into the same trust write that strips the anchor's full evidence (type in `src/localVerify/peerTrust.ts`). Restore refuses with `failed: trust-retry-invalidated` while it stands. It is lifted only after a clean main established in a later process state (a current clean run or a clean late parent, never a restored one) has been saved and synced as known history. The history is written before the trust field is removed, so a crash between the two leaves the invalidation standing. Before, stripping the anchor's full evidence was what made the restore refuse.
- The same failure also rewrites the saved history as not known, and writes a pending marker when that write fails and none exists. These are extra layers; the trust invalidation alone is enough to refuse.
- Every restore refusal carries the B16 `failed` field, now including `pending-attempt` and `invalid-or-future-entry`.

## Decision-point inventory

- Retry-history restore — modify — known from its own evidence instead of from the full receipt.
- Startup receipt retry arm — modify — now requires the full pair check.
- Persistence failure — modify — writes an explicit invalidation into the trust record, and also reaches the history file.
- Invalidation lift — add — only after fresh clean evidence is durably saved as known history.
- Credit eligibility, age and budget, repeat-retry invalidation, late-parent adoption, pending-marker handling — preserve.

## 1. Over-block

- A history last written more than 2.5 hours before a restart is refused, where before only the receipt age counted. This is the existing cap applied to the evidence.
- A saved history without a stored holding is now refused (before, a missing history holding read as keep). It costs the existing fallback: retry history starts unknown until a clean main check.
- A retrying startup receipt now needs the pair in the startup check itself; before, the restore enforced it. Same outcome for a sound receipt.

## 2. Under-block

- Restoring known history lets a later main check with a first retry become the baseline, as it could in the process that wrote it. That is the intended effect. A repeat retry of a saved file is still refused, and the rows are those every later attempt rewrote under the pending-marker rule.
- Peer-run retries are remembered in memory and saved only by local writes, as before.
- The history file is a plain local file, as before. An edited file could claim known history; it still cannot create credit, because credit needs the full-evidence anchor and the pair.
- When the trust invalidation is written, a restart refuses the history even if the not-known rewrite and the pending marker both fail. If every storage path fails, including the trust write, nothing can be recorded; the old code had the same limit.
- A broken lease holding resets the trust state and drops the invalidation with it. The saved history then names the old holding and is refused on that check.

## 3. Level-of-abstraction fit

The same service, the same files and the same functions. No new file, route or setting.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No new authority. Exact comparisons and an existing numeric bound decide what is restored. Restoring history never grants credit.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment. Every condition is an equality or an existing bound.

## 5. Interactions

- **Startup credit (#4615):** consumes the restored history at two places (the startup observation and the signed-import baseline anchor). Both go through `startupAnchorHistoryValid`, whose retry arm now enforces the pair itself, so a different head or time with identical retry files gets neither direct nor stacked credit.
- **Late-parent adoption:** unchanged. It still writes the full anchor and makes history known for a clean parent; its restart path is tested.
- **Retried-main baseline (two-run fallback):** runs only while the history is unknown, so a restored history skips it, as in the writing process. It still saves `cleanMain: null`, which saves the history as not known.
- **Repeat retry:** still strips the anchor and the credit receipt. The saved history stays known with the repeated file, so a restart still reads the next retry of it as a repeat.

## 6. External surfaces

`flaky-history.json` gains an optional `proof` object inside `equalTreeRetryHistory`, and `peer-trust.json` gains an optional `retryHistoryInvalidatedAt` time. Older code ignores both. A new audit row, `equal-tree-retry-history-invalidation-cleared`, records the lift. The `equal-tree-retry-history-restored` audit row gains `cleanHead`, `writtenAt` and `anchorFullEvidence`; its `headSha` and `finishedAt` may now be null. Refusal rows carry `historyAgeMs` in place of `receiptAgeMs`.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local, bound to one machine and one unbroken lease holding, as before.
machine-local-justification: lease-holding-locality — the history records this machine's own runs under its own lease holding.

## 8. Rollback cost

Revert the commit. Older code ignores the extra field and saves the history as before. No migration.

## Conclusion

A restart keeps the retry history that a late or retried green used to erase, without restoring or extending any credit. Expected up to 213 minutes a week of refused stacked landings, unmeasured; the live cause on the build machine is not yet confirmed by a post-install `failed` value.

## Seen before

- **Searched:** the restart-credit and durable-retry-history records, Git history of `restoreEqualTreeRetryHistory`, and the retry-history restart proposal.
- **Found:** #4615 (merged commit f7fe89c695) added the saved main-credit receipt and its startup check, and consumes the restored history; #4602 made the retry history durable.
- **Differs:** #4615 does not change the restore (the function was the same before and after it). This change makes the restore independent of the anchor and moves the pair check into the startup receipt retry arm that #4615 uses.

## Second-pass review

**Reviewer:** Identity and security levels session (non-author), static reads on 14 Dec: design CONCUR; code read held one persistence-failure case (a successful trust invalidation followed by two failed fallback writes), fixed in the next cut; CONCUR on the final cut.

## Evidence pointers

- `tests/unit/localVerify/LocalVerifyService.test.ts`, suite "protected main equal-tree verification credit": the retrying startup receipt cases (same run, different time, different head), the evidence cases (stale, machine, verifier, policy, Node, lease, missing holdings, incomplete rows, no clean origin, no proof, persistence failure, pending write), the genuine later full run across two restarts, the two persistence-failure tests, and the trust-invalidation test (trust write succeeds, history rewrite and marker creation both fail, restart refuses with `trust-retry-invalidated` and gives no credit, a fresh clean run lifts it, and a further restart restores).
- Same file, nested suite on the late clean parent: the stacked-credit cases on a retrying parent receipt (same run, different time, different head) and the evidence cases, plus the updated B16 cause tests (`history-age`, `history-verifier-version`, `history-policy`).
- Written without running tests, type checks or lint; syntax-only checks.
