<!-- bump: patch -->
## What Changed
When another machine in your pool turns down this machine's sign-in on a call (its credentials no longer match), work placement now leaves that machine out until a call to it succeeds again. The placement preview shows that machine as not eligible and says, in plain words, that it refuses this machine's calls and when the last refused call happened. The first refusal also raises one alert for that machine; further refusals do not repeat it, and the alert clears by itself once a call to that machine works again.

## Why
A machine that refuses this machine's credentials still reports itself online and idle, so placement kept choosing it because it looked free, and every start sent there failed. Nobody was told: the problem was found only because a start failed.

## What Stays the Same
Placement is unchanged for every machine whose calls are accepted. A timeout, a dropped connection, a server error or an ordinary refusal by a route (such as a missing confirmation header) does not mark a machine as refusing. Nothing is written to disk: a restart forgets the record, and the next refused call records it again.

## What to Tell Your User
If one of your machines stops accepting this machine's sign-in, I now stop sending work to it straight away instead of letting each start fail, and I tell you once that its credentials need repair. When that machine accepts calls again, it goes back into use by itself.

## Summary of New Capabilities
Placement (the preview, placed helper starts and agent session placement) skips a pool machine whose last authenticated call was refused, with a plain reason on its preview row; one alert per such machine, cleared on its next successful call.

## Evidence
Unit test tests/unit/placement-skip-refused-peer.test.ts: a 403 bad-token reply through the pool dial marks the peer refused and the caller still gets the reply; a later successful call clears it; a 500, a route 403, a timeout and a refused connection mark nothing; a 401 to a call without credentials marks nothing; repeated refusals raise one alert, recovery clears it, and a new refusal raises it again; the record is bounded; the preview leaves a refused idle peer out for standard and heavy work with the plain reason, and chooses it again after a successful call; agent session placement also skips it.
