# Side-Effects Review — the frontier Codex model moves to gpt-6.3-astra

**Version / slug:** `codex-astra-63-frontier`
**Date:** `2026-12-11`
**Author:** `Echo`
**Change class:** capability — ladder: not applicable: an owner decision moves the frontier Codex model to gpt-6.3-astra with an older-tool fallback, and a read-only report plus a launch setting keep a session on its model, there is no switch to stage
**Second-pass reviewer:** `pending`

## Summary of the change

Owner decision, 2026-12-11: the frontier (heaviest) Codex model is now gpt-6.3-astra, released that day. A live probe answered on Codex CLI 0.177.3 with a ChatGPT sign-in. It needs CLI 0.177.1 or later; 0.172.0 refuses it.

- `src/providers/adapters/openai-codex/models.ts` and `src/core/frameworkSessionLaunch.ts`: the `capable` tier (and the `opus` alias on the launch side) resolves to gpt-6.3-astra. `fast` (gpt-6-luna) and `balanced` (gpt-6.2-sol) do not change.
- `src/core/codexCapabilities.ts`: a new per-model floor table, `CODEX_MODEL_MIN_CLI`, gives gpt-6.3-astra the floor 0.177.1. Every other model keeps the shared 0.166.0 floor (`codexMinCliFor`). `CODEX_OLDER_CLI_FALLBACKS` maps gpt-6.3-astra to gpt-6.2-astra. `codexModelForCli` and `codexModelForCliAsync` now walk the fallback chain and check each id against its own floor, so gpt-6.3-astra runs as gpt-6.2-astra on CLI 0.166.0 to 0.177.0, and as gpt-6-astra below 0.166.0. A new `codexCliRunsModel(binaryPath, model)` answers the same per-model question synchronously. The injected test probe of `codexModelForCli` now receives the model id too.
- `src/core/TopicProfileResolver.ts`: the topic model arm used a single "newer models" yes/no, which would have kept gpt-6.3-astra on a 0.172.0 CLI and launched a refused model. It now uses the same chain walk with the per-model probe. The `codexModelSupported` test seam takes `(binaryPath, model)`; existing zero-argument test stubs still work.
- `src/core/ModelTierEscalation.ts`: gpt-6.3-astra joins `KNOWN_CODEX_MODEL_IDS`, so spawns, pins and the retry authority accept it.
- `scripts/model-registry-freshness.manifest.json`: a live gpt-6.3-astra row (frontier) under the codex-cli door. gpt-6.2-astra becomes the older-CLI fallback row (frontier off), which keeps the drift lint passing on the new capable pin. `latest:astra` now resolves to gpt-6.3-astra. `lastReviewedAt` is left as is: only the codex door changed, and the new row carries its own `verifiedAt`.
- Review checks that pin a size accept the new id next to the older astra ids: the cross-model reviewer canary, `FEEDBACK_REVIEW_CODEX_MODELS.astra`, and `TRIAGE_AUTHORITY_MODEL_FAMILIES`.
- `src/data/awareness/codex-model-defaults.md`: one plain sentence that the newest Astra model needs a recent Codex CLI and an older CLI starts on the previous Astra model.

## Decision-point inventory

- Codex tier resolution (both resolvers): modified, new capable target.
- `codexModelForCli` / `codexModelForCliAsync`: modified, per-model floor and chain walk. For every model other than gpt-6.3-astra the answer is unchanged (single hop, same 0.166.0 floor).
- `TopicProfileResolver` model arm: modified, per-model check and chain walk.
- `KNOWN_CODEX_MODEL_IDS` closed enum: one id added.
- Astra review checks: accepted sets widen by one same-size id.

## 1. Over-block

None added. No session start is refused over this: a CLI too old for gpt-6.3-astra launches the newest astra it can run. The accepted review sets only grow.

## 2. Under-block

An unreadable CLI version on a one-shot call keeps gpt-6.3-astra (the existing 'keep' policy); if that CLI is old, the call is refused once. The refusal text, captured live on CLI 0.172.0 on 2026-12-11, is "The 'gpt-6.3-astra' model is not supported when using Codex with a ChatGPT account." That is the 'not supported when using Codex with a ChatGPT account' form that classifyCodexErrorMessage reads as unsupported, so the existing retirement self-heal does retry, on the floor model. Session launches with an unreadable version walk the chain to gpt-6-astra, as gpt-6.2-astra did before. A strict model pin is never swapped, as before.

## 3. Level-of-abstraction fit

The floor table sits next to the version probe and the fallback table, so one edit covers every launcher. Callers did not change except the topic resolver, which was the one place holding its own copy of the gate.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. The version check is a compatibility fact for an enumerated set of model ids. It never blocks; it only picks a model the CLI can run.

## 4b. Judgment-point check

No judgment point added. The fallback is an ordered, deterministic floor.

## 5. Interactions

The rate-limit model swap still runs before the older-CLI check, so a swapped-in id is checked too. Local-provider launches are still excluded. A readiness or triage authority approved for gpt-6.2-astra or gpt-6-astra keeps working, because those calls run on the exact approved id; a new proposal on a machine with CLI 0.177.1 or later names gpt-6.3-astra, which surfaces a normal replace approval. The routing price manifest has no list price for gpt-6.3-astra yet, so its spend shows as unpriced until a price point is published and added.

## 6. External surfaces

Codex agents launch gpt-6.3-astra for capable work after update when their CLI is 0.177.1 or later. A machine on an older CLI keeps working on gpt-6.2-astra (or gpt-6-astra below 0.166.0). No chat notice; the topic resolver records the fallback in the resolved source and its audit event, and session launches log one warning line naming both models.

## 7. Multi-machine posture

Machine-local by design. Each machine probes its own Codex CLI version and picks its own launch model, so a mixed pool (some machines on 0.177.x, some on 0.172.0) works without coordination: the newer machines run gpt-6.3-astra, the older ones gpt-6.2-astra. A review recorded on either kind of machine counts, because the astra checks accept both ids. Updating the CLI on a machine moves it to gpt-6.3-astra within the 10-minute version cache. No durable state is written, so nothing strands on a topic transfer.

## 8. Rollback cost

Revert the commit and release. No config, profile or ledger migration. A machine whose config pins `sessions.frameworkDefaultModels['codex-cli']` to gpt-6.3-astra would, on a reverted build, see it as an unknown id and fall through to the tier default, which is the existing behavior for any unknown id.

Migration parity: no migration step. Instar never writes the Codex framework default, so any value present is a hand choice and is left alone.

## Conclusion

Contained and reversible. The per-model floor keeps every other model's behavior unchanged.

## Launch fix: the refused kind override (added after the 2026-12-11 incident)

Codex CLI 0.177.3 refuses the `-c mcp_servers.threadline.kind="stdio"` override every Instar Codex launch passed. The error is "unknown configuration field `mcp_servers.*.kind` for -c/--config", and every new Codex session died at launch until the tool was rolled back to 0.172.0 on all machines. The fix drops the override: a server with a command is stdio already.
Checked by hand with an empty Codex home:
- 0.177.3: the error appears with the override, and "Not logged in" without it.
- 0.172.0: no error either way.
- 0.172.0 with a shared HTTP entry of the same name: fails the same way with or without it, so the override never helped there.

New contract test, tests/unit/codex-launch-contract.test.ts:
- It runs the real headless and interactive launch arguments through a real Codex binary named by CODEX_CONTRACT_BIN, with an empty Codex home, so it is offline and reaches only the config parser and the sign-in check.
- A self-check proves the parser is still reached: the refused override must fail on 0.177 and later.
- `codex exec --help` and the mcp, features and login subcommands do not parse the overrides, which is why the test runs exec with a prompt.
- With CODEX_CONTRACT_BIN unset the file is skipped, and a skip proves nothing. A screen meant to prove a Codex tool update must provision the new version side by side, outside the test, and set the variable. Such a screen that reports this file as skipped is not proof of the update, and the update does not go forward on it.
Required before the tool goes forward again (Chief 2026-12-11): the screen runs this file against 0.177.3 twice, once on the unfixed base, which must fail with the unknown-field line, and once on this change, which must pass. Both result lines are recorded in the trace.

**Formal real-tool screen (Mini, 2026-12-11 21:24-21:25 PT, codex-cli 0.177.3 in a scratch prefix, CODEX_CONTRACT_REQUIRED=1):**
- (a) Unfixed base a041998e with this test file copied in: rc=1, 2 failed. The headless and interactive cases each failed with "Error: unknown configuration field `mcp_servers.*.kind` for -c/--config. Use a dedicated flag or set the key in config.toml."
- (b) This change: rc=0, "Tests 4 passed (4)", headless and interactive both accepted, nothing skipped.

**Screen fix (run-607, 2 failures in tests/integration/feedback-readiness-authority-routes.test.ts):**
- Cause: that test let the server read the host's real Codex binary for the proposal's model. With this change, on a host whose installed Codex is older than 0.177.1 (the Mini: 0.172.0 after tonight's rollback), 'capable' correctly resolves to the fallback gpt-6.2-astra, while the test expected the raw tier id. The proposal shape and the restore then failed on that mismatch.
- The behaviour is correct; the test was host-dependent. It now points sessions.frameworkBinaryPaths['codex-cli'] at a stand-in script that reports codex-cli 0.177.3, so the result is the same on every host. Test-only change.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context), 2026-12-11 20:55 PT, on the frontier change. Verdict: CONCUR.
- Every launch path checks each model's own CLI floor before launching: headless and interactive sessions, topic profiles, one-shot calls, cross-model review and triage.
- Other models behave exactly as before.
- The manifest stays consistent with the drift lint.
- The tests cover both sides of 0.177.1.
- One unproven claim was noted, the self-heal on an old-CLI refusal. It is now settled by the refusal text captured above.
The launch-fix delta has its own review, recorded below.

**Reviewer (launch fix and contract test):** independent non-author reviewer subagent (fresh context), 2026-12-11 21:21 PT.
- First verdict HARM, on the test only: it could pass on empty output (a wrong binary path, an early exit or a timeout).
- Fixed: every case must end at a marker printed only after the config parser has run ('Not logged in' or thread.started headless, 'stdin is not a terminal' interactive). A spawn error, an exit with no marker, or 30 s with no marker fail. The self-check fails with no version. CODEX_CONTRACT_REQUIRED=1 turns a skip into a failure.
- A second gap, found while fixing it: signed out, 0.172.0 calls its service. Every proxy variable now points at a dead local port, and the run is killed at the first marker.
- Second verdict CONCUR: offline, bounded, cannot pass without reaching the parser, no early stop on echoed text.
- Its nit is applied: the run gets its own process group, killed whole, so a launcher that spawns the native binary as a child cannot orphan it.
- The source fix (dropping the kind override) was found sound in both rounds. The HTTP path never passed it, and 0.172.0 behaves the same without it.

## Evidence pointers

- Live probe 2026-12-11: gpt-6.3-astra answered on Codex CLI 0.177.3 with a ChatGPT sign-in; CLI 0.172.0 refuses it.
- Unit tests: codexCapabilities (floor table, chain walk, per-model probe), codex-model-tier-resolution, frameworkSessionLaunch, framework-model-defaults (`latest:astra`), session-manager-behavioral (0.172.0 and 0.177.x launches, configured default), echo-bugs-profile-default (topic resolver), CodexCliIntelligenceProvider, crossModelReviewer-piece3, feedback review and triage checks, readiness authority proposal.
