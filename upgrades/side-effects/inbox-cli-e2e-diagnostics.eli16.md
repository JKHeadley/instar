# When three tests fail, they now report clues (plain-English overview)

**Change class:** correction — corrects: observed: PR #4739 run 78fd02f3 on head 4b9b1a92 over 64311b97 (16 Dec 2026) failed in e2e-1: feedback-factory-drain-lifecycle (setup's 30 s inbox wait ended at drained 0 of 6, the first test then read 0) and feedback-triage-lifecycle (the same wait threw in setup; the cause text was withheld from the summary and no cause file was kept), and cli-unknown-command (status 1 with empty output after 5130 ms against a 5000 ms spawn limit) (Chief c414b4a3, d3a5f02b) — surface: three e2e test files, two test helpers and their unit tests

On 16 Dec 2026, a release check failed on three tests. Two of them wait for the system to pick up test feedback reports. The first waited for six and saw none picked up in 30 seconds. The second timed out waiting for four, and its final count is unknown. The third starts the command-line tool and gives it 5 seconds; it came back empty at 5.1 seconds. The reports did not say why: one cause was hidden on purpose because it might contain private text, and nothing else kept it.

This change only makes the next failure report more clues, which may still not establish the cause. When a feedback test fails on the count, it now says, when available, how many reports were picked up, how many attempts and errors there were, and what kind of error it was, using fixed labels and never the error's own words. The command-line test now says how the tool ended, whether it was stopped, how long it took and how much it printed. Nothing about the waiting, the limits or what the tests check is changed.

## Seen before

- **Searched:** the three test names, "inbox drain" and "drained" in failure records, saved failure lists, test comments and merged changes (16 Dec 2026).
- **Found:** the feedback wait failed on 27 and 28 Nov 2026 and in #4735 on 16 Dec 2026; earlier fixes (#4088 on 28 Nov 2026 and #4115 on 29 Nov 2026) changed how long the tests wait. For the command-line test, none found among earlier cases in the retained failure history.
- **Differs:** this is the first change that makes a missed wait report clues about what happened, without changing the wait.
