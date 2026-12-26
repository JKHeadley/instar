# Return the send result before writing its HTTP response

## What Changed

The server calculates the result of sending a message before the HTTP adapter writes it. The checks, message send, response status and response body stay the same.

## What to Tell Your User

No action is needed. Sending and replying work as before.

## Summary of New Capabilities

None. This is a source-only extraction.

## Evidence

Source-only extraction: 114 lines added and 101 removed. No red run by plan; the same four exact comparisons are green on the old and new source. The broad caller run passed 657 unit, 352 integration and 117 lifecycle cases, none pending. A later test-only correction updates an older wiring assertion that expected the previous variable name; no source changed. The broad run on 92381022 and final comparison on ad5c98e0 use identical member source. The replacement test head 9d53636b changes only the older wiring test expectation from res.statusCode to answerResult.status. The focused replacement receipt is scr-jplainresult6G-d04e9be0: 38 unit, 14 integration and 49 lifecycle cases passed, none pending. The original four comparisons are green on both sources. Suites overlap; counts are not added as unique cases. The full landing run remains required.
