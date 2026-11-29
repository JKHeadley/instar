# Side-Effects Review — Chief of Staff lease check verifies newest renewals first

**Version / slug:** `cos-lease-verify-newest-first`
**Date:** `2026-11-29`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see the Second-pass review section)`

## Summary of the change

`deriveLeaseExpiry` (`src/core/ChiefOfStaffStore.ts`) answered "when does the operator lease expire?" by verifying the signature of every renewal ever recorded. Each verification ran the production verifier, which reads the peer's public key from disk (`getSigningPublicKeyPem`, synchronous) and runs an Ed25519 verify. All of this was on the event loop, O(history), and ran on every Chief of Staff status read, including GET /capabilities at each session start. Profiles on 2026-11-29 put it at about 1 s on the Studio.

Changes:
- `deriveLeaseExpiry` collects plausible renewals (future ones beyond the clock tolerance are counted and skipped, as before), sorts them newest first, and verifies in that order until the first valid one. Its `renewedAt` is the answer. The result is identical to the full scan, because the answer is the maximum `renewedAt` over valid renewals.
- `cachedKeyLookup` (new, same file) wraps the key lookup with a 30 s per-machine cache. `src/commands/server.ts` uses it for the Chief of Staff loop's `verifyRenewal`.
- Tests in `tests/unit/ChiefOfStaffStore.test.ts`.

## Decision-point inventory

- Operator lease liveness (`deriveLeaseExpiry`): modify, in cost only. It reaches the same decision, newest valid renewal plus lease hours, with fewer verifications.
- `LeaseState.ignored`: modify, in meaning. It now counts future-dated renewals plus invalid renewals newer than the accepted one. Invalid renewals older than the accepted one are no longer verified, so they are no longer counted. Its documentation is updated. No code makes a decision from `ignored`; the loop's status uses only live, expiresAt and renewedAt (`ChiefOfStaffLoop.ts:553`). It is visible to API clients as a diagnostic number, because `checkIn` returns the whole lease state (`ChiefOfStaffLoop.ts:775`) and the console and mobile check-in routes send it (`routes.ts:10305`, `mobileConversationRoutes.ts:923`). For a caller that reads it, the count can be lower than before. The one test that asserts it keeps its value.

---

## 1. Over-block

No new rejection. A renewal the full scan accepted as the newest valid one is still found first, because it is the newest valid one.

---

## 2. Under-block

- Same as before: a renewal is accepted only if its signature verifies. Forged newer renewals are verified, rejected and counted before the accepted one is reached.
- An attacker who floods the journal with many forged renewals dated just under the clock tolerance makes the check verify all of them before reaching a valid one. That is the same cost as today's full scan, so it is not new. Writing journal records already requires a replicated-store write from a paired machine.
- The key cache can hold a rotated key for up to 30 seconds, and staleness cuts both ways:
  - a renewal signed with the **new** key fails verification, so the next older valid renewal decides and the lease looks older. That is the safe direction: the Chief of Staff pauses sooner.
  - a renewal signed with the **old, replaced** key still verifies during the window, so the lease could look newer. That needs a compromised old key plus a write into the replicated journal, and the next lookup after 30 seconds rejects that renewal for good.
  Revocation is unaffected: `getSigningPublicKeyPem` (`MachineIdentity.ts:925-938`) reads the identity file and never consulted revocation, so the cache weakens nothing there. A cached missing key (a newly paired machine) fails safe.

---

## 3. Level-of-abstraction fit

This is the right layer: the pure derivation function and its single production verifier wiring. The caching sits in a small pure helper with an injected clock, so it is testable without the server.

---

## 4. Signal vs authority compliance

No change in authority. The lease check already decides whether the Chief of Staff runs, and it decides the same way.

## 4b. Judgment-point check

No new judgment point. "Newest valid renewal" is an invariant, unchanged.

---

## 5. Interactions

- `ChiefOfStaffLoop.lease()` callers (status, tick, run gates at `ChiefOfStaffLoop.ts:553/775/796/1171/1256`) get the same `live`, `expiresAt` and `renewedAt`.
- The replicated journal union is read the same way. Only the order of verification changes.
- `getSigningPublicKeyPem` is called less often. Its other callers are unaffected, because the cache is local to the Chief of Staff verifier.

---

## 6. External surfaces

- GET /capabilities and GET /chief-of-staff return the same content, faster.
- No other agent or machine sees a difference, apart from the server being responsive during session starts.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

- **The lease derivation: unified,** unchanged. Every machine derives the lease from the same replicated union with the same rule.
- **The key cache: machine-local by nature, not a feature surface.** It is a 30 s in-process memo of a file read.
- No notices, durable state or URLs.

---

## 8. Rollback cost

Pure code change. Revert and ship a patch: no state, no migration, no agent repair.

---

## Conclusion

This removes the O(history) synchronous signature work from every Chief of Staff status read, one confirmed contributor to the Studio's session-start freezes, while computing exactly the same lease. Clear to ship after the second-pass review.

---

## Second-pass review (if required)

**Reviewer:** independent general-purpose reviewer subagent (fresh context; read the diff, `ChiefOfStaffLoop.ts`, the check-in routes and `MachineIdentity.ts`), 2026-11-29 11:11 PT.

**Verdict:** Concur with the review, after two corrections to this artifact (no code change).

Findings and handling:
- **Result identity confirmed.** Both versions filter in the same order. The sort is stable since ES2019, so ties on the same instant keep input order, and the first valid renewal is the same entry the old strict-greater scan kept. Tests added: tie handling, and a 200-run comparison against a reference full scan.
- **`ignored` is returned by the check-in routes** (console and mobile) as a diagnostic number. Section "Decision-point inventory" is corrected; no decision reads it.
- **Key staleness cuts both ways.** A rotated-away old key can keep verifying for up to 30 s. Section 2 is corrected, and revocation is unaffected because `getSigningPublicKeyPem` never consulted it.
- **Wiring confirmed.** `storeMod` and `meshIdMgr` are in scope, and the cache is created once outside the closure.

48 of 48 tests pass in `tests/unit/ChiefOfStaffStore.test.ts`; tsc is clean.
