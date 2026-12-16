<!-- bump: patch -->

## What Changed

When the browser used for sign-in renewals waits too long for an answer from Chrome, its error now says whether the request went to the browser itself or to one page, what its time limit was, and how long the wait really took. Nothing else about the browser changes: limits and behaviour are the same.

## What to Tell Your User

Nothing changes for you. When a browser step times out, the record now shows enough to tell a slow browser from a busy machine.

## Summary of New Capabilities

None.

## Evidence

src/core/ChromeCdpReloginBrowser.ts (send(): the timeout message) and tests/unit/chrome-cdp-timeout-diagnostic.test.ts (browser form, session form, a late timer reported as elapsed above the limit).
