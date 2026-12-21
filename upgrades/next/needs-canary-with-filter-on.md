# The Needs You self-check also runs with the filter on

<!-- bump: patch -->

## What Changed

The Needs-you list has an hourly self-check, the canary: a made-up need travels the real read and must come back. With the owner-admission filter on (`needsYou.ownerAdmission.enabled`), the server never started it, and `GET /needs/canary` answered 503. It now runs whether the filter is on or off.

With the filter on, the list is served in two formats: the console asks for the newer one (`in-place-v2`) and older clients read the first one. One run makes the trip in both, and it is good only when the need came back in each. The notice names the newer format when that is the one that failed. With the filter off it reads one format, as before. In both cases it now also checks that the count matches the rows; before, any count of 1 or more passed.

The canary's own trip is not counted as a client reading its list, so it adds no `negotiated-owner-read` evidence. No setting changes.

## What to Tell Your User

None. The self-check is never shown; two missed runs in a row raise one notice, as before.

## Summary of New Capabilities

None.

## Evidence

Read in the 1.3.2318 package on 21 December, before the filter was switched on: the routes file started the timer only when the filter was off. The new end-to-end test boots the server with the filter on, starts the check the server itself scheduled, and reads a good run back through `GET /needs/canary`; on the old code that route answers 503. Unit tests lose the need in one format at a time, and each loss is a miss.
