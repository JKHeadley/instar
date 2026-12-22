# SQLite repair keeps shared packages side effects

**Change class:** correction — corrects: observed: a test run's repair of the SQLite module deleted every other package from a shared packages folder on 2026-12-21 — surface: the automatic SQLite repair leaves the other installed packages in place

Tier 1. One runtime file changes: src/memory/NativeModuleHealer.ts. Two test files change: tests/unit/NativeModuleHealer.test.ts and tests/unit/NativeModuleHealer-invokeFromRemediator.test.ts.

- **Over-block.** None. The repair still runs in every folder where it ran before.
- **Under-block.** Where package.json names better-sqlite3 or instar, `npm install` stays, and it can still remove packages that file does not account for. A shared folder without prebuild-install, on a machine with no compiler, may no longer heal; before, the repair there deleted the other packages.
- **Layer and authority.** The choice is made where the repair builds its commands, once for both callers. No new power to act; the action becomes narrower. See docs/signal-vs-authority.md.
- **Interactions.** Timeouts, the abort signal, stop on success and result handling are unchanged. The older comment above the first call says a rebuild always compiles. That is not so for a plain rebuild, which runs the package's install script and tries the prebuilt first.
- **External surfaces.** No route, setting or message changes.
- **Multi-machine posture.** Machine-local: each machine repairs its own packages.
- **Rollback.** Revert the commit. There is no flag, migration or state repair.

## Seen before

- **Searched:** main's source and scripts for `--no-save`, and the history of the healer file.
- **Found:** 2026-05-29, the change that put `npm install` first, so a machine without a compiler could fetch a prebuilt copy.
- **Differs:** the prebuilt is still tried first. This stops the same command from removing other packages.
