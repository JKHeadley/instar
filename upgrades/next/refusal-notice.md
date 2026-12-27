<!-- bump: patch -->
# The health notice about a computer that refuses calls names only what does not work

## What Changed

The health page no longer says that a computer cannot be read while it can. An agent on several computers uses two kinds of calls between them: an older one with a shared key and a newer signed one. When a computer turned down the older kind, the page said that it was missing everywhere and needed new credentials. Now it names what was really refused: the older kind of call, so actions that rely on it may fail there. If signed reads do not get through either, the notice says so as before.

## What to Tell Your User

If your agent runs on several computers, its health page no longer reports one of them as unreadable when only an older kind of call is refused.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 26 December 2026 the notice stood in the health page while the list of orders, the sessions and the jobs of the same computer were read without a gap. The code showed why: only a success of the older call could end the notice.
