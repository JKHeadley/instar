# One Slow Answer From GitHub Is Asked Again Five Seconds Later

**Change class:** capability — ladder: not applicable: no config flag, a failed main-head read is retried once five seconds later while the head stays unknown, under the same pass and lease

## What this is

About once a minute the agent asks GitHub which commit is at the top of the main branch. Many decisions use that answer.

When one of these questions failed, for example because GitHub took more than 10 seconds to answer, the agent treated main as unknown until its next question a minute later. On 19 Dec at 13:34 that happened once, the health report said there was no main head, and a change that was about to be published stopped before it started.

## What changes

- A failed question still makes main unknown at once, exactly as before, so nothing acts on an old answer.
- The agent now asks once more five seconds later. A good answer then restores main; if that also fails, main stays unknown until the next regular question.
- The second answer is used only if nothing newer has come in meanwhile, the agent is not shutting down, and this machine is still the one in charge of the same lease.
- The retry is written down, with whether it worked.

## How to undo it

Revert the change.

## Seen before

- **Searched:** earlier pull requests about the main head check, and its tests.
- **Found:** two earlier drafts today. A reviewer stopped the first because it kept an old answer, and the second because a late answer could overwrite a newer one.
- **Differs:** no old answer is kept, and a late answer is used only if nothing newer has arrived and this machine is still in charge.
