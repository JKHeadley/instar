<!-- bump: patch -->
## What Changed
When a local verify run retries a test file alone and it passes, the run can still end green. If that file's failure was not one named test (a test or hook timeout, or an error in the file itself), its run log held no failure line: only named failures wrote a full failure line there, and a green run keeps no failure evidence file. (The run's record entry for the retried file carries a 400-character first message, but that is not in the run log people read afterwards.) The run log now also keeps the first failure message of such a file, bounded to its last 1,000 characters.

## Why
On 12 December the quiet main check retried five files and ended green. Two of them failed without a named test, and their run log held no line saying what failed. Without that text, a retry cannot be attributed to a cause.

## What Stays the Same
Nothing reads the new line to decide anything: the outcome, the retry budget and which files are retried are unchanged. Named failures still write their full failure lines as before.

## What to Tell Your User
Nothing needs telling. This keeps a little more diagnostic text in the verifier's own log.
