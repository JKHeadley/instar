# Lessons-aware review, round 14 (convergence check): scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-14 revision). Source read at worktree HEAD `8a913a6197`.

Rounds 12 and 13 had no findings. I checked each change made since then.

| Change | Check | Result |
|---|---|---|
| Full summary shape in item 7 | `{ version: 2, scope: "machine", resolver, truncated, counters: { evictions, sweepErrors, skips }, sessions: [...] }`. Every field an earlier round asked for is now present: the resolver outcome, the eviction and error counters, and the `truncated` disclosure. | Sound (P24: a cut list is disclosed in the data itself; P20: unknown states are visible). |
| Per-session GET contract | It returns `key` (the hash), not the raw id. `exists: false` is reported apart from a reset-to-zero session (`exists: true` with `resetAt`), so "never edited" and "reset" can be told apart. A missing checkpoint file gets defined defaults. | Sound (P20: absence isn't confused with a real state). |
| Files created only on the first depth increase | A doc read or a grounding call on a session with no file changes nothing, so no file is written. That matches "write only on change". The only thing lost is the informational `sessionDocsRead` from before the first edit. | Consistent; the loss is not part of any decision. |
| Pool merge groups by the authenticated peer | Each machine is identified by the peer the pool read actually contacted and authenticated. Any machine id inside the peer's body is ignored, so a peer can't claim another machine's slot. A peer whose `resolver` is not `ok` or `local` shows as unknown with its reason, never as zero. | Sound (P20 mode B: identity comes from a channel the subject can't write into). |
| rmdir only on an empty listing | `safeRmdirSync` runs without `recursive`, and only when the sweep's own listing shows the folder empty. A folder holding a foreign file is kept and counted as a skip ("kept: holds other files"), not retried as an hourly error. | Sound (L12 containment; P19: no hourly failure loop). |
| Contingency if the 401 doesn't reproduce | If the real run shows the reset succeeding, the problem statement and the test are corrected to match what happened. The design holds either way, because the shared count is a defect whether or not the reset works. | This meets L7 (the bug-fix evidence bar): the claim follows the observed run, not the theory. |

---

Lessons-aware review: no contradictions or missing engagements found. Spec respects all applicable principles + lessons.

SUMMARY: 0 critical, 0 high, 0 medium, 0 low findings. Convergence-blocking: N.
