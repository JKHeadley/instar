<!-- bump: patch -->

## What Changed

When a machine opening a remote desktop session on another machine gets back, as the final answer (a verified signed sequence refusal may first get one automatic retry, when its guards allow; other refusals get none), the target's anti-replay refusal (a 403 whose body says the target did not accept the signed request's number, time or nonce, which happens when requests arrive out of order), the viewer now says so: "Remote desktop request was refused by the target's replay check: it did not accept the request's number, time or one-time value (for example because requests arrived out of order). Try again." Before, every non-OK answer other than "unavailable" showed the same "Remote desktop request was refused by the target.", which reads like a permission problem. Only a 403 whose whole body is JSON with an `error` field starting with the receiver's own "Anti-replay check failed: " and carrying a reason gets the new text; every other refusal keeps the old text.

## What to Tell Your User

If remote desktop says a request was refused by the replay check, the other machine's anti-replay check is what refused it (a request number, time or one-time value it would not accept); trying again is the first thing to do. The message is a diagnostic signal: it names the check that answered, not every reason the request could fail.

## Summary of New Capabilities

None. A clearer error message.

## Evidence

On 2026-11-29 two Mama PC desktop sessions from the Studio failed with the generic "refused by the target" text; the Mama PC's security log showed both were anti-replay refusals (sequence a few numbers below the last accepted), not authorization refusals, and finding that out took about an hour. New unit tests: the receiver's anti-replay answer shows the replay text; another 403 reason, the phrase in a non-JSON body, the phrase outside the error field, an oversized body and a body that errors all keep the generic text; the answer padded past the 1 KiB cap, a look-alike without the receiver's delimiter, more than 64 empty chunks before a valid answer, and a bare or whitespace-only reason keep the generic text; a stalled body and a cancel that never settles fall back to the generic text in under 1.5 s (the sniff waits at most 1 s).
