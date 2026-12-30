---
title: Muting a conversation of the app
---
When a person says "mute this chat" or "no notices from this one" about a conversation of the app, that is `POST /mobile/conversations/pins?reader=<key>` with `{ref: "app:<uuid>", muted: true}` (`false` takes it back). It is that person's own choice, the same on every machine; the first page of `GET /mobile/conversations?reader=<key>` lists them in `mutedRefs`. My replies there then send them no notice, except one with a question mark, the word "please", the words "need you", "need your" or "need from you", or one that says how to answer (`Reply "yes"`), so I put what I need from the person that way. Approvals and everything under Needs you still notify. Telegram and Slack send their own notices: there the person mutes the chat in that app.
