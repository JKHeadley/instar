# Side-Effects Review — stop-check shadow rows keep their stop-gate event id (private link)

**Version / slug:** `cmt-2880-stop-check-event-link`
**Date:** `2026-12-07`
**Author:** `echo (Laptop builder session)`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`
**Change class:** correction — corrects: observed: the stop-check writer dropped the event UUID because the router correlation field accepts only d- and b- identifiers — surface: private stop-check provenance records retain the corresponding stop-gate event ID

## Seen before

Searched: stop-check shadow records and producerCorrelationId in JevFirstStopCheck and JudgmentProvenanceLog, including the side-effects reviews for #4183 and #3299.
Found: 2026-12-03, #4183 records shadow decisions. On 2026-11-17, #3299 keeps prompt-detection links valid for the router's identifier format.
Differs: #4412 keeps the stop event UUID in the local full record only. The router validator, peer projection and stop decision stay unchanged.

## Summary of the change

The stop-gate route mints `eventId = randomUUID()` and passes it to the Jev-first stop-check shadow. The shadow put it in `producerCorrelationId`, whose validator accepts only router `d-`/`b-` ids, so `JudgmentProvenanceLog` silently dropped it on every stop-check row. This change gives the link its own typed producer input, `stopGateEventId`. The writer (`src/core/JudgmentProvenanceLog.ts`) accepts it only on `decisionPoint: 'stop-check'` and only as an exact lowercase UUIDv4 with the RFC variant. It stores it only at `contextFull._contentFull.stopGateEventId`, which `readRedacted` and the peer allowlist already strip. Stop-check rows' contexts go through a bounded, hook-free inert copy (the guarantee covers the context and the row envelope's containers; the scalar envelope fields are copied as given, and the producer passes only primitives) (own data descriptors only, Proxy/accessor/toJSON/non-plain refused, depth 32, 50,000 units, 256,000 chars, null-prototype containers). Caller-supplied copies of the reserved key are stripped everywhere and counted. A producer-side closed-shape guard (`src/core/stopCheckProvenanceShape.ts`, wired through an optional `prepareProvenanceContext` hook in `src/core/JevFirstDecision.ts` and used by `src/core/JevFirstStopCheck.ts`) bounds the copy and normalizes a non-finite `jevProbability` to null on the provenance row only. `src/server/routes.ts` only exports the existing `pickRedactedProvenanceFields` for tests. Non-stop-check rows take the original path unchanged.

## Decision-point inventory

- Stop gate (`UnjustifiedStopGate`, `/internal/stop-gate/evaluate`) — pass-through; its decision, response and event write are untouched.
- Jev-first stop-check (`JevFirstStopCheck`) — pass-through; stage stays clamped to shadow, the Jev answer, settle decision and metrics are unchanged. Only the provenance row's link field and context copy change.
- No decision point is added, removed or modified.

---

## 1. Over-block

No block/allow surface — over-block not applicable. The nearest analogue is the writer refusing a context: a stop-check context the guard or inert copy cannot handle is stored as `[unserializable-context]` and the link is counted as unavailable. The real producer's contexts (all four Jev answer forms, mixed orders, failed incumbent) pass; tests cover each. Residual found by the second pass: the guard requires `jevMs` and `jevTokensIn` to be finite and non-negative, so a wall-clock step backwards during the Jev call, or a negative or non-finite vendor token count, rejects the context and the row keeps the fixed marker instead of its context (counted in `stopCheckContextShapeRejected`). Decision (design owner, 2026-12-07): keep the reviewed normalization, which covers `jevProbability` only, and record this as a follow-up <!-- tracked: CMT-2880 --> — an invalid `jevMs` or `jevTokensIn` leaves that individual row without its private event link. The recommended follow-up is the same null-normalization for those two counts.

## 2. Under-block

No block/allow surface — under-block not applicable. Known limits of the link itself: rows written before this change stay unlinked (no backfill, by decision). A row clamped to the skeleton tier (over 64 KB after the head tier) loses the link, counted in `stopGateLinkUnavailableClamped`.

## 3. Level-of-abstraction fit

Validation and storage live in the one writer every producer uses, so no producer can bypass them. The shape knowledge (stop-check labels, band, fallback detail) lives with the producer that owns it, through an optional hook, so the generic writer does not learn stop-check internals. Existing sanitization is reused: `scrubString` leaf semantics for the served projection, the existing `readRedacted` strip and peer allowlist for privacy.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] ⚠️ Yes, with brittle logic — STOP.

The change only affects what a provenance record stores. Every refusal is "store less and count it", never "block an action".

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The UUID check is an invariant (the route only mints `randomUUID()` values), and the shape guard enumerates the producer's own fixed output shape.

## 5. Interactions

- **Shadowing:** the stop-check branch runs after the existing label clamps and replaces only the context/envelope building for stop-check rows; other decision points never enter it (golden-bytes test).
- **Double-fire:** none; one row per shadow observation as before.
- **Races:** none new; the row is built synchronously before the existing enqueue.
- **Feedback loops:** none; nothing reads the private link at runtime. `annotateOutcome` d-/b- routing is unchanged (tested).

## 6. External surfaces

- Other agents / machines: the peer projection (`pickRedactedProvenanceFields`) still sends only allowlisted fields; a malicious peer row carrying the id is tested to project without it.
- `GET /judgment-provenance`: unchanged shape; the id is never served (integration test on the real route). `status().counters` gains eight counters (additive).
- Persistent state: the provenance JSONL gains the private field on new stop-check rows. Readers from before this change strip `contextFull` already, so a rollback never serves it.
- Operator surface: no operator-facing actions.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — the change is confined to what a machine-local provenance record stores.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local BY DESIGN. The stop event lives in this machine's StopGateDb, so the link is only meaningful on this machine, and keeping it out of every served and replicated projection is the privacy requirement. No notices, no URLs, no new status routes; the counters are this machine's, under the existing `status()`.

## 8. Rollback cost

Revert the commit. No migration. Rows written meanwhile keep a private field that old readers already strip, and the old writer ignores the new input. No agent state repair.

## Second-pass review

Independent reviewer subagent, 2026-12-07 12:44 PT, read-only against the worktree diff: **"Concur with the review."** No blocking bugs; every leak path traced clean (typed input never copied to the row; contextRedacted built without `_contentFull`; clamp head from the cleaned pre-insertion copy; skeleton keeps only `contextRedacted`; `readRedacted` and the peer allowlist drop `contextFull`). Change class "correction" judged right: the shipped `gradingGap` text promised a join that never worked. Five low findings, all folded or recorded:
1. Real contexts with a negative `jevMs` or a negative/non-finite `jevTokensIn` are rejected — recorded in §1 above as a tracked follow-up by the design owner's decision (the reviewed normalization covers `jevProbability` only; such a row loses its private link).
2. `MAX_STATE_CHARS` headroom of 64 chars over the 32,000-char state is a guess; unlikely to bind because every field is already scrubbed before `stopCheckState` builds the text. Recorded.
3. The "no hook runs" guarantee covers the context and envelope containers, not scalar envelope fields — wording corrected in the Summary above.
4. The shape-guard header overstated "a single object" — comment corrected in `src/core/stopCheckProvenanceShape.ts`.
5. The "byte-for-byte" test for non-stop-check rows derives its expected value with the writer's own expression, so it guards against the stop-check branch leaking into other rows but is not a golden capture from base ad77c117. Recorded; the existing JudgmentProvenanceLog tests (12 + 18, unchanged, green) cover the base behaviour.

Test evidence (Laptop, Turns GO 8e7255fb, 2 workers, NODE_ENV=development): typecheck clean 12:42:56–12:43:09; new unit file 85/85 at 12:44:14–12:44:27 (first run 84/85 at 12:43:17 — the skeleton-tier fixture used a 70,000-char single-letter reason that `scrubString` redacts to a marker, so the row never exceeded the clamp; fixture changed to ordinary words, code unchanged); stop-check route integration 8/8 at 12:44:35–12:44:46; existing related unit files 99/99 at 12:45:07–12:45:12.
