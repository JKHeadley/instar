# Init writes the UserPromptSubmit hooks

`init` now registers the two UserPromptSubmit hooks (telegram-topic-context, model-tier-reconciler) that previously only `PostUpdateMigrator.migrateSettings` added. Both paths read one shared list in `src/core/instarSettingsHooks.ts` (`INSTAR_USERPROMPTSUBMIT_HOOKS`, `ensureInstarUserPromptSubmitHooks`); the migrator's two inline blocks are replaced by one call. Entries are byte-identical to before (matcher '', same commands, timeout 5000), appended in the same order, and detection is unchanged, so an existing agent's settings and the migration messages are unchanged. Init already installed both hook scripts, so the new entries do not point at missing files.

Scope: only newly created agents change (they now get the entries at creation instead of at first update). No new decision authority; the hooks were already running on every updated agent. Codex-only agents skip both writers as before.

Tests: a parity test (tests/unit/init-settings-matches-migrated-settings.test.ts) runs a real init, then the migrator over its settings, and requires the migrator to add nothing for any hook event; it fails without the fix. Plus ensure-function cases: both added in order, idempotent, never reorders or duplicates an existing entry, keeps a user's own hook.

Found while building the parity test (not fixed here, tracked separately): a fresh init still lacks nine other hook registrations the migrator adds — PostToolUse model-tier-skill-entry, skill-usage-telemetry, working-set-artifact-recorder; PreToolUse org-policy-gate (Bash and mcp), slopcheck-guard; Stop action-claim-followthrough, completion-claim-observe, stop-gate-router. They are listed exactly in the test; five of them (model-tier-skill-entry, org-policy-gate for Bash and mcp, completion-claim-observe, stop-gate-router) already have their script installed by init and only lack the registration; the other four (skill-usage-telemetry, working-set-artifact-recorder, slopcheck-guard, action-claim-followthrough) also need init to install the script first, otherwise the missing-module error returns. Both groups are one follow-up change (Chief: by Mon 30 Nov 15:00 PT). The test fails on any new drift and also when one of these is fixed, so the list only shrinks.

Known note: like the other real-init tests, the test runs init, which also writes the agent-home Claude config entries it always writes in a temp project.

## Second-pass review

**Reviewer:** independent fresh-context reviewer subagent (general-purpose), read the exact staged diff, 2026-11-29 15:58 PT
**Verdict:** concurs. It confirmed the migrator output is byte-identical for existing agents (entries, order, messages), that the init settings function runs on every Claude init path (fresh, existing, standalone/refresh), that no other path writes settings.json without it, and that the parity test is non-vacuous. Minor notes (no change needed): `??=` inside the loop is harmless; a non-array UserPromptSubmit value would throw, same as before; init-in-test writes the usual home Claude config entries.

**Final review of the staged tree (16:02 PT):** a fresh reviewer subagent found one inaccuracy (the docs said all nine follow-up hooks need their script installed first; five already have it) and confirmed the drift-list assertion fails on new drift and on a fixed entry. The wording is corrected in this note and in the test comment; the reviewer found nothing else.
