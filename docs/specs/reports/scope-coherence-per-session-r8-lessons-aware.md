# Lessons-aware review, round 8: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-8 revision). Source read at worktree HEAD `8a913a6197`.

Foundation checked this round: `src/commands/init.ts:982` and `:1250` (how `.instar/state/` is treated for git and sync), plus the files from earlier rounds.

## Round-7 findings: status

| R7 | Title | Status |
|---|---|---|
| F1 | Cap evictions sent upstream as "[DEGRADATION]" bugs | **Resolved.** Sweep errors and evictions now go to the server log and a counter on `GET /scope-coherence` only. The spec notes that `DegradationReporter` submits even internal-only events as feedback (item 6). |
| F2 | Stale "200 sessions" sentence | **Resolved.** Bounds now says 1,000 is a target held at each sweep, not a hard ceiling. |

---

### F1: The posture is labelled "unified", but on a default install the files are machine-local

- **Severity:** medium
- **Class:** DESIGN (the spec misstates the system on a constitutional posture question, which would mislead the conformance decision). No code change is needed.
- **Index reference:** P21 (An Instar Agent Is Always a Multi-Machine Entity); P20 (Verify the State, Not Its Symbol)
- **Source doc cited by the index:** P21 entry, constitution article "An Instar Agent Is Always a Multi-Machine Entity"
- **Spec section that triggers the finding:** Multi-machine posture: "**Unified, by construction** ... Copies on different machines therefore have disjoint keys and can't conflict, whether or not `.instar/state/` is synced on a given install. A session's count is correct wherever its file is read." Frontloaded Decision 4: "Unified posture by disjoint per-session keys."
- **What contradicts/ignores the lesson:**
  - P21 separates *unified* (one entity's state, readable across its machines) from *machine-local* (which must justify itself). Disjoint keys prove only that copies can't **conflict**. That is a no-fork property, not unification.
  - On a default install `.instar/state/` is excluded from git as "Instar per-machine state" (`init.ts:982`, also `init.ts:1250`). So a session's file exists only on the machine that ran it.
  - Machine B can't read machine A's sessions. The unscoped `GET /scope-coherence` on one machine lists only that machine's sessions. A session that moves machines starts from zero, which the round-6 text said honestly and this round removed.
  - "Correct wherever its file is read" is true only because the file isn't read anywhere else.
  - The relabel avoids the closed justification list by naming the state something it isn't. That is the symbol-for-state pattern P20 names, applied to a posture declaration.
  - The real-world cost is small: only a later nudge after a move. That makes an honest declaration cheap. It is not a reason for an inaccurate one.
- **Required resolution:** Rewrite the posture section to say what happens, then pick the posture honestly.
  1. State the behaviour: the files sit in `.instar/state/`, which a default install keeps per machine. Each machine sees only the sessions it runs. A session that moves to another machine starts from zero, which delays a nudge and never causes a false one.
  2. State the no-conflict property separately: disjoint per-session keys mean that installs which do sync `.instar/state/` can't fork or overwrite a session's count.
  3. Then do one of the following.
     - Cite the precedent that already covers this class. Per-session files in the same per-machine directory, for example `state/sessions/<id>.json`, already have a recorded posture, and this is the same class. Show where that posture is recorded.
     - Or, if no recorded posture exists for per-process scratch state, say plainly that it is machine-local, that none of the closed justifications fits, and route the posture question to the gate or the owner as P21 requires. Don't call it unified.
  4. Drop "Unified" from Frontloaded Decision 4, or reword it to match.
- **If deferral acceptable, gate:** not a deferral; this is a wording and declaration fix.

### F2: The synced-install case is described as harmless, but its two costs aren't named

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P25 (name what a choice costs); P19
- **Source doc cited by the index:** P25 entry
- **Spec section that triggers the finding:** Multi-machine posture: "If an install syncs `.instar/state/`, the per-session files sync like the shared file does today. They are small, and the sweep bounds them."
- **What contradicts/ignores the lesson:** On an install that syncs this directory, two costs appear, neither named.
  - Each machine's sweep and the `record` route's 1,000-session count include the other machines' files. One machine can evict another's idle-by-local-modification-time sessions, and the deletion syncs back. That only delays nudges, so it is safe, but it is not "like the shared file does today".
  - Up to 1,000 small files changing on every counted tool call add steady churn to whatever does the syncing, compared with one file today.
- **Required resolution:** Add one sentence naming both effects and their safe direction. Or, if the sync path in use (git-sync) already excludes `.instar/state/`, say that and drop the conditional.
- **If deferral acceptable, gate:** n/a.

---

## Fixed-limit contest

No change from round 7. All limits are accepted with stated or evidenced bases (1,000 sessions, measured; 48 h; 1 h tmp; 1,024-char id; 512/100-char paths; 4 KB; batches of 50; summary of 200 with `truncated`; 7-day legacy copy). The pre-existing thresholds are listed under Left behind.

## Experience fit

Unchanged. Claude sessions get correct per-session nudges, and the 5-minute minimum age works again. Codex sessions go quiet, with a tracked follow-up due for review on 6 Dec. There is no approval or trust surface.

## Benefit and documents (P25, P26)

The walls are cheap and the per-session benefit survives them. The ELI16 is accurate and stands on its own. F1 is a misstatement in the posture section, not in the ELI16.

SUMMARY: 0 critical, 0 high, 1 medium, 1 low findings. Convergence-blocking: N by severity. R8-F1 is DESIGN-class (a wording fix to the posture declaration, no behaviour change) and should be fixed before the conformance gate relies on it.
