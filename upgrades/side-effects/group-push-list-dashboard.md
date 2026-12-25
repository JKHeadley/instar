# Side-Effects Review — The push check reads the dashboard folder too

**Version / slug:** `push-list-dashboard`

**Change class:** correction — corrects: observed: on 25 December 2026 two pushes of dashboard changes spent 169 and 153 seconds listing tests over the whole suite — surface: the push check of a dashboard change names its candidate tests or says too broad within seconds

- Harm and count: two pushes on 25 December 2026 spent 169 and 153 seconds listing tests over the whole suite, because the import scan leaves out the dashboard. Of the 60 pushes before, one took this way.
- Smallest change: one more folder in the scan, and paths that begin with /dashboard/ are followed.
- Left out: tests that read a dashboard file as text; the listing never contained them, they run in the full run.

## Decision points
None is added. The scan names candidates, and the test program still picks among them. The limit for "too broad" is unchanged.

## Side-effects questions
1. **Over-block:** none; the check asks for no more than before.
2. **Under-block:** a dashboard model that the server loads reaches about 1300 test files, so the check now says "too broad" at once. Measured with a real push: the full listing gives 1212 files and the same answer. An import form the scan does not know would be missed; none was found in the 127 dashboard sources.
3. **Level of abstraction:** the same list of folders that the scan already uses.
4. **Signal vs authority:** no new authority (docs/signal-vs-authority.md); the full verification before a landing decides, as before.
5. **Interactions:** the count for eight often changed source files is the same before and after, so no other change newly jumps over the limit.
6. **External surfaces:** none.
7. **Multi-machine posture:** machine-local BY DESIGN: the check runs where a push starts and stores nothing.
8. **Rollback cost:** revert the commit.

## Self-action
unbounded-self-action: none. No timer, retry, message or session is added.

## 6c. Delight the user
No page, app or message changes.

- Screenshots: no visible change — only the push check of developers changes

## Class-Closure Declaration
`unbounded-self-action`: closure n/a. The scan runs once per push.

## Seen before
- **Searched:** the history of main and the pull requests for the scan of the push check
- **Found:** the scan was added earlier in December 2026 for src, tests and scripts, on purpose with the full listing for everything else
- **Differs:** this change adds the dashboard folder and the served path form, and no check

## Second-pass review

**Reviewer:** Ladder Operations, who did not write this change, read it in full on 25 December 2026 and found one gap, paths that begin with /dashboard/. It is closed and has a test case.

## Constitution check

One completed run on 25 December 2026, 112 standards, one finding: the limit of three times 80 files is a fixed number. The limit is not part of this change and stays as it was. It refuses nothing: a change above it goes to the full run, which decides for every change.
