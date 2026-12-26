# A blank page in Chrome no longer blocks every browser call

## What Changed

The check that chrome-js.sh runs before the code of its caller no longer fails on a page without a web address, such as about:blank or an error page of Chrome. If none of its four signs is there, the call runs. If one is there, it asks for a review, as on every web page.

## What to Tell Your User

Your agent can go on when a freshly started Chrome shows a blank page or an error page.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with made-up pages: about:blank and four other kinds of page without a web address failed before and pass now. 672 made-up web pages gave the same answer before and after, fingerprint included. The same day old and new script were also run in a real browser of the Chrome family, version 159, without a window and with an empty profile: on a blank page and on an error page the old script gave the reported error and the new one let the call run, a blank page with words about a suspended account still asked for a review, and a call could leave the blank page. The way through chrome-js.sh and a visible Chrome was not tried. Five new cases with the shipped script. Three are planned to fail without the change: a call on about:blank runs; a call on an error page of Chrome runs; and on a blank page an unreadable body, words about a suspended account and a field for a recovery code each still ask for a review. Two are controls that pass before and after: a blank page can be read, and an ordinary web page keeps its signs, its address without query and fragment, and the review with a reason.
