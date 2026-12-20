# A Test's Pretend Offline Machine Can No Longer Lend Its Address to Another

**Change class:** capability — ladder: not applicable: no config flag, the quota-pacing pool fan-out test keeps its down peer's port held so no later server can reuse it

## What this is

One test checks that, when the agent asks its other machines for their allowance readings, a machine that is offline is named as unreachable and a machine that sends bad data is skipped. It made the offline machine by starting a small server and shutting it at once. The system can hand that freed address straight to the next server the test starts, the one sending bad data. Then both pretend machines are really the same one, and the test fails for no real reason.

## What changes

The offline machine's address stays taken by a listener that hangs up on every caller, so the agent still sees it as unreachable and no other server can get it. If the check fails, it now prints both addresses. What the test checks is the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** tests that free an address to stand for an offline machine.
- **Found:** this one case.
- **Differs:** the address is kept, not freed.

## What to decide

No action is needed from the owner.
