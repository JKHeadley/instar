# Side-Effects Review — The merge watcher asks for a failed list page once more

**Version / slug:** `group-merge-list-second-try`

**Change class:** correction — corrects: observed: 48 passes of the merge watcher failed between 2026-12-18 and 2026-12-21, each because one page of the nine-page list of open pull requests could not be read; three failures in a row close the watcher for ten minutes, and on 2026-12-21 the passed changes #4933 and #4939 had to wait for that — surface: the watcher asks for a failed page of the list once more before it gives the list up

## Three questions

1. **Harm removed, and how often:** one failed page request throws away the whole list of open pull requests, and three such passes in a row close the watcher for ten minutes: 48 failed passes from 18 to 21 December, and two passed changes that had to wait on 21 December.
2. **Smallest change:** the failed request is made once more, with the same cursor, in the one place that reads the pages.
3. **Left out on purpose:** more tries, pauses between them, any change to the pause after three failed passes, and offering a waiting change again after such a pause.

## What changes

`listOpenPrRowsPaged` made one request per page and threw on a non-zero result or a thrown call. It now makes that request a second time first. The second result is judged exactly as the only one was before.

## Decision points
- **Partial list:** never returned. Two failures of a page still throw, and the pass still counts as failed.
- **Answered pages:** a page with exit code 0 is never asked for again. Broken, contradicting or incomplete answers are refused at once, as before.
- **Consistency between pages:** the second request carries the same cursor, and all checks over the whole list (same account, no repeated cursor, no pull request listed twice with different contents) run on its answer.
- **Time:** at most one more request per page. A failed request took 13 to 18 seconds in the log of 21 December, so one failed page makes that pass about that much longer.
- **Rate limit:** a refusal for too many requests is also asked once more; that is one request more per pass, and the pass then fails as before.

## Self-action
unbounded-self-action: at most two requests per page and the page count keeps its existing maximum; no timer and no loop is added.

## Signal vs authority
No authority added or removed. The list is a read; what may be merged is decided as before.

## Multi-machine posture
machine-local BY DESIGN: only the machine that holds the lease runs the watcher.

## Rollback cost
Revert the commit; no stored state.

## Seen before

- **Searched:** the watcher's own log since 6 December for failed passes, open pull requests that name this file, and the notes on the two waiting changes
- **Found:** every failed list pass since 18 December names one single page; no other open work on this file
- **Differs:** an idea to offer a waiting change again after the watcher's pause was withdrawn for this one; it shortened the wait, this removes its cause

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
