# Convergence Report — Audit log default never writes into an installed package

**Spec:** [docs/specs/audit-log-default-not-in-installed-package.md](docs/specs/audit-log-default-not-in-installed-package.md)
**Slug:** `audit-log-default-not-in-installed-package`
**Converged at:** 2026-12-19T18:44:50Z
**Iterations:** 2
**Final-round design findings:** 0

related-work-review-sha256: 615ef944c8b11be00347bdc225bc650969587d10f58e396224bcb4758559ffb8

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

Codex (codex-cli, gpt-6.3-astra) was installed and authed, and it was tried three times: round 1 with the code diff as context, round 2 with it, and round 2 again with no extra context. All three came back `degraded: timeout`. This spec converged on the internal reviewers and the Standards-Conformance Gate only; it never received an outside (non-Claude) opinion. Under the Chief's standing rule (f818f2bf) a second model is optional and never a gate. Gemini is not authed on this machine.

## ELI10 Overview

Instar keeps a log of risky operations, such as deleting files or rewriting git history, and of where it found each credential it used. When nobody says where to keep it, the log goes into a folder under wherever the program was started. On 19 December a part of instar was started from inside the installed copy of instar itself, so the log was written into the installed program. The next update refused to install, because the installed program had a file it did not expect.

This change makes instar notice that case. It then writes the log to the agent's own state folder, or to a fixed folder in the person's home folder, and says so once. It tries to keep each line instead of skipping it; a line that cannot be written is still lost, with a warning for risky-operation lines and silently for credential lines, as before. Everywhere else the log goes where it did before, except that an empty log-folder setting now counts as not set for both logs. A log folder set on purpose still wins.

What it does not do: it does not follow shortcuts (symbolic links) that could point back into the program, and it does not remove a stray folder that already exists. That clean-up belongs to Safe Build Updates.

## Original vs Converged

- **Originally** the note said both writers report a failed write on stderr. **After review** it says only the destructive-ops writer does; the credential writer's failure is silent, as it already was. Why: the code's catch for credential lines is empty and marked silent-fallback-ok, so the first wording was false (round 1, the only design finding).
- **Originally** the note did not say what happens when the path itself cannot be computed. **After review** it says the path is computed before each writer's try block, as before, so a failed process.cwd() reaches the caller as it always did, and names the one new case: os.homedir() can throw for a user with neither HOME nor a password entry.
- **Added** the parent standards, a plain statement of what the package check reads and what it stands for, a decision row for how often the redirect is noted, rollback, the owner of the existing stray folder, and Not-covered lines for the shared home folder and an override that points inside the package.
- **After the approver's first read** (Ladder Operations 3946eb5d): the overview and this report no longer promise that no line is ever lost or that every failure warns; they say the redirect keeps each line it can write, a failed write loses it, and credential write failures are silent. The empty-override exception is named wherever the text says nothing else changes.
- **Related-work evidence** now marks the keyword-only sources (specs, registry) as partial.
- **Added at stamping** the Maturation plan section the tag writer requires (test-agent-live, dev-agent-live, fleet, graduation, dark-window none, ladder not applicable), and moved the fixed-limits sentence out of the decision table. No design content changed; Ladder Operations' approver review reads the final text.

## Experience fit

- **Goal and source:** the Chief's rulings 039ca433 and 5becc71e, and Ladder Operations 266e6060 and 263ed4a0: an update is never refused because of a stray audit file, and an audit line is redirected rather than skipped (a write that fails is still lost, as before).
- **Ordinary journey:** nobody has to notice, decide or approve anything. Before, a refused install kept a machine on old code until someone found the file; after, the install goes ahead.
- **Contrasting cases:** a job script with INSTAR_STATE_DIR set writes to the agent's usual audit folder. A hand-run process inside the package writes to the per-user folder with one stderr note. An explicit override is unchanged. With logging disabled, nothing is written.
- **Evidence limits:** the incident numbers are the author's. Whether anyone reads home-folder lines is unknown.
- **Trust portion:** does not apply; there is no approval or trust surface.
- **Disposition:** fits the goal.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | decision-completeness | 1 | 19 | Proposed design (failure wording, parent standards, symbol/state), Decision points, Multi-machine posture, Frontloaded Decisions, Related work, Not covered |
| 2 | (none) | 0 | 3 | wording only (fail-soft scope, note frequency, parent-standard sentence, test evidence) |

- Round 1 internal reviewers: security, adversarial, scalability, integration, decision-completeness, lessons-aware (three helper sessions, two lenses each). Round 2: one helper session running all six lenses on the whole spec and the round-1 diff.
- Per-round model: the internal reviewers ran as Claude subagents of this Opus 5.5 session in both rounds.
- Standards-Conformance Gate round 1: ran (5 flags). Round 2: ran (3 flags).
- Externals: codex-cli round 1 degraded (timeout); round 2 degraded twice (timeout).

## Full Findings Catalog

**Round 1**
- Decision-completeness F1, DESIGN, low: the spec said both writers note a failed write; the credential writer's catch is silent. Resolved: wording corrected.
- Decision-completeness F2/F3/F6, PRECISION: the fallback row's basis; the exact note words and once-per-process scope; SafeFsExecutor reaches the default through appendAuditEntry. Resolved in passing.
- Lessons F4/F5, PRECISION: home-folder lines are shared and unread by agent-scoped readers; why the tests are unit-only. Resolved in passing.
- Security 1, PRECISION: the home folder mixes agents. Resolved: Not covered line.
- Adversarial 2, PRECISION: a HOME set inside the package. Kept as the documented assumption.
- Adversarial 3, PRECISION: old comments in SafeGitExecutor.ts and SafeFsExecutor.ts still name only <cwd>/.instar/audit. Left behind.
- Adversarial 4, PRECISION: no test for an empty override with the working directory inside the package. Left behind.
- Scalability S1/S2, PRECISION: shared home rotation race (pre-existing); per-write path cost (negligible). S1 noted under Not covered; S2 no change.
- Integration I1, PRECISION: who clears the existing stray folder. Resolved: Safe Build Updates (8a157fcb).
- Integration I2–I7, PRECISION: posture wording, readers under the project folder, rollback, a real-cwd check, pnpm layouts, an override inside the package. Resolved in passing, or left behind.
- Conformance flags: Verify the State (symlink limit), Judgment Within Floors (once-per-process note), TCC directories, Recall by meaning (keyword search), Constitutional Traceability (no parent standard). Resolved: symbol/state section, a decision row, partial coverage on keyword sources, a parent-standards section. TCC: the state folder is the agent's own, already in use, so the redirect adds no new location there.

**Round 2**
- P1, PRECISION: "fail-soft" next to the os.homedir() throw. Resolved: wording scoped to write errors.
- P2, PRECISION: the note-frequency row said the environment does not change during a run. Resolved: says a later change is not re-noted, and the lines are still kept.
- P3, PRECISION: the parent-standard sentence overstated what the note tells a reader. Resolved.
- Conformance flags: Verify the State (symlink, as round 1, documented limit); Judgment Within Floors (note frequency, now worded as above); Bug-Fix Evidence Bar (unit-only). Resolved: the spec now states what the unit test drives (real writers, real package-shaped folder) and what it does not (the installer's own check).

## Proportion

Tier 2; code change about 56 lines in one src file plus a 159-line unit test; the spec is about 110 lines. 2 rounds used of the Tier 2 cap of 6.

## Left behind

- Old comments in SafeGitExecutor.ts (file header, the auditLogPath docblock, the credential path note) and SafeFsExecutor.ts:15 still name only <cwd>/.instar/audit. A one-line comment fix in a later change.
- No unit test for an empty INSTAR_AUDIT_LOG_DIR with the working directory inside the package. The empty-override test uses an ordinary working directory.
- os.homedir() throwing in the HOME-less case reaches the caller. Accepted: no realistic Studio, Mini or Pi process has neither HOME nor a password entry.
- Symlinks in the state or home path are not resolved (documented limit).

## Convergence Verdict

Converged at round 2. The final round found nothing that changes what gets built; 4 items left behind. The spec is ready for the approver review Ladder Operations asked for (5821b11f); approved: true and approved-by are written only after that review concludes.
