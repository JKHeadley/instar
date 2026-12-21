# A failure that was the change's own fault is remembered across updates (plain overview)

## What goes wrong today

Every change waits in a line for a full test run before it can land. When a run fails, the line
writes it down, and later requests for the same change are answered "already failed" instead of
being run again.

That memory is tied to the exact version of the testing program. When an update installs a new
version, the line forgets every failure it knew. A helper that keeps re-asking about waiting
changes then sends changes whose failure was their own fault back into the line, unchanged. A new
testing program cannot make them pass, because the problem is in the change. On 20 December this
cost two full runs on a shared machine, about 37 minutes, and two more were caught by hand.

## What changes

When a failure has been checked and classed as the change's own fault, the agent writes a short note
on the change's page on GitHub, naming the exact version of the change. GitHub is the same for every
machine, so whichever machine runs the line sees the note, and an update cannot erase it.

While the note stands, the line will not run that exact version again: not when it comes back after
a restart, not when it is asked for again (even by force or by a person moving it to the front), and
not right before it would start on this machine or another one. Work already running is never
stopped. The note is a comment, not a test result, so it cannot make any other change look broken
or hold up a landing. When a machine takes over the line, it checks the notes for every waiting
change before it starts any of them.

## Who writes the note, and how a change gets past it

Notes are written only through one protected request of the agent's own, only for failures classed
as the change's own, and only when the line still holds the actual failed run for that exact
version. Comments by anyone else are ignored. A failure caused by the testing machine or the testing
program itself is never noted. The note says only that this exact version failed on its own change.
No private detail goes on GitHub. The note names nobody and mentions no one, and is written once per
version. It is only written on changes the agent itself opened: on anyone else's change the agent
writes nothing, and that change is held by hand as it is today.

There is no supported way to switch a note off. The way past it is new code, because a new version is
not covered. (The agent's account could delete its own note, and that would lift it, but that is not
a supported route.) A wrong note therefore costs one push. If a change goes back to an old version that has a
note, the note applies again, because it is the same code.

All of the agent's sessions share one GitHub account, so the note proves that the agent wrote it, not
which of its sessions did. The Chief of Staff confirmed that, and confirmed the notes on the agent's
own changes.

## If GitHub cannot be read

A note the machine already knows about stays in force. A change the machine has never been able to
check is let through, just as today, and one warning is raised. That gives no extra protection for
that change: as today, it can run again more than once. The hand check covers the gap; while the
warning stands, it runs at each update and whenever such a change comes back by itself.

## Rollout

It is on for the development agent first and off for everyone else until a week of evidence shows
that no noted change ran again, nothing unrelated was refused, and no landing was held up.
