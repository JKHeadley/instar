# Lessons-aware review, round 7: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-7 revision). Source read at worktree HEAD `8a913a6197`.

Foundation files checked this round: `src/monitoring/DegradationReporter.ts` (what `internalOnly` gates), and the routes, registry and generated hooks reviewed in earlier rounds.

## Round-6 findings: status

| R6 | Title | Status |
|---|---|---|
| F1 | The writing `GET /check` can't be classified | **Resolved.** `/check` becomes read-only (item 7): it no longer calls `recordCheckpointShown()`, and a test asserts it writes nothing. The checkpoint file keeps its one hook writer. |
| F2 | The Codex follow-up isn't tracked | **Resolved.** It becomes a tracked commitment at approval, with a reviewer, a 6 Dec review date, and its id in the PR description (Left behind). |
| F3 | "One writer each" overstated; reset creates files | **Resolved.** Item 1 now says "one hook writer", names the server's `record` and `reset` writes, and a reset clears only files that already exist. Files are created only by a counted change or a shown checkpoint. |
| F4 | Sweep errors would reach the operator | **Resolved.** Reports use `internalOnly: true`, which suppresses the Telegram alert (`DegradationReporter.ts:888`) and the remediator (lines 573, 630, 1110). The sweep is declared Tier 0, with its brakes: an `unref()`'d timer, no overlap, batches of 50 and the session cap. |

---

### F1: Cap evictions are sent to the instar feedback pipeline as "[DEGRADATION]" bugs

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P17 (Bounded Notification Surface); P20 (a report must describe the real state)
- **Source doc cited by the index:** P17 entry
- **Spec section that triggers the finding:** item 6, "Sweep errors and cap evictions are logged and reported to `DegradationReporter` with `internalOnly: true`".
- **What contradicts/ignores the lesson:**
  - `internalOnly` gates the Telegram alert and the remediator. It does not gate the feedback submission: `reportEvent` calls `feedbackSubmitter` for any unreported event (`DegradationReporter.ts:849-877`), with the title `[DEGRADATION] <feature>` and the text "A feature fallback was activated, indicating the primary path is broken."
  - A cap eviction is expected behaviour, which the spec itself calls "a later nudge, never a false one". On any agent that passes 1,000 sessions in 48 hours, every sweep would send a false "broken path" bug to the maintainers.
- **Required resolution:** In item 6, report only sweep *errors* to `DegradationReporter`. Record evictions as a log line or a counter in the summary `GET /scope-coherence` response, for example `evictedAtCap`. Or confirm that internal-only events skip the feedback submitter, and say so.
- **If deferral acceptable, gate:** n/a.

### F2: A stale "200 sessions" sentence contradicts the new 1,000 target and its measured basis

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P26 (Documents Stand on Their Own)
- **Source doc cited by the index:** P26 entry
- **Spec section that triggers the finding:** item 6, Bounds: "More than 200 sessions active within 48 hours on one machine would be unusual".
- **What contradicts/ignores the lesson:** The bullet before it sets the target at 1,000 sessions on a measured basis: 836 distinct transcripts changed in 48 hours on one agent home. The leftover sentence says the opposite, that more than 200 is unusual.
- **Required resolution:** Change it to "More than 1,000 sessions that edit within 48 hours on one machine would exceed the measured peak (836); above that, the oldest lose their count …".
- **If deferral acceptable, gate:** n/a.

---

## Fixed-limit contest

| Limit | Boundary | Basis | Verdict |
|---|---|---|---|
| session retention | 1,000, held at each sweep | measured: 836 transcripts changed in 48 h on one agent home; losing a session only delays a nudge | accept (evidenced) |
| stale age | 48 h by modification time | disk bound; safe direction | accept |
| tmp age | 1 h | a write takes milliseconds | accept |
| id length | 1,024 chars, hooks and routes agree | input bound; it is hashed | accept |
| stored path / reason basename | 512 / 100 chars | file size; prompt readability (basis stated) | accept |
| file size | 4 KB trim, oldest docs first | the docs list is informational, not part of the decision | accept |
| sweep batch | 50 per yield | under 50 ms per batch (basis stated) | accept |
| summary GET | 200 entries, with `truncated: true` | readable summary; disclosed in-band (P24 satisfied); per-session detail available by `sessionId` | accept |
| legacy copy | 7 days from the move | diagnosis window | accept |

The thresholds (20, 30 min, 5 min, −10) are pre-existing and listed under Left behind.

## Experience fit

Unchanged from round 6. Claude sessions get a correct per-session nudge, and the 5-minute minimum age works again. Codex sessions stop getting nudges caused by other sessions' edits and get none of their own until the tracked follow-up ships. There is no owner-approval or trust surface. Nudge rates are not measured, so the improvement is inferred from the code.

## Benefit and documents (P25, P26)

The walls are cheap and don't overlap, and the per-session benefit survives them. The ELI16 stands on its own and is accurate. F2 is the one internal inconsistency.

SUMMARY: 0 critical, 0 high, 0 medium, 2 low findings. Convergence-blocking: N (both are PRECISION; nothing DESIGN-class remains from this lens).
