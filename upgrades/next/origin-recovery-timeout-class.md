<!-- bump: patch -->

## What Changed

When a background model check is cut off by its own time limit, the call is now counted as a timeout in the per-feature call records. Before, the Telegram delivery diagnosis (which stops after 30 seconds) was counted as a reply the agent could not read. The Codex provider ends a cancelled call with the words "Codex exec-json aborted", and the error sorter read the word json in that and filed it as a reading failure. 7 of the 8 such failures on the Studio in four days took 30 to 31 seconds and produced no output. The sorter now checks first whether the caller cancelled the call, and if so names it a timeout. Only the label changes: the call, the 30 second limit, the error passed back and every decision stay as they were.

## What to Tell Your User

Nothing needs telling. A slow background check is now counted as slow, not as broken, so health reports read true.

## Summary of New Capabilities

None. Call records name a cancelled model call as a timeout instead of a reading failure.

## Evidence

The Studio's call records held 8 reading failures for the Telegram delivery diagnosis; 7 were 30009 to 30814 ms long with no output, which is the 30 second cap firing. Unit tests: a call whose signal was cancelled and whose provider says "Codex exec-json aborted" records a timeout; a real empty-reply failure on a call that was not cancelled still records a reading failure.
