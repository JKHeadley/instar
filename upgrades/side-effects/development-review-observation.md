# Development review observation side effects

The disabled setting `jobs.observeEmptyDevelopmentReview` records an observation at successful session launch for the shipped development review on its scheduled path. It shares the category-tag predicate with the existing report, including jobs that are disabled. It records unknown when the loaded roster has errors or withheld legacy entries. It uses the existing run history and reads exact-session token usage at request time so late ledger ingestion becomes visible.

Under [Signal vs Authority](../../docs/signal-vs-authority.md), the observation is a signal. It has no authority over admission, launch, prompts, retries or scheduling. The new field is absent from older runs and runs outside the observation. Existing history authorization covers the response, which exposes counts and withholds the internal session binding. Missing usage remains null. The read may show only the usage ingested so far. Existing ledger retention still applies.

No block or allow path is introduced. The measurement is local to the agent roster. The join uses the scheduler's native session identity and explicit transcript aliases, so adjacent runs of the same job cannot inflate each other's counts. No additional model, process, external request or transcript read is introduced. Turn the setting off to stop recording new rows.

Focused tests cover native-session isolation, the started scheduler, real authenticated history endpoints, delayed usage, and the empty, nonempty, unknown and disabled states. Full shared verification remains required.

The integration test covers older rows and a neighboring run of the same job. It also checks that the history summary keeps the ledger key internal.

The production server now attaches its token ledger to the scheduler and connects the existing native transcript binding callback. The job ledger preserves the scheduler's normal and triage labels. An early transcript callback can register the session idempotently before the spawn callback. The real server lifecycle test proves attributed usage through authenticated history with the unified usage ledger disabled and no test injection into the scheduler or alias table.

Dark means no change. The scheduler writes job-session attribution to the token ledger only for a job whose observation setting is on: `overseer-development`, with `jobs.observeEmptyDevelopmentReview` exactly `true`. Both the spawn record and the transcript binding pass through one check (`ledgerAttributionWanted`). With the setting off, the ledger receives nothing from the scheduler, as before this change. `tests/unit/job-ledger-attribution-gate.test.ts` covers three cases: setting absent, setting not exactly true, and setting on with another job alongside.

## Second-pass review

**Reviewer:** independent subagent (Claude Sonnet), read-only, 2026-11-29, on the rebased stack top 957bfb931.

Round 1 raised a concern. The blocking finding: attaching the ledger and the transcript callback without any setting wrote `job_sessions` rows for every scheduled job, with every setting off. It is fixed here by the per-job check above. The minor findings are left open for the trial PRs above this one:
- one transcript callback replaces the other (the unified usage ledger's callback calls the job binding itself);
- startup usage reads null when a session record is pruned;
- missing tests for unnamed jobs and for the fallbacks.
The rebase import resolution and the off-by-default checks passed. A round-2 review on the restacked heads is pending.
