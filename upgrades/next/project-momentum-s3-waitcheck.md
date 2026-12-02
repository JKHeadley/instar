# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

This adds slice S3 of Project Momentum step 1: the wait-check service (docs/specs/project-momentum-registry-additions.md §4.2). It is off by default.

The service runs inside the server, only on the Chief of Staff lease holder. Each pass:
- reads the complete momentum union;
- folds every project's waits, skipping projects the owner has paused;
- reads each evidence source once, however many waits share it, most urgent first.

Readers by evidence type:
- **Deterministic, no model call.** These cover PR state and CI runs (the authenticated `gh` runner), Local Verify queue entries (`<pr>@<headSha>`), a subscription account's quota reading (fresh only) and commitment status.
- **Message references.** A small model (GPT Luna, the Codex fast tier) reads these on Momentum's own metered `LlmQueue`, under the component `momentum-wait-check`. Its input is fenced as untrusted data. Only messages in the project's own Telegram topic are read.

Brakes:
- backoff doubles up to a ceiling;
- a retry time the source states is a hard minimum;
- a breaker opens after repeated failures, with one probe at most and one note per outage;
- while a source is down, the judge is not called.

Spend is reserved in fenced 10-cent blocks, written to the replicated journal before the calls that use them. So a restart or a lease move never resets the day's spend.

The service only signals. It reports which waits the judge should look at, which quota waits cleared, and which sources could not be checked. It writes nothing, wakes nobody and ends no wait.

New route: `GET /work/projects/momentum/wait-check` returns the last pass, for the owner or the bearer token.

## What to Tell Your User

Nothing changes yet. This is the part of the coming Project Momentum feature that keeps an eye on what each project is waiting for, every few minutes and mostly without any AI cost. It stays switched off until the rest is built and tested.

## Summary of New Capabilities

- `GET /work/projects/momentum/wait-check`: the wait-check service's last pass. Off by default.

## Evidence

- tests/unit/MomentumWaitSchedule.test.ts: interval, doubling backoff and ceiling; recheck cap versus a stated retry; the breaker and its single outage note; probe-only while open; no judge while down; recheck clamping.
- tests/unit/MomentumWaitCheck.test.ts: one read per shared source; judge only on change; quota clearance; owner pause skipped; a missing reader is couldn't-check; small model only for message-ref; the pass bound; a throwing reader.
- tests/unit/MomentumSmallModelCheck.test.ts: untrusted fencing; oldest-end truncation stated in the prompt; strict three-answer parse; content fingerprint.
- tests/unit/MomentumEvidenceReaders.test.ts: each evidence type; gh failure and timeout; stale quota.
- tests/unit/MomentumSpendLedger.test.ts: a block written before the first call; no durable block means no spend; the complete-read gate; seeding from a previous holder's open and settled blocks; the cap; settling; components; day rollover.
- tests/unit/ProjectMomentumRecords.test.ts: the spend body and the agent-wide key.
- tests/unit/MomentumWaitCheckService.test.ts: off and not lease holder; incomplete union; an unreadable pause; own-topic message-refs only; small-model failure; no overlapping passes.
- tests/integration/project-momentum-routes.test.ts: the status route.
- tests/unit/project-momentum-wiring.test.ts: the S3 wiring.
