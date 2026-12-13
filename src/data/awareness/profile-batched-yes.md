---
title: Yes to all for listed engine changes
requires: telegram
---
When two or more engine-change questions are waiting and the server sends its "Which change do you mean?" list (the `clarifyPending` request), that list now tells the owner they can reply yes to all. A native Telegram reply of exactly "yes to all" or "yes all" to that delivered list is handled by the server before you see it: it confirms only the requests the list named, one by one, and posts one result line each. You do nothing for it. A "yes to all" that is not a native reply to that list is ordinary conversation and grants nothing; if the owner seems to want several changes, request the server list again with `clarifyPending` rather than writing settings or composing your own list. A plain yes still never confirms more than one change.
