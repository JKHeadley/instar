# Lessons-aware review, round 13: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-13 revision). Source read at worktree HEAD `8a913a6197`.

Round 12 had no findings. I checked each change made since then against the source.

| Change | Check | Result |
|---|---|---|
| `safeRmdirSync` without `recursive` | `SafeFsExecutor.safeRmdirSync` (line ~607) wraps `fs.rmdirSync`. Without `recursive` it fails on a non-empty folder, which matches "removed only once empty". | Sound. A plain rmdir can't delete contents by accident (L12). |
| A reset sets `lastActivity` | A reset rewrites existing files, which also updates their modification time, and the sweep ages by modification time. | Consistent. A just-reset session isn't swept as stale. |
| Leftover `local/` swept by age only | Matches the earlier rule that `local/` is never removed by retirement, and only by the usual 48 h age sweep. | Consistent with P20 (no guessing who owned it). |
| Pool merge grouped by machine id | The same session key can appear on two machines with different counts, so grouping avoids collapsing them into one number. Each machine has its own `truncated` flag. | Sound (P24: nothing merged into a fabricated single value). |
| Rejoin race accepted | A revoked machine rejoining under the same id can lose one sweep's worth of nudge state. It is bounded and stated (Tests). | Accepted. The harm is a delayed nudge only. |
| Defect test is a real run | The problem statement is now worded as "expected to be refused". Tests run today's generated hook against an authenticated server and check for a 401 with a seeded count left intact. | This meets L7 (the bug-fix evidence bar): the original failure is reproduced before the fix is claimed. |

---

Lessons-aware review: no contradictions or missing engagements found. Spec respects all applicable principles + lessons.

SUMMARY: 0 critical, 0 high, 0 medium, 0 low findings. Convergence-blocking: N.
