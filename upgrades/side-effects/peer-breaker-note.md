# Side-Effects Review — the peer breaker's note says what really happens to waiting work

**Version / slug:** `peer-breaker-note`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the breaker signal raised on 2026-12-20 at 19:13 UTC said that this machine runs every verify itself, which is untrue whenever ordinary changes are reserved for that peer or it still holds a run — surface: the signal and the installed guidance say what really happens to that work
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: the wording of one signal, one guidance sentence and its migration; undone by a revert.

1. `src/localVerify/peer.ts`: `peerBreakerNote` builds the text from two facts: is an attempt still assigned to the peer, and are ordinary changes reserved for it? It does not say that the peer accepted the attempt, that every change waits, or that the peer is silent: an attempt may still be on its way, repairs and used-up attempts are not reserved, and refusals open the breaker too.
2. `src/localVerify/LocalVerifyService.ts`: the breaker signal uses it, reading the queue and the existing dispatch policy when the breaker opens.
3. `src/scaffold/templates.ts`: the reserved-verification guidance names the breaker signal, because the five-minute alert stands down while the peer holds a run.
4. `src/core/PostUpdateMigrator.ts`: replaces exactly the old shipped phrase in existing guides. Running it again changes nothing.

## Decision-point inventory

*(none)*: when the breaker opens, for how long, and where work goes are unchanged.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

The text sits beside the breaker's own limits, which it quotes.

## 4. Signal vs authority compliance

Signal only.

## 5. Interactions

- **Migration:** a guide whose sentence was edited by hand no longer holds the old phrase and is left alone.
- **Same file, other changes in progress:** the main-credit change and the failed-read re-offer edit other parts of `LocalVerifyService.ts`.

## 6. External surfaces

The text of the `local-verify:peer-breaker:<machine>` attention item; its key is unchanged.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: the breaker belongs to the machine that hands out the work, as before. The guidance reaches every machine by the ordinary update.

## Self-action

unbounded-self-action: none.

## 8. Rollback cost

Revert the commit. A guide already corrected keeps the corrected sentence.

## Seen before

- **Searched:** the take-back specification for a silent peer and the verify log since 6 Dec
- **Found:** the specification lists both wrong texts as left behind; the breaker opened once since the reservation landed
- **Differs:** nothing else covers these texts

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
