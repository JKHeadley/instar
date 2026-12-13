# Side-Effects Review — Local Verify per-peer offer ceiling

**Version / slug:** `verify-peer-load-ceiling`
**Date:** `2026-12-13`
**Author:** `Echo`
**Change class:** capability — ladder: not applicable: the optional per-peer setting is off when absent and only restricts new offers when configured
**Side effects:** a peer entry without maxLoadPerCore keeps its current offers, except that any peer whose entry is removed or whose address changes while an offer is being reserved is not offered that run, and a peer with maxLoadPerCore set takes new verifies only while its fresh per-core load is strictly below the value and takes none with no reading, an unreadable reading or an invalid value, with one journal row per peer and reason and one degradation for an invalid value
**Second-pass reviewer:** Project Momentum (Codex)

## Summary of the change

Rebuild of PR #4028 (frozen head 7e1e8b82) on current main. A peer entry in `monitoring.localVerify.peers` may carry `maxLoadPerCore` in (0, 1]. `parsePeers` (`src/localVerify/peer.ts`) carries a valid value through, and an invalid present value as `null`. At the moment a new offer is reserved, `LocalVerifyService` re-reads the live peer entry and calls `meetsPeerLoadCeiling`: absent = pass; `null` = hold (`ceiling-invalid`, reported once to `onDegradation`); otherwise the fresh fit `score` (per-core load from the peer-fit seam) must be finite, non-negative and strictly below the ceiling, or the offer is held (`over-ceiling`, `load-unknown`, `load-unreadable`). A throwing reading fails closed on purpose: the catch carries the `@silent-fallback-ok` annotation, audits `load-unreadable` without the raw error text, and holds only that peer's new offers.

Difference from the original head: main has since gained the CMT-2085 D2b fit re-check at reserve time and the `takesWorkWhenBusy` opt-in. The original ceiling method also re-decided eligibility (eligible or small-peer headroom), which on current main would have overridden the opt-in. The rebuilt method checks only the reading against the ceiling and leaves eligibility to the D2b re-check above it, so the ceiling purely narrows. `busyLoadPerCore` ([1, 8], which loosens the busy line) is a different knob and is untouched.

## Seen before

- Searched: The history of src/localVerify/peer.ts and LocalVerifyService.ts for busyLoadPerCore, takesWorkWhenBusy and per-peer load limits.
- Found: 2026-12-10, #4563 (4dc0b2f029). The existing busyLoadPerCore setting classifies a peer as busy when a processor idle window is unavailable. A peer can opt into work while busy.
- Differs: maxLoadPerCore adds an optional ceiling at reservation. A configured peer needs a fresh reading strictly below that ceiling even when it accepts work while busy. Omitting the setting leaves the ceiling off.

## Decision-point inventory

- Reserve-time offer admission in the peer dispatch loop: one new hold condition for peers with the field set, and, for every peer, a hold when its live entry was removed or its address changed during reservation.

## 1. Over-block

A peer with a ceiling and no fresh reading takes no new work; that is the stated intent (an unmeasured machine is not known to be quiet). An invalid value holds that peer rather than being ignored; the degradation names the fix. Any peer, with or without a ceiling, whose entry is removed from the configuration or whose address changes during the base-read await is no longer offered that run (the live entry is matched by machine id and address before the ceiling is read); that is the safe direction, and the next dispatch offers the peer under its new entry. On a coordinator with no peer-fit seam wired (pool dark), a peer with a ceiling has no reading and so is always held; that follows "no reading = hold", and removing the field restores the old behaviour.

## 2. Under-block

The check reads the same fit score as the D2b re-check, a moment before reserving; the load can still rise after the offer is accepted. The ceiling does not cover small-peer trial eligibility beyond the score, which the existing trial check governs.

## 3. Level-of-abstraction fit

Same place and same seam as the existing reserve-time fit re-check; the parser is the existing peer-list validator. No new module, no server.ts change (the score already flows through the peer-fit seam).

## 4. Signal vs authority compliance

A deterministic comparison of a local operator setting with an existing measurement; it can only cause "do not offer yet". It grants a peer nothing and changes no lease, authentication, signing, result import or accepted reservation.

## 4b. Judgment-point check

No competing-signals judgment: a strict numeric threshold set by the operator.

## 5. Interactions

- `takesWorkWhenBusy`: an opted-in busy peer with a ceiling still needs a fresh reading below the ceiling; the stricter setting wins, by design.
- `fitPeers` ordering, arbitration (`optedInWithoutRoom`), restart-through and planned gaps are unchanged.
- Audit dedupe shares the `peerSkipAudited` map under a `ceiling:` key prefix, so it never collides with existing keys.

## 6. External surfaces

One optional config field, one journal event (`peer-skipped-ceiling`), one degradation feature name (`local-verify-peer-load-ceiling`). No routes, no persisted schema change.

## 7. Multi-machine posture

Coordinator-local: read only by the lease holder at dispatch time. Peers need no update.

## 8. Rollback cost

Remove the field from the peer entry (read live) or revert the commit; no state or migration.

## Conclusion

Small, opt-in, narrowing-only. Ship.

## Earlier review (if required)

**Reviewer:** independent reviewer subagent (non-author), 2026-12-13
**Independent read of the artifact: concur**

Traced one pass (0.834 under 0.85 → offered) and one hold (0.85 at 0.85 → `over-ceiling`, nothing sent; `'0.85'` → `null` → `ceiling-invalid`, one degradation) through `fitPeers`, the D2b re-check and the new check. Peers without the field return before any work (unchanged behaviour). Audit keys `ceiling:<id>:<reason>` cannot collide with the existing `<id>:<reason>` and `<id>:<decision>:<reason>` keys. Nits: a ceiling with no peer-fit seam always holds (recorded under Over-block); a throwing degradation reporter is not retried (the journal row still records it).

## Evidence pointers

- `tests/unit/localVerify/peerVerifier.test.ts`: per-peer ceiling cases (below, equal, no reading, invalid string), a load reader that throws (on every reading, and only at the ceiling check after the earlier fit checks read normally): held, one `load-unreadable` row with no raw error text, no degradation, audit-once with degradation only for an invalid value, the opt-in interaction, the ceiling changed in the live configuration while an offer is being reserved (tightened, loosened, made invalid), and `parsePeers` carry-through, one input per call (absent, valid, boundaries 1 and 0, invalid values) plus one batch within the peer cap of three.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 1df4825e. A failed load reading holds the offer and records the reason without raw exception text. Tests cover continuous failure and failure from the third reading onward. The first reading orders candidates, the next rechecks fit and the third checks the ceiling in the ordinary path. The parser limit, comparison and live configuration read are unchanged. Runtime checks remain pending.
