# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The scope-coherence checkpoint no longer blocks a session's Stop. It nudges a session to re-check its plan after about 20 edits without reading a design document. The reminder now arrives as PostToolUse added context (`hookSpecificOutput.additionalContext`) right after the edit that left the session eligible. That happens at most once every 30 minutes, only after the session's first counted edit is 5 minutes old, and never in a headless server-spawned session. The Stop hook `scope-coherence-checkpoint.js` stays registered on Claude Code and Codex, but its body is a no-op: it prints nothing and exits 0. So no registration moves, and Codex's trusted Stop slots are unchanged.

The collector now prints nothing on its ordinary path, where it used to print `{"decision":"approve"}`. Each reminder records its cooldown with the reset epoch it was taken under, and every reader ignores a cooldown from an earlier epoch. The active-job line in the reminder is looked up with a 1.5-second deadline and a 16 KB cap. When the lookup can't complete, the reminder says "(active job: not available)".

On update, the no-op checkpoint body is written first and the new collector only after it, each replaced atomically. Then `.claude/settings.json` gets instar's managed collector entry on each of Edit, Write, Bash, Read and Skill, adding any that were missing. The managed entry's timeout is set to 5. Claude Code reads hook timeouts in seconds, so the old 5000 meant about 83 minutes. That reconciliation runs only when the installed checkpoint is the no-op body. Fresh installs now write both scope scripts, using the agent's own port.

Rollback note: an install that had the Stop entry but no collector entries never counted before, so it was never nudged. It gains the collector entries now. If this change is ever reverted, those entries stay, and the old code then counts there exactly as it was designed to.

## What to Tell Your User

The "re-check your plan" reminder no longer stops your agent from finishing a turn. It now shows up as a short note your agent sees right after a long run of edits, and your agent decides whether to act on it. Nothing for you to do.

## Summary of New Capabilities

- The scope reminder is delivered as PostToolUse added context and never refuses a Stop, on both Claude Code and Codex.
- Each cooldown is bound to the session's reset epoch, so a stale cooldown can't suppress a reminder after a reset.
- Updates add any missing collector registrations and correct the collector's timeout to 5 seconds.
- Fresh installs ship both scope scripts.

## Evidence

- **Unit:** `tests/unit/scope-coherence-hooks-per-session.test.ts`
  - the reminder output shape, cooldown, age, the headless exclusion and failed writes;
  - reset races at each step, the epoch rule and the old timestamp rule;
  - the doc-read wording, the cut-name marker, racing collectors and the old-epoch overwrite guard with its residual;
  - the rollback case against the PR 4136 body (`tests/fixtures/scope-coherence-checkpoint-pr4136-b46f7ba3.js`);
  - the lookup bounds, and the checkpoint's no-op body.
- **Unit:** `tests/unit/scope-checkpoint-signal-only-migration.test.ts`
  - write order and atomic replacement under injected failures;
  - the gated and ungated settings reconciliation;
  - a fresh install on a non-default port, and the Codex Stop command resolving to the no-op script.
- **Unit:** `tests/unit/scope-coherence-reentry.test.ts` and `tests/unit/migration-parity-hooks.test.ts`, whose scope exemptions are removed.
- **Integration:** `tests/integration/scope-checkpoint-signal-only-routes.test.ts`, covering the cooldown read by both routes and the old-epoch checkpoint ignored after a reset.
- **E2E:** `tests/e2e/scope-checkpoint-signal-only-lifecycle.test.ts`. On the live server, the 20th edit yields the reminder and the following Stop is allowed with empty output.
- **Spec:** `docs/specs/scope-checkpoint-signal-only.md`, converged in 12 rounds.
