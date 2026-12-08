# Script supervision census repair

## Summary

Tier 1. This is a reversible scheduler bug fix in the existing script admission and hold-release paths. The screened change covers nine runtime and test files. The scheduler retains the authority to decide whether a job runs. The snapshot reader supplies evidence of a complete ledger prefix.

## Effects

For script jobs configured to use a script, a census failure records a skipped run at admission instead of projecting the job into a Claude session. Deliberate opt-outs and existing per-slug hold behavior retain their established routing. A failed census is retried at the next fire at least 60 seconds later; fires inside that window are skipped and not re-queued, so a job whose only fire lands there waits for its next scheduled time. A census exception records the durable write-failed hold against the job that started that census load. During a successful snapshot the reader yields between chunks and journal comparison batches. Appended records past the captured boundary stay available on the next read; a partial row and observed rewrite refuse the current census. The existing hold-release endpoint now waits for its census and refuses a changed hold.

The startup census runs without blocking start(). Until it has loaded, the job list reports a script job's runner as `census-unavailable`, and a scheduled fire of that job waits for the same census rather than skipping. A skip happens only when the census load fails (and inside the 60-second window after a failure), and it is recorded with the census as the reason. A read-only standby never loads the census, so its job list shows `census-unavailable` for script jobs where it used to show `session-rollback`; its role guard still refuses the fire. When an operator turns a script job on while the server is running, the census loads at that job's first fire, not at the config change. Until then the job list shows `census-unavailable` for it; nothing runs on the wrong route and nothing is skipped. The two tests that read the job list right after start now wait for the census before they assert.

There is no ledger rotation or state migration. The change does not add a route, credential, or permission. A source revert and normal deployment restore prior scheduler behavior. Existing saved run records remain compatible.

## Evidence

The Studio had 111,293 distinct non-side rows against the scheduler's 100,000 limit. Mini receipt 2873cbbd on 18a730d0 records 47 unit tests, four lifecycle tests and a passing typecheck. The fixtures cover both sides of the previous limit, a due script with no fallback session on census failure, concurrent append and rewrite, and retained holds after interrupted or partial records. Identity 030f93f9 concurred on the screened runtime and test paths.
