# Side-Effects Review — Jev-first stop check, shadow only (CMT-2538)

**Version / slug:** `jev-first-stop-check`
**Date:** `2026-11-30`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`

## Summary of the change

Tier 1 (small, reversible, dev-gated shadow; a revert fully undoes it). Adds a shadow Jev-first point for the stop check. `src/core/JevFirstDecision.ts` gains optional choice questions (`JevPoint.choice`, `readChoiceAnswer`, `FallbackAnswer.detail`), recorded on the provenance row; yes/no points are unchanged byte-for-byte. New `src/core/JevFirstStopCheck.ts` holds the frozen choice question, state framing, incumbent mapping, factory (stage clamped to shadow) and `observeStopCheckShadow`. `src/server/routes.ts` (`/internal/stop-gate/evaluate`) now holds the incumbent evaluation in a const, hands it to the observer and awaits only the incumbent; the observer does nothing — not even the live-config read — until the incumbent has settled AND the hook's response has been written, and then only on a later event-loop turn. The point is built in `src/server/AgentServer.ts` from the options it already holds (config, live config, provenance log) — not in `startServer`, which sits at tsc's TS2563 control-flow limit (a first attempt there failed tsc); dev gate in `src/core/devGatedFeatures.ts`; ladder entry in `src/data/feature-ladders.json`. Size: 12 files, ~800 lines including tests and docs. Effort: no spec rounds (Tier 1); two tsc iterations on the boot wiring (TS2563) and three independent review rounds (every finding fixed or answered here). Proportion signal: three review rounds and two tsc iterations is above the Tier-1 norm; the reason is that the stop route is a hot path and each round found a real hot-path or privacy edge.

## Decision-point inventory

- `UnjustifiedStopGate` / `/internal/stop-gate/evaluate` — pass-through — the incumbent still decides every stop; only a side observation is added.
- `stop-check` Jev-first point — add — shadow only; records Jev's choice beside the incumbent's verdict.

---

## 1. Over-block

No block/allow surface added — the shadow cannot block or send a stop back. Over-block not applicable.

---

## 2. Under-block

No block/allow surface added — the stop decision is the incumbent's alone, so the shadow cannot let anything through that was not already let through. Under-block not applicable.

---

## 3. Level-of-abstraction fit

Right layer: it rides the shared Jev-first path (the same one used by the commitment and blocking-prompt points) instead of a parallel mechanism, and is fired at the single stop route where the incumbent runs. The choice-question support lives in the shared path so any later point can use it.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

The Jev answer is recorded as a signal for later grading. The code clamps the stage to shadow, so no config change can give it authority; promotion needs a code change after the CMT-2538 bar passes.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The 0.99 settle rule is a measurement threshold on a shadow signal; it decides nothing.

---

## 5. Interactions

- **Shadowing:** none. The route awaits `evaluation` (the incumbent promise) exactly as before; the observer only attaches its own `.then` to that promise, which does not change its result or rejection for other awaiters.
- **Double-fire:** the observer records one provenance row per evaluated stop (decisionPoint `stop-check`), separate from the gate's own `unjustified-stop-gate` row and its SQLite event; no notice, reminder or continue count is touched.
- **Races:** the observer does nothing until the incumbent promise settles and the hook response has finished (the route passes a `responded` promise tied to the response's finish/close; in deferred-shadow mode it is already sent), then yields one event-loop turn (setImmediate), so its work — including the vault read for the Jev key, which can be a synchronous keychain call — can never delay the incumbent call or this hook's response, including while a send-back waits on git evidence verification. The key is cached for 10 minutes, so a synchronous keychain read (which could briefly hold the event loop for other requests) happens at most once per 10 minutes, and never on this stop's hook path. In deferred-shadow mode the hook is answered before evaluation; the observer still records after the incumbent settles. The deferred-shadow in-flight cap counts incumbent provider work only; the Jev call is bounded separately by its 5 s timeout. Short-circuit paths (kill switch, mode off, continue ceiling, shadow capacity) return before the observer, so no Jev call is made for them.
- **Feedback loops:** none; nothing reads the shadow rows at run time.
- **What the row's label means:** `fallbackDetail.incumbent` is the authority's own verdict (allow / continue / escalate), recorded even when the route later fails a `continue` open because its evidence pointer did not verify — grading compares Jev with the judgment, not with the route's fallback. A failed or breaker-skipped evaluation is labelled `incumbent: failed` (its eventId may have no stop-gate event row, since the route skips the write for `breakerOpen`); graders exclude those rows.
- An incumbent that rejects is mapped to a "failed" label inside the observer; the route's own catch still handles the same rejection exactly as before.

---

## 6. External surfaces

- **External system:** on development agents with a TypeSafe key, each evaluated stop sends the bounded, secret-scrubbed stop reason and up to 8 recent turns (≤2,000 chars each, reason ≤4,000) to the Jev API — the same vendor and scrub the commitment point already uses. Each field is scrubbed whole BEFORE it is cut to length, so a cut can never leave a secret fragment (for example half a PEM block) that a complete-pattern matcher would miss; the joined state is scrubbed again by the shared path. Fleet agents: nothing sent, unless an operator explicitly sets `intelligence.jevFirstStopCheck.enabled: true` — the same explicit opt-in convention as the commitment and prompt points (resolveDevAgentGate).
- **Reports:** a failed comparison reports a fixed code (`shadow-comparison-failed`), never error text. For choice points the vendor's served-model string is never stored: the row and the metric carry the pinned id or the fixed label `mismatch` (yes/no points keep their existing field unchanged). The choice request refuses redirects (`redirect: 'error'`) so a redirect cannot resend the conversation to another origin.
- **Clipped secrets:** the route already bounds each turn to 2,000 characters before the incumbent or the shadow sees it, which can cut a private-key block before its END line. The shadow withholds everything from an unterminated private-key BEGIN marker to the end of the field, and replaces the trailing unbroken run of a clipped turn with `[clipped]` (a token cut below credential-pattern length), before scrubbing. Both have route-level regression tests.
- **Answer validity:** a choice answer counts only when it has exactly the asked labels, a chosen label that was asked, and values whose two-decimal rounding intervals can sum to 1; otherwise it is invalid and recorded as such.
- **Persistent state:** one judgment-provenance row per evaluated stop; the content (`_contentFull`) is machine-local by construction and never served in the redacted projection.
- **Visible surfaces:** `GET /jev-first/summary` gains a `stop-check` point on development agents.
- **Timing:** none on the hook path; the route never awaits Jev.
- **Operator surface:** no operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change — server-side shadow measurement only; nothing a person sees moves.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local BY DESIGN.** Each machine judges the stops of the sessions it runs; the shadow row is written beside that machine's own stop-gate event and joins it locally. Grading reads rows per machine (as the existing replay already does). No user-facing notices, no durable state that a topic transfer could strand, no URLs. Status surfaces: `/jev-first/summary` already reports per machine; unchanged in scope.

---

## 8. Rollback cost

Pure code change — revert and ship a patch, or turn it off live with `intelligence.jevFirstStopCheck.enabled: false`. Leftover provenance rows are inert and age out with the provenance log. No user-visible regression during rollback.

---

## Conclusion

The change adds measurement only. The design keeps the incumbent the sole authority structurally (the route awaits the incumbent's own promise; the stage is code-clamped to shadow; the observer cannot throw). Clear to ship once the independent second-pass read concurs.

---

## Second-pass review

**Reviewer:** independent Codex reader (GPT family, codex-cli 0.172.0, read-only sandbox, static read only, no author context beyond the staged tree and this artifact), 2026-11-30 10:52–11:16 PT, five rounds on the exact staged trees.
**Independent read of the artifact: concur (after fixes)**

Rounds 1–3 raised real hot-path and privacy findings (a synchronous vault read and config read on the hook path, slicing before scrubbing, redirects, the vendor model string, loose choice-answer validation, a clipped token, missing send-back and allow/could_continue route cases); every one was fixed in code and tests or answered in sections 5 and 6. Round 4 confirmed all code fixes correct and raised only test-strength points; round 5 confirmed those and raised two nits (match both response callbacks in the source assertion; an explicit call-count assertion), both applied.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. Not a self-triggered controller: the observer fires once per incoming stop request and never restarts, retries or re-drives anything.

## Follow-on fix, 30 Nov 2026: tracking plan length

The feature-ladder entry intelligence.jevFirstStopCheck carried a tracking.plan of 424 characters; the registry caps text fields at 400 (src/monitoring/MaturationLadder.ts:119), so the pre-push rule test feature-ladders-coverage refused the branch. The plan is now 399 characters with the same content: the same promotion bar, the same independent judge, the same evidence log, CMT-2538 and the spec path.

- Over-block, under-block, authority, interactions, external surfaces, multi-machine posture: no change; this is registry data read by the maturation ladder only, and the check stays shadow-only.
- Rollback: revert this commit; the plan text returns and the rule test refuses again.

## Follow-on fix, 30 Nov 2026: the [clipped] marker survives the final cut

A turn the route clipped at 2,000 characters gets its trailing partial token replaced by [clipped] before scrubbing (so a token fragment too short for any credential pattern never reaches Jev). Replacing a short fragment (for example sk-li) with the 9-character marker pushed the turn over 2,000 characters, and the final cut then removed the marker itself. The fragment was already gone, so nothing leaked, but the integration test tests/integration/jev-first-stop-check-route.test.ts (first run at push, 30 Nov 16:17) failed on the missing marker. scrubThenCut now shortens the scrubbed text before the marker instead of cutting the marker; cutting after the scrub cannot expose a secret. New unit case in tests/unit/JevFirstStopCheck.test.ts.

- Over-block: none; only the clipped turn's text before the marker loses up to 9 characters.
- Under-block: none added; the scrub still runs on the whole field first.
- Authority, interactions, external surfaces, multi-machine posture: unchanged; shadow only.
- Rollback: revert this commit.
