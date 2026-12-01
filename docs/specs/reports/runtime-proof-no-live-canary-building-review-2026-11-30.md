# Building family re-audit: Mac Mini canary correction (2026-11-30)

PR #4060's Building audit (2026-11-28, docs/audits/runtime-proof-no-live-canary-building-2026-11-28.json, area 8aaf2003adf8) went stale when the 2026-11-29 commits corrected the G4 delivery-canary facts in two articles: *A Refusal Stays a Refusal* and *Runtime End-to-End Proof*. A recheck found the canary scheduled every 30 minutes on the Mac Mini only, where it runs only while that machine holds the lead role. The earlier text said it was scheduled nowhere.

## Review

Independent reviewer: a fresh Claude Code subagent with no prior context. It read the delta, the full registry and the 2026-11-28 report.

- **Round 1 — changes needed.** No rule, countdown, enforcement claim or floor changed, and the UNENFORCED SUB-OBLIGATION still read as unmet. Four findings, all fixed:
  1. "Canary failures are designed to alert once" weakened a duty. Restored "Canary failures alert once, to the consolidated alerts surface", and recorded that the Mini canary does not meet it as of 2026-11-29 (0 alert delivery attempts).
  2. "Only the machine holding the lead role runs the scheduler" was stated unconditionally, but src/scheduler/JobScheduler.ts:423 enforces it only with the lead-role guard on. Now qualified: "With the scheduler's lead-role guard on".
  3. The Refusal article listed the canary inside the structure that prevents the failure. Added "and is not part of that structure".
  4. Undated "today" wording. Now dated 2026-11-29.
- **Round 2 (same reviewer) — accepted.** Two optional notes. The opening "today" is now dated "as of 2026-11-29". The other "runs only while that machine leads" phrasings rest on the qualified Rule sentence and were left as they are.

## Verdict

Building family accepted at area aef12e8db655883047612b36aa0cd809b1ac68fbd0622f82f9b29c9fe6504743. No rule, obligation or floor changed; this was a factual correction only. The refResolutionFloor is unchanged.
