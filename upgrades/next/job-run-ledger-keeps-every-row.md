<!-- bump: patch -->

## What Changed

The job run ledger (`job-runs.jsonl`) is no longer rewritten at every server start, only when duplicates exceed a tenth of its rows or a line does not parse, and the rewrite now goes to a temp file renamed into place. `instar job history`, `continuity` and `handoff` never rewrite it. The server shares one `JobRunHistory` instead of loading the ledger twice, `query` sorts without `localeCompare`, and a row another process appended is no longer hidden by the server's own append.

## What to Tell Your User

Echo starts a little faster, and its record of scheduled job runs can no longer lose entries when a start is interrupted or a job session looks up its history. You do not need to do anything.
