# Persistent thinking for Codex with GPT-6.3 Astra: side effects

**Change class:** capability — ladder: not applicable: an explicit per-topic or per-job value with no fleet switch or automatic rollout

Tier 1. Runtime file: src/commands/server.ts, src/core/PostUpdateMigrator.ts, src/core/SessionManager.ts, src/core/TopicProfileOrchestrator.ts, src/core/TopicProfileResolver.ts, src/core/TopicProfileStore.ts, src/core/frameworkSessionLaunch.ts, src/core/ownerModelOrder.ts, src/core/topicProfileValidation.ts, src/core/topicProfileWriteSurface.ts, src/core/types.ts, src/scheduler/AgentMdJobLoader.ts, src/scheduler/InstallBuiltinJobs.ts, src/scheduler/JobLoader.ts, src/scheduler/launchIntentEvidence.ts, src/server/routes.ts, src/server/sessionSpawnTopicBinding.ts. Test file: tests/e2e/topic-profile-direct-spawn-lifecycle.test.ts, tests/e2e/topic-profile-lifecycle.test.ts, tests/integration/job-launch-definition-roundtrip.test.ts, tests/integration/topic-profile-routes.test.ts, tests/unit/TopicProfileOrchestrator.test.ts, tests/unit/TopicProfileStore.test.ts, tests/unit/job-launch-awareness.test.ts, tests/unit/job-launch-builders.test.ts, tests/unit/job-launch-evidence.test.ts, tests/unit/job-launch-spawn.test.ts, tests/unit/topicProfileValidation.test.ts.

- **Harm removed.** A person could not request persistent thinking for a topic or scheduled job. A model that silently substitutes another level can also leave the person unsure which setting was used.
- **Smallest change.** Add one optional thinking level and check the engine and model both when saving a choice and when preparing the actual command.
- **Left out on purpose.** Model selection, permissions, schedules, retry rules and the separate Claude effort setting stay the same. There is no new dashboard picker or native application change.
- **Over-block and under-block.** Refuse a new incompatible choice while allowing a model change, an unrelated profile edit or an ordinary launch to proceed.
- **Failure.** An incompatible new choice returns a clear error. If an existing preference cannot be sent on a later launch, the launch continues and its record gives the reason. This record describes the arguments sent. It cannot prove which level the program used internally.
- **Does the server wait?** Validation uses the resolved launch settings in memory. It adds no network request or waiting period.
- **Layer and authority.** The existing topic and job permissions still govern changes. A saved preference cannot authorize a different model or a new action. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A copied profile keeps the preference. Each launcher checks its own resolved engine and model. A delegated conversation on the remote graph cannot carry this field and the response says so. An older job loader can reject a definition containing this new value. A mixed fleet has no new version negotiation.
- **External surfaces.** The topic command, profile responses, job definitions and launch records describe the new choice. No new external endpoint or credential is required.
- **Rollback.** Clear persistent thinking on affected topics and jobs before reverting. Older job loaders may reject this value. Restore any stock guidance describing the option when reverting.
- LIVE: on with the installation, effective only after an explicit choice on a compatible launch

## Seen before

The job loader rejected the new value. Other models can silently use a different level, so the launcher checks the resolved model before sending it.

## Constitution check

The review checked 113 standards on 28 December 2026. It examined all 5,712 characters in the draft and raised five questions.

Rules 30 and 57 concern the engine and model restriction. The feature has a deliberately narrow scope. The catalog confirms support on GPT-6.3 Astra. It cannot establish that every other model lacks support. The shared validator enforces the permitted combination, and the Codex translator alone sends the option. Other engines keep their existing launch behavior. Extending the permitted set would require a separate decision and evidence that the additional program honors the request.

Rule 72 concerns rollout. There is no switch to graduate across the fleet. Each topic or job needs an explicit choice. Installation leaves existing settings alone. A one-day trial on a compatible model will compare the requested level with the actual recording.

Rules 78 and 32 concern updates and remote work. The installed guidance updates automatically where the stock text remains. The launcher checks the actual destination it resolves. Replication preserves a saved preference, and a fallback records why it was omitted. Older job loaders can reject the new value. The separate conversation delegation protocol accepts only a name, prompt, model and framework. Changing that contract would also require support on the receiving end. This release keeps that contract and tells the caller when the setting could not travel.

## Framework generality

Only an explicit choice on Codex with GPT-6.3 Astra enables persistent thinking. Other engines and models reject that choice. If a later model change or automatic fallback makes the saved preference unavailable, the session can still start. Its launch record names the dropped setting. The preference can apply again when the compatible model returns. Existing settings remain unchanged on update.

On 28 December 2026, the installed Codex CLI 0.180.0 model catalog listed persistent among the supported reasoning levels for gpt-6.3-astra. The catalog confirms support. The one-day trial will check actual behavior.
