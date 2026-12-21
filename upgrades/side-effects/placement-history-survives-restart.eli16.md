# Account Placement History Survives a Restart

**Change class:** correction — corrects: observed: account placement records still waiting in memory were lost on an orderly restart, because the server never stopped the placement history log, and an empty flush could leave later records waiting — surface: each placement record is written at once in the background, and an orderly shutdown writes what is left before the server ends

## What this is

Instar can run sessions under several subscription accounts. Each time it starts a session, it notes which account it chose. The notes show whether the accounts are used evenly. They first go into memory and are written to a file a little later.

When the server restarted in the ordinary way, nobody told this log to finish. The notes still in memory were lost. A write that found nothing to do could also leave later notes waiting.

## What changes

- Each new note is written at once, in the background. Starting a session does not wait for it.
- When the server shuts down in the ordinary way, it waits for the remaining notes to be written.
- If a write failed, the next start still says that notes may be missing.

## Known limits

A crash can still lose the last notes; the next start then says so. A note made after the log was told to stop is not kept. It has been tested with real files, not on a running agent.

## How to undo it

Revert the change. The file keeps its form and the older version reads it.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `AccountChoiceShadowLog`, `accountChoiceShadow` and its clean marker.
- **Found:** 2026-11-22, #3408 (added the placement history), 2026-11-27, #4017 (the first version of this fix, open and never tested to the end) and 2026-12-20, #4872 (a recreated session keeps its account; it does not change how the history is written).
- **Differs:** this is #4017 on current main with two corrections from its review: the stop waits for a follow-up write, and it waits for the start-up reset of the clean marker. #4017 can be closed when this lands.
