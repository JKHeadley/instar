# A priority filter no longer hides that a promise waits for you

## What Changed

On the Promises page, a priority filter no longer hides that another promise is waiting for you.

## What to Tell Your User

If the headline says that another promise is waiting, tap "All" to see it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, made-up promises. Filter "High", one normal promise waiting: before "Nothing is waiting on you."; after "Nothing with high priority is waiting on you, but 1 other promise is." One high and one normal waiting: before "1 promise is waiting on you."; after "1 promise with high priority is waiting on you, and 1 other." Without a filter both versions say the same. Eight new cases. Seven fail without the change: one or several promises waiting outside the filter, inside and outside, only inside, promises without a priority, nothing waiting at all, and the page itself after the last promise with high priority is gone. One passes before and after: without a filter the words are as before.
