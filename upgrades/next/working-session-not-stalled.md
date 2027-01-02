# The Work page no longer calls a project stalled while its session is working

## What Changed

A tracked project whose last evidence is older than the stalled threshold now shows "Moving" on the Work page while its own session has worked within the last day, instead of "Stalled since …". Moving says that work is happening, not that something is finished. Check-judged stalls, pauses, owner waits, and unreadable or overdue checks are unchanged.

## What to Tell Your User

If a project's session has worked within the last day, the Work page now shows it as "Moving" instead of calling it stalled from older evidence. Moving says that work is happening, not that something is finished. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without this change, the two planned cases fail on their assertions: the unit case checking that a project is not called stalled from old evidence while its session is at work, and the live server case checking that the Work projects read is alive for the owner and honest about each source while showing an actively working project as Moving. The unit test checks session work within 24 hours (including 1 millisecond before the cutoff) returning Moving, and checks at 24 hours, past 24 hours, in the future, NaN, and null still returning Stalled, while keeping a check-judged stall, an owner pause, waiting-on-user, an unreadable check, and an overdue check unchanged. The end-to-end test adds an invented project ("Potting Shed") with six-day-old evidence, an open checklist item, and recent session work, asserting that the live route returns it as Moving.
