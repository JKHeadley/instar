# When Chrome Takes Too Long to Start

**Change class:** correction — corrects: observed: Chrome sometimes times out during initial attachment before the passkey test navigates — surface: the test file allows one fresh browser only after the exact initial timeout and confirmed exit

A passkey lets a person sign in without entering a password. These tests open real Chrome against a local website. They check that the browser prepares protection before it visits a page and that a credential disappears when the browser moves to a different site.

Chrome sometimes misses its first 30-second handshake before the test has opened a page. The test now closes that browser, confirms exit and tries once with a fresh profile. The allowance is shared across all cases in the file. Another timeout, a different error or an unsuccessful exit fails the test.

The test still checks real clicks, popups, redirects, separate browser profiles and credential removal. A failure in any of those checks reaches the test runner immediately. The change leaves Chrome's time limits and the sign-in code used by people untouched.

The test prints how long the first open took when it retries. A short record beside the browser test lock shows whether the file needed a retry, including a zero when it did not. It contains no account, website, credential or profile name. This lets the team see repeated slow starts even when the tests pass.

## Seen before

- **Searched:** History of the passkey browser fixture, browser lane and Chrome launch code.
- **Found:** On 2026-12-19 at 22:44 and 23:37 Pacific, Chrome timed out on Target.setAutoAttach before navigation. On 2026-12-20 the same timeout appeared during the full check and one isolated repeat. #4468 serialized test Chrome launches. The fixture warms the first browser and the pipe has a 30-second launch ceiling. The Studio still recorded the initial attach timeout in two different cases on 85bb8270.
- **Differs:** The new allowance covers a failed real launch after warm-up and cannot repeat a security assertion.
