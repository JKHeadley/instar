# Reply to one message in an Instar chat, and the agent sees which one is meant

## What Changed

In a chat on the web page you can answer one certain message, and your agent sees which one you mean.

## What to Tell Your User

In your chat on the web page you can now tap a message and choose Reply. Your agent then knows which message you mean.

## Summary of New Capabilities

- `POST /mobile/chat/app/:key/reply` sends an answer to one message, `GET /mobile/chat/app/:key/reply-previews` reads the answered messages anew, and a conversation offers it with `messageActions: { reply: true }`.

## Evidence

To be looked at after the installation: one invented conversation on the real page, one answer to an older message, and the line the session reads. The cases run the real server parts, the real store, the real signatures and the real page code: the link is kept, shown and sent once; a changed, dropped or added link fails; a masked one is shown as not confirmed; gone and not allowed give the same answer; an older machine takes the offer away; a stop stays a stop; a lost connection never sends the words without the quote; the words of a refused answer never go along with another quote; of 51 quotes the oldest disappears too when it is withdrawn. In a real browser the page was looked at in two widths with an invented conversation. Without the change 22 cases are red: one cannot run, because the function it tests is new, and 21 fail on their assertion.
