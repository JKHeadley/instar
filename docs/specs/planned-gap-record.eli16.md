# Planned gaps — Plain-English Overview

> The one-line version: a test machine can now carry a booked time window, written ahead of time and approved by the scheduling session, that ends by itself and that the test queue can read before starting the next check.

## The problem in one breath

Local Verify is the part of Instar that runs the test suite for each pull request on our own test machines. It starts the next check the moment a slot frees up, usually in under a second. So when someone needs a machine to themselves for a short job (for example, a 25-minute fixture test), saying "I'll take it when the current check finishes" never works: by the time anyone can act, the next check has already started. Three booked windows were lost this way on one evening.

## What already exists

- **Peer drain** — tells one helper machine to stop taking new work right now, until someone lifts it. It cannot start at a future time, and it does not cover the main machine's own checks.
- **Holds on a single pull request** — keep one pull request out of the queue. They do nothing about other pull requests that arrive later.
- **Fences** — take a machine out of the test line entirely. A person has to put it back.

None of these can say "this machine is booked from 3:00 to 3:30 for this job".

## What this adds

A small record on disk, one row per booked window. Each row says which machine, when the window starts and ends, what it is for, how long the job is expected to take plus a stated margin, and which message booked it. Shortly before the window, a "drain" period starts: only checks expected to finish before the window opens may start, so nothing runs into it.

## The new pieces

- **The record and its helper** — the scheduling session books and releases windows through one helper. The helper refuses a booking whose length does not add up, overlaps another window on the same machine, or has already ended. Every change is written to a log.
- **The admission answer** — a single function that, given the record, a machine and a time, says "start" or "wait, because of this booked window". The queue itself will call it in a separate change owned by the throughput owner. Until then the record is visible but holds nothing back.
- **A read-only page** — anyone with the agent's access key can list the booked windows, the rows that do not count and why, the checks held back so far, and how many minutes each machine was booked each day.

## The safeguards

**A row nobody booked cannot hold a machine.** A row only counts if a delivered message from the configured scheduling session opens with a line saying `BOOK` and the booking number, and names that exact machine, window and drain start. A message that only mentions the window, such as a cancellation, does not count. A hand-written row nobody booked is shown as "ignored", with the reason. Holding the main branch's check also needs a separate message from the Chief of Staff's session that opens with its own `HOLD-MAIN` line. Two bookings that overlap on one machine, which only a hand edit can produce, both stop counting. (Anyone who already holds the agent's access key could fake such a message, the same as for every other change they can make, so this is a guard against mistakes, not against the key holder.)

**A forgotten window cannot jam the queue.** Every window ends by itself at its end time, and no window may be longer than 24 hours. An early release takes effect at the release time given and can never stretch a window.

**A broken file does not stop all testing.** If the record cannot be read, checks keep running, and the page and the decision both say the record is unreadable, so the problem is visible instead of silent.

**Merged code keeps getting checked.** The check of the main branch is never held back unless the window was specifically approved to hold it.

**Heavy booking gets noticed.** If a machine is booked for more than four hours in one day, the page flags it for the twice-weekly cost review. The flag never blocks a booking.

## What ships when

This change ships the record, its expiry, the approval check, the admission function and the page. The queue starting to honour the record is a separate change, reviewed with its owner on Sunday afternoon.

## What you actually need to decide

Nothing. This is agent-approved work with no new setting turned on by default: no window counts until a scheduling session is named in the configuration.
