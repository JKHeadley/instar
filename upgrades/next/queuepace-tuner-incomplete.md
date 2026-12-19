<!-- bump: patch -->

## What Changed

The feedback-sorting pace tuner now follows the queue pace design rule that hours whose turnover was inferred from the snapshot (`turnover: 'incomplete'`) never count toward its eligibility. The ledger counts a worker evaluation only when the queue also reads falling-behind with those hours left out (`hourlyWindow(..., { excludeIncomplete: true })`). The tuner treats an evaluation with `workerEvaluations: 0` as not eligible: it never steps up on it, and a stepped-up tuner steps down. The display verdict, the Pace card, notices and routes are unchanged.

## What to Tell Your User

If you have turned on my feedback-sorting helper, it now adds extra runs only when the pile is behind on hours I actually measured, never on hours I had to partly guess.

## Summary of New Capabilities

None. This corrects when the pace tuner may act.

## Evidence

docs/specs/queue-pace.md §2 says a row with incomplete turnover "counts toward coverage for display but never toward tuner eligibility". On main 8bb3a9fb, `hourlyWindow` counted every `ok` row, `classifyVerdict` and `QueuePaceTuner` never read `turnover`, and the ledger's `workerEvaluations` came from the display verdict. This was found by the non-author review of the queue pace adapter fix on 2026-12-18 (tracked as CMT-5197). New unit tests cover the window option, the ledger's worker count when hours are inferred, and the tuner's refusal and step-down.
