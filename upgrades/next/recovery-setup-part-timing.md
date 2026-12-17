<!-- bump: patch -->
## What Changed

The four recovery installation integration tests now record where their setup and teardown time goes, in the same test-report field that already holds their setup and body times. Each test's report entry gains `partTiming`, a count and total milliseconds for each of four parts: the installed runtime copy made in setup, the update runtime copies made in a body, the enrollment's prepare step (slot work included), and the folder cleanup after the body. Timing only: no assertion, limit, order or fixture changes. Test files only.

## What to Tell Your User

Nothing. This is internal test measurement.

## Summary of New Capabilities

None.

## Evidence

Not reproducible in dev: this adds measurement, not a fix. The need was observed in Local Verify on 16 Dec 2026. In runs 933deec0 and e3144a79, these four files took the top four places in the integration timings. Most of their setup time lay outside the slot preparation already measured, and the existing fields could not say whether it went to copying the runtime, to enrollment or to cleanup. A unit test covers the new helper: repeated calls of a part are summed, separate parts stay apart, a part that throws is still recorded and its error passes on, and the existing setup and body times are unchanged. The helper runs each part exactly once. A failing clock or metadata write only skips the sample; it never changes the part's own result or error.
