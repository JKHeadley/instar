# Init defaults the public tunnel off for disposable agents

After a fresh init creates config.json, the provisioning posture already recorded autostart and a throwaway-expiry record for disposable agents. It now also records `tunnel.enabled: false` for an agent that is disposable by the same classification: an expiry record (temp folder or --expires-in), a project under an `.instar/test-deploys/` folder (the default target of the test-as-self command), or a home named `test-as-self-<digit>…` directly under `<home>/.instar/agents/` (the documented test-as-self skill recipe location; the same name elsewhere is not recognized). `--keep` alone on an ordinary project keeps today's default; for a recognized test home it only controls lifetime and the tunnel stays off. Existing tunnel fields (such as type) are preserved; only `enabled` changes. Re-running init over an existing agent is untouched, because the posture only applies when init created the config.

Scope and authority: this removes exposure rather than adding any; it sets a default and blocks nothing. A later config edit that turns the tunnel on is respected, because the value is only written once at creation. No change to the update path: existing agents are not modified, so no migration is needed (the change affects only newly created disposable agents).

The test-deploys check is a private helper in ThrowawayAgentGuard, written separately from the one in the throwaway-feedback-off change so the two changes do not conflict; they can be merged into one helper after both land.

Tests: unit cases for both sides of the boundary in ThrowawayAgentGuard.test.ts, plus a real-init test (init-disposable-tunnel-off.test.ts) for temp-folder, --expires-in and --keep. The two test files are run on the Studio before the commit (the earlier version of them passed on the Mini).

## Second-pass review

**Reviewer:** independent fresh-context reviewer subagent (general-purpose), read the exact staged tree, 2026-11-29 13:31 PT
**Verdict:** concurs on correctness. Finding: the test-as-self skill recipe home (`~/.instar/agents/test-as-self-<ts>`) was not classified as disposable; fixed by recognizing that name, with a unit test for it and a lookalike name. Finding: one assertion only tested file writes; replaced with an idempotency check. Not covered at init: a custom test-as-self --target outside test-deploys.

**Second review of the final tree:** a second fresh reviewer subagent read the final staged tree (13:47 PT) and concurred. Non-blocking notes kept: no real-init test for the test-deploys or test-as-self paths (unit level only); a real agent deliberately named `test-as-self-<digit>…` would get the tunnel off and can turn it on.

## Follow-up after Identity's review of 176fa9224 (14:47 PT)

Identity found one blocking gap: a custom test-as-self `--target` outside the markers still got `enabled:true`. Fixed: test-as-self now calls `ensureTunnelOff(target)` right after the init step and before the server spawn, which sets the tunnel off and reads it back (throws on failure so the harness stops), for any target and regardless of `--keep`. Also adopted: the numeric name heuristic is limited to the documented recipe location (`.instar/agents/test-as-self-<digit>…`), and `--keep` no longer opts a recognized test home into public exposure. Tests: unit cases for ensureTunnelOff (custom path, no tunnel block, missing config throws), the recipe-location rule and lookalikes, `--keep` on ordinary vs recognized homes, a real-init `--keep` temp-folder case, and a wiring test that ensureTunnelOff sits between init and the server spawn.

**Review of the follow-up:** a third fresh reviewer subagent read the staged follow-up diff (14:48 PT) and concurred; its two non-blocking notes (a stale 'keep (on)' line in the plain-language doc, and a loose wiring assertion) are fixed in the same commit.
