# Lessons-aware review, round 6: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-6 revision). Source read at worktree HEAD `8a913a6197`.

Foundation files checked this round: `src/core/WriteDomainRegistry.ts` (entry types), `tests/unit/write-domain-conformance-ratchet.test.ts`, `src/monitoring/DegradationReporter.ts`, `src/server/routes.ts` (scope-coherence routes), the generated collector and checkpoint in `src/core/PostUpdateMigrator.ts`, and `src/core/installCodexHooks.ts`.

## Round-5 findings: status

| R5 | Title | Status |
|---|---|---|
| F1 | Codex count only rises, giving false nudges | **Resolved.** Codex no longer counts; its checkpoint reads only its own, never-written file and stays quiet. This is stated (item 4, Frontloaded Decision 2) and tested. |
| F2 | Codex tool names unverified | **Resolved for this change.** No Codex mapping ships. The follow-up takes its mapping from captured real payloads, including `cmd`/`command`. Tracking of that follow-up: see R6-F2. |
| F3 | The race loses document reads | **Resolved.** Hooks write only on change, `agentActivity` is dropped, the cooldown has its own file, the cost is restated honestly, and a parallel-call test pins it. |
| F4 | Inventory, standby and rename carriers | **Mostly resolved.** The POST routes are classified `machine-local` and the baseline shrinks. The standby-guard skip is deliberate and has a reason. The rename is a plain `fs.renameSync`. The writing GET still can't be classified as stated: see R6-F1. |
| F5 | Parity test is string presence | **Resolved.** The embedded rule JSON is parsed and compared list by list. |
| F6 | Reset id order unstated | **Resolved.** The shared order (hook `session_id` first, then `INSTAR_SESSION_ID`) is used by every caller, with a test. |

---

### F1: `GET /scope-coherence/check` can't be put in WriteDomainRegistry, and the ratchet never sees it

- **Severity:** medium
- **Class:** DESIGN (the spec states a step the type system forbids)
- **Index reference:** Q4 "a type predicate that outruns its runtime test" (inverse case: the type refuses the value the spec needs); P21
- **Source doc cited by the index:** `docs/specs/standby-write-reconciliation.md` (via `WriteDomainRegistry.ts`)
- **Spec section that triggers the finding:** Multi-machine posture, "The build classifies `POST /scope-coherence/record`, `POST /scope-coherence/reset` and the writing `GET /scope-coherence/check` as `machine-local` in `src/core/WriteDomainRegistry.ts`", and item 7, "`GET /scope-coherence/check` records a shown checkpoint, so it writes too".
- **What contradicts/ignores the lesson:**
  - `RouteEntry.method` is typed `MutatingMethod = 'POST' | 'PATCH' | 'PUT' | 'DELETE'` (`WriteDomainRegistry.ts`, the `RouteEntry` interface). A GET entry won't compile.
  - The conformance ratchet scans only `router.post|patch|put|delete`. So the writing GET stays outside both the registry and the ratchet: a session-state write with no write-domain record.
  - Nothing calls `/check` today. The generated checkpoint decides and records by itself, and `git grep` finds no caller outside `routes.ts`. The write exists only because of the route's pre-existing side effect.
- **Required resolution:** Pick one and state it in item 7 and the posture section.
  - Make `GET /scope-coherence/check` read-only, by dropping `recordCheckpointShown()` from the route. The checkpoint hook is the only real recorder and owns `<key>.checkpoint.json`. That also keeps the two files to one writer each.
  - Or move the recording to a POST and classify that POST.
- **If deferral acceptable, gate:** n/a.

### F2: The Codex follow-up has no owner, date or tracking record yet, while the change turns the nudge off on Codex

- **Severity:** medium
- **Class:** PRECISION
- **Index reference:** P10 tell ("deferred items without paired ETAs/owners"); Close the Loop (constitution); B22 (own the lifecycle)
- **Source doc cited by the index:** `docs/specs/COMPREHENSIVE-DESTRUCTIVE-TOOL-CONTAINMENT-SPEC.md` (P10); agent memory `feedback_safety_bug_is_not_a_permission_question.md` (Codex/Claude parity)
- **Spec section that triggers the finding:** Left behind, "The Codex counter is a follow-up ... It is sent to the Chief of Staff for an owner when this spec is approved, with Project Alignment as reviewer."
- **What contradicts/ignores the lesson:**
  - Going quiet on Codex is the right call over false nudges, and it isn't recurrence-risking: it doesn't bring back the cross-session bleed, so no `principal-deferral-approval` is needed.
  - But it is a lasting parity gap. The only thing tracking it is "sent when approved", which is a promise, not a record. Under Close the Loop, an untracked loop counts as abandoned.
- **Required resolution:**
  - In Left behind, name the tracking record created at approval: a commitment (`POST /commitments`) or a work card with a review date.
  - Name the PR that ships this change as the trigger for opening it.
  - Add the commitment id to the PR description.
  - The owner can stay "to be assigned by the Chief of Staff", but the record and its date must exist when the PR merges.
- **If deferral acceptable, gate:** a tracked commitment with a date. A P10 sign-off isn't needed, because this isn't recurrence-risking.

### F3: "One writer each" is overstated: the server's reset and record routes also write the collector's file

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P20 (state the real property)
- **Source doc cited by the index:** P20 entry
- **Spec section that triggers the finding:** item 1, "`<key>.json` is written only by the collector ... A reset writes both"; item 7 (`POST /scope-coherence/record`).
- **What contradicts/ignores the lesson:**
  - The session-start reset (server) and `POST /record` (server) both write `<key>.json`, so it has up to three writers.
  - In practice the startup reset races only with the session's first tool calls, and `/record` has no caller. So the risk is small, but the stated invariant is false.
  - Each reset also creates both files for every session that starts, including Codex sessions that will never be counted. Those count toward the 200-file target.
- **Required resolution:**
  - Restate item 1 as "one hook writer each; the server writes only on an explicit reset or record."
  - Have the reset delete-or-zero only files that already exist, instead of creating them. A new session has no file anyway, as item 8 says. This keeps uncounted Codex sessions from filling the 200.
- **If deferral acceptable, gate:** n/a.

### F4: Sweep errors go to `DegradationReporter`, whose default path is an operator Telegram alert

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P22 (Self-Heal Before Notify); P19 (brakes on a new repeating behaviour); P7 (declare a supervision tier)
- **Source doc cited by the index:** P22 entry
- **Spec section that triggers the finding:** item 6, "Sweep errors are reported to `DegradationReporter`", and the new hourly timer.
- **What contradicts/ignores the lesson:**
  - `DegradationReporter` sends a Telegram alert to the agent-attention topic, with a per-feature cooldown (`DegradationReporter.ts` header, item 4; line 160).
  - A failed delete of nudge scratch files is agent-fixable and harmless. It shouldn't reach the operator on first detection, or hourly.
  - The new hourly timer is a repeating behaviour with no stated supervision tier (P7). Tier 0 is plainly right here, since it deletes only its own scratch files under fixed rules, but it isn't declared.
- **Required resolution:**
  - Report sweep errors with the reporter's internal-observability-only flag (`DegradationReporter.ts` line 59), or log them, so they never reach a user-facing alert.
  - Add one line declaring the sweep Tier 0 and its brakes: hourly, batches of 50, and a stop after a repeated failure until the next restart.
- **If deferral acceptable, gate:** n/a.

---

## Fixed-limit contest

| Limit | Boundary | Basis | Verdict |
|---|---|---|---|
| file count | 200, a target held at each sweep | disk bound; losing a file only delays a nudge | accept as floor |
| stale age | 48 h by modification time | disk bound; safe direction | accept |
| tmp age | 1 h | a write takes milliseconds | accept |
| id length | 1,024 chars, hooks and routes agree | input bound; it is hashed | accept (`enumerable-domain`) |
| stored path | 512 chars; reason basenames 100 | prompt and file size | accept |
| file size | 4 KB trim, oldest docs first | size bound; the docs list is informational, not part of the decision | accept |
| sweep batch | 50 | event-loop protection | accept |
| legacy copy | 7 days from the move | diagnosis window | accept |

The thresholds (20, 30 min, 5 min, −10) are pre-existing and listed under Left behind.

## Experience fit

The goal comes from the Chief of Staff's assignment and PR #133: one session's nudge should come from its own work. Claude sessions get a correct per-session nudge, and the 5-minute minimum age works again. Codex sessions stop getting nudges caused by other sessions' edits and get no nudge for now. That is stated, tested and deferred (F2). There is no owner-approval or trust surface, so the trust portion doesn't apply. Nudge rates are not measured, so the improvement is inferred from the code.

## Benefit and documents (P25, P26)

The walls left are cheap: the sweep, 400 for a missing id, and the accepted race limited to calls that change values. The per-session benefit survives for Claude. On Codex the benefit is "no false nudges", in place of today's cross-session ones. The ELI16 stands on its own and is accurate ("Codex sessions stop reacting to other sessions' edits").

SUMMARY: 0 critical, 0 high, 2 medium, 2 low findings. Convergence-blocking: N (no critical or high; R6-F1 is DESIGN-class and should be fixed before the build, the rest are PRECISION).
