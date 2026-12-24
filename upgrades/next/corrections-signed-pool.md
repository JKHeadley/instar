# Open correction cases of another machine are listed and claimed again

<!-- bump: patch -->

## What Changed

When an agent runs on several machines, the job that investigates serious mistakes asks every machine for its open cases and claims one before it works on it. Both calls sent the asking machine's own token, which the other machines refuse. The list now uses the signed read that other pool views already use. Claiming, checking, resuming and updating a case use one new signed command, `correction-write`. The machine that holds the case answers it through its own existing route, so all its checks stay.

## What to Tell Your User

If I made a serious mistake on one machine, any of my machines can now pick the case up and work on the repair.

## Summary of New Capabilities

None. A job that could not work across machines works again.

## Evidence

On 24 December the list over all machines came back without two machines (HTTP 403) and without a third (address not approved for a token), and the job's gate had failed 54 times in under four hours. `tests/integration/corrections-signed-pool.test.ts` runs two real servers with different tokens; its cases fail on the code before this change.
