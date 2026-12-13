# ELI16 — Knowing you read the whole list

## What this part does

Local Verify keeps a loop running that looks at every open pull request and
decides which ones to test and what status to show on GitHub. To do that it
asks GitHub for the list of open pull requests, 25 at a time, because asking
for all of them at once was too slow and GitHub kept timing out.

Each batch (a "page") comes back with two small facts: "are there more pages
after this one?" and "here is a bookmark to ask for the next one".

## What was wrong

The loop asked for those two facts and then ignored them. It just glued
together whatever pages arrived. Most of the time that is fine, because the
tool doing the fetching stops at the right place. But if the sequence came
back incomplete, say the last page received still said "there are more",
or a page had no paging facts at all, the loop treated a short list as the
whole list. Pull requests on the missing pages would quietly be skipped for
that round, and nothing would say so.

## What changed

Now the loop checks the facts it was already given:

- Every page must say clearly, yes or no, whether more pages follow.
- Every page except the last must say "yes" and carry a bookmark that has not
  appeared before (a repeated bookmark means the same page came back twice).
- The last page must say "no". A page after a "no" is wrong too.

If any check fails, the loop treats the whole read as failed. It does not
try to guess, it does not use the part it got, it just waits and tries
again later, which it already does when GitHub is unreachable.

## What did not change

An empty list is still a real, valid answer. A single page still works. The
separate check for a pull request with too many test results to fit on one
page is untouched. Nothing about which pull requests get tested, how often,
or who is allowed to do what has changed.
