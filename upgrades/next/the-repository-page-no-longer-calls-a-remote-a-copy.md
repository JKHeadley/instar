# The repository page no longer calls a set-up remote a copy

## What Changed

The Repositories page now says "Remote:" and names the address, instead of "Copied to". It says beside it which branches or commits are not pushed, or that nothing unpushed was seen. When there is nothing for you to do, the headline says "No overdue unpushed work found".

## What to Tell Your User

The Repositories page is more careful with its words: a remote that is set up is no longer called a copy.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, 19 repositories were shown as "Copied to" while the same record held commits that no remote had. All 19 now read "not pushed". Six new cases: a remote with unpushed work, a remote with nothing unpushed, no remote, unpushed work that was not read, a repository that could not be read, and the headline. Five are planned to fail without the change; the repository that could not be read passes before and after.
