# Side-Effects Review — config.json stays owner-only through rewrites, loads and creation

**Version / slug:** `config-credential-file-mode-repair`
**Date:** `2026-12-18`
**Author:** `echo (Gap Fixes builder session on the Studio); code and tests first written by the feedback executor in PR #3503`
**Second-pass reviewer:** `Small Failures (non-author; CONCUR b4f3449b on r1 2745dd1f, CONCUR b837e7a5 on r2 c6522d0c); r3 changes records only`

**Change class:** correction — corrects: observed: feedback item feedback-869d149f-9d8a-44f0-b87c-d9d1a97935f8 (config.json, which carries credentials, could be readable by other users of the machine: it was created 0664 under umask 0002, and a LiveConfig rewrite replaced an owner-only file with a 0644 one), first fixed in PR #3503 and re-cut on main 7ebf6d92 — surface: the mode of an agent's config.json

## Summary of the change
1. **src/config/LiveConfig.ts, set().** The temporary file that replaces config.json is written with mode 0600. Before, it took the umask default (often 0644), and the rename made that the file's mode.
2. **src/config/LiveConfig.ts, refresh().** After a successful read, a config.json with any group or other permission bit loses those bits; the owner's own bits are kept (0664 becomes 0600, a read-only 0444 becomes 0400, never 0600). A chmod error (read-only mount, another owner) is caught and the read continues. Windows is skipped.
3. **src/config/LiveConfig.ts, new writeConfigJsonOwnerOnly().** Writes config.json through a private (0600) temporary file renamed over it, removing the temporary file on failure. A plain writeFileSync over an existing file keeps that file's mode (the mode option applies only on creation), so this is what makes a rewrite of an existing open file owner-only.
4. **src/commands/init.ts (both config.json writes) and src/commands/setup.ts (non-interactive setup's write).** They write through writeConfigJsonOwnerOnly, so a first run creates the file 0600 and a rerun over an existing 0664 file (for example one that adds WhatsApp credentials, with no Telegram token to trigger setup's later chmod) leaves it 0600 before any load.
5. **tests/unit/config-credential-file-mode.test.ts.** Six cases: set() on a 0600 file leaves it 0600; loading a 0664 file repairs it to 0600; set() on a file that started at 0664 leaves it 0600; an owner-only file is unchanged by a load; loading a 0444 file gives 0400; writeConfigJsonOwnerOnly over an existing 0664 file gives 0600 with no temporary file left.
6. **tests/unit/NonInteractiveSetup.test.ts.** The case 'config without telegram does not require restricted permissions' is removed. It never called instar code: it wrote a file with plain writeFileSync and asserted that group and others could read it, so it tested only the process umask (it fails under umask 077 on main too, as on the Mini screen runner, receipt scr-gf3503r5-f3e8a4a8), and it stated the opposite of this change's requirement.
7. **Records.** This record, the release note and the plain overview are rewritten in the current template. The executor's generic release note is dropped, and the plain overview moves from docs/specs to beside this record.

**Left out of this re-cut on purpose:** #3503 also added `sessions.credentials.anthropic.value` to SecretMigrator's KNOWN_SECRET_FIELDS. That is not safe on its own. Migration (which runs at pairing) replaces the value in config.json with a placeholder, but src/core/alwaysAvailableToken.ts reads config.json raw: alwaysAvailableTokenStatus would then report "not set" while the code is in use, and clearAlwaysAvailableToken would not restore the earlier credential when Always available is turned off. Moving that field needs those readers to resolve the placeholder first; it is tracked separately as CMT-5232.

## Decision-point inventory
- Remove group/other access from config.json on load, keeping the owner's bits — invariant; basis: an exact mode test on a file only its owner should read. Nothing in instar reads config.json as another user, and the owner's own read-only choice is preserved.

## 1. Over-block
A person who deliberately made config.json group-readable (a shared admin group, for example) has it narrowed on every load. No instar path needs that, and the release note says so.

## 2. Under-block
Other writers of config.json outside these paths are not changed (claudeChildAuth's and alwaysAvailableToken's own atomic writes already use 0600; any other plain writeFileSync keeps the existing file's mode); a file left open by one of them is narrowed at the next load. A file read by another program before the agent's first load stays open until then. Backups and copies elsewhere keep their own modes.

## 3. Level-of-abstraction fit
LiveConfig is the one reader every running agent uses for config.json, so repairing there covers every install without a migration step. Creation is fixed at the writers.

## 4. Signal vs authority compliance
Not a decision gate: a file-mode repair on an exact test.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
- chmod changes the file's ctime, not its mtime, so LiveConfig's mtime-based reload does not fire again: no reload loop.
- main already writes the dashboard-PIN path's file 0600 (LiveConfig setDashboardPin) and setup chmods config.json when a Telegram token is set; this covers the other paths and does not change those.
- Git sync carries only the execute bit, so file modes do not travel between machines or conflict.
- A rename replaces a config.json that is a symlink with a regular file, where a plain writeFileSync followed the link. LiveConfig.set() already behaves this way on main, so init and setup now match it.

## 6. External surfaces
The mode of config.json on disk. Nothing else.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator-facing output.

## 7. Multi-machine posture (Cross-Machine Coherence)
Machine-local by design: a file mode on this machine's disk; every machine repairs its own copy when it loads it.

## 8. Rollback cost
Revert the commit. A file already narrowed keeps the mode it was narrowed to (0600, or 0400 for one that was read-only); nothing else is stored.

## Migration parity
None needed: the repair runs on load in every updated agent.

## Seen before

- **Searched:** "config.json" with "0600"/"chmod"/"mode" in merged changes and open PRs, and the history of src/config/LiveConfig.ts (18 Dec 2026).
- **Found:** PR #3503 (feedback executor, 26 Nov 2026), this fix, open and never landed. main has two narrower pieces: the dashboard-PIN write at 0600 and setup's chmod when a Telegram token is set.
- **Differs:** main's ordinary set() rewrite, its load, and init's writes still produce or keep an open file.

## Evidence
- The executor's record on #3503: the set() test failed on the old code (mode 420, expected 384), and the load and creation tests started from a 0664 file.
- main 7ebf6d92: LiveConfig set() writes its temporary file with no mode (line 176); refresh() never checks the mode.

## Checks
- Narrow type check on the files: rc 2 only for src/messaging/slack/SocketModeClient.ts 219 (TS2769), reached through imports and identical on 7ebf6d92; 0 errors in the changed files.
- Fixed-wait count 0 in the test file; destructive lint clean.
- Tests not run on this cut: the Studio refuses vitest; the first run is the Mini screen.
