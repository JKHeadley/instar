# State integrity integration trial side effects

The patch extends the existing disabled trial to the scheduled legacy state integrity skill. The independent flag leaves the existing memory and continuity settings and fields intact. The shared list limits the launcher to the three named jobs.

Under [Signal vs Authority](../../docs/signal-vs-authority.md), startup telemetry is evidence. The trial passes the strict empty integration configuration only through the supported Claude startup routes. It preserves Bash and Skill. Existing explicit overrides, missing skill or measurement support, and incompatible launch tooling preserve the ordinary path. No authority over repair, deletion, pruning, retries, prompts or scheduling is added.

The replay uses a temporary active-job record with a stopped session and observes an orphan report in baseline and treatment. The record stays byte-equivalent in the fixture, and the corresponding live-session case produces no additional report. No real repair or model ran in the test. Rare paths that could require integrations remain unmeasured.

Four saved normal starts had a median of 81,013 input tokens including cache. Trial history shows the first attributed event if its transcript binding and usage remain available. Missing usage is unknown. Removing the setting stops treatment and new observations. Existing reports stay readable under normal retention.

Job-session attribution to the token ledger is gated per job (`ledgerAttributionWanted`, carried from #3843, #3845 and #3849). It now reads the shared trial table: a trial job is attributed only while its own setting from `projectIntegrationTrialFor(slug)` is `baseline` or `without-project`, and `overseer-development` only while its observation setting is `true`. No other job is ever attributed, and with every setting off the ledger receives nothing from the scheduler.

## Second-pass review

**Reviewer:** independent subagent (Claude Sonnet), read-only, 2026-11-29, on the rebased stack top 957bfb931.

Round 1 raised a concern; the blocking finding (attribution for every job, with every setting off) is fixed by the per-job gate above. The minor findings and a round-2 review on the restacked heads are pending, as recorded on #3845.
