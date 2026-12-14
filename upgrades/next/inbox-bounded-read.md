# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A limited inbox query (`GET /messages/inbox?limit=N`, and any `queryInbox` call with a limit) no longer reads the whole message store. It used to read and parse every envelope in `.instar/messages/store`, then filter, sort and page, so on a busy agent (about 20,000 files) the route took longer than its 30 s timeout. It now times each file (one stat), reads files newest first in batches of 16, and stops once the page is full and no unread file can still rank in it. A file is written when its message is created and rewritten on each delivery update, so its time is never earlier than the message's createdAt; a 60 minute allowance covers a sender clock running ahead. The page returned is the same one a full read gives, with one stated exception: a message whose sender's clock ran more than an hour fast can be left off a limited page once an hour of newer messages exists (an unlimited query still shows it). Messages with the same createdAt are now ordered by id, and a createdAt that does not parse ranks oldest, so the order no longer depends on the order files were read in. A negative limit or offset reads the whole store, as before. A query without a limit, the outbox, stats and every other store read are unchanged.

## What to Tell Your User

Nothing to tell: checking for messages between my sessions is fast again instead of timing out.

## Summary of New Capabilities

None; a correction to how the inbox is read.

## Evidence

On 13 Dec 2026 at 07:41 and 07:42 PT two sessions saw `GET /messages/inbox` time out at 30 s on the Studio while `/health` answered in 0.06 s; the store held 20,394 files (81 MB). A hand run of the new read on a scratch store of 20,000 envelopes returned the same page as the full read for five filters (limit 10; limit 25 offset 30; unread; from one sender; limit 200), reading 80 to 336 files instead of 20,000 (68-186 ms against 708-888 ms).
