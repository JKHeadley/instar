# Side-Effects Review — Project Momentum step 1, slice S3 (wait-check service)

**Version / slug:** `project-momentum-s3-waitcheck`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `required (a watcher with a spend surface); see Second-pass review below`

## Summary of the change

Third build slice of docs/specs/project-momentum-registry-additions.md (§4.2). It adds a server-side wait-check service that runs only on the lease holder while `projectMomentum.enabled` is true:
- `MomentumWaitSchedule.ts`: backoff, breaker and retry rules (pure);
- `MomentumWaitCheck.ts`: one pass, with per-source grouping, urgency order and a per-pass bound (pure);
- `MomentumEvidenceReaders.ts`: deterministic readers for `pr`, `ci-run`, `queue-booking`, `test-slot`, `quota-reading` and `commitment`, over existing seams (the authenticated gh runner, Local Verify, the subscription pool and the commitment tracker);
- `MomentumSmallModelCheck.ts`: an untrusted-fenced prompt and a strict three-answer parse for `message-ref`;
- `MomentumWaitCheckService.ts`: the interval tick, lease and enabled gate, a complete union read, owner-pause skip, and a message-ref audience check limited to the project's own topic;
- wiring in server.ts. The service is built only when the union reader exists, which is only when the feature is on at boot. Each tick it also re-reads `projectMomentum.enabled` from the live config. It runs on Momentum's own `LlmQueue` (component `momentum-wait-check`). The queue's daily cap comes from `projectMomentum.llm.maxDailyCents`, default 300 cents, and 60% of it goes to wait checks. Each call is booked at its 0.25-cent estimate, because the provider reports tokens and not cost. So the component's 180-cent share allows about 720 small-model checks a day.
- `GET /work/projects/momentum/wait-check` (owner or bearer; 503 when off or not running).

The spec is corrected to match the code: reference formats, Luna as the small model, and the quota reading (Instar has no reset event and no per-project quota).

Tier 2: a recurring watcher that spends money. Size: 5 new source files, 4 edited, 5 new unit test files, plus integration and wiring additions.

## Decision-point inventory

- **Whether the judge is asked now** (`judgeNow`): a signal, not an authority. It is true only in three cases: a source's fingerprint changed; the first read after a start or lease move found a source already in a terminal state (merged, finished, resolved, usable); or a review deadline passed while the source is healthy. Nothing consumes it in this slice; S4 does.
- **Quota clear** (`quotaClear`): a signal from an authoritative, fresh account reading. Nothing acts on it in this slice.
- **Read or skip a source this pass**: an invariant schedule (backoff, a stated retry, the breaker). This is cost control, not a judgment about the project.
- **Message-ref audience**: an invariant. The service reads only messages in the project's own Telegram topic. Anything else is couldn't-check.

## 1. Over-block

- A `message-ref` pointing outside the project's own topic is never read, so such a wait always shows couldn't-check. This is intended: no project-audience check exists for other conversations. The spec's reference-format line says so.
- An unreadable owner-pause state skips the project for that pass. This is the safe side: no checks and no spend. The pass is reported as incomplete (`lastPassComplete: false`, reason `pause-unreadable`, with the project under `skipped`), so it is never mistaken for "nothing waiting".
- A quota reading older than 30 minutes is couldn't-check, under normal backoff. It does not wait for the account's next reset, which can be days away. A reading with no utilisation figure is couldn't-check too, never "has room".
- `queue-booking` and `test-slot` references need the full 40-character head SHA, because the Local Verify lookups match exactly.
- Local Verify records are looked up against base `main` only. A PR targeting another base shows `queued` or `absent`, never `done`.

## 2. Under-block

- The small model can be wrong. Its answer only moves a fingerprint, so a wrong "resolved" at worst asks the judge (S4) to look early. It can never end a wait by itself.
- The message thread is the anchor plus the topic's last 20 messages after it. A very busy topic can push later replies out of the window. The model then sees less, and it is told to answer couldn't-check when the missing part could decide.
- Message privacy scope is not filtered. Messages in the project's own topic, including `private` ones (the store's default), go to the agent's own small model. That is the same audience that already reads the topic: the project session's own model. The answer is a fingerprint and one of three fixed words, and it is shown to no one else. This was considered and kept on purpose, because filtering `private` would drop nearly every message.
- Text inside a message cannot close the untrusted-data fence, because `<` and `>` are replaced before fencing.

## 3. Level-of-abstraction fit

Readers reuse existing seams rather than parallel clients. The service owns its own `LlmQueue`, following the claim-verifier precedent: it never shares the PromiseBeacon or PresenceProxy queue, so it can't starve them. The tick follows the Chief of Staff loop pattern: `setInterval`, unref, a re-entry guard and a lease check.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. The service holds no blocking authority. It writes no record, sends no message, wakes no session and ends no wait. Its outputs are signals for S4 and S6.

## 4b. Self-heal before notify

The service raises no operator notice. Outage notes go only to the server log and the status route. The breaker is the self-heal: it backs off and sends one probe at a time.

## 5. Interactions

- Every pass does a complete union read and one fold per project. At the default 180-second interval that is 480 reads a day. Each pass reads at most 50 sources by default (`maxSourcesPerPass`), most urgent first. Sources cut by that bound are reported per wait as `notReadThisPass`, not as failures.
- With the breaker open, a probe needs both a due recheck and the backoff gap to have passed. So a dead source is probed at most every 30 minutes, even when a wait's deadline is already past.
- State for closed waits and removed sources is pruned every pass. A machine that loses the lease drops its schedule and stops serving its old pass.
- gh calls go through the authenticated runner with a 20-second timeout per read. Shared sources are read once per pass.
- The LlmQueue is new and separate. Its daily cap is enforced in memory, and resets on a restart.
- No hook, job or migration is added beyond S1's config defaults.

## 6. External surfaces

- One new read-only GET route, off by default.
- GitHub API reads (`gh pr view`, `gh api .../actions/runs/<id>`) while the feature is on, at most once per source per backoff interval.
- Small-model spend while the feature is on, capped as above.

## 6a. Spend blocks

`MomentumSpendLedger.ts` adds the fenced spend blocks from §4.2:
- Before any small-model call, a 10-cent block is written as a `momentum-spend` record. The call runs only when that write comes back `emitted`.
- Each call is charged 0.25 cents. A call the queue refused is not charged; any other failed call is.
- Blocks are settled when used up and at the end of every pass.
- Today's spend is seeded from the complete union, so it survives a restart or a lease move. An open block, including a previous holder's, counts in full.
- An incomplete union read means no spend (the complete-read gate). A holder that crashes before its block replicates can lose at most one block.
- The wait-check cap is 60% of `projectMomentum.llm.maxDailyCents` (default 180 of 300 cents); the judge's 40% reserve is S4's.
- Spend records live under one fixed agent-wide key, `momentum:spend`. Only that type may use it, and its body is strictly shaped, so nothing else replicates under it.
- The service treats only conversations with tree or wait records as projects, so the spend key is never folded as a project.
- With Momentum state sync off, the emitter returns `disabled`, so no block is written and every message-ref check reads couldn't-check. That is the same as the rest of the feature, which writes nothing in that mode.
- A lease lost and regained between two ticks is never seen as "not holding", so the ledger isn't re-seeded. Another holder's spend in that gap goes uncounted until the next day's seed, at most one interval of blocks.

## 6b. LLM registries

The new model call `momentum-wait-check` is registered everywhere a new call must be:
- `componentCategories.ts`, as `sentinel`.
- The routing registry document, as a B signal on the fast tier.
- The decision-quality census (`DP_MOMENTUM_WAIT_CHECK`, wired). The call now carries a provenance block: the prompt id, the three options, and the prompt's hash and length, never the text.
- The bench-coverage maps:
  - untrusted input: yes;
  - judges claims: no;
  - parser contract: `tests/unit/MomentumSmallModelCheck.test.ts`;
  - injection exposure: person and agent content;
  - bench coverage: pending wave-3, added to the pinned pending list with its reason. It is graded by its decision-quality seam and the §10 replay until a bench battery lands.

## 7. Multi-machine posture

Unified by placement. The service runs only on the lease holder, so exactly one machine checks. Its schedule state (backoff, breaker, last fingerprints) is an in-memory cache, not durable state, so it needs no replication. After a lease move, the new holder starts with a fresh schedule. Its first read of each source asks the judge whenever that source is already in a terminal state, so a change made while nobody was looking is not missed. A non-terminal change in that gap, for example a PR that got a new head, is seen on the next change or at the wait's review deadline. Message references are scoped to their own project, so two projects citing one message are read separately. Records are read from the full union, including peer streams.

## 8. Rollback cost

The service is dark by default. Turning `projectMomentum.enabled` off in the live config stops its checks at the next tick, with no restart. After a boot with the feature on, it can be turned off and on again with no restart. Only an agent that booted with it off needs a restart, because the service is built at boot. Reverting the code removes it. No state is left behind.

## Second-pass review

Reviewer: an independent reviewer subagent with no author context, 2026-11-28 16:32 PT, reviewing the uncommitted S3 tree.

First verdict: Concern raised. The main concern: after a restart, the first read became the baseline, so a change made in the meantime never asked the judge. Fourteen findings in all; each is fixed or decided:
1. First read of a terminal state now asks the judge (readers mark `terminal`). Tested.
2. Cost is booked at a 0.25-cent estimate: `costCents` is no longer reported as 0. Tested in the wiring test.
3. An open breaker probes only after the backoff gap. Tested over twenty passes.
4. A stale quota reading has no retry time. Tested.
5. An unreadable pause marks the pass incomplete and lists the project. Tested.
6. `enabled` is read from the live config, and §8 is corrected.
7. Message references are scoped by project. Tested.
8. Full 40-character SHA required. Tested.
9. No utilisation figure means couldn't-check. Tested.
10. Fence characters are escaped. Tested.
11. Privacy scope is kept unfiltered on purpose; the reason is under Under-block.
12. `notReadThisPass` is reported. Tested.
13. Pruning, and a reset on lease loss. Tested.
14. The test gaps above are closed.

Second verdict (2026-11-28 16:37 PT, same reviewer, fresh read of the fixed tree): every finding is resolved, and the privacy-scope reason holds. Three small notes are accepted as they are, because each errs on the safe side or is harmless:
- a source already in a terminal state asks the judge again after a restart;
- two waits citing one message share the first wait's objective;
- unpausing restarts a breaker from zero.

Concur with the review

Third read (2026-11-28 16:50 PT, after the registry entries in §6b): all registrations are correct and honest, and the provenance block matches the census. One nit: the census entry belongs under Sentinels; it has been moved. Concur with the review

Fourth read (2026-11-28 16:55 PT, after the spend blocks in §6a): no call runs without an emitted block; the seeding and caps are right; no other type can use the agent-wide key; the variables are in scope; a failed settle stays on the safe side. Four minor notes are accepted. Two are recorded in §6a. The cap consistency was already handled, because the queue cap uses the same reserve setting. The HLC ordering is harmless, because a block's settled version is always written after its open one.

Concur with the review
