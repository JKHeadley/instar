# Side-Effects Review — Claude accounts placed by soonest weekly reset

**Version / slug:** `claude-reset-first-placement`
**Date:** `2026-11-29`
**Author:** `Echo (echo-token-pacing)`
**Second-pass reviewer:** `independent reviewer subagent (see end)`

## Summary of the change

Tier 1, 4 source files and 5 test files, about 60 changed lines. `windowAwareChoice.compareWeeklyReset` generalizes the existing Codex-only `compareCodexWeeklyReset` to any two accounts of the same framework. It is applied in:
- `rankAccounts`/`compareAssessments` (window-aware placement), whenever all candidates share one framework and the launch is not a known Fable launch;
- `QuotaAwareScheduler.selectAccount` (the plain/pinned path and reactive swaps);
- `UsageWallRescue.spawnAccount`'s plain pick (the fleet's default Claude spawn resolver and the Claude reviewer login), before its existing least-used order;
- `SubscriptionPool.pickInternalCallAccount`. Its only production caller passes 'codex-cli', so this one is consistency only and has no Claude effect today.
`compareCodexWeeklyReset` stays as a Codex-only wrapper for `UsageWallRescue`'s Codex wall-rescue path, which is unchanged. In `compareAssessments` the Fable-no-room fallback now precedes the reset order, and a known Fable launch skips the reset order entirely (its binding window is the Fable window, whose reset the weekly order does not see), so window-aware Fable placement is unchanged. The plain paths never knew the session's model and were Fable-blind before; they now use reset order for every launch.

Proportion: Tier 1, one independent second-pass review that found coverage gaps (the default spawn path, the Fable binding window), which were fixed before commit.

## Decision-point inventory

- Account placement ranking (`rankAccounts` / `selectAccount` / `pickInternalCallAccount`) — modify — reorders eligible accounts. Eligibility is untouched.
- Reactive swap target (`QuotaAwareScheduler.onQuotaPressure` uses `selectAccount`) — pass-through — the target now follows reset order.
- Proactive swap alternate check (`ProactiveSwapMonitor` legacy path) — pass-through — it only asks whether an alternate exists, which ordering does not change.

---

## 1. Over-block

No block/allow surface: every account that was eligible is still eligible, and none that was refused is now chosen. Over-block is not applicable.

## 2. Under-block

No block/allow surface, so under-block is not applicable. Two ordering trade-offs remain. (a) The weekly reset outranks the score among eligible accounts, so an account at, say, 85% of its 5-hour window can be chosen over one at 0% because its weekly window resets sooner. It stays under the soft threshold, and if it then walls, the existing reactive swap moves the session. (b) Reset-first fills one account at a time until it reaches the soft threshold (90%). That account's last ~10% is then used only by sessions already on it or by later reactive swaps, and is not targeted by new placement. This is the same behaviour Codex has had since dcc90cfbb4, and it is the soft threshold's purpose.

## 3. Level-of-abstraction fit

Right layer. The ordering lives in the one comparator that every placement path already shares for Codex. No new gate, and no parallel ranking.

## 4. Signal vs authority compliance

No blocking authority is added or changed. The change orders candidates inside an existing chooser. It holds no authority over whether work runs.

## 4b. Judgment-point check

Not a competing-signals judgment point. It is an ordering rule with a direct economic basis: unused weekly room is lost at the reset. The operator stated the intended behaviour explicitly (topic 144201, 2026-11-29 12:18).

## 5. Interactions

- **Fable fallback:** the Fable room comparison now precedes the reset order for a Fable launch with no Fable room. This keeps the existing test "with every Fable window full a Fable session still gets an account, ranked by Fable room".
- **The window-aware shadow log** (`decideWindowAwarePlacement` oldPick vs newPick): the plain path now usually agrees with the window-aware path for Claude, so fewer divergence rows are written. This is expected; the integration test was updated to match.
- **Accounts shared with another agent on the same host** (for example a pool account that a second agent also uses for all its sessions): reset-first can concentrate this agent's load on such an account when it resets soonest. That was already possible under the old score whenever the shared account scored highest, and the soft threshold still bounds it. Operators steer around it by pinning sessions. The change adds no new mechanism for this.
- **UsageWallRescue**: its Codex wall-rescue order is unchanged. Its Claude default-spawn plain pick now ranks by weekly reset before least used, so new spawns and reactive swaps agree on the order. The Claude reviewer login uses this resolver too.
- **Freshness**: each path keeps its own rule. The default spawn path still requires a fresh reading; the plain `selectAccount` path never did, and a stale reading there has no valid deadline, so it now sorts after fresh accounts.

## 6. External surfaces

Visible effect: which Claude account a new, restarted or swapped session runs on, and which login the Claude reviewer calls use. The Accounts page will show soonest-reset accounts filling first. No API, route, config key or message text changes.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design. Each machine ranks its own pool's accounts at spawn time from the replicated quota readings it already has. Nothing new is stored, replicated or proxied. Every machine running this build applies the same order, so the posture is consistent across the pool.

**Status surfaces:** none new or changed.

## 8. Rollback cost

A revert of this commit. No data migration, no state repair. Sessions already placed stay where they are until their next restart or swap.

---

## Second-pass review

**Reviewer (independent subagent, two rounds, static reading only):** first round raised a concern. The fleet's default spawn path (`UsageWallRescue.spawnAccount`) was unchanged; the internal-call claim was wrong; a Fable launch with Fable room was ordered by the weekly reset. All three were fixed, plus a stale comment and the freshness wording. Second round: **Concur with the review.** Two minor notes were also fixed: a test whose accounts had resets milliseconds apart now pins one shared reset, and the Fable wording is scoped to the window-aware path.
