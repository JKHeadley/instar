# Side-Effects Review — The Audit Log Default Never Writes Into an Installed Package

**Version / slug:** audit-default-not-in-installed-package
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, audit lines whose default folder is inside an installed instar package go to the agent state or per-user audit folder

## Summary of the change

src/core/SafeGitExecutor.ts. The destructive-ops and credential-resolution audit logs default to `<cwd>/.instar/audit` when INSTAR_AUDIT_LOG_DIR is unset. A new helper, defaultAuditDir(), keeps that default unless the working directory is inside an installed instar package (a path segment `node_modules` directly followed by `instar`, checked by the exported isInsideInstalledInstarPackage). Then both writers send the line, never dropping it (Chief 5becc71e), to `<INSTAR_STATE_DIR>/audit` when INSTAR_STATE_DIR is absolute and outside any package, otherwise to ~/.instar/audit. The redirect is noted once per process on stderr, without a path. An empty INSTAR_AUDIT_LOG_DIR now counts as unset for both writers; the credential writer used to write a relative file for it (Ladder Operations 263ed4a0). A set override and the disable switch are unchanged. SafeFsExecutor writes through appendAuditEntry, so it is covered too.

Why: on 19 Dec 2026 a process ran the 1.3.2258 code with its working directory inside the Studio's shadow-install package. It wrote 172 rows into the package, and the install console's incumbent check refused the 2261 stage (Safe Build Updates 8a157fcb). Spec note: docs/specs/audit-log-default-not-in-installed-package.md.

New unit test tests/unit/SafeGitExecutor-audit-default-package.test.ts covers:
- the path match, including lookalikes;
- for both writers: an ordinary working directory keeps its folder;
- inside a package, both writers go to the state folder, with exactly one stderr note and no path in it;
- with no usable state directory, with one inside the package, and with a relative one, both go to ~/.instar/audit;
- a set override wins, an empty override counts as unset, and disabled writes nothing anywhere.

## Decision-point inventory

One: which folder a default audit line goes to. Inside an installed package it moves to the state or per-user audit folder; it is never dropped.

## 1. Over-block

None: no line is dropped and no operation is blocked. An empty INSTAR_AUDIT_LOG_DIR no longer writes a relative credential file in the working directory.

## 2. Under-block

A scoped package path (`node_modules/@scope/instar`) and writers outside SafeGitExecutor are not covered. Audit lines from such a process are in a different folder than its working directory, which a reader of that folder must know; the stderr note says so.

The package check is lexical: it reads the path text after path.resolve and does not follow symlinks. It assumes the home folder is a genuine folder outside the package and that no symlink in the state or home path leads back into the package. The existing writer stays fail-soft, so a line that cannot be written (full disk, no permission) is still lost with a stderr note, as before; this change does not guarantee delivery to disk.

## 3. Level-of-abstraction fit

The single place that picks the default folder.

## 4. Signal vs authority compliance

Signal only. No authority change.

## 5. Interactions

The incumbent check in the install console stops meeting this stray file. Lines from such a process join the agent's own audit file when INSTAR_STATE_DIR is set. Agent homes, worktrees and source checkouts are not under node_modules/instar and are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Each machine takes it at its next install.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Seen before

- **Searched:** upgrades/side-effects and src for INSTAR_AUDIT_LOG_DIR and the `.instar/audit` default.
- **Found:** ad1b (today, test workers get their own audit folder, tests only); agentWorktreeGit.ts lists `.instar/audit` as a known per-checkout writer.
- **Differs:** this is the production default, for a working directory inside the installed package.
