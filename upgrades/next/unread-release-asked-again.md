# A release that could not be read no longer makes a green change run twice

## What Changed

When a release on main cannot be read for a moment, a green change waits for the next read instead of being tested a second time.

## What to Tell Your User

Changes that passed their tests land sooner when the code host does not answer for a moment.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No additional read. The answers that were asked for already are looked at once more, in memory. Five cases fail without the change. Three play the whole way from the green result to the landing with a made-up code host: an unread release keeps the green and lands it at the next read with one test in all; a release that was read and is not right leads to a new test at once, and the line names it; a release that stays unread is asked three times more and is then tested again. Two run the real reading code against a small stand-in for the program of the code host, once with the parent and once with the content of the release unreadable. One more case, green before and after, holds the other side: a release that was read and is not right carries no such mark.
