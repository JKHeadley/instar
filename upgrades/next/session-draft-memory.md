<!-- bump: patch -->
## What Changed

SessionActivitySentinel removes the final framed input box before dividing captured text into work for a summary. The upper border can include a title. The lower border must be a plain rule.

## What to Tell Your User

I leave drafts and suggested replies in the open Claude input box out of session summaries. I still include requests you sent.

## Summary of New Capabilities

This corrects existing behavior. No new setting is required.

## Evidence

Two reports on 19 December 2026 describe one session summary attributing an ignored suggestion to the user. The test inspects the text sent for summarization for both plain and titled boxes. It checks a multiline suggestion, an earlier request and a submitted request with no open box.
