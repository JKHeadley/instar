# Test runner witness error classification

The witness claim distinguishes an exclusive link collision from a filesystem error at both the initial claim and the reclaim retry. Only the collision is evidence that a slot is occupied. For a permanently unwritable rendezvous, filesystem errors go to the existing degraded admission path. The Vitest warning reports whether a witness was written.

This restores the existing fail-open design in contexts where the witness directory already exists but is unwritable. Tests in those contexts can run without shared scheduling. This change does not grant permissions or move the host-wide lock. Genuine full witness slots still raise the capacity error. Processes with a writable rendezvous continue to use the same lock, provider and admission policy.

The read-only witness regression reproduced eight false occupants before the fix. After the fix, 137 targeted tests passed, including the full witness ceiling tests. A real Codex CLI 0.172.0 workspace sandbox also ran the corrected Vitest global setup and passed all six targeted tests while reporting an unavailable witness. Identity and an independent reviewer concurred on the three-file implementation diff. The shared-directory cutover is tracked separately as ACT-1597. Reverting the patch restores the previous error classification.

## Second-pass review

**Reviewer:** Codex subagent `/root/test_lock_review` (read-only independent pass)

**Result:** Concurred. The initial and retried witness operations distinguish a genuine exclusive-link collision from a filesystem error. Genuine contention still takes the existing reclaim or refusal path. The regression uses an existing read-only witness directory, and the independent reviewer verified the implementation diff against e8268d6b. Identity concurred independently in handoff 9f048544 on the same implementation diff, SHA-256 `0a915cd783634244df3fbf64d6e30bd6b363fb102796397da6b9a825c45878b7`.
