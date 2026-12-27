# A conversation is known by the topic list too

## What Changed

Before: a letter to a sleeping conversation whose last session record was gone was refused at once as unknown. After: a report waits until the conversation runs again, within its own time limit; an ordinary letter is tried for the usual few minutes, and then its sender is told.

## What to Tell Your User

When one of my work sessions writes to another one that has been closed for a while, the message is no longer refused as if that conversation did not exist.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-26 four reports to two conversations that exist were refused at once as "no session holds" this name, and two more on 2026-12-24. The server keeps finished session records for a day at most and only the newest fifty. When the record of a sleeping conversation is cleaned away, its name reads like a typing mistake. New cases: two in tests/integration/message-starts-closed-conversation.test.ts (a report waits and arrives; an ordinary letter starts nobody and a strange name is refused at once) and two in tests/unit/sessionAddressResolver.test.ts (one listed name counts, two or none do not; the same topic may receive it, another one may not). On the code before this change exactly the 4 new cases of the two changed test files fail, all on what they check; the 84 others pass. With the change, joined with main of 2026-12-27, all 88 pass, the ratchets with silent fallbacks and fixed waits 145 of 145, and altogether 201 test files with 3744 of 3748. The 4 others did not run: three need a speech program that is not installed on that machine, one is switched off in the repository. Types of the whole program are green, and all 58 lint steps passed. The cases use the real store, router and address lookup with a made-up topic list and a stand-in for the typing into a session. The two lines that hand the real list to these parts are covered by the type check and the start test of the server, not by a case of their own.
