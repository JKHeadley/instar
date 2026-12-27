# A machine without a tunnel address also learns which messages are answered

## What Changed

A machine that announced an address but has no stored tunnel address now gets the notes about answered messages, the copy of the running conversation and requests for private pages. In a planned handoff the answer goes to the machine that began it; before, it went to the first machine in the list.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two made-up machines with real keys: the first sends a signed note over real HTTP to the second, which has only announced an address. The note arrives and the message counts as answered there. After the second is revoked, the next note does not arrive. Five checks fail without the change. A machine with a stored address keeps it and stands first, whether or not it also announced others. A machine without any address is skipped as before. While the address finder is not there yet, only stored addresses are used. A key that cannot be read never removes a machine from the list.
