# The pace tuner only acts on hours it actually saw

## What this is

Queue pace keeps an hourly tally of whether each pile of work is shrinking or growing. For the
feedback-sorting pile there is an optional helper, the tuner, that can add an extra sorting run
when the pile keeps falling behind because the worker is the bottleneck. The tuner is off by
default, and when someone turns it on it starts in a practice mode that only records what it
would do.

Some hours in the tally are partly guessed. When the feedback store returns a report to the queue
without recording when, the tally can only infer that it came back, and it marks that hour as
"incomplete". The written design says those guessed hours may count toward what the card shows,
but never toward the tuner's decision to act. The code did not follow that rule: the tuner looked
at the same verdict as the card, guessed hours included.

## What changes

The tuner now gets its own check. Before an hour can count as a reason to add a run, the pile must
also be falling behind when the guessed hours are left out entirely. If the pile only looks behind
because of guessed hours, the tuner does not step up, and an already stepped-up tuner steps back
down. What the card shows does not change.

## Why it matters

A helper that adds work should only act on what it really measured. The next queue pace fix counts
more triage hours as guessed rather than as errors, so this rule has to hold before that fix reaches
an agent whose tuner is on.

## How to undo it

Revert the change. It adds one small optional note to each saved pace evaluation; older code simply ignores it, so nothing needs converting either way.

## What to decide

Nothing for the owner.
