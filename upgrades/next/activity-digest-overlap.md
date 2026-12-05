<!-- bump: patch -->
## What Changed
The session-activity summariser (the background job that writes short summaries of what each running session did) no longer re-summarises the same work. Its periodic scan runs one at a time: a scan that outlives the 30-minute timer used to overlap the next, and both read the same old progress and paid for the same windows again. Each session's progress is now saved as soon as it is made and never moves backwards. A session whose screen has not changed and whose conversation has no new message costs no model call. The screen snapshot joins the newest window instead of sitting alone in a window with no length, and a window that already has a summary is never sent to the model again. A first summary of a new session no longer re-reads the topic's messages from before that session started.

## What to Tell Your User
The background summaries of your sessions were costing far more than they should: on the busiest machine they used about 200 million model input tokens a day, mostly re-summarising work that had already been summarised. That waste is gone. The summaries themselves stay the same, and you do not need to do anything.

## Summary of New Capabilities
No new capability. The existing session summariser now skips sessions with nothing new, so it spends model calls only on new work.

## Evidence
Studio data, 2026-12-03: 12,638 summariser calls and 197.7M input tokens in 24 hours; one scan ran 17:12 to 17:44 (longer than its 30-minute timer) and wrote 181 summaries across 28 sessions; in the last day 168 summaries had a window with no length and 165 shared a start with another summary of the same session. Unit tests reproduce each cause (overlapping scans, the never-true activity check, the zero-length snapshot window, repeat windows calling the model, older topic history) and pass with the fix; the existing summariser, partitioner and episodic memory tests still pass.
