<!-- bump: patch -->

## What Changed

Three faults in how the agent follows through on open promises (CMT-2821, from a 6 December audit) are fixed.

First, the promise follow-through could never tell when the session that made a promise had been restarted or replaced. The server never gave it a way to read a session's identity, and new promises were never stamped with the identity of the session that made them, so that check never ran. The server now passes the running session's own id (the same id the window runtime registry already matches promises against), and a new promise is stamped with the id of the session serving its conversation when the caller gave none.

Second, every attempt to bring a promise's session back was recorded as failed, even when it worked. Two causes: with no session identity there was nothing to confirm the new session against, and after asking for the revive the follow-through never scheduled its next check, so the result was only decided after a server restart. The next check is now scheduled (no sooner than the settle window and the escalation floor), and a revive that brought a live session back is recorded as confirmed.

Third, one sweep of the waiting-on-something-outside check could raise any number of operator notices at once. One sweep now raises at most 3 (set promiseBeacon.maxUserOutputPerSweep to change it). The rest wait for the next sweep. They are never dropped, and the number held back is logged.

## What to Tell Your User

When I promise to come back to you and the session working on it gets restarted, I can now notice and pick it back up properly, and when that works it is recorded as working. If many promises are stuck waiting on something outside at the same moment, you now get a few notices at a time instead of a flood. The rest follow on the next check.

## Summary of New Capabilities

None. Existing promise follow-through now sees session restarts, records revives truthfully, and limits how many notices one sweep sends.

## Evidence

Unit tests: PromiseBeacon-escalation.test.ts (same-epoch no-revive, re-arm after a spawned revive, no re-arm after a give-up, full revive flow recorded as confirmed, no-epoch-source confirm and fail), promise-beacon-external-block-governor.test.ts (cap of 3 with the held items surfacing on the next sweep, exactly at the cap, config override, dry run not counted), CommitmentTracker.test.ts (epoch stamped, caller wins, no topic, no session, throwing resolver, no resolver), and promise-beacon-session-epoch-server-wiring.test.ts (server.ts passes the epoch source and the creation stamp).
