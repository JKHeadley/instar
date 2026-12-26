# The Notifications page keeps the half that arrived

## What Changed

The Notifications page now shows your notices even when your push choices could not be read, and the other way round.

## What to Tell Your User

If the page says that it couldn't read your choices or the notices, load it again a little later. What is shown beside it can be used.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, made-up notices, five situations. The choices fail: before one sentence; after the notice, "Mark read" and the reason. The notices fail: before one sentence; after the choices and the reason, no number. Both fail for different reasons: before one reason; after both. Both arrive, and switched off: the same in both versions. The page is drawn by dashboard/console/console.js:878, and again after "Mark read". Twelve cases on the shipped page. Eight fail without the change: the choices fail, the notices fail, an answer without its list, both fail for different reasons, a signed-out answer that is not JSON, marking a notice read while the choices are missing, the same after leaving the page, and older notices that cannot be read. Four pass before and after: both arrive, both fail for one reason, and signed out with 401 and with 403.
