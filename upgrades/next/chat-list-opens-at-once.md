# The chat list opens at once when a machine is silent

## What Changed

The chat list no longer waits two seconds for a machine that does not answer. The rows of that machine stay in the list from its last answer.

## What to Tell Your User

Your chat list opens without a pause, also while one of your machines sleeps or is out of reach. The chats of that machine stay visible as they were last seen.

## Summary of New Capabilities

None. This is a correction.

## Evidence

At most one running request for each machine and question, however often the list is read. A silent machine is asked again after 2, 4, 8, 16 and at most 30 seconds, so there are fewer requests than before. The memory holds at most 64 pages and 8 MB. A dead address of a machine is reported as failed after ten seconds and at growing distance, before after two seconds at every refresh; the change to another address of the same machine can come later, while its remembered rows stand. A new unit file with a clock of its own has seven cases: a machine that needs 300 milliseconds is always fresh; a late one is shown from its last page after half a second, and its answer is in the next read; a machine without a last page is waited for as before until it was silent twice, and is missing in one read only when it comes back; the pauses between questions grow to 30 seconds and end with the first answer; twenty reads at once are one request; a refusal, an answer without rows or leaving the group drops the page; the limits hold. Over HTTP with a second machine: rows and pins stay, twenty reads ask once, a machine that comes back after two silences is missing in one read only, a deleted, hidden or no longer allowed chat is not shown, a title changed here wins, a topic read here does not get its unread mark back, two people never share a page, and scrolling loses and doubles no row. One case runs in the real server from start to end.
