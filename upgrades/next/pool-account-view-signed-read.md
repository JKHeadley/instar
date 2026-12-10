<!-- bump: patch -->
## What Changed
The account view that covers every machine (the pool view of subscription accounts) read each other machine's account list with this machine's own access key. Each machine has its own key, so every other machine refused the read, and account problems on other machines could not be seen from the machine you were talking to. Each machine now answers that read over the signed machine-to-machine link instead, which needs no shared key. The answer is the same account list the old read returned. A machine that has not been updated yet, and may not be sent the key, is shown as needing an update instead of as a bare error.

## What to Tell Your User
When you ask how your accounts are doing across all your machines, the answer now includes the other machines instead of saying they could not be read. You do not need to do anything.

## Summary of New Capabilities
The pool account view and the account reach between machines read other machines' account lists over the signed link. The browser-profile part of that reach still uses the old read; that is a follow-up.

## Evidence
9 Dec 2026, every two hours: the quota spread report showed the Laptop, Mac Mini and Mama PC as "quota-history-unverified, httpStatus 403" and the pool sources as "http-error"; only this machine's accounts were read. Tests: tests/integration/pool-reads-signed.test.ts covers a peer with a different key read through the signed link, a signed read that times out and does not fall back to the key, and a peer without the new read shown as needing an update.
