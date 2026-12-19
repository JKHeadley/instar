# Side-Effects Review — a settings read lost only to a slow line uses the last good read (5 min); each re-read is timed on its own

**Version / slug:** `floor-settings-last-good`
**Date:** `2026-12-18`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Scaling the Test Line (non-author)`

**Change class:** correction — corrects: observed: on 18 Dec the GitHub settings reads failed in 33 slow spells of 68-202 s (30 TLS-handshake timeouts) and each one held the local merge floor as settings-unreadable, 59 min 45 s in all; the single re-read inside the 30 s budget recovered none, and at 18:00:59 PT a rules read that answered in time was dropped because a sibling read was late — surface: Local Verify merge floor (FloorGate settings refresh)

## Summary of the change

In `src/localVerify/floorGate.ts`, the merge floor's GitHub settings refresh (rules, branch protection and bypass reads):

1. A read still missing only because of a transport failure takes its value from the last fully fresh effective read, if that read is at most 5 minutes old (`FLOOR_LAST_GOOD_MAX_MS = 5 * 60_000`). The fresh read is always attempted. Each use is audited (`floor-settings-last-good`, with age and read errors).
2. Any fresh or late answer that differs from the last good read discards it first (`floor-settings-last-good-differed`). A fully fresh read that is not effective leaves nothing to fall back on. Only a fully fresh effective read becomes the last good one, so a reuse never extends its age.
3. Each re-read is judged late on its own answer time; a re-read that answered in time is kept even when a sibling read was late.

Tests: `tests/unit/localVerify/floorGate.test.ts` covers reuse within 5 minutes, refusal past 5 minutes, HTTP errors and mixed failures holding, the differed discard, and the per-read late judgment.

## Decision-point inventory

One decision point changes: whether a transport-only failed settings read holds the floor. It now uses a bounded, audited last good value instead. No other decision changes.

## 1. Over-block

Reduced: slow spells no longer hold the floor while the last good read is at most 5 minutes old.

## 2. Under-block

Bounded: the reuse lasts at most 5 minutes from a fully fresh effective read; HTTP errors, malformed answers and any differing answer still hold; GitHub enforces its own rules at merge, so an older read cannot land what the current rules forbid (Chief 312dc4da).

## 3. Level-of-abstraction fit

Inside the existing floor settings refresh; no new module.

## 4. Signal vs authority compliance

No authority added: the floor's decision rules are unchanged; only the evidence used for a transport-only failure changes, bounded and audited.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new judgment point; a fixed bound (5 minutes) and fixed discard rules.

## 5. Interactions

The 30 s re-read budget (#4758) is unchanged; the last good read applies only after it.

## 6. External surfaces

None: no route, config, migration or message.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local: each machine keeps its own last good read in memory. Not a hashed verifier root (floorGate.js is outside the verifier import graph, Scaling), so it ships as an ordinary update with no pairing.

## 8. Rollback cost

Revert the commit. Nothing is stored; the last good read lives in memory only.

## Migration parity

None needed: no installed file, config or hook changes.

## Unverified, stated plainly

The 5-minute bound comes from the 18 Dec spells (68-202 s, median 94 s); a longer spell still holds after 5 minutes, by design.

## Seen before

- **Searched:** the merge-floor settings records
- **Found:** 2026-12-11 (floor-settings-say-why), a settings-unreadable hold says why; 2026-12-18 (floor-settings-reread, #4758), a transport-only failed read is read once more within 30 s
- **Differs:** this uses the last good read for at most 5 minutes when the slow spell outlasts the re-read

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. HOLD on lg1 (04af6063, three cases), all fixed in lg2; CONCUR (83a254e1). lg3 = lg2's tree plus the Change class line.
