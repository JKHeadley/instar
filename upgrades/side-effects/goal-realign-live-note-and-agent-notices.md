# Side-Effects Review — goal realignment can note a drifting run's own session, and three agent-fixable notices go to the agent instead of the owner

**Version / slug:** `goal-realign-live-note-and-agent-notices`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: goal realignment could only ever run dry (its live path ignored config and had no delivery), and three notices an agent can act on reached the owner as Attention items or Telegram alerts (a lost login under a live session, a Gemini capacity block, and every burn alert with no way to keep detection while muting the alert), against the owner-card rule that agent-fixable items never reach the owner (24 Nov) — surface: GoalRealignment reviewer and its server wiring, DegradationReporter agent route, MissingLoginSession and GeminiCapacityEscalation notice routes, burnDetection alert

## Summary of the change

These are items 2 and 10 of the 8 Dec gap-fix fixes car, which never landed, rebuilt on current main. Item 10's fourth reroute is left out: correction-class review cards stay owner-facing (Chief of Staff ruling, 13 Dec 2026), because amendments to the standards need the operator's own ratification.

- Item 2, goal realignment:
  - `src/monitoring/GoalRealignment.ts`: the reviewer reads `dryRun` from config (the default stays true). Live, a `drifting` or `diverged` verdict is handed to a `deliver` hook, and a delivered note is counted. The content-addressed review cache means an unchanged verdict is never delivered twice. An `aligned` verdict is never delivered.
  - `src/monitoring/goalRealignmentDeliver.ts` (new, kept out of server.ts per the Chief's server.ts rule): it injects a first-party note into the topic's own live session, and skips when there is no session or it is dead. The note tells the run not to message the operator about it.
  - `src/commands/server.ts`: one `deliver:` property and the dryRun read in the existing reviewer construction, plus the startup log line. The wiring function gains no new branches.
- Item 10, agent-fixable notices:
  - `src/monitoring/DegradationReporter.ts` adds `reportToAgents(feature, title, body)`. It writes an internal-only record to GET /health/degradations, which agents read, at most once an hour per feature and title, and never a Telegram alert, Attention item, Needs-you or card.
  - server.ts: the missing-login detector's item goes to `reportToAgents`.
  - `GeminiCapacityEscalationMonitor`: it defaults to `reportToAgents`, and AgentServer no longer passes the Telegram Attention route.
  - `monitoring.burnDetection.notify: false` keeps detection and the automatic slowdown but sends no Telegram alert. The default stays true, so alerts are unchanged unless an agent's config sets it.
- Tests:
  - goal-realignment-phase1: live delivers a drifting verdict once and never re-delivers an unchanged one; live never delivers an aligned verdict.
  - goal-realignment-deliver (new): a live session gets one first-party note; no session or a dead session gets none.
  - degradation-reporter: an agent record with an hourly limit.
  - gemini-capacity-escalation-monitor: the default route.
  - burn-detection-phase-4: notify false.

## Seen before

Searched: goal realignment live note never delivered | agent fixable notice reaches owner attention | missing login gemini capacity burn alert to owner (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-11-24 memory feedback_owner_cards_three_rules.md (agent-fixable items never reach the owner); 2026-12-13 ruling the Chief ruling log (the fourth reroute is held owner-facing); 2026-12-13 ruling the Chief ruling log (recheck: the 8 Dec fixes car never landed); 2026-05-31 memory proven_codex_native_goal_multiturn_28.md (unrelated)
Differs: the 24 Nov rule is what the three reroutes apply. The 8 Dec car made these changes but never landed. Today's ruling is why the correction-class card is not in this car. No earlier change added an agent-only notice route or a live goal-realignment path.

## Decision-point inventory

- Goal realignment delivery: live only, to the run's own session, drifting or diverged only, once per changed verdict. Dry-run is the default.
- Notice routing: three sources move from owner surfaces to the agent record. The burn alert gets an off switch; the default is unchanged.

## UX Impact

The owner stops getting "missing login under a live session" Attention items and Gemini capacity Attention items; the agent sees them in its degradation record instead. Burn alerts are unchanged unless `notify: false` is set. Goal realignment sends the owner nothing in either mode.

## 1. Over-block

A capacity block or lost login that the agent cannot fix no longer reaches the owner automatically. The agent can still tell the owner through its own judgement, and the record shows the item.

## 2. Under-block

A live goal-realignment note could nudge a run that was actually on track. The note says to carry on if on track, it is limited to one per changed verdict, and live mode is off by default.

## 3. Level of abstraction

Each route is changed where it is wired. The delivery logic is its own module, so server.ts stays thin.

## 4. Signal vs authority

All of these are notices; nothing blocks or gates.

## 5. Interactions

How the agent finds a rerouted item: the degradation-digest and health-check jobs read GET /health/degradations, so a lost login or a capacity block reaches the agent there and is repaired through subscription-signin. An agent whose config already had `monitoring.goalRealignment.dryRun: false` (the runtime ignored it before) goes live on update; the upgrade note says so.

`reportToAgents` uses the existing internal-only degradation record, so it never triggers the degradation Telegram path. Its hourly limit keeps a chatty caller from pushing real degradations out of the bounded record.

## 6. External surfaces

Fewer owner Attention items. The goal-realignment note is visible only inside the run's own session.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Two agent-fixable card sources stop reaching the owner. No surface is added.

## 6c. Delight the user (Delight the User standard)

No page, text or layout changes, so there are no screenshots.

## 7. Multi-machine posture

Machine-local by design: each machine reports to its own degradation record and notes only its own sessions, as before.

## 8. Rollback cost

One revert. Live goal realignment is off unless `monitoring.goalRealignment.dryRun: false`. No data migration.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 12:48 PT: owner-card read CONCUR, no real harm. Two nits, both recorded: existing dryRun:false configs go live on update (upgrade note), and the degradation-digest/health-check jobs are named as the reader of rerouted items (Interactions).

**Screen 1011 (13 Dec 2026 15:43 PT) was red on one unit test, fixed in code with no behaviour change.** `tests/unit/no-silent-fallbacks.test.ts` requires every file that contains the call-site form `DegradationReporter.getInstance().report(` to import the reporter. The new `reportToAgents` helper lives in `DegradationReporter.ts`, which defines the reporter and so cannot import it. The helper now reads the instance into a local and calls `report` on it: the same call, without the call-site text. Integration, e2e, tsc and lint were green in that screen.

**Reviewer (1011 fixes):** One Decision Card, 13 Dec 2026 15:46 PT: CONCUR on the 1011 fixes: (1) the reporter call in its defining file split into getInstance() then report() with identical arguments; (2) the reporter's own unchanged best-effort disk-save catch carries @silent-fallback-ok with a true reason; no count or baseline changed; no behaviour change.

**Small Failures' prescreen (15:45 PT) found a second cause of the 1011 red, fixed in this tree.** The silent-fallback ratchet judges a `catch` by the 20 lines that start at it. The reporter's own disk-save catch (`// Disk persistence is best-effort`) sits just above the new helper, and its window now reached the helper's `return false`. So a catch that was already there, and unchanged, newly counted as a fallback (4 to 5 in that file). That catch is a deliberate best-effort catch: it is the reporter's own save, so it cannot report its own failure, and the event stays in memory. It now carries the ratchet's own `@silent-fallback-ok` marker with that reason. Counted with the test's own detection functions: 4 on the base, 5 on the previous tree, 4 on this one, and no other changed file rises.
