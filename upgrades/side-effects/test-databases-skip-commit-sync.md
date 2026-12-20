# Side-Effects Review — test databases skip the disk sync on every commit

**Version / slug:** `test-databases-skip-commit-sync`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** capability — ladder: not applicable: no config flag, the shared test setup opens test databases in a lighter sync setting and no source file changes
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Stores that must survive a power cut ask SQLite to sync on every commit. In tests that is a wait for the disk, for a database that is thrown away. `tests/setup/light-sync.cjs`, loaded by `tests/vitest-setup.ts`, turns that one request into SQLite's `NORMAL` setting, in the test process and its worker threads. No src file changes.

**Measured:** Studio, 2026-12-20, under a running main check: three traced runs of the same 65 tests held 676 to 2,329 full-sync commits, taking 6.1 to 44.4 s in all. The run times themselves varied just as much, so the gain is not known from this; runs with and without the switch decide it.

## Which stores it reaches

Every product file that asks for the full setting:

| File | In tests |
|---|---|
| `src/core/GraphCustodyRetiredRoles.ts` | lighter in tests |
| `src/core/GraphWitnessService.ts` | lighter in tests |
| `src/core/InboundDeliveryStore.ts` | keeps FULL (its store refuses to open without it) |
| `src/core/PendingInboundStore.ts` | lighter in tests |
| `src/core/PurposeDeliveryStore.ts` | lighter in tests |
| `src/core/RecoveryActuationAuthority.ts` | lighter in tests |
| `src/core/SubscriptionReloginStore.ts` | lighter in tests |
| `src/core/credentialSweepRunner.ts` | lighter in tests |
| `src/feedback-factory/drain/FeedbackDrainStore.ts` | lighter in tests |
| `src/import/HistoryAcquisition.ts` | lighter in tests |
| `src/import/nativeCaptureReceiver.ts` | lighter in tests |
| `src/memory/topicRowWatermark.ts` | lighter in tests |
| `src/messaging/EmergencyStopOutcomeStore.ts` | lighter in tests |
| `src/messaging/OutboundDedupStore.ts` | lighter in tests |
| `src/messaging/pending-relay-store.ts` | FULL only when asked for |
| `src/messaging/telegram-origin/OriginEvidenceSpool.ts` | lighter in tests |
| `src/messaging/telegram-origin/OriginStoreBackend.ts` | lighter in tests |
| `src/recovery/RecoveryAdmission.ts` | lighter in tests |
| `src/scheduler/JobSupervisionStore.ts` | lighter in tests |
| `src/threadline/relay/RegistryStore.ts` | lighter in tests |

## Decision-point inventory

None in the product.

## 1. Over-block

- **A store that checks its own setting.** Two product places read it back. `InboundDeliveryStore.open()` refuses to open without FULL, so its database is named as an exception and keeps FULL. The Telegram origin store only reports the setting.
- **Two tests assert FULL** through that report (telegram-origin-store.test.ts). They use the opt-out, so they still check the real setting.
- **Tests about durable records, crashes and recovery** keep FULL, as the reviewer asked: store-worker-recovery, RecoveryActuationAuthority and recovery-admission, as whole files. The crash and replay group of feedback-drain-store has the opt-out too, but its database is in memory, so today it changes nothing there and shows nothing about the disk; it is kept for a later file-based case. A small helper, `tests/helpers/realCommitSync.ts`, sets the opt-out before their store opens and puts the old value back after it closes.
- **A run with the switch off.** The guard test picks its mode for each case, so it also passes when the whole run has `INSTAR_TEST_FULL_SYNC=1`.

## 2. Under-block

What a test can no longer notice without the opt-out: a commit that would be lost in a power cut or a machine crash. No test causes either. A killed process loses nothing in either setting.

## 3. Level-of-abstraction fit

One place in the shared test setup. The alternative was a test switch inside about twenty product files.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **Reads stay true.** The setting's reads are not touched: a connection at NORMAL says NORMAL, through the library and through plain SQL. A test holds both, in both modes.
- **The opt-out.** `INSTAR_TEST_FULL_SYNC=1`, set before the store opens. A worker thread started while it is set does not load the switch, so it works for workers that get their own environment. Set outside the run, it turns the switch off for every test.
- **Worker threads.** Reached through `execArgv`; their environment stays as the code set it. Where a worker refuses an inherited flag, it starts as the code asked, with the real setting.
- **Child processes** are not reached and keep the real setting. The traced runs held no full-sync commit in a child process.
- **Memory databases** are left alone.
- **Other settings** (OFF, NORMAL) pass through as asked.
- **Timing.** Commits return sooner. A test that depends on a slow commit could change; a full run shows it.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the tests gets it from the checkout.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit, or set `INSTAR_TEST_FULL_SYNC=1` for a run.

## Seen before

- **Searched:** tests/vitest-setup.ts and tests/setup for anything about sync, and `synchronous` in all tests
- **Found:** 2026-11-13, in tests/vitest-setup.ts: the Telegram origin time budgets were lifted for every test because healthy commits outlast them on a busy disk
- **Differs:** that change waits longer for the disk; this one stops most of the waiting

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
