<!-- bump: patch -->

## What Changed

The heaviest Codex model is now gpt-6.3-astra, released on 2026-12-11. The `capable` tier (and `latest:astra`) resolves to it; the `fast` and `balanced` tiers keep their models. gpt-6.3-astra needs Codex CLI 0.177.1 or later, so each machine checks its own Codex CLI: a CLI below 0.177.1 launches gpt-6.2-astra instead, and a CLI below 0.166.0 launches gpt-6-astra. This applies to tier requests, topic profiles and a configured `sessions.frameworkDefaultModels['codex-cli']` pin alike, and no session is refused over it. The feedback review and triage checks accept gpt-6.3-astra next to the older astra ids.

## What to Tell Your User

The strongest Codex model is now the newest one. Machines with an older Codex tool keep working on the previous model until their tool is updated, so nothing needs to be done.

## Summary of New Capabilities

Codex heavy work runs on gpt-6.3-astra on machines with Codex CLI 0.177.1 or later, with an automatic fallback to gpt-6.2-astra on older CLIs.

## Evidence

Live probe 2026-12-11: gpt-6.3-astra answered on Codex CLI 0.177.3 with a ChatGPT sign-in; CLI 0.172.0 refuses it. Unit tests cover the 0.177.1 boundary, the fallback chain, unchanged fast and balanced tiers, `latest:astra`, the spawn allowlist, and unchanged floors for every other model.
