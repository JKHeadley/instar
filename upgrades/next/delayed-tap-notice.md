# Tell you when a tapped answer fails after the pop-up closes

## What Changed

When delivery fails after the pop-up closes, the conversation can now tell you to try again. A second failure within 15 minutes is not told again.

## What to Tell Your User

If the answer fails, you can use the buttons again or write your answer.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One day after installation, count occurrences of “The answer tap notice was recorded without delivery” and “The answer tap notice could not be sent”. The target for both is zero. In a simulated outage lasting two and a half minutes, the program recorded the failure notice in the quiet feed. The send never reached the conversation. The revised trial sent the first notice with notifications enabled. The second identical notice was suppressed. Seven targeted checks reproduced the missing or mistimed notices on the earlier code.
