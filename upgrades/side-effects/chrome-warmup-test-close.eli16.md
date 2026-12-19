# A failed browser test no longer leaves Chrome running (plain-English overview)

**Change class:** correction — corrects: observed: PR #3861 run on the Studio (tree 0abc76a4, head 9f32002e over 35bcb73b, 18 Dec 2026 16:53:14Z): the plain warm-up test in tests/integration/chrome-cdp-relogin-browser.test.ts failed with chrome-launch-timeout in browser.open, and at run end the leftover reaper killed 7 headless Chrome processes aged 1109 to 1174 s with their profile under the run's temp folder (Ladder Operations 52e0d1ea, 1496902c) — surface: one integration test file and one new unit test

On 18 Dec 2026 a test run on the Studio failed partly because one browser test could not start Chrome in time; the machine was very busy. That test passes when run alone. A second problem showed up when the run ended. A headless Chrome from that test had stayed alive for about 19 minutes and had to be killed by the run's cleanup.

The test opened Chrome and closed it only at the end of the steps that worked. When the start timed out, the close never ran, and the Chrome it had started kept going. Browser tests take turns on a machine so they never run two Chromes at once, but this leftover Chrome was not part of any turn. It kept using the machine while every later browser test ran.

This change makes that one test always close its browser, the way every other test in the file already does. A small new test proves that closing after a failed start really stops the Chrome that was started. Nothing about the time limits, what the tests check or how the product works is changed.

## Seen before

- **Searched:** leftover-Chrome and cleanup records and the test file's history (18 Dec 2026).
- **Found:** earlier changes made browser tests take turns (#4468) and stopped test Chrome from touching the keychain (#4561). None found for a test leaving Chrome running after a failed start.
- **Differs:** the turn-taking assumed every test's Chrome ends with the test; this fixes the one place in this file where it did not.
