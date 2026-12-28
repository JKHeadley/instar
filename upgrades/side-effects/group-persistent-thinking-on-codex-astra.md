- **Harm:** A person could not request persistent thinking for a topic or scheduled job. A model that silently substitutes another level can also leave the person unsure which setting was used.
- **Smallest change:** Add one optional thinking level and check the engine and model both when saving a choice and when preparing the actual command.
- **Left out on purpose:** Model selection, permissions, schedules, retry rules and the separate Claude effort setting stay the same. There is no new dashboard picker or native application change.

# Side-Effects Review — Group: persistent thinking for Codex with GPT-6.3 Astra

**Version / slug:** `group-persistent-thinking-on-codex-astra`

**Change class:** capability — ladder: not applicable: an explicit per-topic or per-job value with no fleet switch or automatic rollout

## Summary of the change

You can choose persistent thinking for a topic or scheduled job that runs on Codex with GPT-6.3 Astra. The topic and job settings are opt-in. The launcher checks compatibility again once it knows which program and model will run.

## Composition

The single member is upgrades/side-effects/persistent-thinking-on-codex-astra.md, with its plain record upgrades/side-effects/persistent-thinking-on-codex-astra.eli16.md and its release fragment upgrades/next/persistent-thinking-on-codex-astra.md.

## Decision-point inventory

- A new choice requires the supported engine and model. A job with an inherited model is checked when that model is resolved.
- A model change can leave an existing choice inactive. The response explains that result.
- The final command carries the level only on a compatible launch. The record separates a requested level from one the launcher could send.

## 1. Over-block

An owner can still change the engine or model, edit other fields or clear the level. A forwarded or replicated profile can keep an inactive preference.

## 2. Under-block

A local provider and other models cannot inherit the argument. A launch record with no model cannot establish support for persistent thinking. Prior levels retain their existing checks.

## 3. Level-of-abstraction fit

Simplest sound route: Use the shared profile validator and the command builders that already know the final engine and model.

## Framework generality

Only an explicit choice on Codex with GPT-6.3 Astra enables persistent thinking. Other engines and models reject that choice. If a later model change or automatic fallback makes the saved preference unavailable, the session can still start. Its launch record names the dropped setting. The preference can apply again when the compatible model returns. Existing settings remain unchanged on update.

On 28 December 2026, the installed Codex CLI 0.180.0 model catalog listed persistent among the supported reasoning levels for gpt-6.3-astra. The catalog confirms support. The one-day trial will check actual behavior.

## 4. Signal and authority

The existing topic and job permissions still govern changes. A saved preference cannot authorize a different model or a new action. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The engine and model check is deterministic. It adds no model call or judgment.

## 5. Interactions

The existing job loaders and session launcher use the same compatibility rule. The installation guidance describes the setting. PostUpdateMigrator replaces the previous stock guidance on update and leaves custom text alone.

## 6. External surfaces

The topic command, profile responses, job definitions and launch records describe the new choice. No new external endpoint or credential is required.

## 7. Multi-machine posture

A copied profile keeps the preference. Each launcher checks its own resolved engine and model. A delegated conversation on the remote graph cannot carry this field and the response says so. An older job loader can reject a definition containing this new value. A mixed fleet has no new version negotiation.

## 8. Rollback cost

Clear persistent thinking on affected topics and jobs before reverting. Older job loaders may reject this value. Restore any stock guidance describing the option when reverting.

## Conclusion

The new level needs an explicit choice. Other launches retain their previous defaults. The regression set covers 15 cases in 11 files, including a compatible job, an incompatible request, a model switch and a fallback. We kept the 168 measured files in the initial check. We listed 1,383 additional files by name for the combined run. The extra check persisteffort4G passed all 16,505 cases in 62 files on revision two. The reviewer confirmed that the type correction produces identical JavaScript. We repeated the source checks on revision three. Of these, 27 indirect readers moved from the package to the combined run before the M5. Receipt mrow:persisteffort4G covers them. The additional Mac check scr-jpersisteffort4Gm-a41ef649 passed. All must pass together before the change goes to the M5.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new schedule, automatic action, model call or retry loop is introduced. Existing admission and stop rules still apply.

## Evidence pointers

tests/e2e/topic-profile-direct-spawn-lifecycle.test.ts, tests/e2e/topic-profile-lifecycle.test.ts, tests/integration/job-launch-definition-roundtrip.test.ts, tests/integration/topic-profile-routes.test.ts, tests/unit/TopicProfileOrchestrator.test.ts, tests/unit/TopicProfileStore.test.ts, tests/unit/job-launch-awareness.test.ts, tests/unit/job-launch-builders.test.ts, tests/unit/job-launch-evidence.test.ts, tests/unit/job-launch-spawn.test.ts, tests/unit/topicProfileValidation.test.ts. The regression set covers 15 cases in 11 files, including a compatible job, an incompatible request, a model switch and a fallback. We kept the 168 measured files in the initial check. We listed 1,383 additional files by name for the combined run. The extra check persisteffort4G passed all 16,505 cases in 62 files on revision two. The reviewer confirmed that the type correction produces identical JavaScript. We repeated the source checks on revision three. Of these, 27 indirect readers moved from the package to the combined run before the M5. Receipt mrow:persisteffort4G covers them. The additional Mac check scr-jpersisteffort4Gm-a41ef649 passed. All must pass together before the change goes to the M5.

## Seen before

The job loader rejected the new value. Other models can silently use a different level, so the launcher checks the resolved model before sending it.

## Constitution check

The review checked 113 standards on 28 December 2026. It examined all 5,712 characters in the draft and raised five questions.

Rules 30 and 57 concern the engine and model restriction. The feature has a deliberately narrow scope. The catalog confirms support on GPT-6.3 Astra. It cannot establish that every other model lacks support. The shared validator enforces the permitted combination, and the Codex translator alone sends the option. Other engines keep their existing launch behavior. Extending the permitted set would require a separate decision and evidence that the additional program honors the request.

Rule 72 concerns rollout. There is no switch to graduate across the fleet. Each topic or job needs an explicit choice. Installation leaves existing settings alone. A one-day trial on a compatible model will compare the requested level with the actual recording.

Rules 78 and 32 concern updates and remote work. The installed guidance updates automatically where the stock text remains. The launcher checks the actual destination it resolves. Replication preserves a saved preference, and a fallback records why it was omitted. Older job loaders can reject the new value. The separate conversation delegation protocol accepts only a name, prompt, model and framework. Changing that contract would also require support on the receiving end. This release keeps that contract and tells the caller when the setting could not travel.

## Second-pass review

**Reviewer:** Ladder Operations independently reviewed revision two and verified that the two type changes in revision three produce identical JavaScript.

**Verdict:** PASS on the code

The reviewer confirmed that a fallback still launches and records the omitted level. An owner can change the model and receives an explanation of the effect on the saved level. The review covered the 15 planned regression cases.
