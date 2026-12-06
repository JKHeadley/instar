# Side-Effects Review — Level 1 reader release

**Version / slug:** `level1-reader-release`
**Date:** `2026-12-03`
**Author:** `echo`
**Second-pass reviewer:** `a fresh independent reviewer subagent, 2026-12-03 21:14 PST (CONCUR)`
**Change class:** `Change class: capability — ladder: not applicable: reader release only; nothing writes a device or telegram proof or a level1-endorsement record, so there is no switch to climb (the writers are dark behind LEVEL1_DEVICE_WRITES = false, project rows 5c and 5c-e)`

## Summary of the change

This is the first pull request of `docs/specs/level1-everyday-answers.md`, the reader release it names under Delivery: "the By parser accepts device and telegram, the level1-endorsement kind is registered and readable, and nothing writes either." Files: `src/core/WorkCardStore.ts` (`By.proof` widened to `ByProof = 'pin' | 'presence' | 'device' | 'telegram'`, `vBy` accepts exactly those four); `src/core/workBoardViews.ts` and `dashboard/console/work-model.js` (the approval-source label reads "your phone (one tap)" for `device` and "a Telegram button" for `telegram`, spec §3 "Record"); a new replicated kind `level1-endorsement` (`src/core/Level1EndorsementReplicatedStore.ts`) wired into `CoherenceJournal.ts` (kind list, sequence, retention, rate caps), `JournalSyncApplier.ts` (feature evidence name), `ReplicatedStoreReconcilerWiring.ts` (allowlist reason), `resolveStateSyncStores.ts` (store on with the device-key ledger, `level1Endorsement.enabled: false` kill switch) and `src/commands/server.ts` (registration); and a verifying reader (`src/server/level1EndorsementReader.ts`) that nothing in production calls yet. Shared vectors pin the signed bytes in `tests/fixtures/level1-endorsement-vectors.json`.

## Decision-point inventory

- `WorkCardStore.vBy` (work-card record schema) — modify — accepts two more proof values; every other value is still refused.
- `workBoardViews.byJson` approval-source label — modify — two more display words; unknown proofs still read "console PIN" as before.
- `verifyLevel1Endorsement` / `createLevel1EndorsementReader` — add — an exact cryptographic and ledger check (invariant, spec "Decision points touched": "Does a device-domain signature verify…" is the same class); no caller in production in this release.
- `resolveFinalStateSyncStores` — modify — adds the `level1Endorsement` store where `mobileDeviceKeyLedger` is on.
- `ProjectAppCustomFold` owner-approval check and the Antigravity internal-key ask — pass-through — both still require `proof === 'presence'` by name, so `device` and `telegram` grant nothing there.

---

## 1. Over-block

The endorsement schema is strict on shape (64-hex agent id, a UUID-like device id, the `XXXX-XXXX-XXXX-XXXX` fingerprint form, an `activation:<keyHash>:<deviceId>:<machineId>` row id, an ISO time with no whitespace, base64url keys). A future writer that formats a field differently (for example a lower-case fingerprint) would have its record refused by the applier. The shared vectors pin the exact forms for the server and the app, and nothing writes the kind in this release, so no record can be refused today. The work-card parser refuses nothing it refused-to-accept before; it only accepts more.

---

## 2. Under-block

The reader treats any activation row of the device's current, unrevoked pairing as "the" activation, rather than one canonical row: several machines may each hold an activation row for the same pairing (boot reconciliation backfills one per machine). Every such row activates the same key and revocation is per pairing, so this admits nothing a single canonical row would refuse. If two unrevoked pairings of one device id tie on activation time, the reader treats neither as current (fail closed). The reader does not itself check that the presence key is the device's current approver key; `endorsementCovers` does that for the caller, and the writer pull request (row 5c) must call it at challenge and commit, as the spec requires. <!-- tracked: project row 5c (writer PR 1), docs/specs/level1-everyday-answers.md §1 -->

---

## 3. Level-of-abstraction fit

The kind follows the existing replicated-store substrate exactly (registration, `ReplicatedRecordEmitter`, `ReplicatedPeerStreamReader`, `ReplicatedStoreReader` union with tier `'low'` through `tierOf`), like `work-board-notice` and `mobile-device-key-ledger-row`. Verification reuses the existing primitives rather than re-implementing them: `deviceFingerprint` and `keyHashOf` (`MobileDeviceKeys.ts`), `ledgerRowId` and the ledger's rows (`MobileDeviceKeyLedger.ts`), and the approver module's possession proof `proveCandidatePresenceKey` (`mobileApprover.ts`), which keeps the approver ratchet (`identity-piece3a-approver-ratchet.test.ts`) intact: no new file verifies a presence signature directly or reads a device record's presence key. The schema checks shape only; the crypto lives in the reader, so a bad signature never stalls the stream.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context (LLM-backed with recent history or equivalent).
- [ ] ⚠️ Yes, with brittle logic — STOP.

In this release nothing consults the reader, and the widened parser grants nothing (approval validity does not read `proof`; the two checks that need Face ID name `presence`). When the writer lands, the reader is an exact cryptographic and record binding, an invariant under the spec's "Decision points touched" table, not a judgment.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The endorsement check is an enumerable invariant (signature verifies over fixed bytes, hash equality, ledger row present and unrevoked and current, fingerprint equality), declared as such in the spec's Decision points table.

---

## 5. Interactions

- **Shadowing:** none. The parser change runs inside the existing work-card schema; nothing runs before or after it that depended on the refusal.
- **Double-fire:** none. Nothing emits the new kind.
- **Races:** two machines endorsing one device at once resolve to the latest record with a divergence flag (tier `'low'`); a tap whose key does not match the winner is not covered (`endorsementCovers`). Unit test covers it.
- **Feedback loops:** none. The reader reads; it writes nothing and triggers nothing.
- **Older readers:** a machine on an older build does not know the kind and skips its stream without marking anything suspect (`JournalSyncApplier.ts` unknown-kind path). A `device` work-card record on an older build would still stall the Work Board stream there, which is why this reader release ships before any writer (spec Multi-machine posture rule 1).

---

## 6. External surfaces

- Other agents on the same machine: none.
- Install base: the coherence-journal advert gains one more kind (`level1-endorsement`, `lastSeq: 0`); peers that do not know it ignore it.
- External systems: none.
- Persistent state: a new journal file per machine is created only when a record is emitted; nothing emits one in this release.
- Timing: none.
- **Operator surface:** no operator-facing action is added. The label words change only for proofs nothing writes yet.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

`dashboard/console/work-model.js` changes one lookup table: the console's "proved by …" line gains words for two proofs that no record carries yet.

1. **Leads with the primary action?** Unchanged; no layout or action moves.
2. **Zero raw internals as primary content?** Yes: the new values read "their phone (one tap)" and "a Telegram button", never the stored enum.
3. **Destructive actions de-emphasized?** Unchanged; no action added or moved.
4. **Plain language + phone width?** Plain words; no layout change, so phone width is unaffected.

---

## 6c. Delight the user (Delight the User standard)

The change adds display words to the existing "proved by" line on a card's history; nothing a person sees moves today, because no record carries `device` or `telegram` until the writer pull requests and the flip.

- Screenshots: no visible change — the console gains words for two proof values that no stored record carries yet; layout, styles and every current label are unchanged.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Replicated.** The endorsement is its own coherence-journal kind, `level1-endorsement`, keyed by device id, carried by journal sync, and re-verified by every reader from replicated data alone (the record carries the presence public key and the signature; the device-key ledger replicates on the same condition). The work-card proofs ride the existing replicated Work Board stream. No user-facing notices, no URLs, no status surfaces are added or changed. Durable state: the endorsement record, agent-wide, never machine-local, so nothing strands on topic transfer.

**Status surfaces:** none added or changed.

---

## 8. Rollback cost

Pure code change. Revert and ship a patch. Nothing writes either value in this release, so no persistent state needs cleanup and no user sees a regression. Per the spec's rollback rule, once writers ship this release becomes the rollback floor before the flip: rolling back below it after a `device` record exists is unsupported and the writers' release note says to fix forward.

---

## Conclusion

The reader release reads exactly what the spec says and writes nothing. The review confirmed three design points before code: the endorsement's crypto check goes through the approver module's possession proof so the approver ratchet stays closed; the schema checks shape only so a bad signature cannot stall the stream; and the store rides with the device-key ledger, which every verification needs. Clear to ship after the second-pass review and the booked test runs.

---

## Second-pass review (if required)

**Reviewer:** a fresh independent reviewer subagent, 2026-12-03 21:14 PST, code read only.
**Verdict:** CONCUR, no blockers. It confirmed nothing writes a device or telegram proof or an endorsement record, the Face ID checks still test `presence` by name, the parser is no looser than today's `presence`, the kind is registered in every map with its kill switch, and older appliers skip it without marking anything suspect.
**Minor notes and their outcome:** (1) the spec gave the endorsed fingerprint as full sha256 hex while the code, the vectors and the device record use the short `MobileDeviceKeys.ts:58` form: the spec now names the short form, since this release is the rollback floor. (2) The e2e "nothing writes" guard was narrow: it now also fails on any `proof: 'device'` or `proof: 'telegram'` value and on any mention of the endorsement store outside the store and the reader. (3) The verifying reader is library-only in this release: the writer pull request adds a check that `server.ts` constructs it (project row 5c). (4) A revoked key stays revoked under its device id even if re-activated: intended (it matches the ledger), and the spec wording now says so. Focused tests re-ran on the Mini after the fixes (e2e 5/5).

---

## Evidence pointers

Tests: `tests/unit/level1-by-proof-reader.test.ts`, `tests/unit/level1-endorsement.test.ts`, `tests/unit/resolveStateSyncStores.test.ts`, `tests/unit/CoherenceJournal.test.ts`, `tests/integration/level1-endorsement-replication.test.ts`, `tests/e2e/level1-reader-release-alive.test.ts`. Vectors: `tests/fixtures/level1-endorsement-vectors.json`.

Agent awareness: no `src/data/awareness/` entry. Nothing in this release is reachable by a person or by the agent (no route, no writer, no setting to change), so there is nothing an agent should surface; the writer pull requests add the awareness entry with the feature. <!-- tracked: project row 5c (writer PRs 1 and 2) -->

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This change fixes no prompt, hook, config, skill or standards text, and adds no self-triggered controller (no loop, monitor, sentinel, reaper, scheduler, retry or recovery path): it adds a parser value, a replicated kind and a pure reader. The unbounded-self-action class carries a negative not-applicable declaration in the trace host.

## CI fixes after the push

Two pull-request checks failed on the pushed commit; this second commit fixes both and changes no code.

- **Secret Scan:** gitleaks' generic-api-key rule read four test-only values in `tests/fixtures/level1-endorsement-vectors.json` as keys: two `presenceKey` values (public P-256 keys made for the vectors) and their two `presenceKeyHash` values. None is a secret: a public key and its hash are meant to be shared, and no private key is in the fixture. Each exact value is added to `.gitleaks.toml` with `scripts/lint-gitleaks-allowlist-exact.mjs --entry`, the only form the scan accepts; no path, file or rule exception. A local gitleaks run over the pushed commit range then finds nothing.
- **Docs Coverage:** the new `Level1EndorsementReplicatedStore` class had no mention in the site docs, which took class coverage from 55% to 54% under its 55% floor. One bullet in `site/src/content/docs/architecture/work-board.md` now says what the new proof kinds are, that nothing writes them yet, and where the endorsement is stored and verified. The check passes again at 55%.

## Writer scope kept narrow (repair after the replay on current main)

An isolated replay on current main failed `tests/unit/agy-internal-key-ask.test.ts:460`. That test checks that `WorkCardStore.ts` still names the proofs the app and the console actually write (`'pin' | 'presence'`). This release widened the read type `By.proof` to `ByProof` (adding `device` and `telegram`), which also removed the only place the narrow writer set was spelled out.

The repair is type-only. `WorkCardStore.ts` gains `PersonWriteBy` (`proof: 'pin' | 'presence'`, `isOwner` required: the exact shape of the old inline arm), and the person arm of WorkBoardService's `WorkPrincipal` is now that type. Reads keep the wider `ByProof`; every new human write stays on the two proofs written today, and the first `device` or `telegram` writer has to widen `PersonWriteBy` on purpose, which this test will catch. No runtime behavior changes.

A fresh reviewer checked that every person `by` written into a card goes through `WorkBoardService.byOf(WorkPrincipal)` (a `by` in a request body is overwritten), that every construction is `pin` or `presence`, and that a read `By` is reused only in fold projections and never written back. The reviewer concurred, and so did the identity and security reviewer.

The reader-release e2e (`tests/e2e/level1-reader-release-alive.test.ts`) asserted the old inline arm as text, so it was updated in the same pass. A reviewer and the pipeline then showed that a second, wider person arm placed above `PersonWriteBy` would still have passed a text check. `WorkBoardService.ts` therefore carries a compile-time guard, `WORK_PRINCIPAL_PERSON_PROOF_IS_NARROW`, typed as the exact equality of the person arm's `proof` with `'pin' | 'presence'`: any widening (inline, `By`, `Extract<By, …>`, or a new alias) fails the type check. The e2e checks that the guard is present and that the principal has no inline person arm and no `By` arm. A widened copy was confirmed to fail the type check before commit.
