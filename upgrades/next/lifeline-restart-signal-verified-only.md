<!-- bump: patch -->
## What Changed

Once the guard on the internal Telegram routes is armed (normally when the Telegram lifeline has proven it carries its secret), a request to the internal Telegram routes that does not carry the secret can no longer make the server ask the lifeline to restart. Before, such a request could cause one lifeline restart a day. Before the lifeline has proven itself (the rollout case, a lifeline still on older code), the existing limit of one restart request every 12 hours is unchanged, and a request that does carry the secret is handled as before.

## What to Tell Your User

Nothing changes in how you use me. Once the guard on my Telegram connection is armed, a request without the connection's secret can no longer make it restart.

## Summary of New Capabilities

None. This is a bug fix.

## Evidence

Reproduced by the feedback executor on PR #3466: a test that lets the lifeline prove its secret, then sends requests without the secret. Before the fix one restart signal was written (and another 24 hours later); after it, none is written in thirty simulated days, in both the watching and the refusing modes, and the route's version-mismatch handler gets no budget either. On main 7ebf6d92 the guard still allows one such write per 24 hours once armed.
