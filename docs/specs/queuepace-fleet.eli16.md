# Queue pace goes to every agent

**Status, 19 December:** the three counting mistakes a review found are fixed, and the numbers have been read again. The mistakes were: actions opened and closed inside an hour, a feedback report put on hold twice, and finished improvement items counted as abandoned. The bar itself stayed the same.

## What this is

Every agent has piles of work: promises it made, improvements it queued for itself, and on some agents feedback reports to sort and fix. Queue pace is a small hourly tally. For each pile it counts what came in and what got done, and says in plain words whether the pile is shrinking, holding, or falling behind, and if it is behind, why (waiting on a person, out of quota, a fixed limit, or the worker itself). You read it at `GET /queue-pace` or on the console's Pace card.

Until now it ran only on development agents such as Echo. Every other agent had it switched off.

This change switches it on for every agent.

## What actually changes on a normal agent

The agent starts writing its own tally file once an hour and can answer "are we keeping up?" from numbers. That is all. The two parts that could act on their own keep their own switches, which this change does not touch:

- the pace tuner, which can ask the feedback sorter for an extra round, stays off by default and in practice mode even when on, and
- the attention items, which would tell the owner a pile is stuck, stay in practice mode by default: they write a "would have raised" line and send nothing.

So no new message, no model call, and no subscription use. Most fleet agents have no feedback pipeline, so they measure only their promises and self-improvement items.

## Why it is safe now

On Echo it wrote 1,350 hourly rows in the last 14 days (bar 1,000), and 99.1% of them measured cleanly (bar 90%). Its own honesty check, count drift, is the share of hours where its count did not match the owner's count. It was 0.9% (ceiling 5%), and every one of those hours is from before the fixes.

Most of those hours were quiet, so the busy hours matter more. We took 337 past hours and ran them again through the fixed code. In the 90 busy hours for improvement items and feedback sorting, the old code got 13 wrong and the fixed code got none wrong. This proves the known mistakes are gone; it cannot rule out a new kind. One limit remains: when a feedback report comes back without a time stamp, the tally infers the return and marks that hour as incomplete.

Both review model families recommended the move on 14, 16 and 18 December.

## How to undo it

Set `queuePace.enabled` to false in the agent's config and restart it; the route then answers 503 and nothing more is written. For every agent at once, revert the code: nothing was saved to anyone's config, so there is nothing to undo there. No data needs repair. If count drift rises above 5% on the ladder, that is the signal to switch it back.

## What to decide

Nothing for the owner. This is the fleet step the queue-pace spec planned.
