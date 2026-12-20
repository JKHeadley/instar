# A Change Held by a Helper That Went Away Is Taken Back After 10 Minutes

**Change class:** correction — corrects: observed: an accepted ordinary PR on a peer that went away (an M5 outage) waited out the 60-minute run bound before running anywhere else — surface: Local Verify takes such an attempt back after 10 continuous minutes of failed polls when the travel fallback is explicitly on for that peer, and runs it on the coordinator

## What this is

The Studio, which coordinates testing, can send a change to a helper machine, such as the M5 laptop, to test it. If that helper accepts the change and then disappears, for example because the laptop was closed or left the network, the Studio kept waiting for its answer until the hour-long limit for one test run. Meanwhile the change could not be tested anywhere else. Main-branch checks already had a five-minute rule for this case; ordinary changes did not.

## What changes

The Studio takes an ordinary change back from a silent helper when all of these are true:
- the helper accepted it;
- every check for its result has failed, without a break, for 10 minutes. A pause in the Studio's own checking starts the count again, and so does any answer from the helper, even one the Studio cannot act on yet, or a restart;
- the operator's dispatch setting says the travel fallback is on for that helper: the setting is on, names that helper as preferred, and has "hold ordinary changes for it" set to off, explicitly. A missing setting does not count.

The helper merely looking unhealthy is not enough.

When it takes the change back, the Studio:
- reads its lease again, and does nothing if the lease was lost, moved or renewed at a new number;
- saves to disk, first, that the change is taken back and will never be sent to a helper again. If that save fails, it changes nothing and tries again on the next check, and the old one-hour limit still applies;
- only then asks the helper to cancel;
- runs the change itself.

A late answer from the helper is ignored. Main-branch checks, stacked changes, trial runs and helpers that keep answering are unchanged.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the coordinator's result poll in LocalVerifyService, PEER_LIMITS, and the existing take-back for main checks (main-peer-silent).
- **Found:** on 19 Dec 2026 an M5 outage held one accepted change for close to an hour; main checks are taken back after 5 minutes of silence, ordinary changes only at the 60-minute run bound.
- **Differs:** ordinary changes now get a take-back too, but only after 10 unbroken minutes of failed checks while the travel fallback is explicitly on, and with a lease re-read before the take-back.
