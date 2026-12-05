# Side-Effects Review — updates.enabled false disables auto-apply

**Version / slug:** `updates-enabled-false-disables-autoapply`
**Date:** `2026-11-28`
**Author:** `echo (echo-increasing-throughput)`
**Second-pass reviewer:** `independent fresh reviewer subagent (no author context), exact worktree tree`

## Summary of the change

This is a Tier 1 change: 8 source and test files plus 3 artifacts, about 100 changed lines. It took one Studio test turn, no spec review rounds and two fresh-reviewer rounds. A new helper, `effectiveAutoApply(updates)` in `src/core/effectiveAutoApply.ts` (re-exported from `src/core/AutoUpdater.ts`), returns false when `updates.enabled === false`. Otherwise it returns `autoApply` when that is a boolean, or true (the shipped default) when it is not. The helper is used in three places: the LiveConfig reload path, the file fallback reader, and the LiveConfig 'change' listener (which now also fires on `updates.enabled`). `src/commands/server.ts` builds the AutoUpdater's initial `autoApply` from the same helper and adds `updates.enabled` to the LiveConfig `watchPaths`, without which the listener would never fire. `src/monitoring/CoherenceMonitor.ts` reports the effective value. `src/core/types.ts` adds the optional `enabled` field to `UpdateConfig`. `src/server/routes.ts` (`GET /updates/config`, `GET /updates/status`, and a new `effectiveAutoApply` field in the `PATCH /updates/config` reply) and `src/core/AutonomyProfileManager.ts` (profile inference and resolved settings) use it, so status and profile reports match what actually governs installs. The decision point touched is the AutoUpdater's existing "install automatically?" switch. No new gate is added.

## Decision-point inventory

- `AutoUpdater auto-apply switch` — modify — its input now includes `updates.enabled`. An explicit false turns automatic installs off.

---

## 1. Over-block

An agent that sets `updates.enabled: false` but still expects automatic installs (via `autoApply: true`) no longer gets them. This is intended: "updates off" wins. No other config shape changes behaviour.

---

## 2. Under-block

A config that disables updates some other way, such as an environment variable or a missing updates block, is unaffected. This change only honours the documented `updates.enabled: false` key. Manual applies through the updates route still work, which is intended.

---

## 3. Level-of-abstraction fit

The rule lives in one dependency-free helper, which AutoUpdater, the status routes and the coherence check all call. `AutonomyProfileManager`'s resolved settings apply the same precedence inline, because an absent or non-boolean `autoApply` must fall back to the profile's own default (cautious is off) rather than to on. Its profile inference uses the helper.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

It changes which config value drives an existing on/off switch. It does not judge messages, actions or sessions.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The domain is enumerable: two config keys with fixed precedence.

---

## 5. Interactions

If a single file write changes both keys, the first LiveConfig 'change' event pairs one new value with the other key's old cached value. `reloadDynamicConfig()` re-reads both keys after the cache swap and runs before any queued install, so the final value settles before anything installs. A comment at the listener records this. The autonomy profile inferred for an agent with no explicit profile and `updates.enabled: false` moves from `collaborative` to `cautious`. That only affects first-time inference (backward-compat derivation), and it now matches the real install behaviour.

The existing `setAutoApply(next, 'config file')` path is reused, so the cancel-on-autoApply-off behaviour (queued updates cancelled when autoApply turns off) now also fires when `updates.enabled` flips to false. That matches the intent. When neither key is written, the file fallback returns early, so it never switches a value set at runtime back to the default. This preserves the previous behaviour, where an absent key did nothing.

---

## 6. External surfaces

The only visible effect is for agents whose config says `updates.enabled: false`: they no longer self-update. Update checks and notices are unchanged.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design. Each machine reads its own `.instar/config.json` and runs its own AutoUpdater, as before. No new status surfaces.

---

## 8. Rollback cost

Revert the commit. There is no stored state, migration or data to repair.

## Second-pass review

Reviewer: independent general-purpose subagent with no author context, reading the exact worktree diff (2026-11-28 20:33 PT). Verdict: CONCUR. It raised three minor points. (1) The two-key single-write ordering in the listener: it settles via reloadDynamicConfig, which is now documented in a comment. (2) Status routes and AutonomyProfileManager still read `autoApply ?? true`: fixed in this change. (3) Only the pure helper was tested: profile-inference tests were added, and the existing route tests still cover the reply shape.

Second reviewer (fresh, final staged tree, 20:36 PT): CONCERN on four points, all fixed before commit. (1) `updates.enabled` was not in the server's LiveConfig `watchPaths`, so the listener could not fire; added. (2) The helper's file was misnamed in the upgrade note; corrected. (3) The resolved profile now treats a non-boolean `autoApply` as the profile default; a stray value no longer passes through. (4) The CoherenceMonitor auto-apply line now reports the effective value.
