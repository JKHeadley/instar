<!-- bump: patch -->
## What Changed
The live Telegraph publishing test now skips, with a logged reason, when Telegraph itself is confirmed down, instead of failing the whole shared test run. A confirmed outage is narrow: the call to the Telegraph host failed at the network level (refused, reset, DNS, timeout, unreachable) or that host answered with a 5xx or 429, or the Telegraph API itself answered with its PAGE_SAVE_FAILED error (its own storage failing), and this was still true after the existing retries. Any other failure still fails the test: a 4xx our request caused, any other Telegraph API error such as CONTENT_TOO_BIG or ACCESS_TOKEN_INVALID, a malformed response, an error inside our own code, or a failed assertion. To make that decision on evidence rather than on message text, the Telegraph service now attaches the host, plus the HTTP status or the Telegraph API error code where there is one, to the errors it throws. For an answered request the host is the one that actually answered after any redirect, so a redirect to another site that then fails is not taken for a Telegraph outage. The error messages are unchanged.

## Why
When Telegraph was down, this test turned the shared run red for pull requests that never touched publishing, which held unrelated merges.

## What Stays the Same
The test still makes the same real calls, with the same retries, and still checks the same results whenever Telegraph is up. Publishing itself behaves exactly as before; only extra fields on its errors are new.

## What to Tell Your User
Nothing needs telling. This is an internal test fix so an outage at the outside publishing service no longer blocks unrelated changes; publishing works the same as before.

## Summary of New Capabilities
No new capability.

## Evidence
Unit tests in `tests/unit/externalOutage.test.ts` cover both sides. Classified as an outage: a 503 and a 429 tagged with the Telegraph host, a network failure with ECONNREFUSED, a DNS failure with ENOTFOUND, a PAGE_SAVE_FAILED answer, and real service errors from a mocked 503 response, a mocked refused connection a mocked PAGE_SAVE_FAILED answer, and a mocked 503 whose final address is the Telegraph API host. Classified as a real failure: a mocked 503 whose final address, after a redirect, is another host, CONTENT_TOO_BIG and ACCESS_TOKEN_INVALID answers, PAGE_SAVE_FAILED appearing only in untagged message text, a 400 and a 404, an assertion error, a TypeError from our code, an untagged error whose message only looks like an outage, a 5xx from a different host, an unrelated error code, and service errors from a mocked 400, an ok:false answer and a malformed body.
