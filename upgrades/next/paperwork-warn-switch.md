# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The instar repository's own local push and commit checks gain one switch, OFF by default, that turns their paperwork checks from a refusal into a warning plus a record. It is turned on per machine by the environment variable `INSTAR_PAPERWORK_MODE=warn` or by a file at `~/.instar/paperwork-mode` containing `warn`; anything else keeps today's refusals unchanged.

Covered in the push check (scripts/pre-push-gate.js): release-note presence and format (including the "What to Tell Your User" and Evidence rules), the version-not-lower check, the release-relevant-change-needs-a-fragment check, the internal-only fragment lane, and side-effects review recency. Covered in the commit check (scripts/instar-dev-precommit.js): the /instar-dev trace and artifact checks (freshness, coverage, artifact present, length, sha, the Tier-1 overview and side-effects artifact) and the Tier-2 spec stamps (spec present, converged, approved, related-work stamp, report backing, overview, parent principle). Each owed item prints a block starting "paperwork owed (warn mode)" and appends one line to `~/.instar/paperwork-owed.jsonl` with the time, hook, check id, branch, head and message.

Not covered, and still refusing in warn mode: the destructive-operation and direct-LLM-HTTP lints, adapter contract evidence, the URL path guard, the audit-report secret scan and convergence stamp, the decision-record write, causal-autopsy validation, the untracked later-work marker check, the proposal-derived runbook gate, and the framework, operator-surface, delight, self-action and duplicate-build gates. The switch lives in one small shared module, scripts/lib/paperwork-mode.mjs, and the mode file is ignored while the test runner is active so a machine with the switch on cannot change what the repository's own refusal tests see.

Separately, and in both modes, the commit check now prints one line when nothing staged is something it reviews: "decision record: none (out of scope: no staged file the instar-dev gate reviews)". Before, it passed silently, and two scripted commits on 4 December stopped after a passing commit because they expected a decision record to exist.

## What to Tell Your User

Nothing changes for your agent. This only affects people developing Instar itself, and it is off unless they turn it on.

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Paperwork warn mode for Instar's own push and commit checks | Off by default; developers of Instar turn it on per machine |

## Evidence

Tests: tests/unit/paperwork-mode.test.ts covers resolution (environment value, file value, absent, garbage values, the file ignored under the test runner, an unreadable mode path) and the owed record (one line per item, message capped at 300 characters, a failed write prints one line and never throws). tests/unit/pre-push-gate.test.ts runs the real gate in a scratch repo: switch off, a missing release note still refuses and records nothing; switch on, the same input passes with the warning and one record; a malformed note is recorded as a format item; the URL path guard still refuses in warn mode. tests/unit/instar-dev-precommit-sha-error.test.ts runs the real commit hook in a sandbox repo: switch off, a missing trace still blocks; switch on, it passes with one record; a sha mismatch plus missing spec stamps are recorded, not refused; the audit-report secret scan still blocks in warn mode. All three files passed together on the Mac mini on 4 December 2026 at 22:31 Pacific: 43 tests passed, none failed.
