# Side-Effects Review — Test Chrome never touches the macOS keychain

**Version / slug:** `test-chrome-mock-keychain`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a test-launched Chrome opened the macOS system keychain and showed the person at the Laptop a "Keychain Not Found" dialog offering "Reset To Defaults" — surface: Chrome launches made by test files only`

Tier 1, reversible code change. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

`ChromeCdpReloginBrowser` gains an optional `extraChromeArgs` constructor field, defaulting to an empty list, appended to the warm-up, TCP and pipe launch argument lists. `PlainChromeReloginBrowser` inherits the field and passes it to its LaunchServices launch. `tests/setup/browserLane.ts` exports `TEST_CHROME_ARGS` (`--use-mock-keychain`, `--password-store=basic`), and every real-Chrome test file passes it to each browser it builds.

A wrapper-script chromePath was considered and rejected: the plain browser derives the .app path from chromePath and matches its process by that path, so a wrapper breaks that launch path, and every construction site would still need editing.

## Decision-point inventory

- `ChromeCdpReloginBrowser` launch argument lists — modify — append caller-supplied extra switches; none by default.
- `PlainChromeReloginBrowser` LaunchServices launch — modify — same, before the URL.

## 1. Over-block

None. No launch is refused; with the default empty list the argument arrays are byte-identical to before.

## 2. Under-block

A future test file that launches Chrome without passing `TEST_CHROME_ARGS` would still reach the keychain. The JOIN comment in `tests/setup/browserLane.ts`, which every real-Chrome file already follows, now names the option next to `useBrowserLane()`.

## 3. Level-of-abstraction fit

The switches belong to the test harness, not to production: a real profile's saved sign-ins need the real keychain. A constructor option keeps the policy at the caller, and one shared constant keeps the test list in one place.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change adds no decision or gate; it only adds launch switches in tests.

## 4b. Judgment-point check

No judgment point is added.

## 5. Interactions

- The plain browser matches its process by `--user-data-dir=<dir> --`; the extra switches go after `--disable-sync`, so that match is unchanged.
- The sign-in profile guard already treats these two switches as automation markers in tool commands; test source is not a tool command and test profiles are temporary folders, so it is unaffected.
- `--password-store=basic` is a Linux store selector and is accepted and ignored on macOS; `--use-mock-keychain` is the macOS switch. Both are in Puppeteer's `defaultArgs` (packages/puppeteer-core/src/node/ChromeLauncher.ts) and Playwright's `chromiumSwitches` (packages/playwright-core/src/server/chromium/chromiumSwitches.ts) with no platform condition.

## 6. External surfaces

None. No route, message, file format or production launch changes.

## 7. Multi-machine posture

Machine-local test behaviour only; nothing replicates.

## 8. Rollback cost

Revert the code and ship the normal patch update. No state or migration.

## Conclusion

Every test-launched Chrome now uses a mock keychain, and production launches are unchanged. Ready for independent review and the coordinator's focused screen.

## Screen

Screen by Turns on this exact code tree, on the Mini (no real-Chrome runs on the Laptop, Chief fb1f2d24): the 7 real-Chrome files, tests/unit/test-chrome-mock-keychain.test.ts, the unit test folders of src/core Chrome classes, lint and tsc.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 70c6f0a4-8ad9-40d0-b750-10161b99f64c, harm-only, one round: "The production option defaults to an empty list, so existing launch arguments remain unchanged; the only current callers supplying it are the seven real-Chrome test files. The shared test list contains only the two mock-keychain switches, and the unit coverage checks all three CDP launch paths plus LaunchServices with and without the option. I found no concrete harm."
