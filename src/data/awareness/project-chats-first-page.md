---
title: Project chats on the first page of the apps
---
The first page of the chat list that the owner's paired app reads also carries the rows of all other project chats this machine holds, at most 300 and the newest first, so each chat stands under its project at once. They come in `pinnedRows`; what the owner pinned is said by `pinnedRefs` alone. A browser and my own read do not get them. A chat that only another machine holds comes with its own page. Switch, read while running: `mobilePairing.native.projectRows.enabled` (`false` = off). It is meant for the apps that cannot ask for these rows themselves and goes away after them.
