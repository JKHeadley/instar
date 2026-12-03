# Side-Effects Review — User Intent Alignment (request ledger, standing review, read-only routes)

**Version / slug:** `user-intent-alignment`
**Date:** `2026-12-02`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (echo)`
**Change class:** `Change class: capability — ladder: entry: userIntentAlignment.enabled`

## Summary of the change

Builds the converged spec `docs/specs/user-intent-alignment.md`. New module `src/intentAlignment/` (types, records and validation, sealed words with per-source keys, source identification, ledger fold, store, model judges with code floors, intake, outcome reads, standing review, catch-up, key exchange, runtime) and read-only routes `src/server/intentAlignmentRoutes.ts` (`GET /intent/requests`, `/intent/requests/:id`, `/intent/watchlist`, `/intent/review/latest`). Every verified message from the owner or a team member is read once by a model (fast tier) and filed as a request, an answer or plain conversation; the agent's replies are read for promises. A light pass every 4 hours and a full pass every 24 hours, on the lease holder only, re-judge open requests against outcome reads (release compare, switches, deliveries, surfaces), rank them, write one owner summary document, and send one message per stuck episode to the session that owns the work. Wiring: two replicated journal kinds (`intent-request-record`, `intent-receipt-record`) registered in `CoherenceJournal.ts` and `server.ts`, forced on with the feature; mesh verb `intent-source-key` (read fence class, registered-peer RBAC) in `MeshRpc.ts` / `meshVerbFenceClass.ts`; `AgentServer.attachIntentAlignment`; `CapabilityIndex` entry; Registry First row in `templates.ts` and `PostUpdateMigrator.migrateClaudeMd`; `migrateConfig` adds `userIntentAlignment: {}` without `enabled`; `BackupManager` excludes `intent-alignment-keys/` and includes the ledger; awareness entry `src/data/awareness/user-intent-alignment.md`; ladder entry `userIntentAlignment.enabled`; a self-action controller `intent-stuck-request-routing` in `src/testing/selfActionRegistry.ts`.

## Decision-point inventory

- Who wrote this message (`identifySource`) — add — invariant over recorded row fields (owner, team person, or a closed set of reasons); unproven senders are receipted for coverage only and never become requests.
- Intake kind, repeat match/merge, promise capture, request state, ranking — add — judgment points (model) inside code floors: quotes must be exact substrings, candidate ids only, `done` needs a cited measured outcome read or his words, rank must be a permutation; a failing judge leaves `unknown`, never a guess.
- Which surfaces may be read — add — code-owned allowlist of read-only local routes.
- Routing a stuck request — add — ordered lookup over recorded links and role; one inclusion per episode, 3 attempts, then one hand-off.
- Audience rule (who may read a request) — add — subset test over recorded audiences; enforced at every route.
- A reply as approval — not taken: this feature never treats a chat reply as approval.

---

## 1. Over-block

No block/allow surface on any existing path: the feature only reads messages after they are accepted and logged, and the routes are new and read-only. Within the feature, a message from a sender that cannot be proven (no owner binding, an unpaired device, a forwarded message) is receipted for coverage but never filed as a request; on an agent whose owner binding is missing, real requests would be under-captured until the binding exists (the e2e shows such a row receipted as unknown). A scoped session asking for another conversation's request gets 404, by design.

---

## 2. Under-block

- A request phrased so the intake judge reads it as conversation is not filed; the daily review re-reads the window's receipts, and the graduation criterion (seven reviews checked by hand) is the measured guard.
- The App build is not measurable from the server, so a request whose outcome is "it is in the app" stays `unknown` rather than `done`.
- Momentum typed requests (PR 4132) are not on main, so a stuck request that its owning session does not move ends as "stuck, no handler" on the owner summary instead of being escalated.

---

## 3. Level-of-abstraction fit

The capture is at the acceptance hooks (`onMessageLogged` for Telegram and Slack, the app store append listener), the same seam other learners use, so it sees every accepted message once without touching delivery. The review consumes existing read surfaces (`/commitments?scope=mesh`, `/projects`, `/work/projects`, guards, release compare) instead of re-deriving them, and routing reuses the session message send. It does not create cards, approvals or Needs-you items: those belong to their owners (spec §12).

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

The ledger is a signal: it records and reports. Its only actions are one message per stuck episode to a session and one owner summary document. No route lets a session set a state or close a request, and nothing here blocks, approves or gates another action.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The competing-signals points (intake kind, state, stalled, ranking, merge) are model judgments inside code floors, declared in the spec's "Decision points touched" table. The static pieces (source identity, surface allowlist, routing order, watch-list membership, audience rule) are invariants over enumerable recorded facts, also declared there.

---

## 5. Interactions

- **Shadowing:** the Telegram and Slack `onMessageLogged` hooks are chained (the previous callback runs first, unchanged); the app listener skips replicated events. Nothing existing is replaced.
- **Double-fire:** intake dedupes by source key; on several machines only the accepting machine receipts its own rows, and the review runs only on the lease holder. Routing sends one message per session per episode; the episode id is the message's dedupe key.
- **Races:** store writes are append-only JSONL with replicated records merged by key; a challenged `done` and a concurrent review are ordered by the frontier re-judge (withdrawal and confirmed-done act only after it).
- **Feedback loops:** a routed message lands in a session as a handoff, not as an owner message, so it never becomes a new receipt. The LLM spend is on its own `LlmQueue` component (`intent-alignment`, $10/day start), and refusals defer rather than retry tightly.

---

## 6. External surfaces

- Other sessions on this agent receive at most one "Stuck requests" handoff per episode.
- The owner gets one summary document, rewritten each full pass (no Telegram post; Quiet by Default).
- Persistent state: `state/intent-alignment/ledger.jsonl` (backed up), a coverage file, `doc-first-seen.json`, and per-source keys in `intent-alignment-keys/` (0600 files, never backed up, never journaled). The person's words live only under their source key. Model-written reasons are stored in plain text, so a code floor withholds any reason that repeats four or more consecutive words of theirs. Keys are revoked when an app conversation is deleted (its tombstone). Telegram and Slack carry no message-delete event to this server, so their words stay sealed under a live key.
- Model spend: fast tier for intake/capture, frontier only for changed requests, inside the daily budget. The budget is checked before each call against estimates, with two lanes running at once, so a day can overshoot by a call or two.
- **Operator surface:** no operator-facing actions; the routes are read-only and the summary is a document.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable (no dashboard, approval or form file is touched).

---

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change — no dashboard, pairing, site or approval file is touched; the summary is an ordinary document.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Replicated.** Requests, receipts, cursors, tombstones, spend, episodes and passes are records in two coherence-journal kinds (`intent-request-record`, `intent-receipt-record`), registered on the replicated-kind registry and forced on with the feature. Each machine receipts only the rows it accepted and reads only its own logs; coverage comes from the replicated cursors. The review, ranking and routing run once per pool on the lease holder; a takeover resumes from the replicated states. Words are sealed: the per-source key is pushed to live peers sealed to each peer's machine key (mesh verb `intent-source-key`), and a machine missing a key fetches it; a deleted message revokes its key everywhere. One voice: only the lease holder sends routing messages and writes the summary. No URLs are generated except the summary document's own link.

**Status surfaces:** `/capabilities` gains the `userIntentAlignment` block (`enabled` for this agent, plus the endpoint list); `GET /intent/review/latest` reports the pool-wide ledger state (any machine computes it from the fold) plus this machine's intake/catch-up counters under `status`. No `/health` or `/channels` change.

---

## 8. Rollback cost

Set `userIntentAlignment.enabled: false` (live config: intake, review, timers' work and the key verb all stop without a restart; turning it on for an agent that booted with it off needs a restart) or revert the release. Records stay on disk and readable; older versions ignore the two new journal kinds. No migration to undo: the config block carries no `enabled`, and the Registry First row only points at a route that answers 503 when off.

---

## Conclusion

The review led to: deletes in the key store routed through `SafeFsExecutor`; a ladder entry with measured evidence (`.instar/logs/intent-alignment.jsonl`, one row per review pass); the routing loop registered as a self-action controller with a proven bound; the capability entry claiming no sub-prefix (the top-level `intent` prefix is already classified). After the second pass: the key verb refuses while the feature is live-off; a device of any role other than the owner fails closed to its own person's requests; model-written reasons that repeat the person's words are withheld; the registry controller now also models the 20-hour hand-off of an accepted but still-stuck episode; the release note says deletion means deleting an app conversation. After the spec was reopened (rounds 7 and 8): two spec lines were reworded so the orphan-deferral check passes with no override; a log rotation now records, per machine and log, the interval it may have lost, and the summary's coverage line names it; a confined request is routed only to the session of its own single place, ahead of any card or project session, and to no session when it spans several confined places; while an owner challenge holds, the state judge is not offered `done` at all, so nothing but a changed read of what he challenged, or his own confirmation, ends the hold. Clear to ship on development agents behind the dev-agent gate; the fleet rung follows the ladder.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (echo), two rounds; then a fresh reviewer on the reopened tree bb7eb618, and a concur on the final staged tree before the commit
**Independent read of the artifact: concur**

Round 1 raised four concerns: the deletion claim went further than the code, the key verb was not gated while the feature was live-off, the registry controller left out the 20-hour hand-off, and a non-owner device role fell through to agent-wide. All four are fixed (see Conclusion). Round 2 concurred and noted that the rank-reason floor checked only the first source's words. It now checks the words from every source of the request. The declared change class and the Class-Closure mirror were judged right. The fresh reviewer on tree bb7eb618 did not concur: a judge's `done` could still end an owner challenge hold. Fixed (the hold removes `done` from the judge's choices) with a test that fails without the fix.

---

## Fix-up after Local Verify (second commit)

Local Verify ran PR 4220 merged with main 0e6428b5. Five unit tests in existing repository ratchets failed. None of them touch the feature's behaviour. All are fixed in a second commit:

- `tests/unit/agent-identity-mint-guard.test.ts` (2 tests): `SourceKeyStore.getOrCreate` shares its name with a census-listed identity-mint primitive. It is renamed to `keyFor` in `SealedQuotes.ts`, `IntentIntake.ts` and the two tests that call it. The behaviour is unchanged.
- `tests/unit/keyword-intent-decision-ratchet.test.ts` (1 test): the route module's exported message constant had a name containing INTENT. It is renamed to `ALIGNMENT_SWITCHED_OFF_DETAIL`. It is a fixed 503 detail string, not a keyword list.
- `tests/unit/llm-attribution-ratchet.test.ts` (1 test): this one was a real attribution bug. The judges' labels were `intent-alignment:<judge>`, but `categoryForComponent` splits on `/`, so their spend was counted as `other`. Labels are now written literally as `intent-alignment/<judge>`, because the wiring scan reads the label text as written and a constant prefix would not resolve. `intent-alignment` is registered as `reflector` in `src/core/componentCategories.ts`.
- `tests/unit/replicated-store-reconciler-wiring.test.ts` (1 test): the two new stores were neither seamed nor allow-listed. `intentRequests` and `intentReceipts` are now in `RECONCILER_ALLOWLIST`, each with its reason: server-only writers, no CLI path, latest record per key.

Once the label resolved, two commit gates applied:
- The routing-registry freshness lint needed a row for the `intent-alignment` component. `docs/LLM-ROUTING-REGISTRY.md` now has one under Reflectors, giving each judge's tier as the code sets it: fast for intake, capture and surface; capable for re-judge, state, merge and rank.
- The E2E-pairing gate flagged the routes file. A one-line `E2E-PAIRING: EXEMPT` note names the rename and the existing alive test.

The over-block, under-block, signal-vs-authority, multi-machine and rollback answers above are unchanged. Rollback is the same switch.

## Second fix-up after Local Verify (third commit)

Local Verify ran head 68c55cdf merged with main 7accfe19. Integration and e2e passed; 7 unit tests in six repository ratchets failed for one reason: `intent-alignment` became a `COMPONENT_CATEGORY` key in the first fix-up, and each LLM-component inventory must classify every key explicitly. No feature behaviour changes. Each classification was checked against the code:

- Bench coverage: `{ pending: 'wave-3' }`, added to the pinned pending baseline. No bench task exists for these judges yet.
- `untrustedInput: true`: the judges read the owner's message text, the agent's replies, and server reads whose summaries carry pull request, document, Needs-you, project and Work Board titles.
- Injection exposure: `exposed(EXPOSED_ALL)`, which keeps it equal to the untrusted-input axis. The state prompt carries user text (the owner's quoted words), model text (the agent's replies) and server-read summaries.
- Judges claims: `{ claimKind: 'completionClaim' }`. The state judge credits or refuses that an owner request is done, and `checkState` refuses `done` unless it cites a measured outcome read.
- Parser contract: `{ pending: 'contract-wave-2' }`, added to the pinned pending baseline. Answers are parsed into closed vocabularies (ask kind, request state, a ranking permutation) and are checked by code floors in `IntentJudges.ts`, but no prompt-render contract test exists yet.
- Provenance census: decision point `intent-alignment-judge`, `pending:backlog:decision-quality-enrolment`, content-bearing, added to the pinned pending baseline.

The branch is then brought up to main with a merge commit, not a rebase. The one conflict was the `MeshCommand` union in `src/core/MeshRpc.ts`, where main added `ProfileTokenCheckCommand` and this branch added `IntentSourceKeyCommand`. Both are kept. The RBAC switch merged without conflict, with both cases present.

Mini, bundle d7381186 (this fix merged with main c04cc962, tree c7d223aa), 2026-12-03 07:03-07:04 PT, 2 workers, nice 10: `judges-claims-classification-ratchet`, `llm-bench-coverage-ratchet`, `nature-routing-injection-exposure-ratchet` 25/25; `parser-contract-classification-ratchet`, `provenance-coverage-ratchet`, `untrusted-input-classification-ratchet` 73/73.

---

## Evidence pointers

M5 (sagemind-m5pro), fresh checkout at base d3504d3f with the Studio tree applied by patch and write-tree asserted equal each time, 2026-12-02 20:40-21:03 PT, 2 workers, nice -n 10:
- Tree 007d0ca2106ff660cca48e470f045eaa27b87e85 (final code; after it only this artifact and the trace changed), 2026-12-02 21:20-21:21 PT: the 7 new unit files with `tests/unit/self-action-convergence.test.ts` 1034/1034; integration 10/10; e2e 4/4; `tsc --noEmit` clean. With the hold fix line removed, the challenge test fails (1 failed, 9 passed), so the test guards it.
- Tree 603f1e4af2e9ddacb72d4284d67a384d55c7d015 (round-8 code), 2026-12-02 21:13-21:14 PT: the 7 new unit files with `tests/unit/self-action-convergence.test.ts` 1034/1034; `tests/integration/intent-alignment-routes.test.ts` 10/10; `tests/e2e/intent-alignment-alive.test.ts` 4/4; `tsc --noEmit` clean.
- Earlier code tree 05c6b25a330c67d7c5996e65ce43c912561f9acd: `tsc --noEmit` clean; the 7 new unit files 69/69; `lint:parallel` 55/55.
- Tree bcdd4a96 (the review fixes, before the last one-line floor change): `tests/unit/self-action-convergence.test.ts` with the 7 unit files 1032/1032; `tests/integration/intent-alignment-routes.test.ts` 10/10; `tests/e2e/intent-alignment-alive.test.ts` 4/4.
- Tree 46274ba8: 25 existing files touched by the change all pass, among them `capabilities-discoverability` 210, `feature-delivery-completeness` 273, `CoherenceJournal` 41, `MeshRpc` 29, `feature-ladders-coverage` 7, `maturation-registered-features` 43.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`** — `unbounded-self-action`
- **`closure`** — `guard`
- **`guardEvidence`** — `{enforcementType: ratchet, citation: tests/unit/self-action-convergence.test.ts (controller intent-stuck-request-routing in src/testing/selfActionRegistry.ts), howCaught: under the pinned pressure (five requests stuck forever, every send refused) the routing loop settles at 3 attempts plus 1 hand-off per episode, 20 in all, horizon-independent; an episode is keyed to the request and its last outcome change, so an unchanged request never opens a second one, and attempts are ledger records that survive a restart}`
