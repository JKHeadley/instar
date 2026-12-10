# Side-Effects Review — PR description route (complete diff card, readback, shell guard)

**Version / slug:** `pr-description-route`
**Date:** `2026-12-06`
**Author:** `echo (One Decision Card session; code built by echo-pr-description-guard on the M5)`
**Second-pass reviewer:** `independent reviewer subagent (see the Second-pass review section)`
**Change class:** `Change class: capability — ladder: entry: trustJourney.prDescriptionCard`

## Summary of the change

Pull request descriptions feed the merge checks. The governed way to edit one, the GitHub connector with a per-call owner approval, refused every description longer than the 2,500-character one-action card (`too-large`, no card), so agents used raw `gh` edits that nothing checks. This change adds three things, as Chief of Staff decision 26863821 directs; every part ships off.

- **The `pr-description-diff` card** (`src/core/trustJourney/prDescriptionDiff.ts`, `TrustJourneyRuntime.ts`, `TrustJourneyStore.ts`, `AccountPathService.ts`). A long, body-only `github_update_pull_request` call gets one complete Face ID card, showing every changed character with every control character visible. The card is bound to the exact old and new body hashes. It is voided and re-proposed when the description changed after approval.
- **Server-side readback** (`prDescriptionReadback.ts`). The lease holder reads the description after each dispatch and records whether the approved text landed. It never restores. Results go to the calling session first, then to the Chief of Staff after an hour if still open.
- **A shell guard** (`src/core/prDescriptionGuard.ts`, written into `init.ts`, `PostUpdateMigrator.ts` and the hook template). It refuses raw description edits on governed repositories, but only while its switch is on AND the readiness record (`prDescriptionReadiness.ts`) says the card path works.

Also touched: `src/monitoring/DegradationReporter.ts` (a new `resolve(feature)` so a readiness warning clears when readiness returns), `routes.ts` (read budgets, the caller hint on evaluate, `POST /github/pr-description/readback/:approvalId/resolve`), `commands/server.ts` (wiring and the `pr-description-readiness` degradation), `ownerNeedsSources.ts` (one line), the awareness entry, and the ladder entry.

Spec: `docs/specs/pr-description-route.md`, converged at the six-round cap with no security findings, and agent-approved.

## Decision-point inventory

- `TrustJourneyRuntime.admit` uncardable branch — **modify** — an eligible long body-only description call gets a `pr-description-diff` card, `too-large-change` or `baseline-unreadable` instead of a bare `too-large`. Only when `trustJourney.prDescriptionCard` is exactly true.
- Approval use at dispatch — **add** — the live body must equal the approval's `oldBodySha`. One resolution per approval (dispatch or void, immutable key). A per-PR holder lock refuses a second dispatch against a baseline another approval used within 15 minutes.
- Readback outcome and escalation — **add** — match, previous-text, mismatch, not-matched or unknown, sent to the caller first. Signal only: it never writes to GitHub.
- Shell guard refusal — **add** — exit 2 on raw description edits on governed repositories, active only when the switch is exactly true and readiness is fresh and ready.
- Readiness — **add** — the four-condition check that gates the guard.

---

## 1. Over-block

**What legitimate inputs does this change reject that it shouldn't?**

- **The card:** no new refusal. A call that got `too-large` before now gets a card, or a more specific refusal (`too-large-change` with a stated cut point, or `baseline-unreadable`). A call against a description another approval wrote in the last 15 minutes gets `baseline-taken` with no card, so a person who restores an earlier description must wait 15 minutes before an edit against that text is offered. An edit that changes nothing gets `no-change`, not a card.
- **The guard, once on and ready:**
  - a title-only `gh api` PATCH on `pulls/N` is refused, because the rule classifies by method and endpoint (`gh pr edit -t` stays open);
  - untokenizable commands that mention gh or curl plus edit or patch are refused;
  - a fork checkout with an instar remote is governed for `gh pr edit` without `-R`;
  - an issues/N body edit while GitHub is unreachable is refused;
  - GraphQL `updatePullRequest` from an instar checkout for another repository's node id is refused.

  All are stated in spec §5. None applies while the guard is off or not ready.

## 2. Under-block

**What failure modes does this still miss?**

- **The guard is a chokepoint, not a sandbox.** Wrapper scripts, Python or Node HTTP, tools other than gh and curl, a `cd` to a path held in a variable, `env -S` forms, a GraphQL query read from a file, and a node id from another checkout all pass. A missing or garbled readiness file also allows, and any session can write that file: the same class as the config switch.
- **Identical bytes:** if another writer publishes exactly a split part's text while that part is in flight, the next part can dispatch and be overwritten. Readback reports `mismatch`.
- **Lease handoff:** two machines could each admit one owner-approved edit during a handoff. This is the existing decision-13 window, and readback reports it.
- **Oversized changes (2026-12-08, decision I):** a change too large for one card goes to the server-carried split route (`POST /github/pr-description/split`; each part owner-approved, the next proposed by the server once the previous part reads back as `match`) or gets a full-diff card bound to the new body's sha256 where a private view exists. Without a private view an indivisible one is still `too-large-change`.

## 3. Level-of-abstraction fit

**Is this at the right layer?**

Yes.
- **The card** sits in trust-journey admission, the existing owner-approval layer. It reuses the account path, `onPresenceApproval` and the journal; nothing parallel is built.
- **Readback** is server-side on the lease holder, beside the trust journal, not in hooks, so it is framework-agnostic and a session cannot forge it.
- **The guard** sits in the existing dangerous-command guard, the established place for exact-syntax command refusals.

Open item from review: the trust journey's existing outcome-check mechanism (trust-journey §§4 and 6a) might host readback's reporting. The implementation keeps readback's own record. Checking whether it can publish through outcome checks is listed as left behind in the convergence report.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

**Does this change hold blocking authority with brittle logic?**

- **The card** adds no block. It replaces a refusal with an owner decision. Its binding checks are exact hash comparisons, not heuristics.
- **Readback** is signal only. It never restores or writes.
- **The guard** holds blocking authority, through an exact-syntax match over an enumerable domain: GitHub's description-write syntaxes on configured repositories, each with a governed alternative. Its authority is Chief a4dd5fe4 ("No raw gh pr edit or gh api PATCH description edits by anyone"). It is further limited so that it can only block while the governed alternative is proven to work (readiness). The deciding logic is the TypeScript constant, and the unit tests run that exact shell text.

- **Round 6.** The guard keeps refusing a visible body edit during a readiness lapse or when its server is unreachable. That is recorded in the spec's "Ruled divergences" section as a decision tied to the guard's purpose (closing the raw-edit hole), not an extension of the emergency-stop exception. The server may put the guard in observe mode (record and read back, never refuse) where no full-diff surface exists, so a refusal never leaves an edit without a governed route. Opaque raw edits are now read back against the last known description (signal: recorded and raised, never a write).

## 4b. Judgment-point check (Judgment Within Floors standard)

**Does this change add a static heuristic at a competing-signals decision point?**

The numbers below are declared judgment-candidates in the spec's decision table, each with a floor, a conservative default and an arbiter (the Chief of Staff; the maturation review tunes them):
- the readback schedule (1/5/15 minutes, at most 6 retries within 30 minutes);
- the one-hour self-heal window;
- read concurrency 4;
- the 5-card / 7-day promotion thresholds;
- the 15-minute baseline window.

**Round 6:** every numeric ceiling that is not a provider or safety limit is a tunable default with a bounded override in `prDescriptionTuning.ts` (`PR_DESCRIPTION_TUNING_BOUNDS`): the open-request cap, canary runs per day, split part count, deferred Retry-After reads and their time budget, and the fixture pull brakes. The only floors are owner approval before a write, one write per approval, readback after every write with no write by a readback, no raw edit while the guard is on, and the journal's replicated entry limit (checked on the encoded record).

**Round 7:** the bounded overrides are gone. Each number is stated once in `prDescriptionTuning.ts` and re-exported by the modules that use it. Past a budget, work waits (kept requests, carried suspicion reads, canary `wait`) rather than being refused; the one override ceiling left is `readbackMaxConcurrent`, held at GitHub's documented 100 concurrent requests. The split part count has no ceiling. Capacity safety for the canary now rests on the write breaker, not on a run count.

The 40-entry, 3,000-character and 400-per-entry card limits are the renderer's (external constraint). The read budgets (5 s, or 3.5 s when forwarded) are bounded by the hook's 8 s abort and the forward's 6 s.

## 5. Interactions

**Does this interact with existing checks, recovery paths, or infrastructure?**

- **Shell guard:** runs after the catastrophic list and the literal-credential check, and before the coherence gate and the `gh pr merge` gate (untouched). A refusal exits 2 before those; an allow falls through unchanged.
- **Admission:**
  - Blocked kinds answer first, before any read.
  - A non-holder does no read and forwards as today.
  - Ordinary small description edits keep the one-action card; a `pr-description-target` record is written before their ordinary dispatch so readback covers them.
- **Reader version:** `TRUST_READER_VERSION` becomes 4 (main already took 2 for the bound board-policy card; 3 reads `pr-description-diff` requests, 4 reads split parts and full-diff cards). Older readers reject the fifteen new record types (the 2026-12-08 decisions added caller-capability, readback-pending, canary-probe and split) (including the baseline, baseline-release, raw-edit, canary and canary-pull records) and close a `minReader: 3` card request as superseded, so the worst case is an extra ask. `trust-journey-proof-check.test.ts` and `trust-journey-corrupt-state.test.ts` express "a newer build" as `TRUST_READER_VERSION + 1`, so they stay one version ahead at any future version. Category grants take the next free version when they ship (trust-journey §6a).
- **DegradationReporter:** a new `pr-description-readiness` component, and a new `resolve(feature)` that stamps that feature's events resolved; `getRecentEvents` skips resolved events and `getEvents` keeps the history. With the guard switched off, readiness makes no GitHub read, writes no record and raises no warning.

## 6. External surfaces

**Does this change anything visible outside the immediate code path?**

- **Owner:** a new approval card kind in the Instar app, and a new plain-language degradation when the card path is not ready.
- **Agents:** new admission results (`too-large-change`, `baseline-unreadable`); readback results posted to the calling session's topic; and, once the guard is on, refusals of raw description edits.
- **GitHub:** read-only API calls (bounded reads per dispatch, and a readiness read every 15 minutes per protected repository). The change makes no GitHub writes.
- **Chief of Staff:** at most one folded attention item per hour for results still open after the hour.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No dashboard, approval page or grant form file in this repository is touched; the card renders in the native app from server-built summary lines. Those lines are written for the owner: a plain header naming the pull request and title, `+`/`-` diff lines, visible control characters, and a fixed footer ("It approves this one change only; the next change asks again."). The live proof renders it in the real app in the iOS Simulator before the owner sees one.

## 6c. Delight the user (Delight the User standard)

Not applicable: no dashboard, pairing, site, feedback or approval-page file is touched.

Screenshots: no visible change — `approvalPresentation.ts` only appends fixed server words (why a fresh card was sent) to the reason the hook returns to the calling session; no screen file changes, and the owner's card keeps rendering in the unchanged native app from the server-built summary lines described in 6b.

## 6d. Agent proposes, operator approves (Agent Proposes, Operator Approves standard)

Yes on both counts. (1) The owner approves a pre-filled request and never constructs one: the agent proposes a description edit through the GitHub connector, the server reads the live pull request and builds the card, and the owner only taps Approve with Face ID or declines. No field on the card is typed by the owner. (2) The authority statement the owner reads is authored by the server from structured data: the header is built from the repository, pull request number and escaped title the server read itself (`diffCardHeader`), the lines are a server-computed diff of the live description against the proposed one, and the footer is a fixed server string. The extra words `approvalPresentation.ts` now appends to a description card come only from fixed server constants (baseline changed, an earlier edit not seen to land), never from agent free-text. The proposed description itself is agent text, shown as the diff being approved, not as authority.

## 7. Multi-machine posture (Cross-Machine Coherence)

**When this agent runs on MORE THAN ONE machine, what is this feature's posture?**

- **Records:** card requests, approvals, resolutions, targets, readback, closures and readiness are all unified through the replicated trust journal.
- **Holder-only work:** GitHub reads, admission dispatch, the readback reader and the readiness check run only on the lease holder. They are rebuilt at boot and on lease acquisition, and move with the lease.
- **Resolve route:** forwards once to the holder. If the holder is unreachable it returns 409 and closes nothing.
- **Round 10 state:** two new places hold state. `trustJourney.prDescription.observeReasons` in the agent config (written by the lease holder's readiness check only when the set changes, cleared when nothing observes; agent-wide, so every machine's guard gives the same outage answer) and `state/pr-description-canary-refusals.jsonl` (machine-local trace of refused canary calls, bounded at 1 MB). The approved-body route from round 9 is removed. Server messages to sessions (re-invocations, result messages) are sent only to a session running on this machine while it holds the lease. A new lease holder admits no description dispatch for two minutes after taking the lease. `resumeWaitingAt` is a new operator setting; nothing writes it automatically.
- **Guard:** machine-local by design (a hook on each machine). It asks its own machine's server for readiness (round 6; the old readiness file is no longer read). Round 7 added one machine-local file that remains: `state/pr-description-guard-outbox.jsonl`, raw-edit records the server did not take, re-posted at the next contact and then replicated by the server like any other record. Round 8 removed the round-7 mode cache: during an outage the guard derives observe from the agent-wide config only (`configObserveReason`, the same leaf module the server uses), so every machine with the same config answers the same way, and observe only the server can know falls to the ruled refusal, saying so. Kept requests are journal records only (no memory holding), so any lead machine drains them after a restart or lease move. Round 9: once the owner approves a kept or split edit, the lead machine sends the asking session one message (by session name, through the message router, no capability) and serves the approved text at `GET /github/pr-description/approved/<approvalId>`; attempts are bounded `pr-description-reinvoke` records, then the Chief.
- **Readback notice ledger:** machine-local by design. `.instar/state/pr-description-readback-notices.json` records which results this holder already raised and which closures it listed, so a restart does not repeat them. It is not replicated, so after a lease move the new holder can raise an open result once more and list a recent closure twice: at most one repeat notice per result per lease move, within 24 hours. That errs toward telling the Chief; a replicated raised record would remove it and is not needed at this volume.
- **Notices:** they go through the existing one-voice attention path. The surface holds no URLs that cross machines. Durable state lives in the journal, so nothing strands on a topic transfer.

**Status surfaces:** no `/status`, `/health`, `/capabilities` or `/channels` answer changes. The new degradation entry names the failed readiness condition for the holder's verdict, which covers the whole agent. When the holder goes dark, a readiness record older than the freshness window or from a non-holder reads as not ready, and the guard refuses with the lapse named (Ruled divergences), except that a cached observe mode on an installation with no full-diff surface keeps allowing and recording.

## 8. Rollback cost

**If this turns out wrong in production, what's the back-out?**

- **Hot-fix release:** every part ships off. Turning off `github.prDescriptionGuard.enabled` or `trustJourney.prDescriptionCard` restores today's behaviour at once. A full revert is a plain PR revert, and the next update rewrites the installed guard without the block.
- **Data migration:** none. The new journal records are inert to older readers (schema rejection, and `minReader: 3` on the card request).
- **Agent state repair:** none.
- **User visibility:** while rolled back, long description edits return to `too-large` (no card), which is today's state.

---

## Conclusion

The change replaces a dead end (no card for real descriptions) with a complete, bound owner approval, adds an independent check that approved text landed, and adds a guard that can only refuse while the governed path is proven to work. That last point satisfies the Chief's condition that there is never a state with no route. Review across two spec cycles changed the design substantially; the convergence report lists what changed. The spec's round-6 fixes (§3 "One dispatch per baseline" and §6 readiness) had no seventh round, so the second-pass review below was asked to read those parts against the code specifically.

---

## Second-pass review (if required)

Required: the change adds a guard and a gate on owner approvals. The reviewer's verdict is recorded below.

**Reviewer:** independent reviewer subagent (fresh context; read the code diff, the spec and the builder's notes)
**Independent read of the artifact: concur (v4)**

On v3 the reviewer raised one blocker (readiness ran and warned on every holder with both switches off) and twelve other items. On v4 it re-read the code and confirmed all thirteen fixed, plus four targeted checks:
- `resolve()` marks only the named feature's events and keeps history.
- With the guard switch off there is no GitHub read and no record.
- `baseline-taken` cannot hold a legitimate edit back by more than 15 minutes per real dispatch.
- The cut title stays bound by a 64-bit prefix of the full title's hash.

It also agreed the change class (capability) is right. On v5 (the self-action registry and restart fixes) it re-read the delta and concurred:
- The real code calls the same pure decision functions the registry models use.
- The machine-local notice ledger can repeat a notice once per lease move (now stated in section 7).
- The new `degraded` field in the readiness copy does not affect the guard's parse.

v5 nits: after a restart, health can read clean for up to 25 minutes while not ready, and the guard still allows meanwhile; a Chief notice whose send fails is not retried, as before.

On v6 (the merge onto main 0831cc66 after #4224, reader version 3) it read the merged trust-journey code and concurred:
- Main's bound board-policy paths are unchanged: the request is still stamped `minReader: 2`, `recoverBy` stays known, and the runtime's board-policy wiring matches main.
- The description-approval branch still runs before the uncardable check.
- The new `readerVersion` store argument is reached only by one test; production builds the store with the default, and no config or request reaches it.
- A version-2 reader (main's build) closes our `minReader: 3` request as superseded and never opens, claims or consumes it; a test builds a version-2 store over the same journal to show this.
- The corrupt-state test keeps its intent by using `TRUST_READER_VERSION + 1`.
Its three wording nits (stale "3 is reserved for category grants", "no other record is stamped 2", and a fixed "moves to 4") are fixed in the spec and in this artifact.

Remaining nits, none blocking:
- A 120-token title made mostly of escape codes can still force `too-large-change` (rare).
- A resolved degradation is in memory only, so after a restart it ages out within 30 minutes instead of clearing.

---

## Evidence pointers

The push gate's write-domain ratchet found the new resolve route unclassified. It is now classified `cluster-shared` in `src/core/WriteDomainRegistry.ts`, like the other trust-journal write routes, because a closure is a record in the replicated `TrustJourneyStore` written on the lease holder. After that, all 20 test files that read the write-domain registry passed (242 tests), along with the four push rule files (291 tests).

Run on the M5 through the heavy-turn wrapper by the helper session that built the guard, on the v6 patch on main 0831cc66 (sha256 `5b12dda9b9da88f0f175ce23bd32020b2b702de56f0c1e7ae22f359d2666e9c4`):
- `tsc` clean;
- the full lint suite: all 57 steps passed;
- unit: 129 files, 3196 of 3196 passed, including the self-action convergence ratchet and #4224's bound-board-policy tests;
- integration: 8 files, 111 of 111 passed, including bound-board-policy-route;
- e2e: 5 files, 9 of 9 passed, including bound-board-policy-alive.

The patch applies cleanly to origin/main 0831cc66 and is the exact staged diff the proof ran on.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `unbounded-self-action`. This is a capability and fixes no agent-authored artifact, but it adds self-triggered controllers (the readback reader and the readiness check), so the self-action class applies.
- **`closure`** — `guard`, cited `tests/unit/self-action-convergence.test.ts` (enforcement: ratchet), with the three controllers registered in `src/testing/selfActionRegistry.ts`. This mirrors the `classClosure` block in the commit's trace.
- **Convergence argument (self-action), registered in `src/testing/selfActionRegistry.ts` and proved by `tests/unit/self-action-convergence.test.ts`. The models call the same pure decision functions the real code calls, and the counts below were measured under the always-rejects fixture over twice each horizon:**
  - **`pr-description-readback` (count-bounded):**
    - **Steady state:** 0 actions per dispatched edit once its readback record is written.
    - **Brake:** the durable dispatch time. A failed read at or past 30 minutes is final (`unknown`); a Retry-After past the mark is one durable scheduled read at its date (decision A), outside this 45-minute model; at most one read per pass; doubling retries capped at 6; the bounded repair adds at most 3 re-reads and ends 45 minutes after dispatch (decision 7).
    - **Expected (2026-12-08 changes, not yet re-measured):** 11 actions (10 reads, 1 Chief notice; nothing is sent to the caller, decision E); at most 89 reads with a restart before every pass, bounded by the 45-minute repair deadline (`boundK` 91, `perTargetBoundK` 89). Concurrency shrinks adaptively on rate limits (decision 6), which only lowers the per-pass read count.
  - **`pr-description-readiness` (eternal sentinel, rate floor 25 minutes):**
    - **Steady state:** while the guard switch is on and the route stays not ready, one degradation report per 30 minutes.
    - **Brake:** `degradeReportDue` against the last report time kept in the readiness copy file, so a restart cannot shorten it.
    - **Settles:** stops when the guard switch goes off; clears when the route is ready.
  - **`pr-description-readiness-heartbeat` (eternal sentinel, rate floor 6 hours):**
    - **Steady state:** one record per 6 hours while the state is unchanged.
    - **Brake:** `readinessRecordDue` against the last record's durable journal time.
    - **Settles:** stops when the guard switch goes off; a machine that loses the lease writes nothing.
  - **`pr-description-canary` (eternal sentinel, rate floor 1 hour; test agent only):**
    - **Steady state:** one canary run a day; under a route that always fails, backoff doubles from 1 hour to 24 hours, the breaker opens at 3 consecutive failures (then only a read-only probe runs), and two rolling-day budgets apply (decision 4): at most 3 write/approval runs and at most 12 read-only probes, settling to one probe a day.
    - **Brake:** `canaryRunDecision` over the journal's canary records, so a restart or a lease move cannot reset it. The run steps (`approve`, `settle`) refuse while the decision is `wait` and, with the breaker open, outside the 30-minute half-open window a passing probe opens; the breaker closes only on a matching run admitted that way.
    - **Echo's pull is not a self-action:** one loopback GET per 15-minute readiness check on the holder, and a `pr-description-canary-pull` record only for a run not yet recorded from that source (bounded by the test agent's own 3 records a day). The convergence ratchet iterates every registered controller, so the canary's registry entry is its convergence row; its verb `canary-retry` matches the detector's `retry` token.
    - **Settles:** stops when `trustJourney.prDescriptionCanary.enabled` is off; every canary route refuses on a server that fails the fixture-identity preflight, so it never runs on Echo.
    - **Not yet measured:** the convergence suite has not been run on this registration.
  - **`pr-description-readiness-checks` (eternal sentinel, rate floor 15 minutes; decision 15):**
    - **Steady state:** a passing repository is checked every 15 minutes; a failing one after 15, 30, 60 and 120 minutes, then once a day once its breaker opens at 5 consecutive failures; at most 10 repositories per pass.
    - **Brake:** `readinessRepoNextCheckMs` over the per-repository state kept in `.instar/state/pr-description-readiness-backoff.json`, so a restart cannot reset it.
    - **Settles:** stops when the guard switch goes off; a passing check resets the backoff.
    - **Not yet measured:** the convergence suite has not been run on this registration.
  - **Restart gaps found by modelling and fixed:**
    - a `Retry-After` past 30 minutes no longer reschedules the final read after every restart;
    - a rebuild no longer re-raises results or re-lists closures, because a notice ledger (`.instar/state/pr-description-readback-notices.json`, atomic, pruned after 48 hours) records them.

## Follow-up: two full-run failures fixed (#4480 rebuild)

The first full run of this change failed two real tests. The new `/github` route prefix was not classified, so `tests/unit/capabilities-discoverability.test.ts` refused it: it is now in `INTERNAL_PREFIXES`, because the admission path and the guard call these routes and sessions learn them from the `pr-description-route` awareness note. And the new caller binding in `POST /operations/evaluate` read the running-session list on every call, which broke the rule that calls other than Threadline sends never read it (`tests/integration/trust-governed-effects-routes.test.ts`): the list is now read only when the hook sent a session id to bind. A call with a valid session id binds exactly as before; a call without one already bound nothing.

Side effects: none beyond the two lines. No authority changes; an unbound caller is still the safe side (nothing pushed or re-invoked). Rollback: revert these two lines.

**Reviewer:** independent reviewer subagent (fresh context; read the patch, the base code and the two tests)
**Independent read of the follow-up: concur.** Calls with a valid session id are unchanged; skipping the read for calls without one loses nothing, since the binder already returned nothing for them; internal is the right classification for the `/github` prefix.

## Follow-up: conflict-only rebase onto main 8c417dff

Main moved after this change was published, and two files conflicted, both because main and this change each appended to the end of the same list: `src/data/feature-ladders.json` (main added the sync-call recorder entry) and `src/testing/selfActionRegistry.ts` (main added the resume-queue lock retry controller). The resolution keeps both sides in each list; no other line differs from the published change.

Side effects: none. Rollback: as before, revert this commit.

**Reviewer:** independent reviewer subagent (fresh context; compared both files against main and the published change)
**Independent read of the rebase: concur.** Nothing from either side is dropped or duplicated, the JSON parses, each controller block closes correctly, and no real harm.
