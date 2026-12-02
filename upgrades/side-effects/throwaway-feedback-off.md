# Side-effects review: throwaway agents keep feedback off the real webhook

## Summary
Tier 1 (a revert fully undoes it; no state). Three source files, two test files. It touches a guard (ThrowawayAgentGuard), so a second pass is used.

## What changes
- `src/core/ThrowawayAgentGuard.ts`: `isUnderTestDeploys()` and `throwawayFeedbackDecision()`. Off when the project is under a fixed temp root, carries an expiring `throwawayAgent` record (not `keep`), or sits under `.instar/test-deploys/`. `feedback.allowOnThrowawayAgent: true` is the only override.
- `src/core/Config.ts`: the loaded `feedback` block gets `enabled: false` when that decision says off, after the file's own values, so a copied real config cannot turn it back on.
- `src/core/types.ts`: `FeedbackConfig.allowOnThrowawayAgent?`.

## Questions
1. **Over-block:** a real agent deliberately run from a temp folder or under `.instar/test-deploys/` stops forwarding. That is the intent; the override exists for it. A sandboxed HOME alone does not count (same rule as the job guard).
2. **Under-block:** a throwaway made elsewhere with no expiry record still forwards. Such agents are already outside the job guard too.
3. **Level of abstraction:** decided once where config is loaded. The server's FeedbackManager (`src/commands/server.ts`, the only one built in `src`) takes `config.feedback` from it, so every forward and retry it makes sees the same value. The record is read with `readThrowawayRecord`, the same reader and `createdAt` check the job guard uses.
4. **Signal vs authority:** it narrows an outbound path for agents the existing authority already classifies as throwaway; no new brittle judgement.
5. **Interactions:**
   - PR 4127 (in-process retry on every machine) respects `enabled`, so a throwaway's unforwarded items are never retried once this is live. This PR should land no later than 4127.
   - `submit()` still stores locally.
   - Importing the guard into Config makes `src/core/ThrowawayAgentGuard.ts` part of the Stage-B certified import closure, so it is listed in `src/data/stageBCertifiedSet.ts` as excluded with a reason: it decides nothing on the canaried delivery or recovery path. The fingerprint check passes with the entry.
   - The Features view (`src/core/FeatureRegistry.ts`) reads `config.json` directly, so on a throwaway it can still show feedback as on while forwarding is off. Status display only; noted, not changed here.
   - Tests that build agents in temp folders now see `feedback.enabled: false`. A search found no test that expects forwarding from a temp-folder `loadConfig`.
6. **External surfaces:** fewer reports from test agents reach the canonical front.
7. **Multi-machine posture:** machine-local by design; each machine's agent decides from its own path and config.
8. **Rollback cost:** revert the commit.

## Second-pass review
**Reviewer:** independent fresh subagent (no author context, read-only), CONCUR on staged tree `200ccfa74de320a53b9d66ecee0c67d0d2b79575`. It suggested three small edits: read the record with `readThrowawayRecord`, narrow question 3, and note the Features view. The first two were applied and the third is noted in question 5. It then gave CONCUR again on `4c8d189a7d293e245b00b65bfd8cc3d57a0b66b5`. It checked that the rules match `buildThrowawayJobGuard` and `classifyLocation`, that the override comes after the file's values, that there is no import cycle, that the only FeedbackManager in `src` reads this config, and that each new test fails without the change.
