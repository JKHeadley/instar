# Turning updates off also turns automatic installs off

## What Changed

`updates.enabled: false` now forces automatic installs off, even when `updates.autoApply` is absent (which defaults to on). A new helper, `effectiveAutoApply` in `src/core/effectiveAutoApply.ts` (re-exported from `src/core/AutoUpdater.ts`), applies the rule at server start (`src/commands/server.ts`), in the live-config reload path, and in the file fallback. The live-config change listener now also reacts to `updates.enabled`, and the server's live-config watcher now watches `updates.enabled` (`src/commands/server.ts`), so turning updates off takes effect while the server runs. When neither setting is written, the file fallback still leaves the current value alone. `UpdateConfig` gains the optional `enabled` field. The same rule, in the dependency-free `src/core/effectiveAutoApply.ts`, now also drives what `GET /updates/config` and `GET /updates/status` report, the autonomy profile inferred from config (`AutonomyProfileManager`), the coherence check's auto-apply line (`CoherenceMonitor`), and a new `effectiveAutoApply` field in the `PATCH /updates/config` reply. These no longer say "auto-apply on" while installs are actually off.

## Evidence

On 2026-11-28 at 14:07 PT, a disposable test agent with `updates.enabled: false` and no `autoApply` key updated itself mid-test and stopped. New unit tests in `tests/unit/AutoUpdater-updates-enabled.test.ts` cover both sides of the rule: enabled false with autoApply absent, enabled false with an explicit `autoApply: true`, no updates block, enabled true or absent, and non-boolean values. A collaborative agent with updates off is now inferred `cautious`, and one with updates on stays `collaborative`. In a Studio turn, the six AutoUpdater unit test files (71 tests) and a full `tsc` passed after a clean install and dist build.

## What to Tell Your User

If you turned updates off in your agent's settings, it now stays on the version it has until you update it yourself. Before, it could still install a new version on its own.

## Summary of New Capabilities

- Turning updates off now reliably stops automatic installs, including while the agent is running.
