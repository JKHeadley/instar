# Side-Effects Review — banked Codex credits move an account's use-by date forward

**Version / slug:** `cmt-3221-banked-use-by`
**Date:** `2026-12-11`
**Author:** `echo (Token Pacing)`
**Second-pass reviewer:** `Small Failures (echo-small-failures-big-delays), concurred SHIP 2026-12-10, message 42aac5c0`
**Change class:** `Change class: correction — corrects: CMT-3221 — surface: the account a new Codex session starts on; accounts whose banked weekly credits expire soonest are now used first instead of being left to expire unused`

Tier 1, reversible code change. Only the four named unit files have been authored. Turns runs the screen.

## Summary of the change

- The live Codex rate-limit reader can now also read the account's banked reset credits. It is opt-in (`withCredits`), and only the QuotaPoller's factory turns it on.
- It sends a separate id-3 `account/rateLimits/read` with `excludeResetCreditDetails:false` after the normal id-2 read succeeds.
- Any failure of id 3 keeps the id-2 snapshot, with credits absent. A refused `experimentalApi` initialize falls back to today's plain initialize (id 4).
- The poller copies `resetCredits` onto the account snapshot. The replicated account-meta projection strips it, because it is local only and the peer's validator rejects unknown keys.
- Placement ordering uses a use-by date: `useByMs` = the weekly reset or the first future credit expiry, whichever is sooner. It is used in `compareWeeklyReset` and in `QuotaAwareScheduler.scoreAccount` (through `firstCreditExpiryMs`).
- Eligibility, redemption and Claude account ordering are unchanged.

## Decision-point inventory

- `compareWeeklyReset` (windowAwareChoice.ts) — modify — orders by use-by date instead of weekly reset alone.
- `scoreAccount` (QuotaAwareScheduler.ts) — modify — the urgency deadline is min(soonest reset, first credit expiry).

## 1. Over-block

None. No account is made ineligible. An account with no credits, or whose credits have expired or were never read, orders exactly as today.

## 2. Under-block

- If a poll's id-3 read fails, that account falls back to weekly ordering until the next poll, about 15 minutes later. That only loses the preference; it causes no wrong placement.
- `available` counts only credits that carry an expiry.

## 3. Level-of-abstraction fit

The credit data is read where the weekly window is already read, on the same live-reader call. One shared helper, `firstCreditExpiryMs`, feeds both ordering sites, so the two cannot disagree.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this adds no gate or block. It is an ordering preference among already-eligible accounts.

## 4b. Judgment-point check

No judgment point is added.

## 5. Interactions

- `compareWeeklyReset` is also used by `compareCodexWeeklyReset`, `UsageWallRescue` and `SubscriptionPool`, and they inherit the use-by order. That is intended: an account about to lose credits is the better target.
- Fable launches skip this order, so they are unchanged.
- Each poller read adds one round trip, about 0.5 to 1.2 s. A hung credit reply holds a read slot until the existing 10 s deadline, and the weekly reading still lands. Feedback-triage reads do not set `withCredits`, so their sends are byte-identical to today.

## 6. External surfaces

None. No route, message or replicated format changes. `resetCredits` is stripped before replication.

## 7. Multi-machine posture

Each machine reads its own credits locally. Nothing new replicates.

## 8. Rollback cost

Revert and ship the normal patch update. There is no state or migration. A snapshot written without the field reads as today.

## Second-pass review

**Reviewer:** Small Failures (echo-small-failures-big-delays), non-author

**Verdict:** concur (SHIP, message 42aac5c0, 2026-12-10). The condition it set is applied: the credit read stays on the same live-reader call path and deadline, and a slow, refused or malformed experimental reply can only leave resetCredits absent, never fail the snapshot. That case is in tests/unit/codexLiveRateLimitReader.test.ts.
