# Side-Effects Review — Codex delivery observer reads Codex CLI 0.172.0 transcripts and alarms on stalls

**Version / slug:** `codex-observer-skip-types`
**Date:** `2026-12-05`
**Author:** `echo (Echo Bugs session)`
**Second-pass reviewer:** `independent reviewer subagent (see below)`
**Change class:** `Change class: correction — corrects: observed: from 2026-12-04 17:29 PT every Codex CLI 0.172.0 transcript stopped the Stage-B delivery observer at its first token_usage_record, so every message to a Codex session waited out its 15-minute deadline while each sweep reported success — surface: messages to Codex sessions are confirmed again, and a transcript the observer cannot read raises a degradation report instead of staying silent`

## Summary of the change

Tier 1. Two source files, one test file, one fixture (about 60 lines of source). `src/core/CodexDeliveryObserver.ts`: adds `token_usage_record` (top-level, written every turn by Codex CLI 0.172.0) to the skip list of top-level records, and `additional_tools` (developer-role response item, once per session) to the skip list of response items. Neither record carries user or assistant message text, so the acceptance rule (exact envelope HMAC inside a task_started/task_complete turn) is unchanged. The shared scanner now returns a named `reason` with each fail-closed result for an unrecognized record; the sweep counts stalled transcripts (`stalledRollouts`, `lastStallReason` in `status()`) and calls a new optional `onRolloutStalled` once per distinct reason per observer. `src/core/SessionManager.ts` wires that callback to `DegradationReporter` and emits `codexObserverRolloutStalled`. Effort: no spec rounds (Tier 1, urgent), one commit attempt so far.

## Decision-point inventory

- Shared rollout scanner record allow-lists — modify — two record types move from "fail closed" to "skip".
- Observer sweep fail-closed branch — pass-through — still marks the rollout's deliveries unknown exactly as before; it now also records a signal.

---

## 1. Over-block

Before this change the observer over-blocked every 0.172.0 transcript: a harmless usage record stopped it. After it, the only records that still fail closed are genuinely unknown ones, malformed JSON, identity changes and turn-order violations, all as before. No new over-block.

## 2. Under-block

Skipping the two records could hide a future Codex change that moves message text into one of them. Today neither carries text (checked on 40 live 0.172.0 transcripts: 8,135 token_usage_record lines, 40 additional_tools lines). If a later Codex version put user text there, the observer would see no user message and the delivery would time out to unknown, which is the safe outcome (unknown never authorizes replay). The legacy direct scanner (`scanRollout`) already ignored unknown records and is unchanged.

## 3. Level-of-abstraction fit

The allow-lists are the observer's own schema knowledge, so the fix belongs here. The alarm is a signal raised at the one place that knows a transcript could not be read, and it feeds the existing DegradationReporter rather than adding a new notice path.

## 4. Signal vs authority compliance

- [x] No — this change produces a signal consumed by an existing smart gate.

The stall callback only reports (DegradationReporter + an event). It does not block, retry, replay or change delivery state. The skip-type change keeps the existing fail-closed authority intact for everything else.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The record-type lists are an enumerable schema invariant of the Codex transcript format.

## 5. Interactions

- **Shadowing:** none; the stall note runs after `markRolloutUnknown`, which is unchanged.
- **Double-fire:** the alarm fires once per distinct reason per observer process, so a server with 30 stalled transcripts on one reason reports once. A restart reports again once, which is intended.
- **Races:** the counter lives in the observer's in-memory metrics, written only inside the single serialized sweep.
- **Feedback loops:** none; the report does not feed back into the observer.
- The existing sustained-failure notice (thrown sweeps) is unchanged; this covers the case it missed, where the sweep succeeds but a transcript cannot move.

## 6. External surfaces

- `CodexDeliveryObserver.status()` gains two fields (`stalledRollouts`, `lastStallReason`); readers that spread the object see extra keys only.
- A degradation report (feature `CodexDeliveryObserver`) can appear in the agent's degradation feed when a future Codex record type appears.
- **Release gate:** `CodexDeliveryObserver.ts` is in the Stage-B certified set (`src/data/stageBCertifiedSet.ts`). Editing it means `scripts/stage-b-certified-fingerprint.mjs --check` fails at publish until a fresh signed Stage-B canary is embedded and the manifest rebound. This is the intended behavior of that gate and is reported to the Chief of Staff for scheduling; the canary run on the Studio is also the earliest live activation of this fix.
- No operator-facing actions.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — the change is inside the delivery observer; no screen moves.

## 7. Multi-machine posture

Machine-local by design: each machine's observer reads the Codex transcripts on that machine's disk for deliveries that machine owns. The degradation report is per machine, which is correct because the stall is per machine's files and CLI version. No URLs, no durable new state.

## 8. Rollback cost

Pure code change: revert and ship a patch. No persistent state is added. Deliveries already marked unknown stay unknown before and after (unknown never replays). Reverting would also restore the certified fingerprint.

---

## Conclusion

Clear to ship once the focused tests and the type check pass. The review added the named stall reason and the once-per-reason alarm so a future harmless record type cannot again cause a silent 20-hour outage.

---

## Second-pass review

**Reviewer:** independent reviewer subagent
**Independent read of the artifact: concur** — both skipped records are dropped before any turn or user-message event is built (token_usage_record at the top-level check, additional_tools in the non-message response_item branch exactly like `reasoning`), so acceptance still needs the exact envelope HMAC inside a task_started/task_complete turn and the worst case of a future text-bearing record is a timeout to unknown; the alarm is a try/catch-wrapped, once-per-reason signal with no state effect, the fixture holds only placeholders, opaque ids and token counts, SessionManager.ts is in the Stage-B excluded set so only CodexDeliveryObserver.ts trips the certified fingerprint as stated, and the correction/`observed:` class line fits. Minor, non-blocking: the fixture puts `__ENVELOPE__` in the environment_context user item rather than the `user.text` item (still valid, since any user-role message is matched); identity, malformed-JSON and turn-order fail-closes carry no reason and all share one `unreadable` alarm; `stalledRollouts` counts stall events, not distinct rollouts.

---

## Evidence pointers

- Tally over the 40 newest Codex transcripts on the Studio (all cli_version 0.172.0): the only rejected record types were `token_usage_record` (8,135) and `additional_tools` (40).
- Subscription Management's read-only finding: the one cursor still advancing stopped at offset 475077, right before a token_usage_record stamped 2026-12-05T01:29:57Z (4 Dec 17:29:57 PT).
- Fixture: `tests/fixtures/codex-rollouts/cli-0.172.0-first-turn.jsonl`, a real 0.172.0 first turn with all text replaced and the tool list emptied.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a code schema list, not a prompt, hook, config, skill or standards text; no self-triggered controller is added: the alarm only reports).
