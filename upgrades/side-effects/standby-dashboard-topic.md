# Side-Effects Review — only the lead machine creates the Telegram Dashboard topic

## Summary of the change

`TelegramAdapter.ensureDashboardTopic` takes `{ leadMachine }` with no default. A standby gets null and makes no Telegram call; a machine without a usable bot token reports `no-usable-bot-token` and makes no Telegram call; the lead with a token behaves as before. server.ts passes `coordinator.isAwake` (new awake-boot-ingress non-actor entry `dashboard-topic`). The two other Dashboard pin sites, the sleep/wake tunnel recovery and `POST /telegram/dashboard-refresh`, pin only on the lead, reading the live role. At boot, server.ts reports `TelegramAdapter.token` when Telegram is enabled and the token is missing or empty.

## Decision-point inventory

- Who may create, verify, rename or recreate the Dashboard topic: was every machine with a Telegram adapter, now the lead only.
- Whether to call Telegram without a token for this step: was yes (404), now no.
- Whether a missing token is reported at boot: was no, now yes (signal only).

## 1. Over-block

A standby no longer verifies, renames or pins the topic, and the refresh route answers 'skipped' on a standby. The lead still does all of these, so the topic stays checked and the pinned link stays the lead's. A promoted standby normally restarts through the role-follow restart and runs the boot step then; on a multi-machine agent with the scheduler disabled it runs it at its next restart instead (before, it had already run it at boot, possibly making a duplicate).

## 2. Under-block

None added. The lead path is unchanged apart from the empty-token check.

## 3. Level-of-abstraction fit

The rule sits in the adapter method that touches the topic, so no caller can skip it; the lead verdict comes from the coordinator, the same one that decides the Threadline bridge owner.

## 4. Signal vs authority compliance

The boot report is a signal only (a degradation entry). The lead rule is a structural limit on a shared resource, not a judgment.

## 4b. Judgment-point check

No LLM judgment is added or changed.

## 5. Interactions

- The tunnel notifier keeps its availability: the lead attaches it after ensuring the topic, and a standby attaches it when it already holds the shared topic id, as before; a standby with no topic id did not have it before either.
- The URL pin runs on the lead only at all three sites (boot, sleep/wake recovery, refresh route), so a standby never pins its own tunnel link over the lead's.
- tests/unit/awake-boot-ingress-scan.test.ts: both new isAwake reads carry markers (`dashboard-topic`, `live-role-check`).
- The lifeline's own topic step is unchanged.
- The existing poll-refusal for an empty token (`no-usable-bot-token` in start) is unchanged; the boot report uses the same reason name.

## 6. External surfaces

Telegram: fewer calls from standbys (none for this topic). API: `POST /telegram/dashboard-refresh` on a standby of an enabled multi-machine coordinator now answers `{ action: 'skipped', reason: 'standby — the lead machine owns the Dashboard pin' }` (200) instead of pinning; single-machine agents and the lead are unchanged. No dashboard or config change.

## 7. Multi-machine posture

This is the point of the change: one Dashboard topic per group, managed by the lead. Standbys keep sending through the lead as before.

## 8. Rollback cost

Revert the commit. No state, config or migration to undo.

## Conclusion

Stops standbys from creating or overwriting the group's Dashboard topic, stops a tokenless Telegram call, and makes a missing token visible at boot instead of at takeover.

## Second-pass review (if required)

An independent code reviewer (a fresh subagent that wrote none of this) reads the staged change before commit.

## Evidence pointers

- Assignment: Chief of Staff b2b3ed07 and b0a6c557; Stewardship 036f2d99 (agent messages).
- Diagnosis: the M5's degradation rows (2026-12-08 03:41:40 UTC) and its config, read over ssh without values.
- Tests: tests/unit/telegram-dashboard-topic-lead.test.ts.
