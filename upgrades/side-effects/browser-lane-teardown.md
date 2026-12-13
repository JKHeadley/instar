# Browser test scheduling

**Change class:** correction — corrects: observed: the dashboard viewport test could launch Chrome alongside another browser suite — surface: browser test scheduling

**Side effects:** Browser tests can wait for a previous suite to finish. An intercepted signal keeps the lock until teardown or exit.

The dashboard viewport suite now uses the existing lock. Teardown and exit share one release callback. The test runner retains its own signal handling.

## Seen before

- Searched: Compared the proposed changes and original pull request #4408 against main 62c15b6d on 13 December 2026.
- Found: 2026-12-13 review of the earlier reports and main. The December browser lane already protects seven suites. The dashboard viewport test was missing.
- Differs: Browser tests can wait for a previous suite to finish. An intercepted signal keeps the lock until teardown or exit.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening 87adaa83bb on 62c15b6d. The callback now releases only on teardown or process exit, with a shared once flag and listener removal. The new cases check intercepted interruption and exit before teardown. The scanner decodes the file URL and normalizes separators. All eight matching tracked browser tests call useBrowserLane at top level, including the dashboard. A live hung worker may still cause the existing wait timeout. No tests run by Momentum.
