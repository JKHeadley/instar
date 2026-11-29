# Memory hygiene startup trial side effects

The disabled setting `jobs.memoryHygieneProjectIntegrationTrial` measures the legacy scheduled memory hygiene skill job only. Normal baseline mode leaves the launch as-is. Treatment can send a strict empty project integration configuration on supported Claude launch paths. The existing Bash and Skill tool access, model selection, prompt, hooks, schedule, and explicit integration policy stay in effect.

No admission or approval decision is added. Under [Signal vs Authority](../../docs/signal-vs-authority.md), measurements are evidence. Missing prerequisites select the normal launch before spawning, including missing local skill, missing measurement ledger, a confined tool policy, explicit integration policy, or unsupported framework. Any existing launch rejection continues through the ordinary failure path. A second copy could repeat work, so the trial never retries a started session on its own.

The authenticated run history shows the variant and initial observed Claude token event via the recorded session-to-transcript binding. If that binding is unavailable or its state has expired, startup usage is unknown. A replacement transcript can change the currently known binding. The view reads current ledger data and never reports absent telemetry as zero. It uses the existing token ledger's cache fields and does not expose the private binding id in the response.

The historical baseline is six normal runs matched by unique initial job marker and launch time. Median first-request input including cache is 80,496.5 tokens, with a range of 80,168 to 81,147. These are usage counts rather than billed cost. The test fixture supplies synthetic startup usage. No live treatment or savings claim is part of this patch.

Remove the setting to stop collecting. Previously recorded history stays readable while the binding and usage remain retained. Existing non-trial runs preserve their history shape.

Job-session attribution to the token ledger is gated per job (`ledgerAttributionWanted`). The memory-hygiene job is attributed only while `jobs.memoryHygieneProjectIntegrationTrial` is `baseline` or `without-project`. The development review is attributed only while its observation setting is `true`. No other job is ever attributed. With every setting off, the scheduler sends the ledger nothing, as before this stack. `tests/unit/job-ledger-attribution-gate.test.ts` covers each mode and checks that an unrelated job is never attributed.

## Second-pass review

**Reviewer:** independent subagent (Claude Sonnet), read-only, 2026-11-29, on the rebased stack top 957bfb931.

Round 1 raised a concern. The blocking finding: ledger attribution ran for every scheduled job with every setting off. It is fixed by the per-job gate above. Minor findings still open: the transcript callback is replaced rather than composed; null startup usage for a pruned session; and missing tests for the fallback cases (`mcpAccess`, confinement, missing Bash or Skill) and for an unknown `trialMode`. A round-2 review on the restacked heads is pending.
