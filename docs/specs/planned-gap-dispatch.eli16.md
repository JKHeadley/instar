# Planned gaps now hold the test line — Plain-English Overview

> The one-line version: when a test machine has a booked window, Local Verify now waits for it instead of starting a check that takes the machine, and starts the waiting check by itself when the window ends.

## The problem in one breath

Local Verify runs the test suite for each pull request on our own test machines, and it starts the next check about a second after a slot frees. On 6 December we added "planned gaps": a booked window on one machine, approved by a message from the session that books machine time, so a short job such as installing a new version can have the machine. But nothing in Local Verify read those bookings. So a booked install window was still taken by the next automatic check of the main branch or the next pull request, and the install had to wait or interrupt work.

## What this changes

Before Local Verify starts a check on a machine, or hands a check to a helper machine, it now asks the booking record. Inside the booked window it starts nothing new on that machine. In the lead-up to the window it starts only a check expected to finish before the window opens. Two exceptions keep important work moving: a check of the main branch still runs unless the booking was approved to hold it, and a "ladder car" (a pull request with the merge-throughput label) is held only by the window itself, never by the lead-up, so it is never held longer than the gap. A check that is already running is never stopped. Each check held back is written down once (which booking, which pull request, which commit), and Local Verify sets a timer for the end of the window so the held check starts on its own.

## New limits on bookings

A booked window is now at most 30 minutes. One booker cannot book a new window on a machine that starts less than 10 minutes after their previous window there ends, unless the Chief of Staff has sent a basis message for it. Both rules stop a booking from turning into a standing hold that starves the test line.

## Safety

Nothing happens until the booking session is named in the settings, so today nothing changes. A booking only counts if its approval message really came from that session. If the booking record cannot be read, Local Verify carries on as before and notes the problem once. A small script books, releases and lists windows with one command each. Undoing the change is a revert, with nothing to clean up.
