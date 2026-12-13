<!-- bump: patch -->
## What Changed
Every Chrome that a test starts now runs with the two long-standing Chromium switches `--use-mock-keychain` and `--password-store=basic`, so a test browser never opens the macOS system keychain. The browser classes gain a tests-only `extraChromeArgs` option (empty by default), the shared test list `TEST_CHROME_ARGS` lives in `tests/setup/browserLane.ts`, and all seven real-Chrome test files pass it to every browser they construct.

## Why
On 10 December 2026 a Local Verify run on the Laptop started a headless test Chrome under a temporary home folder with no keychain. macOS then showed the person at the screen a "Keychain Not Found" dialog that came back on every Cancel and offered "Reset To Defaults", which would have blanked the real login keychain. Puppeteer and Playwright pass the same two switches by default for this reason.

## What Stays the Same
Production launches are unchanged: no production caller sets the new option, so the sign-in repair and passkey browsers still use the real keychain that a real profile's saved sign-ins depend on. Argument order and every other switch are unchanged.

## What to Tell Your User
Nothing needs telling. Test runs on a machine you sit at will no longer pop up a keychain warning; nothing changes in how your agent signs in or browses.

## Summary of New Capabilities
No new capability.

## Evidence
New unit test `tests/unit/test-chrome-mock-keychain.test.ts` records the spawn arguments of all three debugging-protocol launch paths and the LaunchServices launch: with `TEST_CHROME_ARGS` each carries both switches; with production defaults none does. Not run by the author per coordinator direction.
