# A Test's Pretend Offline Machine Now Hangs Up After the Question, Not Before It

**Change class:** capability — ladder: not applicable: no config flag, the quota-pacing pool fan-out test drops its down peer's connection after the request arrives so Node 20 sees the close

## What this is

One test checks that, when the agent asks its other machines for their allowance readings, a machine that is offline is named as unreachable. It uses a pretend machine that hangs up on every caller. That pretend machine hung up the moment a call connected. The older of the two Node versions our GitHub checks use has a blind spot: if the line is cut while it is still setting up the call, it can fail to notice, and it waits until its own time limit. We saw this on a Mac, once in 200 tries.

On GitHub's Linux machines the test has failed since it changed on 19 December, with the answer "ran out of time" where it expects "unreachable". That fits the same blind spot, but we have not measured it there. The next checks on GitHub will show whether this was the cause.

## What changes

The pretend machine now waits for the question to arrive and then hangs up. In our tries the caller then noticed at once, 200 times out of 200. What the test checks, and every time limit, stays the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** tests that hang up on a caller to stand for an offline machine.
- **Found:** this test, and one that uses Node's plain connection directly and does not have the blind spot.
- **Differs:** the earlier change kept the pretend machine's address taken; this one changes when it hangs up.

## What to decide

No action is needed from the owner.
