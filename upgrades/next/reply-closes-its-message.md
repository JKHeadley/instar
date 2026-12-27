# A Reply Closes The Message It Answers

## What Changed

A reply that names a message now closes that message's delivery record when the existing identity and admission checks allow it. An unknown or invalid reference does not clear another message. A reply to a resent copy can close the original message.

## What to Tell Your User

You need do nothing. This reduces repeated questions after an agent has already replied. It does not enable automatic resends.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The case names that fail without the repair, and the full counts with it, are in the pull request text. The last run before this version found two mistakes of the change itself: an ordinary send carried two extra empty arguments, and the test copy of the relay handler did not hand over the admitted sender. Both are repaired, and the older tests that noticed them were left as they are. The type check found zero errors in the 13 changed source files and in the 47 files that use them. No live reduction in repeated messages is claimed.
