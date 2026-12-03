## What Changed

An identified conversation-setting question accepts `yes` with ordinary phone capitalization when the verified owner sends it as a native reply to that exact delivered question. The question stays valid for thirty minutes from issue and says how long remains. A late reply to a known expired question gets a clear explanation and cannot apply the change. Owner eligibility is checked before the request is consumed. The existing legacy switch-now confirmation lifetime is unchanged.

This is the typed fallback alongside the separate One Decision Card work. Pending questions and receipts still live on the issuing machine; shared cross-machine custody is a separate required repair.

## What to Tell Your User

When Instar asks whether to change a conversation's model or engine, you can reply `Yes` as your phone normally types it. Reply directly to that question within thirty minutes. If it has expired, Instar explains that this reply did not make the change while it still has the question's receipt. A move to another machine can still lose the pending question until the separate custody fix reaches that conversation.

## Summary of New Capabilities

No new capability. This corrects a broken approval path and its expiry explanation.

## Evidence

Focused tests on a booked Mini checkout of the exact source tree passed: 53 unit, 36 integration, 11 end-to-end. Local Verify, CI, and post-merge disposable Telegram adapter proof remain to be completed before release is claimed.
