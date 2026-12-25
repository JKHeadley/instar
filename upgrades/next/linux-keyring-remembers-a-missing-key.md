# On Linux the server remembers for a minute that a key is not in the keyring

## What Changed

To open its own encrypted store the server asks the operating system's keyring for a key, through a small helper program, and stands still until the answer comes. An answer is remembered for a minute. On a Mac that includes the answer "there is no such key". On Linux that answer was forgotten at once, so the helper was started again for every single read. Now Linux remembers it too. A failure of the keyring is still never remembered.

## What to Tell Your User

If I run on Linux or under Windows' Linux layer: I stood still for many seconds again and again, and should answer noticeably faster now. On a Mac nothing changes.

## Summary of New Capabilities

None. This is a correction of an existing memory.

## Evidence

On 24 December 2026 one agent's server on a Linux machine asked for the same missing key 1,537 times in five minutes. That took 184 of the 223 seconds of all its blocking calls in that time; the longest freeze was 33.8 seconds.
