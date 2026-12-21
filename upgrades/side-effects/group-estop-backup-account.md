# Side-Effects Review — the emergency-stop judge's backup runs on a picked Codex account

**Version / slug:** `group-estop-backup-account`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the emergency-stop judge's backup model call failed every time with "required subscription account missing" (0 successes since 2026-12-08, 33 of 33 errors in 7 days), so a message the first model was unsure about got no stop judgment — surface: the backup call names a Codex account picked the way the device-limit referee picks one
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: about twenty lines in one source file plus one line of server wiring, undone by a revert.

When the first stop judgment (Jev) is unsure or times out, the judge asks a backup model on the Codex door with a required route. The Codex provider refuses a required route that names no account, before it starts any process, and the judge never named one. So the backup never ran, and the message got no judgment.

1. `src/core/emergencyStopJudge.ts`: a new `pickStopJudgeAccount` picks a signed-in Codex account that is neither suspected nor benched for a device limit, through the shared `selectAccount`, the same filter the device-limit referee uses. The backup call passes it as `accountOverride`. With no account it makes no call and reports itself unavailable, as before.
2. `src/commands/server.ts`: the judge is given that picker over the subscription pool, with the same window-aware selection the other placements use.

The decision threshold (`yesMin`) is unchanged; it is a separate decision.

**Observed:** Jev integration reviews of 2026-12-17 (19 of 87 judged messages without a judgment) and 2026-12-21 (11 of 84).

## Decision-point inventory

- **Which Codex account serves the backup call** — invariant within the existing account floor: the same filter and ranking the referee and placements already use; nothing new is weighed.
- **Whether a message is a stop** — unchanged: Jev first, the backup only in Jev's unsure band or on its failure, and no judgment when both fail.

## 1. Over-block

None added. A message the backup now judges "no" follows normal delivery, as when no judgment existed.

## 2. Under-block

None added. A message the backup now judges "yes" is treated as a stop, which is the intended behaviour that never ran.

## 3. Level-of-abstraction fit

The account is chosen by the caller, as the provider's contract requires for a required route, with the shared selection function; the provider and router are untouched.

## 4. Signal vs authority compliance

No new authority. The backup's existing yes/no now arrives instead of an empty result.

## 5. Interactions

- **Quota:** each unsure message now spends one short Codex call (10 output tokens, 5 s limit) on a subscription account; about 11 to 19 calls a day at current volume.
- **Device-limit safety:** suspected and benched accounts are skipped, so the backup never adds a launch on an account under a device-limit hold.
- **Window-aware selection:** when it is on, a pick may ask for a quota re-read, exactly as other placements do.
- **Module surface:** `emergencyStopJudge.ts` gains one export, `pickStopJudgeAccount`; no test pins this module's export list.

## 6. External surfaces

None. The judgment is internal; the operator sees only that an unsure stop request is now judged.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: the judgment runs on the machine that received the message.
machine-local-justification: physical-credential-locality — the Codex login it runs on lives in that machine's config home.

## Self-action

unbounded-self-action: none; one call per unsure message, with the existing 5 s limit.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** every `requiredRoute` caller under src/ (device-limit judge, JevCascade, feedback drain and triage, routine placement)
- **Found:** each of them passes an account; the device-limit referee picks one with this same filter
- **Differs:** the stop judge was the only required-route caller that named no account

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
