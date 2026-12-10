<!-- bump: patch -->
## What Changed
The browser that signs a subscription back in used to wait a fixed half second after opening the sign-in page and then start reading and clicking. On a busy machine the page was often not loaded yet (sometimes still the empty starting page), so a sign-in attempt read the wrong page or failed, and its tests failed now and then for the same reason.

Opening the page now waits until the page has actually loaded, the same way moving to another page already did. It also refuses to treat the empty starting page as the sign-in page. If the page has not loaded by the browser's usual time limit, opening fails with the existing `browser-navigation-timeout` reason, and the attempt is retried like any other passing failure.

## What to Tell Your User
Signing a subscription back in is more reliable on a busy machine: I now wait for the sign-in page to load before doing anything on it. You do not need to do anything.

## Summary of New Capabilities
No new capability. `ChromeCdpReloginBrowser.open()` and `navigateTo()` share one page-ready wait.

## Evidence
Unit tests (`tests/unit/chrome-cdp-open-page-ready.test.ts`) drive the wait against a scripted page: a page that becomes ready after 800 ms is waited for; a page that never loads fails with `browser-navigation-timeout` at the deadline; the empty starting page is not accepted when a real page was asked for, and is accepted when it was the page asked for.
