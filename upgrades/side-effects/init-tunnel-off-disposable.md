# Init defaults the public tunnel off for disposable agents

After a fresh init creates config.json, the provisioning posture already recorded autostart and a throwaway-expiry record for disposable agents. It now also records `tunnel.enabled: false` for an agent that is disposable by the same classification: an expiry record (temp folder or --expires-in), a project under an `.instar/test-deploys/` folder (the default target of the test-as-self command), or a home named `test-as-self-<timestamp>` (what the test-as-self skill recipe creates under `~/.instar/agents/`). `--keep` is excluded. Existing tunnel fields (such as type) are preserved; only `enabled` changes. Re-running init over an existing agent is untouched, because the posture only applies when init created the config.

Scope and authority: this removes exposure rather than adding any; it sets a default and blocks nothing. A later config edit that turns the tunnel on is respected, because the value is only written once at creation. No change to the update path: existing agents are not modified, so no migration is needed (the change affects only newly created disposable agents).

The test-deploys check is a private helper in ThrowawayAgentGuard, written separately from the one in the throwaway-feedback-off change so the two changes do not conflict; they can be merged into one helper after both land.

Tests: unit cases for both sides of the boundary in ThrowawayAgentGuard.test.ts, plus a real-init test (init-disposable-tunnel-off.test.ts) for temp-folder, --expires-in and --keep. The two test files are run on the Studio before the commit (the earlier version of them passed on the Mini).

## Second-pass review

**Reviewer:** independent fresh-context reviewer subagent (general-purpose), read the exact staged tree, 2026-11-29 13:31 PT
**Verdict:** concurs on correctness. Finding: the test-as-self skill recipe home (`~/.instar/agents/test-as-self-<ts>`) was not classified as disposable; fixed by recognizing that name, with a unit test for it and a lookalike name. Finding: one assertion only tested file writes; replaced with an idempotency check. Not covered: a custom test-as-self --target outside test-deploys.

**Second review of the final tree:** a second fresh reviewer subagent read the final staged tree (13:47 PT) and concurred. Non-blocking notes kept: no real-init test for the test-deploys or test-as-self paths (unit level only); a real agent deliberately named `test-as-self-<digit>…` would get the tunnel off and can turn it on.
