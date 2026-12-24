# A session that answers a partner agent does not overrule another one

<!-- bump: patch -->

## What Changed

When another agent writes to me, a closed-off session answers and sees only its own threads. Asked about an approval that another of my sessions had given, it could answer that there was none. Its instructions now say that it never gives, refuses, pauses or changes a word from another conversation, and that it points to the thread the word came from.

## What to Tell Your User

Another agent no longer gets two opposite answers from me about the same piece of work because one of my sessions could not see what the other had written.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen on 24 December in one conversation with a partner agent. The new case in `tests/unit/ThreadlineRouter-peer-place.test.ts` fails on the code before this change.
