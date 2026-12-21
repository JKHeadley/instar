# Side-Effects Review — queue pace on for the fleet

**Version / slug:** `queuepace-fleet`
**Date:** `2026-12-16` (attempt 2; moved onto main 2e7a8659 on 2026-12-19)
**Author:** `Echo (maturation build session, CMT-5088)`
**Second-pass reviewer:** `one non-author reviewer (see Second-pass review below)`
**Change class:** `Change class: capability — ladder: entry: queuePace`
**Tier:** `2` (risk floor 2: migration and rollback signals; reproduced by Ladder Operations from classify-tier.mjs). Governing spec: docs/specs/queuepace-fleet.md.
**Status:** `spec review converged 2026-12-19 (6 rounds and one confirming read); not yet tested`

## Summary of the change

Moves the `queuePace` ladder entry from dev-agent-live to fleet (docs/specs/queue-pace.md, rollout section). Tier 2: a code default that `queuePace.enabled: false` turns off per agent and a code revert undoes for the fleet; most of the changed lines are the spec, its evidence and its review records; the source change is one resolver, one removed list entry, one migration line, one ladder entry and text. `types.ts`, `AgentServer.ts` and `MaturationLadder.ts` change in comments only. Spec review: round 1 withdrew the change; round 2 is recorded in the convergence report.

- No config default is saved (`src/config/ConfigDefaults.ts` is unchanged): a missing setting already means on, and a saved `true` would be indistinguishable from an operator's choice. The ladder entry carries `shippedOn` (ref names the resolver) so the board reads fleet.
- `src/monitoring/QueuePaceLedger.ts` `isQueuePaceEnabled`: a missing setting now means on (was: development-agent gate). Only an explicit `false` turns it off. The single resolver is read by the route, the ledger tick, the tick-row sink and the tuner, all per call.
- `src/core/devGatedFeatures.ts`: remove the `queuePace` entry (no longer dark on the fleet).
- Agent-facing text: `PostUpdateMigrator.ts` awareness section (plus an in-place refresh of the old 503 sentence for agents that already have the section), `CapabilityIndex.ts`, the route header comment, the spec's fleet rung line and the ladder tracking note no longer say fleet agents are dark. The guidance tells the two 503 answers apart by their `error` text: switched off, or the ledger failed to start.
- Tests: unit ledger (fleet config with no setting ticks; explicit false stops at the next tick; resolver truth table), unit tuner (the gate-off case now uses the explicit switch; the default fleet agent still writes no tuner audit), integration route (200 on a fleet config, 503 with the switch, and the two 503 errors match the words in the guidance), migrator (old sentence refreshed once, an edited section left alone), e2e production path (fleet agent alive with a real row and an hourly queue's baseline row; switch gives 503 and no file).

Net effect on a fleet agent with default settings: the ledger ticks every 5 minutes, writes hourly rows for the queues it has (promises and self-improvement items; feedback queues only where the feedback drain runs; maturation fixes only where a reviews folder exists), and the route answers 200. The tuner stays off (`tuner.enabled` default false) and notices stay dry-run (`notices.dryRun` default true). Echo (developmentAgent, no `enabled` key) behaves exactly as before.

## Decision-point inventory

- `isQueuePaceEnabled` — modify — the default when `queuePace.enabled` is absent changes from "developmentAgent" to "on".
- Tuner gate (`tuner.enabled && isQueuePaceEnabled`), notice dry-run, route 503 — pass-through, unchanged logic.

---

## 1. Over-block

No block/allow surface added. The change widens where a measure-only ledger runs; it blocks nothing.

---

## 2. Under-block

A fleet agent whose config cannot be read now resolves queue pace on (was off). The cost is a bounded local ledger, not an action: the tuner and notices read their own flags, which default off and dry-run, so a garbled config still starts no extra round and sends no message.

---

## 3. Level-of-abstraction fit

Right layer. The default lives in the one resolver every reader already uses; the acting parts keep their own flags.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

Queue pace is a signal (measurement and verdicts). Nothing reads its verdicts to block or allow; the tuner, its only acting consumer, stays off by default.

---

## 4b. Judgment-point check

No new heuristic at a competing-signals decision point.

---

## 5. Interactions

- Disk: `logs/queue-pace.jsonl` compacts rows older than the retention window into daily rows (`RETAIN_DAILY_MS`), so the file stays bounded; `queue-pace-ticks.jsonl` compacts the same way (hourly to daily after 14 days, dropped after 90); `queue-pace-notices.jsonl` is append-only and never trimmed, but writes only on would-act transitions. Ledger files are created with the process's default permissions, and the per-tick state read is synchronous; both are unchanged from the development rung. Interval rows are de-duplicated per queue-hour, so a read retried every 5 minutes still writes at most one row an hour.
- Owner stores (commitments, evolution, feedback drain, review files): read-only, as on Echo. No write to any of them.
- Feedback triage and executor pace rows: those sinks write only while the resolver is on; on a fleet agent without the feedback drain they have nothing to write.
- Console Pace card: now shows numbers on fleet agents instead of the off state.
- Pool fan-out (`?scope=pool`): unchanged code, fan-out only on request, existing limiter.

---

## 6. External surfaces

Fleet agents: `GET /queue-pace` answers 200 instead of 503; the console Pace card fills in. On default settings there is no new route, message, model call or notice. An agent whose operator already set `queuePace.tuner.enabled: true` or `queuePace.notices.dryRun: false` gets what that setting asks for, because the ledger those settings depend on is now running; the tuner still needs its own `dryRun: false` to act. An existing agent's CLAUDE.md gets the awareness section when missing; when the section is already there with the old "dark on the fleet" sentence, the migrator replaces that one sentence in place (exact-match, so an operator-edited section is left alone; idempotent).

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Unchanged from the dev-agent rung: each machine measures its own queues (machine-local by design, since the owner stores it reads are per machine), and `GET /queue-pace?scope=pool` is the proxied-on-read merge across machines. Notices are dry-run; when an operator turns them live they go through the existing durable attention queue, which carries the one-voice gating.

**Status surfaces:** `GET /queue-pace` (local and `?scope=pool`) — unchanged code, now answers on the fleet.

---

## 8. Rollback cost

Low. One agent: `queuePace.enabled: false` (the ladder marks `restartNeeded: true`, so it is certain after a restart). The fleet: a plain code revert, because nothing is saved to configs; every agent without an explicit setting returns to the development-agent gate. No migration and no data repair; the ledger files can stay. An existing agent's CLAUDE.md keeps the new sentence after a revert, so a lasting revert should reverse it too. The ladder's count-drift harm metric reads only Echo's log, so Echo stands in for the fleet; this is why the adapter fix (CMT-5196, PR #4759, merged 2026-12-18) had to come first.

---

## Second-pass review

Not required by the high-risk list (no gate, sentinel, session lifecycle or messaging decision). One non-author read before merge per the standing one-review rule.

**Reviewer:** a read-only Claude reviewer started by the author with the goal and file list only (no author conclusions), on staged tree 03f58934 (2026-12-16 11:48 PST). **Verdict: Concur with the review.** It traced every reader of `isQueuePaceEnabled` (route, ledger tick, tick-row sink, tuner), confirmed the tuner and notices keep their off/dry-run defaults, found no test that still assumes fleet-dark, and confirmed the ladder reads `fleet` from the shipped defaults. One wording slip (section 5 called the ticks log append-only though it compacts): fixed. Change class line judged correct (capability, ladder entry).

**Attempt 2 reviewer (2026-12-18 11:37 PST):** a read-only Claude reviewer started with the goal, the staged diff (rebased on main 545cce14, with the new in-place CLAUDE.md sentence refresh) and the file list, no author conclusions, no tests run. **Verdict: Concur with the review.** It traced every reader of `isQueuePaceEnabled` (route, ledger tick, tick-row sink, tuner), confirmed no `resolveDevAgentGate` call remains for queue pace, confirmed the old fragment matches what origin/main renders and what Echo has installed, and that the refresh is idempotent and leaves an edited section alone. It noted the file count (fixed above) and that a back-out needed a flip migration. That last point no longer applies: the later revision saves nothing to configs, so a code revert is enough (section 8).

**Attempt 2, second reading (2026-12-19):** one non-author Claude reviewer read the staged change on main 2e7a8659, with no author conclusions and no tests run. First verdict: CONCERN, because the new `shippedOn.ref` text was longer than the ladder parser allows and would have stopped the whole ladder registry from loading. That and four wrong statements were fixed. **Verdict after the recheck: CONCUR.** It judged the Change class line correct. It did not read the later spec wording or the two later test additions (one tuner dry-run case, one hourly row in the e2e test). The real parser refuses the old registry file and accepts the new one.

**Composition read (2026-12-19 07:41 PT):** Echo Ladder Operations, independent non-author. **Source composition PASS** on revision 3 (patch 00fbc4a9), including the fleet dry-run test and the hourly baseline test. It covers source only; type, lint and test evidence come from the screen.
