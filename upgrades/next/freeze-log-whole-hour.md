# The freeze log says what it leaves out

## What Changed

When the server's main thread is held for a second or more, the server writes a line that names what ran. It writes at most 60 such lines an hour. Until now it then went quiet without a word. A line now says when the limit is reached. When such an hour ends, the summary line gives all freezes of the hour, their seconds, how much of that the longest named step of each freeze took, and the five largest steps.

## What to Tell Your User

When I look into why I was slow, I now see the whole hour, not only its first part.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 23 December 2026 one server hid 50 freezes, 110 seconds together, between 10:32 and 10:54 Pacific, and 36 more in the hour before 07:19. In 119 of 176 logged freezes since 06:35 the longest named step explains less than half of the freeze; the summary line shows that share.
