# The web page opens without a connection

## What Changed

The browser keeps the files of the page. If the server cannot be reached or does not answer within five seconds, the page opens from these files and shows the saved chats.

## What to Tell Your User

The web page now opens without a connection too, and shows the chats saved in your browser. Open it once with a connection first.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chromium with an invented chat: after one visit the page was opened again with a refused connection, with the error answers of a tunnel, and with a connection that never answers. Before: no page. After: the page and the saved chat in each case. With a connection it opened as fast as before. After a sign-out no chat and no title were shown. During a restart the server's own page is shown and the saved chats stay. Before: no page.
