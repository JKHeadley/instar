# More chats of a project come with the first page of the app

## What Changed

For the owner’s paired app a project chat outside the first page carries at most 60 characters of its last message, on later pages and as a pinned chat too, so the same chat never shows two different texts. There is room for 400 such rows, before it was 300. The own chat of each project comes first, then the others, newest first. When chats are left out, the field `projectRowsLeft` says how many for each project. The log line names the kind of read.

## What to Tell Your User

More chats stand under their project as soon as the list opens.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the builder reads on 4 January by 18:00 Pacific how many project chats the log still names as left out. App Performance counts after the installation whether the list takes longer than before. Four cases hold this. One builds more chats than there is room for and holds the order, the number of missing chats, the short text and the limit of the answer. One reads page after page and holds that a project chat has the same short text however it comes, that a new message shows once and then stays the same, and that a browser gets the whole text. One holds that a chat that is not read yet is counted as missing until the next read. One boots the server and holds that the own chats of the projects lead.
