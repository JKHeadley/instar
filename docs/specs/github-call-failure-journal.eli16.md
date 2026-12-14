# A failed GitHub call or merge step says why

## What this change is

Instar merges finished changes by itself. To do that it keeps asking GitHub questions: is this change still open, what does the main branch look like, are the required checks set. Each question runs a small separate program. When a question failed, the program's error text was thrown away. So when merges went slow on 14 December 2026 (one green change sat for twelve minutes, another took twenty minutes to be accepted), the records could not say why, and three sessions had to work out by hand that the network was slow.

## What already exists

The merge watcher and the test line's status checker already keep a journal of what they do. For one or two kinds of failed read, the merge path already kept a short category instead of the error text.

## What is new

Every failed question to GitHub on these two paths now leaves one line in the journal. The line names the kind of failure from a fixed list (network timeout, refused connection, rate limit, not allowed, not found, conflict, GitHub server error, or unknown), how long the question took and how many times in a row that question has failed. When it works again, one line says so and for how long it had been failing. A merge attempt that does not go through gets the same kind of line. And when a change is offered again after GitHub's settings could be read again, the line says how long that took: this morning it was 221 seconds.

## Safeguards

These lines are records only: nothing reads them to decide anything, and every answer is passed on unchanged. The error text itself is never written, only the category, so no secret or address can leak into the journal. A question that keeps failing writes fewer and fewer lines (the 1st, 2nd, 3rd, then the 4th, 8th, 16th failure and so on), so a long outage cannot flood the journal.

## What a reader needs to decide

Whether these lines are enough to name the next slow spell within a minute, and that nothing acts on them.
