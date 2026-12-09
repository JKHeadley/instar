# Side effects: One Decision Card group (cars 2 to 5 read together)

## Summary of the change

This group trace covers the four One Decision Card cars that ride together as one chain on the leak car (#4449): batch 0 corrections and dead ask code, release A (decision reader and phone-only bulk approve), batch 2 and batch 3 (owner asks an agent can settle are removed). Each car has its own trace, its own side-effects review and its own non-author harm pass: Machine Stewardship for release A and batch 2, Scaling the Test Line for batch 3. Each was screened green on the Mac Mini.

Read together, the chain lowers test counts in seven files. The test-skip ratchet then asks for one record that covers every changed test file. This file is that record. It adds no code.

## Every test-count drop, and why

Every drop is a test for code the same car deletes. No skip is added anywhere.

- `tests/unit/providers/uxConfirm/TelegramConfirmer.test.ts` (14 to 0) and `TelegramConfirmationTransport.test.ts` (9 to 0): batch 0 deletes `src/providers/uxConfirm/TelegramConfirmer.ts` and `TelegramConfirmationTransport.ts`, an ask path nothing called any more.
- `tests/unit/providers/uxConfirm/FrameworkModelRouter.test.ts` (13 to 3): batch 0 deletes the router's ask-the-owner paths (confirm, cache, override, reset and the confirmer call) from `FrameworkModelRouter.ts`, together with the confirmer above. The ten removed tests covered those paths; the router's remaining tests stay.
- `tests/unit/desktop-telegram-approval.test.ts` (2 to 0): batch 0 deletes the `/desktop` approval command handler from `TelegramAdapter.ts`.
- `tests/unit/burn-detection-phase-5.test.ts` (15 to 4): batch 0 deletes `src/monitoring/BurnAlertButtons.ts`, the owner-button ask on burn alerts. The detection tests stay.
- `tests/unit/AutonomousEvolution.test.ts` (31 to 25): batch 0 deletes `formatNotification` and `formatDigest` from `AutonomousEvolution.ts`, which nothing called. The six removed tests covered those two functions.
- `tests/e2e/silent-loss-allow-identity-route.test.ts` (4 to 0): batch 3 deletes the test-identity override routes, which let a caller approve on its own behalf.

## Decision-point inventory

None. This file changes no behavior; it only records that the drops above are intended.

## Class-Closure Declaration
- **Class:** unbounded-self-action
- **Closure:** n/a. The group adds no self-triggered action. Each member's own declaration stands.

## Second-pass review

**Reviewer:** Scaling the Test Line, CONCUR (c82924be, at 3a0658b7 on fa6e7cd1, 9 Dec 00:51; sender confirmed by 4b50d57e). It checked each of the seven drops against the diff and found every drop confined to tests for deleted behavior, with no skipped or only tests added.

## Rollback

Revert the group commit. The member cars are unaffected.
