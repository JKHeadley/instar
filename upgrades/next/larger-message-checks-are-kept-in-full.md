# A check of an outgoing message is kept in full, not only the very short ones

## What Changed

Checks of outgoing messages are kept in full on the same computer whenever the whole row fits into its existing limit, so they can be repeated and judged later.

## What to Tell Your User

Nothing to do. When your agent's message checks are judged later, the ordinary ones are there too.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The inputs marked as too large had 49,372 to 53,504 bytes, and their rows 1,693 to 2,311 bytes without them. Together that is under 56,000 bytes, so all of them would have been kept. After the installation, kept and left-out ones are counted for some hours. With the real log written to a temporary folder: an input of 53,500 bytes and one of 62,000 bytes are kept, read back from the file, and give exactly the same question to the model again. One of 59,000 bytes with a message whose separate copy alone takes 19,000 bytes is left out: the row then says 'capture-oversize' with its size, and the message, the marker for put-off work and the number of the row are still there. In all three the row stays within its limit.
