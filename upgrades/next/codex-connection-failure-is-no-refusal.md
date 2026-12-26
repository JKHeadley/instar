# A failed connection to Codex is no longer judged as a refused account

## What Changed

When the Codex program answers the rate check with the text "failed to fetch codex rate limits: error sending request for url (...)" and nothing else, the check now counts as unavailable without a refusal. No judge is asked. For an account that is already set aside, such a failure no longer counts as one more refusal.

## What to Tell Your User

A short loss of the connection no longer looks like a locked Codex account, and no calls are spent on it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with the real reader, the real part that sets accounts aside, and made-up errors: the connection text reached the judge before and does not reach it now. The text itself comes from the real program: on the same day the installed Codex program, version 0.177.3, was started with an empty folder, a made-up sign-in and an address where nobody listens. It answered the rate check with exactly this text, code -32603 and no details beside it. From the log, not from a test: the reader of this change computed the fingerprint of the text with the address of the provider, and it is that of 113 judgments. Between 5 and 22 December 112 of them were undecided, 96 with two calls and 16 without any; an earlier one, on 29 November, used one call and found no device limit. The fingerprint ignores upper and lower case, digits and spacing. Seven new cases. Two are planned to fail without the change: the connection text gives a result without a refusal, and the judge is not asked about it, while a real refusal still reaches the judge. Five are controls that pass before and after: an answer of the provider, the same text with words after it, and the same text with details beside it each keep their refusal; a required sign-in is still reported as such; and the first step of the exchange is as it was.
