# Project chats of another computer stand under their project at once

## What Changed

For the paired app of the owner, the first page of `GET /mobile/conversations?scope=pool` also brings the project chats that only another machine of the agent holds. They come in `pinnedRows`, behind the project chats of the computer that answers. Within each part the chat of the project itself leads, then the newest.

The limits stay: at most 400 rows and 160,000 bytes for both parts together. A chat this computer knows of and that finds no room is counted in `projectRowsLeft`, now also for these chats.

Such a row says that something is unread in the word of the machine that holds the chat, less what was read here since. It never says how much.

The remembered rows are sorted once after each round of asking. Who may see a chat, its project, a deletion and the read marks are decided at every request.

The switch `mobilePairing.native.projectRows.enabled` turns these rows off as before, now for both parts.

## What to Tell Your User

Project chats that only another computer of your agent holds now stand under their project in the app.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: Claude Builder Four looks at the Mac app within one day whether a project chat that only another computer holds stands under its project, and App Performance reads the request times of the other machines. Three cases cover this, and each fails without the change on an assertion.

One runs two machines over real requests. The first answer comes while the other machine still thinks, without its chats. Then its project chats come, behind those of this computer, in the right order, with the mark for something unread and without a number. A chat outside every project does not come. After a read here the mark goes. A browser and a list of one computer alone get none. When the other machine falls silent the rows stay, and when it refuses they go. One case holds how far a long list is read and what is then vouched for. One starts the real server beside a small second one and finds the chat in the list.
